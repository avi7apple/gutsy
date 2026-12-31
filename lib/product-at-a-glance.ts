import { computeHealthSignals } from "@/lib/health-signals";
import { describePackaging } from "@/lib/packaging";
import type { ProductInfo } from "@/lib/product-lookup";
import { detectSeedOils } from "@/lib/seed-oils";
import { categoryLabel } from "@/lib/scan-result/additive-detection";
import type { AtAGlance } from "@/types/product-scan";

export function buildAtAGlance(product: ProductInfo, ingredientList?: string[]): AtAGlance {
  const signals = computeHealthSignals(product, ingredientList);

  return {
    additivesCount: signals.additiveResult.count,
    additives: signals.additiveResult.items.map((a) => ({
      name: a.name,
      category: categoryLabel(a.category),
    })),
    topFlags: signals.additiveResult.topFlags,
    seedOils: detectSeedOils(signals.combinedText).join(", ") || signals.seedOils,
    processingLevel: signals.processingLevelLabel,
    sugarAliasCount: signals.sugarAliasCount,
    allergens: signals.allergens,
    packaging: describePackaging(product.packagingTags),
    packagingTags: product.packagingTags,
    realFoodRatio: signals.realFoodRatio,
    naturalIngredients: signals.naturalIngredients,
    processedIngredients: signals.processedIngredients,
  };
}

export function gutsyScoreToHealthGrade(score: number): import("@/types/product-scan").HealthGrade {
  // Same cut-offs as the score tiers (Great / Good / Okay / Poor), with "Avoid" for the very lowest.
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Okay";
  if (score >= 20) return "Poor";
  return "Avoid";
}
