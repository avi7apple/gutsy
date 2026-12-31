// Supabase Edge Function: off-product-cache
//
// Fills public.off_product_cache, the shared Open Food Facts cache Discover search
// reads from (see supabase/migrations/20261031000000_off_product_cache.sql).
//
// Why the server fetches OFF itself instead of storing what the app sends:
//   The cache is shared by every user. If clients could write it, anyone holding the
//   (public) anon key could plant a fake product — and so a fake Gutsy score — for
//   everyone. Here the client only names barcodes; the product data always comes
//   straight from OFF.
//
// Load on OFF:
//   - At most MAX_CODES barcodes per call, read MAX_CONCURRENT at a time.
//   - Barcodes already cached (or known missing) within their TTL are skipped.
//   - The first 429 stops the call; the rest are left for a later call.
//
// Request:  POST { codes: string[] }   (8–14 digit barcodes)
// Response: { ok: true, fetched: number, skipped: number, rateLimited?: boolean }
//
// Deploy:
//   supabase db push            (creates the table)
//   supabase functions deploy off-product-cache
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected on hosted projects.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { markPackagingAsked, PACKAGING_FIELDS, packagingWasAsked } from "./packaging.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

// Must equal OFF_BARCODE_FIELDS in lib/off-image-utils.ts — the app ignores rows
// fetched with any other list, and this function re-fetches them. Changing it cuts off
// installed copies of the app; packaging.ts shows how to add a field without that.
const OFF_FIELDS =
  "code,lang,product_name,product_name_en,product_name_imported,generic_name,generic_name_en,brands,categories,ingredients_text,ingredients_text_en,serving_size,servings_per_container,nutriments,selected_images,image_front_small_url,image_front_thumb_url,image_front_url,image_url,images,completeness,unique_scans_n,countries_tags";

const MAX_CODES = 10;
const MAX_CONCURRENT = 3;
const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MISSING_TTL_MS = 24 * 60 * 60 * 1000;
const OFF_TIMEOUT_MS = 8000;
const CODE_RE = /^\d{8,14}$/;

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

type Fetched = { code: string; product: Record<string, unknown> | null } | "rate-limited" | null;

async function fetchOff(code: string): Promise<Fetched> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OFF_TIMEOUT_MS);
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS},${PACKAGING_FIELDS}`, {
      headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)", Accept: "application/json" },
      signal: controller.signal,
    });
    if (res.status === 429) return "rate-limited";
    // 404 is OFF's "no such product"; anything else is a hiccup worth retrying later.
    if (res.status === 404) return { code, product: null };
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (!json) return null;
    const product = json.status === 0 || !json.product || Object.keys(json.product).length === 0 ? null : json.product;
    return { code, product: product && markPackagingAsked(product) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse({ error: "off-product-cache is misconfigured: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing." }, 500);
  }

  const body = await req.json().catch(() => null);
  const requested: unknown[] = Array.isArray(body?.codes) ? body.codes : [];
  const codes = [...new Set(requested.filter((c): c is string => typeof c === "string" && CODE_RE.test(c)))].slice(
    0,
    MAX_CODES,
  );
  if (codes.length === 0) return jsonResponse({ ok: true, fetched: 0, skipped: 0 });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Skip what's already cached and fresh.
  const { data: existing, error: readError } = await admin
    .from("off_product_cache")
    .select("code, product, fields, fetched_at")
    .in("code", codes);
  if (readError) return jsonResponse({ error: readError.message }, 500);
  const now = Date.now();
  const fresh = new Set(
    (existing ?? [])
      .filter((row) => {
        if (row.fields !== OFF_FIELDS) return false;
        if (row.product && !packagingWasAsked(row.product)) return false;
        const age = now - new Date(row.fetched_at).getTime();
        return age < (row.product ? FOUND_TTL_MS : MISSING_TTL_MS);
      })
      .map((row) => row.code as string),
  );
  const todo = codes.filter((c) => !fresh.has(c));

  const rows: { code: string; product: Record<string, unknown> | null; fields: string; fetched_at: string }[] = [];
  let rateLimited = false;
  for (let i = 0; i < todo.length && !rateLimited; i += MAX_CONCURRENT) {
    const results = await Promise.all(todo.slice(i, i + MAX_CONCURRENT).map(fetchOff));
    for (const r of results) {
      if (r === "rate-limited") rateLimited = true;
      else if (r) rows.push({ ...r, fields: OFF_FIELDS, fetched_at: new Date().toISOString() });
    }
  }

  if (rows.length > 0) {
    const { error } = await admin.from("off_product_cache").upsert(rows, { onConflict: "code" });
    if (error) return jsonResponse({ error: error.message }, 500);
  }
  return jsonResponse({ ok: true, fetched: rows.length, skipped: fresh.size, rateLimited });
});
