/**
 * Product loading speed: lookups for one barcode are shared, the shared cache gets a
 * head start without holding up the phone's own lookup, opened products skip the
 * queue, and top search results are read ahead in one query. Which record wins (and
 * so the score) must not change. No network: fetch and the shared cache are fakes.
 * Run: npm run test:product-speed
 */
import type { ProductInfo } from "@/lib/product-lookup";

type FakeShared = { records: Record<string, ProductInfo>; delayMs: number; reads: string[][]; fills: string[][] };
const shared: FakeShared = { records: {}, delayMs: 0, reads: [], fills: [] };
(globalThis as unknown as { __fakeSharedCache: FakeShared }).__fakeSharedCache = shared;

// Fake Open Food Facts: every product read is counted and answers after offDelayMs.
let offDelayMs = 100;
const offReads: string[] = [];
// Barcodes whose Open Food Facts record has no sodium, and how long USDA takes (null: not asked).
const incomplete = new Set<string>();
let usdaDelayMs: number | null = null;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  const m = url.match(/world\.openfoodfacts\.org\/api\/v2\/product\/(\d+)\.json/);
  if (m && m[1] !== "0") {
    offReads.push(m[1]);
    await new Promise((r) => setTimeout(r, offDelayMs));
    const body = {
      status: 1,
      code: m[1],
      product: {
        code: m[1],
        product_name: `Off Product ${m[1].slice(-3)}`,
        brands: "Off Brand",
        lang: "en",
        countries_tags: ["en:united-states"],
        ingredients_text: "oats, sugar, salt",
        nutriments: {
          "energy-kcal_100g": 380,
          proteins_100g: 10,
          carbohydrates_100g: 70,
          fat_100g: 6,
          sugars_100g: 12,
          ...(incomplete.has(m[1]) ? {} : { salt_100g: 0.8, sodium_100g: 0.32 }),
          fiber_100g: 8,
          "saturated-fat_100g": 1,
        },
      },
    };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.includes("api.nal.usda.gov") && usdaDelayMs !== null) {
    await new Promise((r) => setTimeout(r, usdaDelayMs as number));
    const gtinUpc = new URL(url).searchParams.get("query");
    const foodNutrients = [{ nutrientId: 1008, value: 380 }, { nutrientId: 1093, value: 320 }];
    const food = { gtinUpc, description: "USDA PRODUCT", ingredients: "OATS, CANE SUGAR, SALT, RED 40", foodNutrients };
    return new Response(JSON.stringify({ foods: [food] }), { status: 200 });
  }
  return new Response("{}", { status: 404 });
}) as typeof fetch;

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const sharedRecord = (barcode: string): ProductInfo => ({
  name: "Shared Cache Granola",
  brand: "Cache Co",
  barcode,
  ingredients: "oats, honey",
  nutrition: { calories: 420, protein_g: 9, carbs_g: 64, fat_g: 14, sugar_g: 20, sodium_mg: 120, fiber_g: 6 },
  source: "openfoodfacts",
});

// Fixture barcodes: 13 digits, not in the baked catalog.
const code = (n: number) => `0099999990${String(n).padStart(3, "0")}`;

