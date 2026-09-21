import type { DiscoverRetailer } from "@/lib/discover-content";
import {
  getRetailerCatalogPreviews,
  resolveDiscoverRetailerProducts,
  type DiscoverProductPreview,
} from "@/lib/discover-product-preview";
import { ensureDiscoverPreviewStorageHydrated } from "@/lib/discover-product-preview-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";

export function useDiscoverRetailerProductsQuery(
  retailer: DiscoverRetailer | undefined,
) {
  const queryClient = useQueryClient();
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void ensureDiscoverPreviewStorageHydrated().then(() => {
      if (!cancelled) setStorageReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const catalogPreviews = useMemo(
    () => (retailer ? getRetailerCatalogPreviews(retailer) : []),
    [retailer, storageReady],
  );

  useEffect(() => {
    if (!retailer || !storageReady) return;
    queryClient.setQueryData(
      ["discover-retailer-products", retailer.id],
      catalogPreviews,
    );
  }, [catalogPreviews, queryClient, retailer, storageReady]);

  const query = useQuery<DiscoverProductPreview[]>({
    queryKey: ["discover-retailer-products", retailer?.id],
    queryFn: () => resolveDiscoverRetailerProducts(retailer!),
    enabled: Boolean(retailer) && storageReady,
    initialData: catalogPreviews,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60 * 6,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const refreshProducts = useCallback(
    async (fullRefresh = false) => {
      if (!retailer) return [];
      await ensureDiscoverPreviewStorageHydrated();
      const live = await resolveDiscoverRetailerProducts(retailer, { fullRefresh });
      queryClient.setQueryData(
        ["discover-retailer-products", retailer.id],
        live,
      );
      return live;
    },
    [queryClient, retailer],
  );

  return { ...query, refreshProducts };
}
