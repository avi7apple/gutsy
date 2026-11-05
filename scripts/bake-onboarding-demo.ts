/**
 * Bakes onboarding's demo scan (lib/onboarding-demo-scan.json) by running the
 * app's real barcode pipeline once: Open Food Facts record, scores, health
 * flags, FDA recall check and — when Groq is reachable — the AI-written insight.
 *
 * Run (with .env loaded so the Groq/Supabase keys are set):
 *   set -a; source .env; set +a
 *   npx tsx -r ./scripts/shims/mock-native.cjs -r ./scripts/shims/node-app-env.cjs scripts/bake-onboarding-demo.ts
 *
 * The app recomputes every score live from `product`, so re-baking can't make
 * onboarding disagree with a real scan of the same bar.
 */
import fs from "node:fs";
import path from "node:path";
import { analyzeScan } from "@/lib/analyze-scan";
import { getCachedCanonicalProduct } from "@/lib/canonical-product";

const BARCODE = "0016000458918"; // Nature Valley Protein Peanut Butter Dark Chocolate
const OUT = path.join(process.cwd(), "lib/onboarding-demo-scan.json");

const log = console.log;
console.log = () => {};
console.warn = () => {};

(async () => {
  const result = await analyzeScan({ scan_type: "barcode", barcode: BARCODE }, null);
  const product = getCachedCanonicalProduct(BARCODE);
  if (!product || !result.analysis.productInsight) {
    log("Bake failed: no product record or insight — nothing written.");
    process.exit(1);
  }
  // Alternatives are chosen per user at runtime (getDemoSwap), not baked.
  result.analysis.productInsight.alternatives = [];
  const aiInsight = (result.analysis.productInsight.ingredients?.length ?? 0) > 0;
  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        _note: `Baked by scripts/bake-onboarding-demo.ts from a real barcode scan (${BARCODE}). Re-run that script to refresh; scores are recomputed live from \`product\`.`,
        product,
        result,
      },
      null,
      2,
    ) + "\n",
  );
  log(`Baked ${product.name}: score ${result.gut_score}, recall ${result.analysis.productInsight.recallStatus}, AI insight ${aiInsight ? "yes" : "no (Groq unreachable — offline fields only)"}`);
  process.exit(0);
})().catch((e) => {
  log("Bake failed:", e);
  process.exit(1);
});
