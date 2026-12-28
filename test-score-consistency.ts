/**
 * Guards the "one product, one Gutsy score" rule: every surface scores the same
 * canonical record for a barcode. No network.
 * Run: npx tsx test-score-consistency.ts
 */
import {
  __resetCanonicalProductsForTests,
  adoptCanonicalProduct,
  getCachedCanonicalProduct,
  hasCompleteNutrition,
  hydrateCanonicalProducts,
  isDataBackedProduct,
  scoreCanonicalProduct,
} from "@/lib/canonical-product";
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import type { ProductInfo } from "@/lib/product-lookup";
import bakedJson from "@/lib/alternative-seeds/baked-products.json";
import denylistJson from "./scripts/bake-denylist.json";
import { getBakedSeedProduct } from "@/lib/alternative-seeds/baked";
import { isPlaceholderSeed, isPlaceholderSeedBarcode, isPlaceholderSeedName } from "@/lib/alternative-seeds/seed-validity";
import { getCuratedAlternativesForArchetype } from "@/lib/discover-category-seeds";
import { GENERIC_LEAF_KEYS } from "@/lib/alternative-leaf-profiles";
import { computeScoresWithBreakdown } from "@/lib/scoring-engine";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const full: ProductInfo = {
  name: "Organic Whole Milk",
  brand: "Horizon Organic",
  barcode: "0099999999990", // fixture: guaranteed not baked
  ingredients: "Grade A organic whole milk, vitamin D3",
  nutrition: { calories: 70.8, protein_g: 3.3, carbs_g: 5.4, fat_g: 3.75, sugar_g: 5, sodium_mg: 58 },
  source: "openfoodfacts",
};
// The kind of record that caused the mismatch: a seed / search hit with no data.
const sparse: ProductInfo = { name: "Organic Whole Milk", brand: "Horizon Organic", barcode: "0099999999990", nutrition: {}, source: "openfoodfacts" };
const searchHit: ProductInfo = { ...sparse, ingredients: "organic milk" };

check("full record is data-backed", isDataBackedProduct(full));
check("empty record is not data-backed", !isDataBackedProduct(sparse));
check("null is not data-backed", !isDataBackedProduct(null));
check("full record has complete nutrition", hasCompleteNutrition(full));
check("ingredients-only search hit lacks complete nutrition", !hasCompleteNutrition(searchHit));

// The bug in numbers: sparse data scores differently from the full record.
const sparseScore = Math.round(scoreCanonicalProduct(sparse, null).gut_score);
const fullScore = Math.round(scoreCanonicalProduct(full, null).gut_score);
check(`sparse vs full data really differ (${sparseScore} vs ${fullScore}) — why one record must win`, sparseScore !== fullScore);

check(
  "scoreCanonicalProduct equals the scan page's call (normalize + computeScoresWithBreakdown)",
  scoreCanonicalProduct(full, null).gut_score === computeScoresWithBreakdown(normalizeProductForScoring(full), null).gut_score,
);
check("scoring is deterministic", scoreCanonicalProduct(full, null).gut_score === scoreCanonicalProduct(full, null).gut_score);

__resetCanonicalProductsForTests();
check("sparse record is never adopted as canonical", adoptCanonicalProduct(sparse) === null && getCachedCanonicalProduct(sparse.barcode) === null);
check(
  "record without ingredients is not adopted (page would lose its ingredient list)",
  adoptCanonicalProduct({ ...full, ingredients: undefined }) === null,
);
check("complete record is adopted", adoptCanonicalProduct(full) === full);

const otherSource: ProductInfo = { ...full, nutrition: { ...full.nutrition, sugar_g: 12 }, name: "Whole Milk (search)" };
check("first record wins: a later different record does not replace it", adoptCanonicalProduct(otherSource) === full);
check("barcode variants share one record (leading zero)", getCachedCanonicalProduct("099999999990") === full);
check(
  "card and page read the same record → same score",
  Math.round(scoreCanonicalProduct(getCachedCanonicalProduct(full.barcode)!, null).gut_score) === fullScore,
);

// Fallback rule: commit the record a card is shown from when nothing better exists.
__resetCanonicalProductsForTests();
const nutritionOnly: ProductInfo = { ...full, barcode: "111", ingredients: undefined };
check("nutrition-only record not adopted as 'complete'", adoptCanonicalProduct(nutritionOnly) === null);
check("…nor with minimum 'data': its page would be stuck with a score that ignores the ingredients", adoptCanonicalProduct(nutritionOnly, { minimum: "data" }) === null);
const listOnly: ProductInfo = { ...full, barcode: "111", nutrition: {} };
const committed = adoptCanonicalProduct(listOnly, { minimum: "data" });
check("a record with ingredients but no nutrition is committed with 'data' (so the page shows the card's score), for this session only", committed?.ingredients === full.ingredients && committed?.provisional === true);
check("empty record is never committed, even with minimum 'data'", adoptCanonicalProduct({ ...sparse, barcode: "222" }, { minimum: "data" }) === null);
const later: ProductInfo = { ...full, barcode: "111" };
check("a fuller record arriving later does not replace the committed one", adoptCanonicalProduct(later) === committed);

