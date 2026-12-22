import { loadAlternativesForScanResult } from "@/lib/alternatives-loader";
import type { SwapCandidate } from "@/lib/home-cart";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { ScanResult } from "@/types/scan";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export type SwapSuggestion = {
  candidate: SwapCandidate;
  alternative: AlternativeProduct;
};

/** Enough of a scan result for the alternatives engine (same shape Discover builds). */
function candidateToScan(c: SwapCandidate): ScanResult {
  return {
    scan_type: "barcode",
    food_name: c.name,
    product_name: c.name,
    manufacturer: c.brand ?? undefined,
    identified_foods: [c.name],
    gut_score: c.score,
    bloat_score: 0,
    skin_score: 0,
    energy_score: 0,
    digestion_score: 0,
    analysis: { summary: "", tips: [] },
    nutrition: {},
    barcode: c.barcode,
  };
}

/**
 * Best alternative per candidate, via the same engine (and canonical scores)
 * as Better Alternatives. Sequential on purpose: Open Food Facts rate-limits
 * parallel searches hard.
 */
async function fetchSwapSuggestions(
  candidates: SwapCandidate[],
  onFound: (soFar: SwapSuggestion[]) => void,
): Promise<SwapSuggestion[]> {
  const profile = await getOnboardingProfile().catch(() => null);
  const out: SwapSuggestion[] = [];
  for (const candidate of candidates) {
    try {
      const alts = await loadAlternativesForScanResult(candidateToScan(candidate), profile, { maxCount: 3 });
      const best = alts.find((a) => a.scores.gut_score > candidate.score && a.product.barcode !== candidate.barcode);
      if (best) {
        out.push({ candidate, alternative: best });
        onFound([...out]);
      }
    } catch (error) {
      console.warn("[home] swap suggestion failed:", candidate.name, error);
    }
  }
  return out;
}

export function useSwapSuggestions(candidates: SwapCandidate[]) {
  const queryClient = useQueryClient();
  const queryKey = ["swap-suggestions", candidates.map((c) => `${c.barcode}:${c.score}`).join(",")];
  return useQuery({
    queryKey,
    // Each search takes seconds: show every swap as it's found instead of waiting for the last.
    queryFn: () => fetchSwapSuggestions(candidates, (soFar) => queryClient.setQueryData(queryKey, soFar)),
    enabled: candidates.length > 0,
    staleTime: 1000 * 60 * 60 * 12,
    gcTime: 1000 * 60 * 60 * 24,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
