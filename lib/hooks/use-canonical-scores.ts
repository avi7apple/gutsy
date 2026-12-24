import {
  getCachedCanonicalProduct,
  hydrateCanonicalProducts,
  recentlyFailed,
  resolveCanonicalProduct,
  scoreCanonicalProduct,
  subscribeCanonicalProducts,
} from "@/lib/canonical-product";
import { getOnboardingProfile, subscribeOnboardingAnswers, type OnboardingProfile } from "@/lib/onboarding-storage";
import type { ComputedScores } from "@/lib/scoring-engine";
import { useEffect, useMemo, useRef, useState } from "react";

/** Records often arrive in bursts: re-read the list once per burst. */
const REFRESH_AFTER_MS = 80;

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
    const read = () =>
      void getOnboardingProfile()
        .catch(() => null)
        .then((p) => {
          if (!cancelled) setProfile(p);
        });
    read();
    const stop = subscribeOnboardingAnswers(read);
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = subscribeCanonicalProducts(() => {
      timer ??= setTimeout(() => {
        timer = null;
        setVersion((v) => v + 1);
      }, REFRESH_AFTER_MS);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, []);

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

  const last = useRef<Record<string, ComputedScores>>({});
  return useMemo(() => {
    const out: Record<string, ComputedScores> = {};
    if (profile === undefined) return out;
    for (const barcode of barcodes) {
      const product = getCachedCanonicalProduct(barcode);
      if (product) out[barcode] = scoreCanonicalProduct(product, profile);
    }
    // Same scores as before (another page's product arrived): same object, so nothing re-ranks.
    const codes = Object.keys(out);
    const same = codes.length === Object.keys(last.current).length && codes.every((b) => out[b] === last.current[b]);
    if (!same) last.current = out;
    return last.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` signals cache updates
  }, [key, profile, version]);
}
