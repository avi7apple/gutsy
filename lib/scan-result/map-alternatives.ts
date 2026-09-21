import type { AlternativeProduct } from "@/lib/product-alternatives";
import { MIN_GUT_DELTA } from "@/lib/alternative-archetypes";
import {
  alternativeHasDisplayImage,
  finalizeAlternativesForDisplay,
} from "@/lib/alternative-display-filter";
import { getCuratedSeedImageUrl, pickBestAlternativeImage } from "@/lib/product-image-display";
import type { ProductAlternative } from "@/types/product-scan";

export function mapAlternativeProducts(
  alts: AlternativeProduct[],
  currentGutScore?: number,
  scanResult?: import("@/types/scan").ScanResult,
): ProductAlternative[] {
  const normalized = scanResult
    ? finalizeAlternativesForDisplay(scanResult, alts)
    : alts.filter(alternativeHasDisplayImage);

  const currentGut =
    typeof currentGutScore === "number" ? Math.round(currentGutScore) : null;

  const filtered = normalized.filter((alt) => {
    if (alt.mode === "peer" || alt.mode === "best_available") return true;
    if (currentGut == null) return true;
    return Math.round(alt.scores.gut_score ?? 0) - currentGut >= MIN_GUT_DELTA;
  });

  return filtered.map((alt) => ({
    productName: alt.product.name,
    brandName: alt.product.brand?.trim() || "",
    imageUrl: pickBestAlternativeImage(
      alt.product.imageUrl,
      getCuratedSeedImageUrl(alt.product.barcode),
    ),
    gutsyScore: alt.scores.gut_score,
    reason: alt.whyBetter ?? "Cleaner profile in the same category",
    barcode: alt.product.barcode,
    mode: alt.mode,
  }));
}
