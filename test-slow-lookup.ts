/**
 * A scan while Open Food Facts is slow or failing must never show a confident score for
 * a product whose ingredients couldn't be loaded, or remember one. Cool Whip once showed
 * 56 "Okay" from a record with only a title; its full label scores 34 "Poor".
 * No network: fetch and the shared cache are fakes, and the clock runs 20x fast.
 * Run: npm run test:slow-lookup
 */
import type { IngredientsUnavailableError, ProductInfo } from "@/lib/product-lookup";
import type { ScanResult } from "@/types/scan";

process.env.EXPO_PUBLIC_OPENFDA_API_KEY = "test-key";
process.env.EXPO_PUBLIC_SUPABASE_URL = "https://fake.supabase.co";
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.EXPO_PUBLIC_USDA_FDC_API_KEY = "test";
for (const ext of [".png", ".jpg", ".jpeg", ".webp"]) require.extensions[ext] = () => undefined;

const SPEED = 20;
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = ((fn: () => void, ms = 0, ...args: unknown[]) =>
  realSetTimeout(fn, ms / SPEED, ...(args as []))) as typeof setTimeout;
const realNow = Date.now;
const startedAt = realNow();
Date.now = () => startedAt + (realNow() - startedAt) * SPEED;
/** App-time milliseconds since `start`. */
const since = (start: number) => Date.now() - start;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type FakeShared = {
  records: Record<string, ProductInfo>;
  serverRecords: Record<string, ProductInfo>;
  delayMs: number;
  reads: string[][];
  fills: string[][];
  serverFetches: string[][];
};
const shared: FakeShared = { records: {}, serverRecords: {}, delayMs: 0, reads: [], fills: [], serverFetches: [] };
(globalThis as unknown as { __fakeSharedCache: FakeShared }).__fakeSharedCache = shared;

// How Open Food Facts answers each product read, and what the other databases hold.
type Off = "ok" | "hang" | "503" | "429" | "html" | "offline" | "missing" | "no-ingredients";
let off: (read: number) => Off = () => "ok";
let offMs = 100;
let offReads = 0;
let usda: "missing" | "nutrition" | "full" | "503" | "offline" = "missing";
let upc: "title" | "missing" | "offline" = "title";

const LABEL =
  "WATER, CORN SYRUP, HIGH FRUCTOSE CORN SYRUP, HYDROGENATED VEGETABLE OIL (COCONUT, PALM KERNEL OILS), SKIM MILK (CONTAINS LESS THAN 2% OF LIGHT CREAM, SODIUM CASEINATE), NATURAL AND ARTIFICIAL FLAVORS, XANTHAN GUM, GUAR GUMS, MODIFIED FOOD STARCH, POLYSORBATE 60, SORBITAN MONOSTEARATE, SODIUM POLYPHOSPHATE, BETA CAROTENE (COLOR).";
const offProduct = (code: string, kind: Off) => ({
  code,
  product_name: "Original Cool Whip",
  brands: "Cool Whip",
  lang: "en",
  categories: "Whipped creams",
  serving_size: "9 g",
  ...(kind === "ok" ? { ingredients_text: LABEL } : {}),
  nutriments:
    {
          "energy-kcal_100g": 277.8,
          proteins_100g: 0,
          carbohydrates_100g: 33.3,
          fat_100g: 16.7,
          sugars_100g: 22.2,
          sodium_100g: 0,
          "saturated-fat_100g": 11.1,
        },
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const m = url.match(/world\.openfoodfacts\.org\/api\/v2\/product\/(\d+)\.json/);
  if (m && m[1] !== "0" && url.includes("nutriments")) {
    const kind = off(++offReads);
    if (kind === "hang") {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" })));
      });
    }
    if (kind === "offline") throw new TypeError("Network request failed");
    await wait(offMs);
    if (kind === "503") return new Response("Service Unavailable", { status: 503 });
    if (kind === "429") return new Response("Too many requests", { status: 429 });
    if (kind === "html") return new Response("<html>busy</html>", { status: 200 });
    if (kind === "missing") return json({ status: 0, status_verbose: "product not found" }, 404);
    return json({ status: 1, code: m[1], product: offProduct(m[1], kind) });
  }
  if (url.includes("api.nal.usda.gov")) {
    if (usda === "offline") throw new TypeError("Network request failed");
    if (usda === "503") return new Response("", { status: 503 });
    if (usda === "missing") return json({ foods: [] });
    const gtinUpc = new URL(url).searchParams.get("query");
    const foodNutrients = [[1008, 278], [1003, 0], [1005, 33.3], [1004, 16.7], [2000, 22.2], [1093, 0]].map(
      ([nutrientId, value]) => ({ nutrientId, value }),
    );
    return json({
      foods: [{ gtinUpc, description: "COOL WHIP", brandOwner: "Kraft", foodNutrients, ...(usda === "full" ? { ingredients: LABEL } : {}) }],
    });
  }
  if (url.includes("api.upcitemdb.com")) {
    if (upc === "offline") throw new TypeError("Network request failed");
    return json({
      items: upc === "title" ? [{ title: "Cool Whip Original Frozen Whipped Topping - 8oz", brand: "Cool Whip", images: [] }] : [],
    });
  }
  return new Response("{}", { status: 404 });
}) as typeof fetch;

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const COOL_WHIP = "0043000009536";
const FULL_SCORE = 34;

