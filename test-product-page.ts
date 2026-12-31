/**
 * The product page opens as soon as the score is known, with the description and the
 * recall row filling in as they arrive. Text that has been shown must never be swapped
 * for other text, and nothing may claim "no recall" before the FDA has answered.
 * Also here: the plastic flag, the swap card's wording and the App Store review prompt.
 * No network: fetch and the shared cache are fakes.
 * Run: npm run test:product-page
 */
import type { ProductInfo } from "@/lib/product-lookup";
import type { ScanResult } from "@/types/scan";

process.env.EXPO_PUBLIC_OPENFDA_API_KEY = "test-key";
process.env.EXPO_PUBLIC_SUPABASE_URL = "https://fake.supabase.co";
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "anon";
for (const ext of [".png", ".jpg", ".jpeg", ".webp"]) require.extensions[ext] = () => undefined;

const shared = { records: {} as Record<string, ProductInfo>, delayMs: 0, reads: [], fills: [] };
(globalThis as unknown as { __fakeSharedCache: typeof shared }).__fakeSharedCache = shared;

const AI_TEXT = "This granola is a decent pick for your gut. It leads with oats and honey, which is a simple start. Keep the bowl small.";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let aiMs = 0;
let fdaMs = 0;
let fdaRecords: unknown[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("groq-proxy")) {
    await wait(aiMs);
    return new Response(JSON.stringify({ choices: [{ message: { content: AI_TEXT } }] }), { status: 200 });
  }
  if (url.includes("api.fda.gov")) {
    await wait(fdaMs);
    return fdaRecords.length
      ? new Response(JSON.stringify({ results: fdaRecords }), { status: 200 })
      : new Response("{}", { status: 404 });
  }
  return new Response("{}", { status: 404 });
}) as typeof fetch;

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const record = (n: number): ProductInfo => ({
  name: `Honey Granola ${"ABCDEFG"[n]}`,
  brand: "Cache Co",
  barcode: `009999999200${n}`,
  ingredients: "oats, honey, sugar, sunflower oil, salt, soy lecithin",
  imageUrl: "https://images.openfoodfacts.org/images/products/009/999/999/2000/front_en.3.400.jpg",
  nutrition: { calories: 420, protein_g: 9, carbs_g: 65, fat_g: 12, sugar_g: 18 + n, fiber_g: 7, sodium_mg: 200, saturated_fat_g: 1 },
  source: "openfoodfacts",
});

type Step = { at: number; result: ScanResult };
async function open(n: number) {
  const { analyzeScan } = await import("@/lib/analyze-scan");
  const product = record(n);
  shared.records[product.barcode] = product;
  const steps: Step[] = [];
  const start = Date.now();
  const final = await analyzeScan({ scan_type: "barcode", barcode: product.barcode }, null, (result) =>
    steps.push({ at: Date.now() - start, result }),
  );
  return { steps, final, finalAt: Date.now() - start };
}
const insightOf = (r: ScanResult) => r.analysis.productInsight!;
/** The description as the card shows it, or null while it's a placeholder. */
const textOn = (r: ScanResult) => (r.analysis_waiting?.summary ? null : (insightOf(r).aiSummary ?? insightOf(r).healthSummary));

