// Supabase Edge Function: swap-search-cache
//
// Fills public.swap_search_cache, the shared results of the Open Food Facts
// searches Better Alternatives runs (see
// supabase/migrations/20261204000000_swap_search_cache.sql).
//
// The phone only names searches ("term:greek yogurt"); this function runs them on
// OFF itself and stores the trimmed rows, so nobody can plant products.
//
// Load on OFF:
//   - At most MAX_QUERIES searches per call, MAX_CONCURRENT at a time.
//   - A search stored within FRESH_MS is skipped, and one tried within RETRY_MS
//     is not tried again, however many phones ask.
//   - OFF often answers 503 for a moment, so each search gets a few tries.
//   - The first 429 stops the call.
//
// Request:  POST { queries: string[] }
// Response: { ok: true, fetched: number, skipped: number, failed: number, rateLimited?: boolean }
//
// Deploy:
//   supabase db push                         (creates the tables)
//   supabase functions deploy swap-search-cache
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected on hosted projects.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isValidSwapSearchKey, swapSearchUrl, trimSwapSearchRow } from "./trim.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

/** Must equal SWAP_SEARCH_VERSION in lib/swap-search-cache.ts. */
const VERSION = 1;
const MAX_QUERIES = 6;
const MAX_CONCURRENT = 3;
const FRESH_MS = 6 * 24 * 60 * 60 * 1000;
const RETRY_MS = 60 * 60 * 1000;
const TRIES = 3;
const OFF_TIMEOUT_MS = 15_000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Searched = { query: string; products: Record<string, unknown>[] } | "rate-limited" | null;

async function searchOff(query: string): Promise<Searched> {
  const url = swapSearchUrl(query);
  if (!url) return null;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OFF_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)", Accept: "application/json" },
        signal: controller.signal,
      });
      if (res.status === 429) return "rate-limited";
      if (res.ok) {
        // OFF sometimes answers 200 with an HTML "temporarily unavailable" page.
        const json = await res.json().catch(() => null);
        if (json && Array.isArray(json.products)) {
          const products = json.products
            .map(trimSwapSearchRow)
            .filter((p: Record<string, unknown> | null): p is Record<string, unknown> => p !== null);
          return { query, products };
        }
      }
    } catch {
      // timeout or network error: try again
    } finally {
      clearTimeout(timer);
    }
    if (attempt < TRIES) await sleep(2_000 * attempt);
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "swap-search-cache is misconfigured: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing." }, 500);
  }

  const body = await req.json().catch(() => null);
  const requested: unknown[] = Array.isArray(body?.queries) ? body.queries : [];
  const queries = [...new Set(requested.filter(isValidSwapSearchKey))].slice(0, MAX_QUERIES);
  if (queries.length === 0) return jsonResponse({ ok: true, fetched: 0, skipped: 0, failed: 0 });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const now = Date.now();

  const [{ data: stored, error: readError }, { data: attempts }] = await Promise.all([
    admin.from("swap_search_cache").select("query, version, fetched_at").in("query", queries),
    admin.from("swap_search_attempts").select("query, attempted_at").in("query", queries),
  ]);
  if (readError) return jsonResponse({ error: readError.message }, 500);

  const skip = new Set<string>();
  for (const row of stored ?? []) {
    if (row.version === VERSION && now - new Date(row.fetched_at).getTime() < FRESH_MS) skip.add(row.query);
  }
  for (const row of attempts ?? []) {
    if (now - new Date(row.attempted_at).getTime() < RETRY_MS) skip.add(row.query);
  }
  const todo = queries.filter((q) => !skip.has(q));
  if (todo.length === 0) return jsonResponse({ ok: true, fetched: 0, skipped: skip.size, failed: 0 });

  // Claim the searches first, so phones asking at the same moment don't all hit OFF.
  await admin
    .from("swap_search_attempts")
    .upsert(todo.map((query) => ({ query, attempted_at: new Date().toISOString() })), { onConflict: "query" });

  const rows: { query: string; products: Record<string, unknown>[]; version: number; fetched_at: string }[] = [];
  let rateLimited = false;
  let failed = 0;
  for (let i = 0; i < todo.length && !rateLimited; i += MAX_CONCURRENT) {
    const results = await Promise.all(todo.slice(i, i + MAX_CONCURRENT).map(searchOff));
    for (const r of results) {
      if (r === "rate-limited") rateLimited = true;
      else if (r) rows.push({ ...r, version: VERSION, fetched_at: new Date().toISOString() });
      else failed++;
    }
  }

  if (rows.length > 0) {
    const { error } = await admin.from("swap_search_cache").upsert(rows, { onConflict: "query" });
    if (error) return jsonResponse({ error: error.message }, 500);
  }
  return jsonResponse({ ok: true, fetched: rows.length, skipped: skip.size, failed, rateLimited });
});
