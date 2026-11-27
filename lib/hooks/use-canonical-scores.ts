import {
  getCachedCanonicalProduct,
  hydrateCanonicalProducts,
  recentlyFailed,
  resolveCanonicalProduct,
  scoreCanonicalProduct,
  subscribeCanonicalProducts,
} from "@/lib/canonical-product";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import type { ComputedScores } from "@/lib/scoring-engine";
import { useEffect, useMemo, useState } from "react";

/**
 * Gutsy scores for a list of barcodes, computed from the same canonical product
 * records the scan result page uses. A barcode is absent from the map until its
 * record is resolved — render no score rather than a number that could change
 * when the product is opened.
 */
export function useCanonicalScores(
  barcodes: string[],
  options?: {
    /**
     * false: only read records that are already cached and re-render as more
     * land; the caller decides what to fetch (search fetches only once typing pauses).
     */
    resolveMissing?: boolean;
  },
): Record<string, ComputedScores> {
  const resolveMissing = options?.resolveMissing ?? true;
  const [profile, setProfile] = useState<OnboardingProfile | null | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const key = barcodes.join(",");

  useEffect(() => {
    let cancelled = false;
    void getOnboardingProfile()
      .catch(() => null)
      .then((p) => {
        if (!cancelled) setProfile(p);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => subscribeCanonicalProducts(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let cancelled = false;
    void hydrateCanonicalProducts().then(() => {
      if (cancelled) return;
      setVersion((v) => v + 1);
      if (!resolveMissing) return;
      for (const barcode of barcodes) {
        if (!barcode || getCachedCanonicalProduct(barcode) || recentlyFailed(barcode)) continue;
        void resolveCanonicalProduct(barcode).catch(() => undefined);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` captures `barcodes`
  }, [key]);

  return useMemo(() => {
    const out: Record<string, ComputedScores> = {};
    if (profile === undefined) return out;
    for (const barcode of barcodes) {
      const product = getCachedCanonicalProduct(barcode);
      if (product) out[barcode] = scoreCanonicalProduct(product, profile);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` signals cache updates
  }, [key, profile, version]);
}