async function main() {
  await open(0); // Loads the modules, so the timings below are the work itself.

  aiMs = 300;
  fdaMs = 700;
  {
    const { steps, final, finalAt } = await open(1);
    const first = steps[0];
    check(`the page is up long before the slowest service (${first.at} of ${finalAt} ms)`, first.at < 250 && finalAt >= 690);
    check("it has the final score, flags, chips, ingredients and nutrition", first.result.gut_score === final.gut_score
      && JSON.stringify(insightOf(first.result).healthFlags) === JSON.stringify(insightOf(final).healthFlags)
      && JSON.stringify(first.result.analysis.impactDetails) === JSON.stringify(final.analysis.impactDetails)
      && insightOf(first.result).ingredients.length === insightOf(final).ingredients.length
      && insightOf(first.result).ingredients.length > 3
      && first.result.nutrition?.calories === 420);
    check("the description and recall row start as placeholders", first.result.analysis_waiting?.summary === true && first.result.analysis_waiting.recall === true);
    const texts = [...steps.map((s) => textOn(s.result)), textOn(final)].filter(Boolean);
    check("the description appears once and never changes", new Set(texts).size === 1 && texts[0] === AI_TEXT);
    const textStep = steps.find((s) => textOn(s.result));
    check("the description doesn't wait for the recall check", !!textStep && textStep.at < 650 && textStep.result.analysis_waiting?.recall === true);
    check("no recall is claimed before the FDA answers", steps.every((s) => s.result.analysis_waiting?.recall === (insightOf(s.result).recallStatus !== "clear")));
    check("the finished result isn't marked as loading", !final.analysis_pending && !final.analysis_waiting && insightOf(final).recallStatus === "clear");
  }

  aiMs = 600;
  fdaMs = 100;
  fdaRecords = [{ status: "Ongoing", recalling_firm: "Cache Co", product_description: "Honey Granola C 12 oz", code_info: "0099999992002", reason_for_recall: "Undeclared almonds", classification: "Class I", recall_initiation_date: "20261201", report_date: "20261210", recall_number: "F-1-2026" }];
  {
    const { steps, final } = await open(2);
    const found = steps.find((s) => insightOf(s.result).recallStatus === "found");
    check(`a recall shows as soon as it's found (${found?.at} ms)`, !!found && found.at < 500 && !found.result.analysis_waiting?.recall);
    check("the description waits to be written with the recall in mind", steps.every((s) => textOn(s.result) === null) && insightOf(final).recallStatus === "found");
  }

  fdaRecords = [];
  aiMs = 0;
  fdaMs = 800;
  {
    const prepared = await import("@/lib/preload/prepared-products");
    const product = record(3);
    shared.records[product.barcode] = product;
    const building = prepared.prepareProductPage({ scan_type: "barcode", barcode: product.barcode }, null);
    await wait(300);
    const peek = prepared.peekPreparedProduct(product.barcode);
    check("a card tapped while its page is still being built opens at once", peek != null && insightOf(peek.result).gutsyScore > 0);
    check("but it doesn't count as finished", !prepared.isProductPrepared(product.barcode));
    await building;
    check("until everything is in", prepared.isProductPrepared(product.barcode) && !prepared.peekPreparedProduct(product.barcode)!.result.analysis_pending);
  }

  // The plastic flag comes from the record, survives saving, and older saved guesses don't count.
  {
    const { getProductInsightFromScan } = await import("@/lib/scan-result/map-legacy-scan");
    const { analyzeScan } = await import("@/lib/analyze-scan");
    const pageFor = async (n: number, packagingTags?: string[]) => {
      // Plain food: the card shows five flags, and this one ranks last among the risks.
      const product = { ...record(n), ingredients: "tomatoes, olive oil, basil, natural flavor", nutrition: { calories: 60, sugar_g: 3, fiber_g: 2 }, packagingTags };
      shared.records[product.barcode] = product;
      const result = await analyzeScan({ scan_type: "barcode", barcode: product.barcode }, null);
      return JSON.parse(JSON.stringify(result)) as ScanResult;
    };
    const flagged = (r: ScanResult) => getProductInsightFromScan(r).healthFlags.some((f) => f.name === "Microplastic risk");
    const [plastic, glass, unlisted] = [await pageFor(4, ["en:plastic-bag"]), await pageFor(5, ["en:glass-jar"]), await pageFor(6)];
    check("plastic flag: on when the record says plastic", flagged(plastic));
    check("plastic flag: off for glass, and when nothing is listed", !flagged(glass) && !flagged(unlisted));
    insightOf(unlisted).atAGlance.packaging = "Plastic pouch or wrapper";
    check("plastic flag: off for a saved scan whose packaging was guessed", !flagged(unlisted));
    const page = getProductInsightFromScan(plastic);
    check("header count = rows tagged Additive", page.atAGlance.additivesCount === 1 && page.ingredients.filter((i) => i.role === "Additive").length === 1);
  }

  // The swap card claims "better" only when it is.
  {
    const { swapCardCopy } = await import("@/lib/scan-result/swap-card-copy");
    const all = (points: number) => Object.values(swapCardCopy(points)).join(" ");
    check("swap card: a real gain says why it's better", swapCardCopy(12).action === "See why it's better");
    check("swap card: a tie never says better", !/better|why/i.test(all(0)) && !/better|why/i.test(all(-3)));
  }

  // Apple's own review prompt, once per install, with no question of ours before it.
  {
    const { requestReviewOnce, REVIEW_MIN_SCANS } = await import("@/lib/review-prompt");
    let asked = 0;
    const store = (available: boolean) => async () => ({
      isAvailableAsync: async () => available,
      requestReview: async () => void asked++,
    });
    await requestReviewOnce(REVIEW_MIN_SCANS - 1, store(true));
    check("review: not before the fifth scan", asked === 0);
    await requestReviewOnce(REVIEW_MIN_SCANS, store(false));
    check("review: nothing where Apple won't show it (TestFlight)", asked === 0);
    await requestReviewOnce(REVIEW_MIN_SCANS, store(true));
    check("review: Apple's prompt is asked for directly", asked === 1);
    await requestReviewOnce(REVIEW_MIN_SCANS + 20, store(true));
    check("review: only once per install", asked === 1);
  }

  console.log(failures === 0 ? "\nAll product page checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
