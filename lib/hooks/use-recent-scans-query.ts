import { getPrimedLastUserId } from "@/lib/last-user-cache";
import { shouldRetryQuery } from "@/lib/network-errors";
import { resolveAuthUserForPersist } from "@/lib/persist-meal-scan";
import { supabase } from "@/lib/supabase";
import { useQuery } from "@tanstack/react-query";

export interface RecentScan {
  id: string;
  food_name: string;
  product_name?: string | null;
  image_url: string | null;
  barcode?: string | null;
  bloat_score: number | null;
  gut_score?: number | null;
  /** Brand as saved with the scan (analysis.manufacturer), when known. */
  brand?: string | null;
  created_at: string;
  scan_type: "photo" | "barcode" | "manual";
}

async function fetchRecentScans(limit: number = 5): Promise<RecentScan[]> {
  const user = await resolveAuthUserForPersist();
  if (!user) {
    return [];
  }

  const { data, error: fetchError } = await supabase
    .from("meal_scans")
    .select("id, food_name, product_name, image_url, barcode, bloat_score, gut_score, created_at, scan_type, analysis")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (fetchError) throw fetchError;

  const scansWithGutScore = (data || []).map((scan) => {
    const gutScore =
      scan.gut_score ??
      (scan.analysis && typeof scan.analysis === "object"
        ? (scan.analysis as any).gut_score ?? scan.bloat_score ?? null
        : scan.bloat_score ?? null);
    const manufacturer =
      scan.analysis && typeof scan.analysis === "object" ? (scan.analysis as any).manufacturer : null;
    return {
      ...scan,
      gut_score: gutScore,
      brand: typeof manufacturer === "string" && manufacturer.trim() ? manufacturer.trim() : null,
    } as RecentScan;
  });

  return scansWithGutScore;
}

/**
 * Hook to fetch recent meal scans for the current user using React Query.
 * Provides instant loading with cached data and background refetching.
 */
export function useRecentScans(limit: number = 5, userId?: string | null) {
  // On cold start the caller's userId is undefined until the async session
  // restore resolves — fall back to the device-cached last user id so the
  // first render hits the same key the persisted query cache was saved under
  // (instead of a useless "anon" pass that always renders a skeleton).
  const effectiveUserId = userId ?? getPrimedLastUserId() ?? "anon";
  return useQuery({
    queryKey: ["recentScans", effectiveUserId],
    queryFn: () => fetchRecentScans(limit),
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 15,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: true,
    // placeholderData (not initialData) so restored cache isn't masked by a
    // fake fresh-success empty array.
    placeholderData: [] as RecentScan[],
    refetchInterval: 1000 * 60 * 3,
  });
}
