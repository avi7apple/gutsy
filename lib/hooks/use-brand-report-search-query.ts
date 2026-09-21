import { searchBrandReports, type BrandReport } from "@/lib/product-recalls";
import { useQuery } from "@tanstack/react-query";

export function useBrandReportSearchQuery(query: string) {
  const trimmed = query.trim();
  const { data, isLoading, error } = useQuery({
    queryKey: ["brandReportSearch", trimmed.toLowerCase()],
    queryFn: () => searchBrandReports(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
  });
  return {
    results: (data ?? []) as BrandReport[],
    isLoading: isLoading && trimmed.length >= 2,
    error: error as Error | null,
  };
}
