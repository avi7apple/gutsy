/**
 * Bakes full product records for every curated alternative seed into the app,
 * so Better Alternatives don't depend on Open Food Facts search being up and
 * every card scores the exact record the scan page uses.
 *
 * Uses the app's own resolution (lookupProductForCuratedIdentity) — the same
 * call analyzeScan makes when a card is tapped.
 *
 * Run: npx tsx scripts/bake-alternative-seeds.ts [--only=barcode,barcode…]
 * Output: lib/alternative-seeds/baked-products.json + a report on stdout.
 * Resumable: re-running only fetches barcodes not already baked.
 */
import fs from "node:fs";
import path from "node:path";
import { ALL_CATALOG_SEEDS } from "@/lib/alternative-seeds/seed-catalog";
import { getAllDiscoverCategoryProducts } from "@/lib/discover-category-seeds";
import { lookupProductForCuratedIdentity } from "@/lib/curated-product-resolve";
import { getActiveMarket, isInMarket } from "@/lib/market";
import { isOpenFoodFactsRateLimited, lookupOffProductByBarcode, type ProductInfo } from "@/lib/product-lookup";
import { isPlaceholderSeedBarcode } from "@/lib/alternative-seeds/seed-validity";

const OUT = path.join(process.cwd(), "lib/alternative-seeds/baked-products.json");
/** Barcodes whose OFF record was audited as the wrong product/variant or unreadable. Never bake. */
const DENY: Record<string, string> = JSON.parse(fs.readFileSync(path.join(process.cwd(), "scripts/bake-denylist.json"), "utf8"));
const GAP_MS = 1200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Resolve to null if the call hangs — one stuck request must not stall the whole bake. */
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

const log = console.log;
console.log = () => {};
console.warn = () => {};

function tokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((t) => t.length > 2);
}
/** Does the fetched product look like the seed we asked for? */
function looksLikeSeed(seed: { name: string; brand: string }, p: ProductInfo, raw: ProductInfo | null): boolean {
  // applyCuratedDisplay overwrites name/brand with the seed's, so judge on the raw OFF fields when we have them.
  const hay = new Set(tokens(`${raw?.name ?? p.name} ${raw?.brand ?? p.brand}`));
  const brandHit = tokens(seed.brand).some((t) => hay.has(t));
  const nameHit = tokens(seed.name).some((t) => hay.has(t));
  return brandHit || nameHit;
}

(async () => {
  const baked: Record<string, ProductInfo> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};

  const seen = new Set<string>();
  const seeds: { barcode: string; name: string; brand: string }[] = [];
  for (const s of [...ALL_CATALOG_SEEDS, ...getAllDiscoverCategoryProducts()]) {
    const b = (s.barcode ?? "").trim();
    if (!b || seen.has(b)) continue;
    seen.add(b);
    seeds.push({ barcode: b, name: s.name, brand: s.brand ?? "" });
  }
  const placeholders = seeds.filter((s) => isPlaceholderSeedBarcode(s.barcode));
  const real = seeds.filter((s) => !isPlaceholderSeedBarcode(s.barcode));
  // --only=… bakes just those barcodes (e.g. after swapping seeds), sparing OFF the known failures.
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice("--only=".length).split(",");
  const todo = real.filter((s) => !baked[s.barcode] && !DENY[s.barcode] && (!only || only.includes(s.barcode)));
  log(`unique seeds ${seeds.length} | placeholder ${placeholders.length} | real ${real.length} | already baked ${real.length - todo.length} | to fetch ${todo.length}`);

  const mismatched: string[] = [];
  const failed: string[] = [];
  const wrongMarket: string[] = [];
  const market = getActiveMarket();
  let i = 0;
  for (const seed of todo) {
    i++;
    while (isOpenFoodFactsRateLimited()) await sleep(2000);
    let product: ProductInfo | null = null;
    let raw: ProductInfo | null = null;
    try {
      // A null can mean "rate-limited right now" rather than "not in OFF":
      // wait out the cooldown and retry before declaring it missing.
      for (let attempt = 0; attempt < 4; attempt++) {
        while (isOpenFoodFactsRateLimited()) await sleep(2000);
        raw = await withTimeout(lookupOffProductByBarcode(seed.barcode, 8_000), 12_000);
        if (raw || !isOpenFoodFactsRateLimited()) break;
      }
      // Barcode not in OFF: the resolver would only fall back to name search,
      // which can't be trusted for a build-time snapshot. Report and move on.
      if (raw) {
        while (isOpenFoodFactsRateLimited()) await sleep(2000);
        product = await withTimeout(lookupProductForCuratedIdentity(seed), 25_000);
      }
    } catch {
      product = null;
    }
    const n = product?.nutrition ?? {};
    const complete =
      !!product?.ingredients?.trim() &&
      [n.calories, n.protein_g, n.carbs_g, n.fat_g].filter((v) => typeof v === "number").length >= 3;

    if (!product || !complete) {
      failed.push(`${seed.barcode} ${seed.brand} | ${seed.name}`);
    } else {
      // Judge identity on the raw barcode hit (curated display overwrites name/brand).
      // No raw hit means the record came from a name search the resolver already matched.
      const ok = raw ? looksLikeSeed(seed, product, raw) : true;
      if (!ok) mismatched.push(`${seed.barcode} expected "${seed.brand} ${seed.name}" got "${product.brand} ${product.name}"`);
      // Only the edition sold in our market: a UK Coke record would score UK Coke.
      else if (!isInMarket({ ...product, countries: raw?.countries ?? product.countries }, market)) {
        wrongMarket.push(`${seed.barcode} ${seed.brand} | ${seed.name} (sold in: ${raw?.countries?.join(", ") || "unknown"})`);
      } else {
        // Keep where it's sold, so the app can tell which market each record belongs to.
        baked[seed.barcode] = { ...product, countries: raw?.countries ?? product.countries };
        fs.writeFileSync(OUT, JSON.stringify(baked, null, 1) + "\n");
      }
    }
    log(`  ${i}/${todo.length} ${!raw ? "not-in-OFF" : product ? (complete ? "ok" : "incomplete") : "none"}  ${seed.brand} | ${seed.name}`);
    await sleep(GAP_MS);
  }

  log(`\nbaked total: ${Object.keys(baked).length}`);
  log(`incomplete/not found (${failed.length}):\n  ${failed.join("\n  ")}`);
  log(`mismatched, not baked (${mismatched.length}):\n  ${mismatched.join("\n  ")}`);
  log(`not sold in ${market.id}, not baked (${wrongMarket.length}):\n  ${wrongMarket.join("\n  ")}`);
  process.exit(0);
})();
