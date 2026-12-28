/**
 * Shared, server-side cache of Open Food Facts products (public.off_product_cache).
 *
 * A search hit has no ingredients, so each one needs a product read from OFF, and
 * OFF only takes a few at a time per device: a cold search waited ~5s. A product
 * any user has searched before comes back here for a whole batch in one query.
 *
 * Rows hold raw OFF products and are parsed with offProductToInfo, the same code a
 * direct OFF read uses, so a cached product scores exactly like a fresh lookup.
 * Only the off-product-cache Edge Function writes rows (it fetches OFF itself);
 * the app just names barcodes worth caching.
 */
import { OFF_BARCODE_FIELDS } from "@/lib/off-image-utils";
import { isNetworkRequestFailure } from "@/lib/network-errors";
import { offProductToInfo, type ProductInfo } from "@/lib/product-lookup";
import { supabase } from "@/lib/supabase";

const READ_TIMEOUT_MS = 1_500;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
// When the table or function isn't there (not deployed, failing), stop asking for a while.
// A dropped connection doesn't count: this cache matters most right after one.
const OFF_DURATION_MS = 10 * 60_000;
const FILL_CHUNK = 10;
const CODE_RE = /^\d{8,14}$/;

const connectionDropped = (error: unknown) =>
  isNetworkRequestFailure(error) || (error as { name?: string } | null)?.name === "FunctionsFetchError";

let readsOffUntil = 0;
let fillsOffUntil = 0;
const fillRequested = new Set<string>();

/** Cached records for these barcodes, keyed by barcode. Never throws; empty when unavailable. */
export async function readSharedProducts(barcodes: string[]): Promise<Map<string, ProductInfo>> {
  const found = new Map<string, ProductInfo>();
  const codes = [...new Set(barcodes.filter((b) => CODE_RE.test(b)))];
  if (codes.length === 0 || Date.now() < readsOffUntil) return found;
  try {
    const query = supabase
      .from("off_product_cache")
      .select("code, product")
      .in("code", codes)
      .eq("fields", OFF_BARCODE_FIELDS)
      .not("product", "is", null)
      .gte("fetched_at", new Date(Date.now() - MAX_AGE_MS).toISOString());
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS));
    const res = await Promise.race([query, timeout]);
    if (!res) return found;
    if (res.error) {
      if (!connectionDropped(res.error)) readsOffUntil = Date.now() + OFF_DURATION_MS;
      return found;
    }
    for (const row of (res.data ?? []) as { code: string; product: unknown }[]) {
      const info = offProductToInfo(row.product, row.code);
      if (info) found.set(row.code, info);
    }
  } catch (error) {
    if (!connectionDropped(error)) readsOffUntil = Date.now() + OFF_DURATION_MS;
  }
  return found;
}

/**
 * One product, fetched by our server right now and read back. For when the phone
 * can't reach Open Food Facts itself (rate-limited, slow, failing): the server has its own allowance.
 * Null when the server can't get it either. Never throws.
 */
export async function fetchSharedProductNow(barcode: string, timeoutMs = 8_000): Promise<ProductInfo | null> {
  if (!CODE_RE.test(barcode) || Date.now() < fillsOffUntil) return null;
  try {
    const call = supabase.functions.invoke("off-product-cache", { body: { codes: [barcode] }, method: "POST" });
    const res = await Promise.race([call, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
    if (!res) return null;
    if (res.error) {
      if (!connectionDropped(res.error)) fillsOffUntil = Date.now() + OFF_DURATION_MS;
      return null;
    }
    fillRequested.add(barcode);
    return (await readSharedProducts([barcode])).get(barcode) ?? null;
  } catch {
    return null;
  }
}

/**
 * Have the server fetch these products from OFF now, then read them back: one call
 * per 10 instead of a phone read per product (~3 s for 10). Products the server
 * couldn't get are simply missing. Never throws.
 */
export async function fetchSharedProductsNow(barcodes: string[], timeoutMs = 6_000): Promise<Map<string, ProductInfo>> {
  const codes = [...new Set(barcodes.filter((b) => CODE_RE.test(b)))];
  if (codes.length === 0 || Date.now() < fillsOffUntil) return new Map();
  for (const c of codes) fillRequested.add(c);
  const chunks: string[][] = [];
  for (let i = 0; i < codes.length; i += FILL_CHUNK) chunks.push(codes.slice(i, i + FILL_CHUNK));
  const results = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const call = supabase.functions.invoke("off-product-cache", { body: { codes: chunk }, method: "POST" });
        const res = await Promise.race([call, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
        if (!res) return new Map<string, ProductInfo>();
        if (res.error) {
          fillsOffUntil = Date.now() + OFF_DURATION_MS;
          return new Map<string, ProductInfo>();
        }
        return await readSharedProducts(chunk);
      } catch {
        return new Map<string, ProductInfo>();
      }
    }),
  );
  return new Map(results.flatMap((m) => [...m]));
}

/** Ask the server to cache these products for everyone. Fire-and-forget; each barcode once per session. */
export function fillSharedProducts(barcodes: string[]): void {
  if (Date.now() < fillsOffUntil) return;
  const codes = barcodes.filter((b) => CODE_RE.test(b) && !fillRequested.has(b));
  if (codes.length === 0) return;
  for (const c of codes) fillRequested.add(c);
  for (let i = 0; i < codes.length; i += FILL_CHUNK) {
    void supabase.functions
      .invoke("off-product-cache", { body: { codes: codes.slice(i, i + FILL_CHUNK) }, method: "POST" })
      .then(({ error }) => {
        if (error) fillsOffUntil = Date.now() + OFF_DURATION_MS;
      })
      .catch(() => {
        fillsOffUntil = Date.now() + OFF_DURATION_MS;
      });
  }
}
