import { shouldRetryQuery } from "@/lib/network-errors";
import {
  getCuratedHomeBrandReports,
  HOME_BRAND_REPORT_COUNT,
} from "@/lib/home-brand-reports";
import { fetchHomeBrandReports } from "@/lib/product-recalls";
import { useQuery } from "@tanstack/react-query";

const HOME_BRAND_REPORTS_INITIAL = getCuratedHomeBrandReports().slice(
  0,
  HOME_BRAND_REPORT_COUNT,
);

export function useBrandReportsQuery() {
  return useQuery({
    queryKey: ["brand-reports", "home"],
    queryFn: () => fetchHomeBrandReports(HOME_BRAND_REPORT_COUNT),
    initialData: HOME_BRAND_REPORTS_INITIAL,
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60 * 6,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
  });
}
