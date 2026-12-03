// Supabase Edge Function: product-thumbs
//
// Copies products' front photos from Open Food Facts into the public "product-thumbs"
// bucket (see supabase/migrations/20261203000000_product_thumbs.sql), so search rows
// load them from Supabase's CDN instead of OFF's slow photo server.
//
// The app names products and the OFF photo it shows for each. Only photos on
// images.openfoodfacts.org stored under that product's own barcode folder are copied,
// so nobody can attach an unrelated picture to a product.
//
// Request:  POST { items: { code: string, url: string }[] }   (at most MAX_ITEMS)
// Response: { ok: true, stored: number, skipped: number }
//
// Deploy:
//   supabase db push            (creates the table and bucket)
//   supabase functions deploy product-thumbs
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected on hosted projects.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const BUCKET = "product-thumbs";
const MAX_ITEMS = 20;
const MAX_CONCURRENT = 5;
const MAX_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 8000;
const CODE_RE = /^\d{8,14}$/;
const PHOTO_RE = /^https:\/\/images\.openfoodfacts\.org\/images\/products\/([0-9/]+)\/[a-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i;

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

/** The OFF photo URL for this barcode, at the 400px size, or null if it isn't one. */
function offPhotoFor(code: string, raw: string): string | null {
  const url = raw.trim().replace(/^https?:\/\/static\.openfoodfacts\.org\//i, "https://images.openfoodfacts.org/");
  const match = PHOTO_RE.exec(url);
  if (!match) return null;
  const folder = match[1].replace(/\//g, "");
  // OFF pads short codes to 13 digits for its folders.
  if (folder !== code && folder.replace(/^0+/, "") !== code.replace(/^0+/, "")) return null;
  // Ask for the 400px version of whatever size was named (100/200/400/full).
  return url.replace(/\.(?:100|200|400|full)\.(jpg|jpeg|png|webp)$/i, ".400.$1");
}

async function download(url: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return null;
    return { bytes, type };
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
    return jsonResponse({ error: "product-thumbs is misconfigured: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing." }, 500);
  }

  const body = await req.json().catch(() => null);
  const raw: unknown[] = Array.isArray(body?.items) ? body.items : [];
  const wanted = new Map<string, string>();
  for (const item of raw) {
    const code = typeof (item as { code?: unknown })?.code === "string" ? (item as { code: string }).code : "";
    const url = typeof (item as { url?: unknown })?.url === "string" ? (item as { url: string }).url : "";
    if (!CODE_RE.test(code) || wanted.has(code)) continue;
    const photo = offPhotoFor(code, url);
    if (photo) wanted.set(code, photo);
    if (wanted.size >= MAX_ITEMS) break;
  }
  if (wanted.size === 0) return jsonResponse({ ok: true, stored: 0, skipped: 0 });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Skip products whose current photo is already copied.
  const { data: existing, error: readError } = await admin
    .from("product_thumbs")
    .select("code, source_url")
    .in("code", [...wanted.keys()]);
  if (readError) return jsonResponse({ error: readError.message }, 500);
  const done = new Set((existing ?? []).filter((r) => wanted.get(r.code) === r.source_url).map((r) => r.code as string));
  const todo = [...wanted].filter(([code]) => !done.has(code));

  let stored = 0;
  for (let i = 0; i < todo.length; i += MAX_CONCURRENT) {
    await Promise.all(
      todo.slice(i, i + MAX_CONCURRENT).map(async ([code, url]) => {
        const photo = await download(url);
        if (!photo) return;
        const ext = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
        // A new photo gets a new object name, so CDN copies of the old one never linger.
        const version = (url.match(/\.(\d+)\.400\./) ?? [])[1] ?? "0";
        const path = `${code}/${version}.${ext}`;
        const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, photo.bytes, {
          contentType: photo.type,
          cacheControl: "31536000",
          upsert: true,
        });
        if (uploadError) return;
        const { error } = await admin
          .from("product_thumbs")
          .upsert({ code, path, source_url: url, created_at: new Date().toISOString() }, { onConflict: "code" });
        if (!error) stored++;
      }),
    );
  }
  return jsonResponse({ ok: true, stored, skipped: done.size });
});
