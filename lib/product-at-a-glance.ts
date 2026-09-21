import {
  computeHealthSignals,
  inferPackaging,
} from "@/lib/health-signals";
import type { ProductInfo } from "@/lib/product-lookup";
import { categoryLabel } from "@/lib/scan-result/additive-detection";
import type { AtAGlance } from "@/types/product-scan";

export function buildAtAGlance(product: ProductInfo, ingredientList?: string[]): AtAGlance {
  const signals = computeHealthSignals(product, ingredientList);
  const packaging = inferPackaging(product.categories, product.name);

  return {
    additivesCount: signals.additiveResult.count,
    additives: signals.additiveResult.items.map((a) => ({
      name: a.name,
      category: categoryLabel(a.category),
    })),
    topFlags: signals.additiveResult.topFlags,
    seedOils: signals.seedOils,
    processingLevel: signals.processingLevelLabel,
    sugarAliasCount: signals.sugarAliasCount,
    allergens: signals.allergens,
    packaging,
    realFoodRatio: signals.realFoodRatio,
    naturalIngredients: signals.naturalIngredients,
    processedIngredients: signals.processedIngredients,
  };
}

export function gutsyScoreToHealthGrade(score: number): import("@/types/product-scan").HealthGrade {
  if (score >= 80) return "Excellent";
  if (score >= 65) return "Good";
  if (score >= 50) return "Okay";
  if (score >= 35) return "Poor";
  return "Avoid";
}
