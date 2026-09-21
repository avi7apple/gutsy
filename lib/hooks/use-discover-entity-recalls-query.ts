import { fetchDiscoverEntityRecallHistory } from "@/lib/discover-entity-safety";
import { shouldRetryQuery } from "@/lib/network-errors";
import { useQuery } from "@tanstack/react-query";

export function useDiscoverEntityRecallsQuery(entityId: string | undefined) {
  return useQuery({
    queryKey: ["discover-safety-recalls", entityId],
    queryFn: () => fetchDiscoverEntityRecallHistory(entityId ?? ""),
    enabled: Boolean(entityId),
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60 * 6,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
  });
}