async function main() {
  const { analyzeScan } = await import("@/lib/analyze-scan");
  const canonical = await import("@/lib/canonical-product");
  const { openProductPage, peekPreparedProduct } = await import("@/lib/preload/prepared-products");
  const storage = require("@react-native-async-storage/async-storage").default as { getItem(key: string): Promise<string | null> };

  /** Fixture barcodes so each case starts without the lookup's own 30-minute cache. */
  let next = 0;
  const newCode = () => `0099999970${String(++next).padStart(3, "0")}`;

  const coolWhip = (code: string): ProductInfo => ({
    name: "Original Cool Whip", brand: "Cool Whip", barcode: code, ingredients: LABEL, categories: "Whipped creams", serving_size_display: "9 g",
    nutrition: { calories: 277.8, protein_g: 0, carbs_g: 33.3, fat_g: 16.7, sugar_g: 22.2, sodium_mg: 0, saturated_fat_g: 11.1 }, source: "openfoodfacts",
  });

  type Outcome = { shown: number[]; final: ScanResult | null; error: Error | null; ms: number };
  async function scan(barcode: string): Promise<Outcome> {
    const start = Date.now();
    const shown: number[] = [];
    try {
      const final = await analyzeScan({ scan_type: "barcode", barcode }, null, (quick) => {
        if (quick.gut_score != null) shown.push(quick.gut_score);
      });
      return { shown: [...shown, final.gut_score ?? -1], final, error: null, ms: since(start) };
    } catch (error) {
      return { shown, final: null, error: error as Error, ms: since(start) };
    }
  }
  async function reset() {
    await wait(20_000); // Requests the last case gave up on are done by now.
    canonical.__resetCanonicalProductsForTests();
    Object.assign(shared, { records: {}, serverRecords: {}, delayMs: 0, reads: [], fills: [], serverFetches: [] });
    off = () => "ok";
    offMs = 100;
    offReads = 0;
    usda = "missing";
    upc = "title";
  }
  const seen = (o: Outcome) => (o.error ? o.error.name : `score ${o.final?.gut_score}`) + `, ${Math.round(o.ms)} ms`;

  await scan(newCode()); // Loads the modules, so the timings below are the work itself.

  // 1. The request fails, every way it can: no score, nothing remembered, and a retry works.
  for (const kind of ["hang", "503", "html", "offline"] as const) {
    await reset();
    off = () => kind;
    const code = kind === "hang" ? COOL_WHIP : newCode();
    const o = await scan(code);
    const error = o.error as IngredientsUnavailableError | null;
    check(`Open Food Facts ${kind}, title-only fallback: no score (${seen(o)})`, o.shown.length === 0 && error?.name === "IngredientsUnavailableError");
    check("  …the message can name the product, and doesn't blame the connection", /cool whip/i.test(error?.product?.name ?? "") && error?.offline === false);
    check("  …nothing is remembered", canonical.getCachedCanonicalProduct(code) === null);
    check(`  …the answer comes in about 15 s at most (${Math.round(o.ms)} ms)`, o.ms < 18_000);
    off = () => "ok";
    const again = await scan(code);
    check(`  …trying again gives the full label's score (${seen(again)})`, again.final?.gut_score === FULL_SCORE);
  }

  // 2. Slow once, then fine: the scan waits for the full record instead of giving up.
  await reset();
  {
    off = (read) => (read <= 2 ? "hang" : "ok");
    const o = await scan(newCode());
    check(`slow, then answers: only the full score is ever shown (${seen(o)})`, o.shown.length > 0 && o.shown.every((s) => s === FULL_SCORE));
  }

  // 3. The phone can't get through but our server can.
  await reset();
  {
    off = () => "hang";
    const code = newCode();
    shared.serverRecords[code] = coolWhip(code);
    const o = await scan(code);
    check(`phone can't reach it, server can: full score (${seen(o)})`, o.final?.gut_score === FULL_SCORE && o.ms < 9_000);
  }

  // 4. A fallback with nutrition but no ingredients is no better than a title.
  for (const kind of ["hang", "503"] as const) {
    await reset();
    off = () => kind;
    usda = "nutrition";
    const code = newCode();
    const o = await scan(code);
    check(`Open Food Facts ${kind}, nutrition-only fallback: no score (${seen(o)})`, o.shown.length === 0 && o.error?.name === "IngredientsUnavailableError");
    check("  …nothing is remembered", canonical.getCachedCanonicalProduct(code) === null);
  }

  // 5. A fallback that has the ingredients scores a little differently from the main record:
  // ask for the main one again first, and use the fallback only when that fails too.
  await reset();
  {
    off = (read) => (read <= 2 ? "hang" : "ok");
    usda = "full";
    const code = newCode();
    const o = await scan(code);
    check(`fallback has ingredients, main record comes on asking again: its score only (${seen(o)})`, o.shown.length > 0 && o.shown.every((s) => s === FULL_SCORE));
    check("  …and it's kept for good", canonical.getCachedCanonicalProduct(code)?.provisional === undefined && canonical.getCachedCanonicalProduct(code)?.source === "openfoodfacts");
  }
  await reset();
  {
    off = () => "503";
    usda = "full";
    const code = newCode();
    shared.serverRecords[code] = coolWhip(code);
    const o = await scan(code);
    check(`  …same when only our server can get it (${seen(o)})`, o.shown.length > 0 && o.shown.every((s) => s === FULL_SCORE));
  }
  await reset();
  {
    off = (read) => (read <= 1 ? "503" : "no-ingredients");
    usda = "full";
    const o = await scan(newCode());
    check(`  …a main record without a list doesn't lose the fallback's (${seen(o)})`, (o.final?.ingredients?.length ?? 0) > 5);
  }
  for (const kind of ["hang", "503"] as const) {
    await reset();
    off = () => kind;
    usda = "full";
    const code = newCode();
    const o = await scan(code);
    check(`Open Food Facts ${kind} throughout: the fallback's ingredients are scored (${seen(o)})`, (o.final?.ingredients?.length ?? 0) > 5 && o.ms < 18_000);
    check("  …for this session only", canonical.getCachedCanonicalProduct(code)?.provisional === true);
  }

  // 6. Products that really have no ingredient list, or aren't in Open Food Facts: as before.
  await reset();
  {
    off = () => "no-ingredients";
    const code = newCode();
    const o = await scan(code);
    check(`no list on record: still scored from nutrition, not with high confidence (${seen(o)}, ${o.final?.confidence})`, o.final != null && o.final.confidence !== "high");
    check("  …without bothering the server", shared.serverFetches.length === 0);
    check("  …and remembered", canonical.getCachedCanonicalProduct(code)?.provisional === undefined && canonical.getCachedCanonicalProduct(code) !== null);
  }
  await reset();
  {
    off = () => "no-ingredients";
    usda = "503";
    const code = newCode();
    const o = await scan(code);
    check(`no list on record while USDA is down: shown, but only for this session (${seen(o)})`, o.final != null && canonical.getCachedCanonicalProduct(code)?.provisional === true);
  }
  await reset();
  {
    off = () => "missing";
    const o = await scan(newCode());
    check(`not in Open Food Facts, title elsewhere: low confidence, as before (${seen(o)}, ${o.final?.confidence})`, o.final?.confidence === "low" && shared.serverFetches.length === 0);
    upc = "missing";
    const none = await scan(newCode());
    check(`in no database at all: still "not found" (${seen(none)})`, none.error?.name === "ProductNotFoundError");
  }
  await reset();
  {
    off = (read) => (read <= 2 ? "503" : "missing");
    upc = "missing";
    const o = await scan(newCode());
    check(`fails, then says it has no such product: "not found" (${seen(o)})`, o.error?.name === "ProductNotFoundError");
  }

  // 7. Nothing reachable: that's the connection, and it says so.
  await reset();
  {
    off = () => "offline";
    upc = "offline";
    usda = "offline";
    const o = await scan(newCode());
    const { isNetworkRequestFailure } = await import("@/lib/network-errors");
    check(`phone offline: a connection problem, not "not found" (${seen(o)})`, isNetworkRequestFailure(o.error) && (o.error as IngredientsUnavailableError).offline);
  }

  // 8. A product pinned by a catalog name goes through its own lookup: same rule.
  await reset();
  {
    off = () => "hang";
    const identity = { barcode: newCode(), name: "Cool Whip Original", brand: "Cool Whip" };
    const error = await canonical.resolveCanonicalProduct(identity.barcode, identity).then(() => null, (e: Error) => e);
    check(`catalog product, request hangs: no record to score (${error?.name})`, error?.name === "IngredientsUnavailableError");
    off = () => "ok";
    const found = await canonical.resolveCanonicalProduct(identity.barcode, identity);
    check("  …trying again gives the full record under its catalog name", found?.name === "Cool Whip Original" && Boolean(found.ingredients));
  }

  // 9. The product page: a failed build isn't kept, and a card can't plant a record without ingredients.
  await reset();
  {
    off = () => "503";
    const code = newCode();
    const failed = await openProductPage({ scan_type: "barcode", barcode: code }, null, () => undefined).then(() => false, () => true);
    check("product page: fails instead of showing a score, and nothing is kept", failed && peekPreparedProduct(code) === null);
    const card: ProductInfo = { name: "Cool Whip", brand: "Cool Whip", barcode: code, nutrition: { calories: 278, protein_g: 0, carbs_g: 33, fat_g: 17 }, source: "openfoodfacts" };
    check("a card's record without ingredients never becomes the product's record", canonical.adoptCanonicalProduct(card, { minimum: "data" }) === null);
    off = () => "ok";
    const page = await openProductPage({ scan_type: "barcode", barcode: code }, null, () => undefined);
    check(`  …Try Again on the page gives the full score (${page.gut_score})`, page.gut_score === FULL_SCORE);
  }

  // 10. What is saved on the phone: only the full records.
  await reset();
  {
    const good = newCode();
    const bad = newCode();
    await scan(good);
    off = () => "hang";
    usda = "nutrition";
    await scan(bad);
    await wait(4_000);
    const saved = (await storage.getItem("gutsy:canonical-products:v2")) ?? "";
    check("the full record is saved, the failed one isn't", saved.includes(good.replace(/^0+/, "")) && !saved.includes(bad.replace(/^0+/, "")));
  }

  // 11. Normal products pay nothing for any of this.
  await reset();
  {
    offMs = 300;
    const start = Date.now();
    await canonical.resolveCanonicalProduct(newCode());
    check(`normal product: one read, no server call (${Math.round(since(start))} ms)`, offReads === 1 && shared.serverFetches.length === 0 && since(start) < 1_500);
    offReads = 0;
    off = () => "no-ingredients";
    await canonical.resolveCanonicalProduct(newCode());
    check("same for one that really has no ingredient list", offReads === 1 && shared.serverFetches.length === 0);
  }

  // 12. Rate-limited. The server's record, or no score.
  await reset();
  {
    off = () => "429";
    const o = await scan(newCode());
    check(`rate-limited, title-only fallback: no score (${seen(o)})`, o.shown.length === 0 && o.error?.name === "IngredientsUnavailableError");
    upc = "missing";
    const none = await scan(newCode());
    check(`rate-limited, nothing found: doesn't claim it isn't in the database (${seen(none)})`, none.error?.name === "IngredientsUnavailableError");
  }

  console.log(failures === 0 ? "\nAll slow lookup checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
