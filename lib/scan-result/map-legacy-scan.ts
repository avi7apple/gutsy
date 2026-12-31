import { buildAtAGlance, gutsyScoreToHealthGrade } from "@/lib/product-at-a-glance";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import { buildHealthFlags } from "@/lib/health-flags";
import {
  prepareIngredientsForDisplay,
} from "@/lib/product-ingredients";
import { mapAlternativeProducts } from "@/lib/scan-result/map-alternatives";
import {
  resolveMenuItemImageContentFit,
  resolveMenuItemImageSource,
  resolveMenuItemImageUri,
} from "@/lib/menu-item-assets";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductInfo } from "@/lib/product-lookup";
import type { RecallStatus } from "@/lib/product-recalls";
import type { ScanResult } from "@/types/scan";
import type { ProductInsight } from "@/types/product-scan";

function deriveHealthFlags(
  result: ScanResult,
  atAGlance: ProductInsight["atAGlance"],
  recallStatus: RecallStatus = "unknown",
  recallSummary?: string,
  profile?: OnboardingProfile | null,
): ProductInsight["healthFlags"] {
  return buildHealthFlags({
    atAGlance,
    ingredientsText: (result.ingredients ?? []).join(", "),
    summaryText: result.analysis.summary,
    nutrition: result.nutrition,
    scores: {
      gut_score: result.gut_score,
      bloat_score: result.bloat_score,
      skin_score: result.skin_score,
      energy_score: result.energy_score,
      digestion_score: result.digestion_score,
    },
    ingredientRedCount: result.analysis.ingredientAnalysis?.redCount,
    ingredientYellowCount: result.analysis.ingredientAnalysis?.yellowCount,
    recallStatus,
    recallSummary,
    profile,
  });
}

export function getProductInsightFromScan(
  result: ScanResult,
  savedAlternatives?: AlternativeProduct[] | null,
  profile?: OnboardingProfile | null,
): ProductInsight {
  const gutsyScore = typeof result.gut_score === "number" ? Math.round(result.gut_score) : 50;
  const productName = result.product_name ?? result.food_name ?? "Scanned Product";
  const brandName = result.manufacturer ?? "Unknown brand";

  const chainMenuImage =
    result.scan_type === "chain_menu" && result.chain_id && result.menu_item_id
      ? {
          productImageUrl:
            result.image_url ??
            (resolveMenuItemImageUri(result.chain_id, result.menu_item_id) || undefined),
          productImageSource: resolveMenuItemImageSource(
            result.chain_id,
            result.menu_item_id,
          ),
          productImageContentFit: resolveMenuItemImageContentFit(
            result.chain_id,
            result.menu_item_id,
          ),
        }
      : {
          productImageUrl: result.image_url,
          productImageSource: undefined,
          productImageContentFit: undefined as "cover" | "contain" | undefined,
        };

  const syntheticProduct: ProductInfo = {
    name: productName,
    brand: brandName,
    barcode: result.barcode ?? "",
    imageUrl: chainMenuImage.productImageUrl,
    ingredients: result.ingredients?.join(", "),
    nutrition: result.nutrition ?? {},
    packagingTags: result.analysis.productInsight?.atAGlance?.packagingTags,
    source: "openfoodfacts",
  };

  const atAGlance = buildAtAGlance(syntheticProduct, result.ingredients);

  if (result.analysis.productInsight) {
    const pi = result.analysis.productInsight;
    const { ingredients, totalAnalyzed, additivesCount } = prepareIngredientsForDisplay(pi.ingredients, result);
    const mergedAtAGlance = { ...pi.atAGlance, ...atAGlance };
    const merged: ProductInsight = {
      ...pi,
      gutsyScore,
      healthGrade: gutsyScoreToHealthGrade(gutsyScore),
      ingredients,
      ingredientsAnalyzedCount: totalAnalyzed,
      atAGlance: { ...mergedAtAGlance, additivesCount },
      productImageUrl: chainMenuImage.productImageUrl ?? pi.productImageUrl,
      productImageSource: chainMenuImage.productImageSource ?? pi.productImageSource,
      productImageContentFit:
        chainMenuImage.productImageContentFit ?? pi.productImageContentFit,
      healthFlags: deriveHealthFlags(
        result,
        mergedAtAGlance,
        pi.recallStatus,
        pi.recallDetails?.healthRiskSummary ?? pi.recallDetails?.reason,
        profile,
      ),
    };
    if (savedAlternatives?.length) {
      return {
        ...merged,
        alternatives: mapAlternativeProducts(savedAlternatives, result.gut_score, result),
      };
    }
    return merged;
  }

  const { ingredients, totalAnalyzed, additivesCount } = prepareIngredientsForDisplay(undefined, result);
  const healthFlags = deriveHealthFlags(result, atAGlance, "unknown", undefined, profile);

  return {
    productName,
    brandName,
    parentCompany: undefined,
    productImageUrl: chainMenuImage.productImageUrl,
    productImageSource: chainMenuImage.productImageSource ?? undefined,
    productImageContentFit: chainMenuImage.productImageContentFit,
    gutsyScore,
    healthGrade: gutsyScoreToHealthGrade(gutsyScore),
    gutReaction: result.analysis.summary || "This product has mixed effects on your overall health profile.",
    healthSummary: result.analysis.summary || "This product has mixed effects on your overall health profile.",
    recallStatus: "unknown",
    atAGlance: { ...atAGlance, additivesCount },
    ingredients,
    ingredientsAnalyzedCount: totalAnalyzed,
    healthFlags,
    alternatives: savedAlternatives
      ? mapAlternativeProducts(savedAlternatives, result.gut_score, result)
      : [],
  };
}
