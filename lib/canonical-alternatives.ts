import {
  adoptCanonicalProduct,
  getCachedCanonicalProduct,
  isDataBackedProduct,
  resolveCanonicalProduct,
  scoreCanonicalProduct,
} from "@/lib/canonical-product";
import { detectArchetypeFromProduct } from "@/lib/alternative-archetypes";
import { resolveAlternativesScanContext } from "@/lib/alternative-display-filter";
import { isDirectSeedForArchetype } from "@/lib/discover-category-seeds";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import { fitsProfile } from "@/lib/profile-fit";
import { pickBestAlternativeImage } from "@/lib/product-image-recovery";
import type { ScanResult } from "@/types/scan";

function withCanonical(
  alt: AlternativeProduct,
  canonical: NonNullable<ReturnType<typeof getCachedCanonicalProduct>>,
  profile: OnboardingProfile | null,
  leafKey: string | null,
): AlternativeProduct {
  // Same category rule as live alternatives: hand-curated seeds for the
  // scanned leaf keep their selection category; everything else uses the
  // record's own categories when the display filter re-checks the leaf.
  const keepSelectionCategory =
    !!leafKey &&
    isDirectSeedForArchetype(detectArchetypeFromProduct(leafKey, alt.product), alt.product.barcode);
  const product = {
    ...canonical,
    imageUrl: pickBestAlternativeImage(alt.product.imageUrl, canonical.imageUrl),
    categories: keepSelectionCategory ? (alt.product.categories ?? canonical.categories) : canonical.categories,
  };
  // Score the canonical record itself — exactly what the scan page scores.
  return { ...alt, product, scores: scoreCanonicalProduct(canonical, profile) };
}

/**
 * Instant (no-network) pass: keep alternatives whose canonical record is
 * already known — or whose own record is complete enough to become it — and
 * score them from that record. The scan page then uses the same record.
 */
export function reconcileAlternativesFromCache(
  alts: AlternativeProduct[],
  profile: OnboardingProfile | null,
  scanResult?: ScanResult | null,
): AlternativeProduct[] {
  const leafKey = scanResult ? (resolveAlternativesScanContext(scanResult)?.leafKey ?? null) : null;
  const out: AlternativeProduct[] = [];
  for (const alt of alts) {
    const canonical = adoptCanonicalProduct(alt.product);
    if (canonical && fitsProfile(canonical, profile)) out.push(withCanonical(alt, canonical, profile, leafKey));
  }
  return out;
}

/**
 * Full pass for alternatives saved with an older scan: settle each one's
 * canonical record and re-score from it. Only records with no data are dropped.
 */
export async function reconcileAlternatives(
  alts: AlternativeProduct[],
  profile: OnboardingProfile | null,
  scanResult?: ScanResult | null,
): Promise<AlternativeProduct[]> {
  const leafKey = scanResult ? (resolveAlternativesScanContext(scanResult)?.leafKey ?? null) : null;
  const resolved = await Promise.all(
    alts.map(async (alt) => {
      const barcode = alt.product.barcode?.trim();
      if (!barcode) return null;
      const identity = alt.product.name?.trim()
        ? { barcode, name: alt.product.name, brand: alt.product.brand ?? "" }
        : null;
      // Same order as live alternatives: known/complete record → quick lookup
      // → commit the saved record itself if it has real data.
      let canonical = adoptCanonicalProduct(alt.product);
      if (!canonical) {
        const fetched = await resolveCanonicalProduct(barcode, identity, { timeoutMs: 4_000 }).catch(() => null);
        if (isDataBackedProduct(fetched)) canonical = fetched;
      }
      if (!canonical) canonical = adoptCanonicalProduct(alt.product, { minimum: "data" });
      return canonical && fitsProfile(canonical, profile) ? withCanonical(alt, canonical, profile, leafKey) : null;
    }),
  );
  return resolved.filter((a): a is AlternativeProduct => a !== null);
}
