import type { DiscoverSubcategory } from "@/lib/food-categories";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getInstantCategoryProducts } from "@/lib/discover-category-scan";
import type { DiscoverCategoryProduct } from "@/lib/discover-category-products";
import { enrichDiscoverPreviewsWithImages } from "@/lib/product-image-recovery";
import { isHeuristicOffImageUrl } from "@/lib/off-image";
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
import { lookupProduct } from "@/lib/product-lookup";
import { computeScores } from "@/lib/scoring-engine";

function needsImageEnrichment(products: DiscoverCategoryProduct[]): boolean {
  return products.some(
    (product) => !product.imageUrl || isHeuristicOffImageUrl(product.imageUrl),
  );
}

export function useDiscoverCategoryProductsQuery(
  subcategory: DiscoverSubcategory | undefined,
) {
  const instantProducts = useMemo(
    () => getInstantCategoryProducts(subcategory),
    [subcategory],
  );
  const [products, setProducts] = useState(instantProducts);
  const [isEnriching, setIsEnriching] = useState(false);

  const runImageEnrichment = useCallback(
    (onDone?: () => void) => {
      if (!subcategory || instantProducts.length === 0 || !needsImageEnrichment(instantProducts)) {
        onDone?.();
        return () => {};
      }

      let cancelled = false;
      setIsEnriching(true);
      void enrichDiscoverPreviewsWithImages(
        instantProducts.map((product) => ({ ...product, lookupFailed: false })),
      )
        .then((enriched) => {
          if (!cancelled) setProducts(enriched);
        })
        .finally(() => {
          if (!cancelled) setIsEnriching(false);
          onDone?.();
        });

      return () => {
        cancelled = true;
      };
    },
    [subcategory, instantProducts],
  );

  useEffect(() => {
    setProducts(instantProducts);
    return runImageEnrichment();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subcategory, instantProducts]);

  // Live-score products using the same engine path as the scan result page.
  // Cached 24h so repeat visits are instant; bundled scores show until resolved.
  const {
    data: liveScores,
    isRefetching: isScoresRefetching,
    refetch: refetchLiveScores,
  } = useQuery({
    queryKey: ["liveCategoryScores", subcategory?.id ?? ""],
    queryFn: async () => {
      const profile = await getOnboardingProfile().catch(() => null);
      const results = await Promise.all(
        instantProducts.map(async (p) => {
          const product = await lookupProduct(p.barcode).catch(() => null);
          if (!product || product.ingredientsUnavailable) return null;
          // Same (normalized product, profile) inputs as the scan result page
          // so the card score always matches what opening the product shows.
          const gut = Math.round(
            computeScores(normalizeProductForScoring(product), profile).gut_score ?? p.gutScore,
          );
          return [p.barcode, gut] as const;
        }),
      );
      return Object.fromEntries(
        results.filter((r): r is [string, number] => r !== null),
      );
    },
    enabled: !!subcategory && instantProducts.length > 0,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
  });

  // Overlay live scores on top of whatever products state contains (post-image-enrichment).
  const scoredProducts = useMemo(() => {
    if (!liveScores || Object.keys(liveScores).length === 0) return products;
    return products.map((p) => ({
      ...p,
      gutScore: liveScores[p.barcode] ?? p.gutScore,
    }));
  }, [products, liveScores]);

  const refresh = useCallback(async () => {
    await Promise.all([
      refetchLiveScores(),
      new Promise<void>((resolve) => runImageEnrichment(resolve)),
    ]);
  }, [refetchLiveScores, runImageEnrichment]);

  return {
    products: scoredProducts,
    isLoading: isEnriching && products.length === 0,
    isFetchingNextPage: false,
    hasNextPage: false,
    loadMore: () => {},
    refresh,
    isRefreshing: isEnriching || isScoresRefetching,
    rateLimited: false,
    error: null as Error | null,
  } satisfies {
    products: DiscoverCategoryProduct[];
    isLoading: boolean;
    isFetchingNextPage: boolean;
    hasNextPage: boolean;
    loadMore: () => void;
    refresh: () => Promise<void>;
    isRefreshing: boolean;
    rateLimited: boolean;
    error: Error | null;
  };
}