// Baked seed records (option 1)
__resetCanonicalProductsForTests();
const bakedEntries = Object.entries(bakedJson as unknown as Record<string, ProductInfo>);
check("baked file has records", bakedEntries.length > 0);
const [bakedBarcode, bakedRecord] = bakedEntries[0];
check("baked record is served as canonical with no network", getCachedCanonicalProduct(bakedBarcode)?.name === bakedRecord.name);
check("every baked record is complete (nutrition + ingredients)", bakedEntries.every(([, p]) => isDataBackedProduct(p) && hasCompleteNutrition(p) && !!p.ingredients?.trim()));
const deny = denylistJson as Record<string, string>;
check("no denylisted (audited-wrong) record is baked", bakedEntries.every(([b]) => !deny[b]));
check("no baked record is a placeholder seed", bakedEntries.every(([b, p]) => !isPlaceholderSeed({ barcode: b, name: p.name })));
const laterCandidate: ProductInfo = { ...bakedRecord, barcode: bakedBarcode, name: "Later candidate copy" };
check("a later candidate record cannot replace the baked one", adoptCanonicalProduct(laterCandidate)?.name === bakedRecord.name);
const digits = bakedBarcode.replace(/\D/g, "");
const upcVariant = digits.length === 13 && digits.startsWith("0") ? digits.slice(1) : `0${digits}`;
check("baked lookup matches the UPC-A / EAN-13 variant", getBakedSeedProduct(upcVariant) !== null);
check("placeholder barcodes detected", isPlaceholderSeedBarcode("2000000000530") && isPlaceholderSeedBarcode("850013234900") && isPlaceholderSeedBarcode("1000000000110") && !isPlaceholderSeedBarcode("0742365006791"));
check("placeholder names detected", isPlaceholderSeedName("driedFruit Conventional Product") && isPlaceholderSeedName("Organic bbqSauce") && !isPlaceholderSeedName("Organic Whole Milk") && !isPlaceholderSeedName("Kettle Brand Krinkle Cut Pink Salt Potato Chips") && !isPlaceholderSeedName("RXBAR Chocolate Sea Salt"));
const allSeeds = GENERIC_LEAF_KEYS.flatMap((leaf) =>
  (["conventional", "better_for_you"] as const).flatMap((tier) => getCuratedAlternativesForArchetype(leaf, `${leaf}_${tier}` as never)),
);
check("curated seed lists never contain placeholder seeds", allSeeds.length > 0 && allSeeds.every((p) => !isPlaceholderSeed(p)));

// Provisional records: Open Food Facts was unreachable, so the lookup fell back to
// another database (737628064502 scored 35 from OFF on one phone, 43 from USDA on
// another). They hold for the session but are never saved as the device's answer.
async function checkProvisionalRecords() {
  const store = new Map<string, string>();
  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  const now = Date.now();
  const offRecord: ProductInfo = { ...full, barcode: "0099999999991" };
  const usdaRecord: ProductInfo = { ...full, barcode: "0099999999992", source: "usda" };
  const key = (barcode: string) => canonicalBarcodeKey(barcode);
  store.set(
    "gutsy:canonical-products:v1",
    JSON.stringify({
      [key(offRecord.barcode)]: { product: offRecord, at: now },
      [key(usdaRecord.barcode)]: { product: usdaRecord, at: now },
    }),
  );

  __resetCanonicalProductsForTests();
  await hydrateCanonicalProducts();
  check("v1 cache: Open Food Facts records carry over", getCachedCanonicalProduct(offRecord.barcode)?.source === "openfoodfacts");
  check("v1 cache: fallback-database records are looked up again", getCachedCanonicalProduct(usdaRecord.barcode) === null);
  check("v1 cache is removed after migrating", !store.has("gutsy:canonical-products:v1"));

  const provisional: ProductInfo = { ...full, barcode: "0099999999993", source: "usda", provisional: true };
  check("provisional record is used this session", adoptCanonicalProduct(provisional) === provisional);
  check(
    "…and still wins over a later record this session (score never changes mid-session)",
    adoptCanonicalProduct({ ...full, barcode: "0099999999993" }) === provisional,
  );
  // The cache is saved 3 s after the last change (PERSIST_AFTER_MS).
  await new Promise((resolve) => setTimeout(resolve, 3_500));
  const saved = JSON.parse(store.get("gutsy:canonical-products:v2") ?? "{}") as Record<string, unknown>;
  check("saved cache keeps the Open Food Facts record", Boolean(saved[key(offRecord.barcode)]));
  check("provisional record is never saved", !saved[key(provisional.barcode)]);

  __resetCanonicalProductsForTests();
  await hydrateCanonicalProducts();
  check("next launch: provisional record is gone, so the barcode is looked up again", getCachedCanonicalProduct(provisional.barcode) === null);
  check("next launch: saved record is restored", getCachedCanonicalProduct(offRecord.barcode)?.source === "openfoodfacts");
}

void checkProvisionalRecords().then(() => {
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
});