async function main() {
  const canonical = await import("@/lib/canonical-product");
  const lookup = await import("@/lib/product-lookup");
  const reset = () => {
    canonical.__resetCanonicalProductsForTests();
    shared.records = {};
    shared.delayMs = 0;
    shared.reads.length = 0;
    shared.fills.length = 0;
    offReads.length = 0;
    offDelayMs = 100;
  };

  // 1. Two overlapping lookups for one barcode send one request.
  reset();
  {
    const [a, b] = await Promise.all([lookup.lookupProduct(code(1)), lookup.lookupProduct(code(1))]);
    check("overlapping lookups share one Open Food Facts read", offReads.length === 1);
    check("both callers get the record", a?.name === b?.name && Boolean(a?.name));
    check("each caller gets its own copy", a !== b);
  }

  // 2. Prefetch and page: both call resolveCanonicalProduct; the second joins the first.
  reset();
  {
    const first = canonical.resolveCanonicalProduct(code(2), null, { priority: true });
    const second = canonical.resolveCanonicalProduct(code(2), null, { priority: true });
    const [a, b] = await Promise.all([first, second]);
    check("prefetch + page resolve: one shared-cache read", shared.reads.length === 1);
    check("prefetch + page resolve: one Open Food Facts read", offReads.length === 1);
    check("prefetch + page resolve: same record", a === b && a != null);
  }

  // 3. Shared cache answers quickly: its record, no Open Food Facts read at all.
  reset();
  {
    shared.delayMs = 50;
    shared.records[code(3)] = sharedRecord(code(3));
    const p = await canonical.resolveCanonicalProduct(code(3));
    check("fast shared-cache hit wins", p?.name === "Shared Cache Granola");
    check("fast shared-cache hit costs no Open Food Facts read", offReads.length === 0);
  }

  // 4. Shared cache slow but has it: the phone's lookup starts, but the shared record still wins.
  reset();
  {
    shared.delayMs = 700;
    offDelayMs = 50;
    shared.records[code(4)] = sharedRecord(code(4));
    const p = await canonical.resolveCanonicalProduct(code(4));
    check("slow shared-cache hit still wins over a faster phone lookup (record choice unchanged)", p?.name === "Shared Cache Granola");
    check("phone lookup was started alongside the slow shared cache", offReads.length === 1);
  }

  // 5. Shared cache slow and doesn't have it: no longer waits for it before asking OFF.
  reset();
  {
    shared.delayMs = 700;
    offDelayMs = 400;
    const t0 = Date.now();
    const p = await canonical.resolveCanonicalProduct(code(5));
    const ms = Date.now() - t0;
    check(`slow shared-cache miss: phone lookup ran alongside (${ms}ms, was ~1100ms)`, ms < 950 && p?.source === "openfoodfacts");
  }

  // 6. Shared cache misses quickly: Open Food Facts record.
  reset();
  {
    shared.delayMs = 20;
    const p = await canonical.resolveCanonicalProduct(code(6));
    check("fast shared-cache miss falls back to the lookup", p?.name?.startsWith("Off Product") === true);
  }

  // 7. An opened product skips ahead of queued card lookups.
  reset();
  {
    shared.delayMs = 0;
    offDelayMs = 150;
    const cards = [10, 11, 12, 13, 14, 15, 16, 17].map((n) => canonical.resolveCanonicalProduct(code(n)));
    await new Promise((r) => setTimeout(r, 20));
    const opened = canonical.resolveCanonicalProduct(code(30), null, { priority: true });
    await Promise.all([...cards, opened]);
    const openedAt = offReads.indexOf(code(30));
    const lastCardAt = Math.max(offReads.indexOf(code(16)), offReads.indexOf(code(17)));
    check(`opened product read before queued cards (position ${openedAt} vs ${lastCardAt})`, openedAt >= 0 && openedAt < lastCardAt);
  }

  // 8. A queued card lookup that then gets opened is promoted.
  reset();
  {
    offDelayMs = 150;
    const cards = [40, 41, 42, 43, 44, 45, 46, 47, 48].map((n) => canonical.resolveCanonicalProduct(code(n)));
    await new Promise((r) => setTimeout(r, 20));
    void canonical.resolveCanonicalProduct(code(48), null, { priority: true });
    await Promise.all(cards);
    check(
      `queued product that gets opened jumps the queue (position ${offReads.indexOf(code(48))})`,
      offReads.indexOf(code(48)) < offReads.indexOf(code(47)),
    );
  }

  // 9. Top search results: one batch read, hits cached, misses handed to the server.
  reset();
  {
    shared.records[code(50)] = sharedRecord(code(50));
    shared.records[code(51)] = sharedRecord(code(51));
    await canonical.primeCanonicalFromSharedCache([code(50), code(51), code(52)]);
    check("top results read in one shared-cache query", shared.reads.length === 1 && shared.reads[0].length === 3);
    check("hits are ready in memory", canonical.getCachedCanonicalProduct(code(50))?.name === "Shared Cache Granola");
    check("misses go to the server to cache, not to Open Food Facts", shared.fills.length === 1 && shared.fills[0][0] === code(52) && offReads.length === 0);
    await canonical.primeCanonicalFromSharedCache([code(50), code(51)]);
    check("already-cached results aren't read again", shared.reads.length === 1);
    const opened = await canonical.resolveCanonicalProduct(code(50));
    check("tapping a primed result needs no network", opened?.name === "Shared Cache Granola" && shared.reads.length === 1 && offReads.length === 0);
  }

  // 10. Same record → same score, whichever way it arrived.
  reset();
  {
    shared.records[code(60)] = sharedRecord(code(60));
    await canonical.primeCanonicalFromSharedCache([code(60)]);
    const viaPrime = canonical.scoreCanonicalProduct(canonical.getCachedCanonicalProduct(code(60))!, null).gut_score;
    reset();
    shared.records[code(60)] = sharedRecord(code(60));
    const viaResolve = canonical.scoreCanonicalProduct((await canonical.resolveCanonicalProduct(code(60)))!, null).gut_score;
    check(`score is the same read ahead or on open (${viaPrime} / ${viaResolve})`, viaPrime === viaResolve);
  }

  // 11. The second database (USDA) is waited for only when it's needed.
  reset();
  {
    process.env.EXPO_PUBLIC_USDA_FDC_API_KEY = "test";
    usdaDelayMs = 600;
    const t0 = Date.now();
    const slow = await lookup.lookupProduct(code(70));
    const ms = Date.now() - t0;
    check(`a complete Open Food Facts record doesn't wait for USDA (${ms}ms, USDA took 600)`, ms < 400);
    usdaDelayMs = 0;
    const fast = await lookup.lookupProduct(code(71));
    check("a fast USDA answer changes nothing either: same record on every phone", slow?.ingredients === fast?.ingredients && !/red 40/i.test(fast?.ingredients ?? ""));
    usdaDelayMs = 300;
    incomplete.add(code(72));
    const filled = await lookup.lookupProduct(code(72));
    check("missing nutrition is still filled in from USDA", filled?.nutrition.sodium_mg === 320 && filled.source === "openfoodfacts");
    usdaDelayMs = null;
    delete process.env.EXPO_PUBLIC_USDA_FDC_API_KEY;
  }

  console.log(failures === 0 ? "\nAll product speed checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
