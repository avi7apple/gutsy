import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import { shouldRetryQuery } from "@/lib/network-errors";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import {
  lookupProduct,
  searchOFFByBrand,
  searchOFFByTerm,
  searchUsdaByQuery,
} from "@/lib/product-lookup";
import type { ProductInfo } from "@/lib/product-lookup";
import { computeScores, type ComputedScores } from "@/lib/scoring-engine";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export type ScoredProduct = ProductInfo & { scores: ComputedScores };

const BARCODE_RE = /^\d{8,13}$/;
const PAGE_SIZE = 20;
const USDA_FALLBACK_THRESHOLD = 5;

// Normalize + pass the user's profile so card scores match the scan result
// page, which runs the identical (normalized product, profile) engine call.
function scoreProducts(products: ProductInfo[], profile: OnboardingProfile | null): ScoredProduct[] {
  return products.map((p) => ({
    ...p,
    scores: computeScores(normalizeProductForScoring(p), profile),
  }));
}

function dedupeByBarcode(products: ScoredProduct[]): ScoredProduct[] {
  const seen = new Set<string>();
  return products.filter((p) => {
    const key = p.barcode.replace(/\D/g, "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Single-word queries are likely brand names (Chobani, Doritos, Oikos, etc.)
function looksLikeBrand(query: string): boolean {
  return !query.includes(" ") && query.length >= 3;
}

/**
 * Returns true if at least one query token (≥3 chars) appears in the product's
 * name, brand, or categories. Rejects OFF's "default" results that bear no
 * relation to what the user typed (e.g. French cheese for a "nachos" query).
 */
function isRelevantToQuery(product: ScoredProduct, queryTokens: string[]): boolean {
  if (queryTokens.length === 0) return true;
  const haystack = [product.name, product.brand ?? "", ...(product.categories ?? [])]
    .join(" ")
    .toLowerCase();
  return queryTokens.some((token) => haystack.includes(token));
}

function queryTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);
}

async function fetchProductPage(query: string, page: number): Promise<ScoredProduct[]> {
  // Always use US host — "world" returns international OFF products with
  // unrelated language matches (e.g. Arabic transliterations of brand names).
  const termPromise = searchOFFByTerm(query, PAGE_SIZE, null, {
    page,
    host: "us",
    preferEnglish: true,
  });

  // For single-word queries (brand names), run a tag-based brand search in
  // parallel on page 1 — this is far more precise than free-text for brands.
  const brandPromise =
    page === 1 && looksLikeBrand(query)
      ? searchOFFByBrand(query, 20, null, { host: "us", preferEnglish: true }).catch(() => [])
      : Promise.resolve<ProductInfo[]>([]);

  const [termResults, brandResults, profile] = await Promise.all([
    termPromise,
    brandPromise,
    getOnboardingProfile().catch(() => null),
  ]);

  // Brand results go first — they're the most relevant for brand queries.
  // Term results fill in the rest and catch product-name matches.
  let merged = dedupeByBarcode([
    ...scoreProducts(brandResults, profile),
    ...scoreProducts(termResults, profile),
  ]);

  // USDA FDC as a fallback when OFF is sparse (page 1 only).
  if (page === 1 && merged.length < USDA_FALLBACK_THRESHOLD) {
    try {
      const usdaResults = await searchUsdaByQuery(query, 10);
      merged = dedupeByBarcode([...merged, ...scoreProducts(usdaResults, profile)]);
    } catch {
      // best-effort
    }
  }

  // Drop results with no meaningful overlap with the query — OFF sometimes
  // returns its generic popular products when the term isn't in its index.
  const tokens = queryTokens(query);
  return tokens.length > 0 ? merged.filter((p) => isRelevantToQuery(p, tokens)) : merged;
}

async function fetchBarcodeProduct(barcode: string): Promise<ScoredProduct | null> {
  const [product, profile] = await Promise.all([
    lookupProduct(barcode),
    getOnboardingProfile().catch(() => null),
  ]);
  if (!product) return null;
  return { ...product, scores: computeScores(normalizeProductForScoring(product), profile) };
}

export type ProductSearchResult = {
  results: ScoredProduct[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  isBarcode: boolean;
  error: Error | null;
  refetch: () => void;
};

export function useProductSearchQuery(query: string): ProductSearchResult {
  const trimmed = query.trim();
  const isBarcode = BARCODE_RE.test(trimmed);

  const barcodeQuery = useQuery({
    queryKey: ["productSearch", "barcode", trimmed],
    queryFn: () => fetchBarcodeProduct(trimmed),
    enabled: isBarcode && trimmed.length >= 8,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: shouldRetryQuery,
  });

  const textQuery = useInfiniteQuery({
    queryKey: ["productSearch", "term", trimmed],
    queryFn: ({ pageParam = 1 }) => fetchProductPage(trimmed, pageParam as number),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      if ((lastPage as ScoredProduct[]).length < PAGE_SIZE) return undefined;
      return (lastPageParam as number) + 1;
    },
    enabled: !isBarcode && trimmed.length >= 2,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: shouldRetryQuery,
  });

  const textResults = useMemo(() => {
    if (!textQuery.data) return [];
    return dedupeByBarcode((textQuery.data.pages as ScoredProduct[][]).flat());
  }, [textQuery.data]);

  if (isBarcode) {
    const hit = barcodeQuery.data ?? null;
    return {
      results: hit ? [hit] : [],
      isLoading: barcodeQuery.isLoading,
      isFetchingNextPage: false,
      hasNextPage: false,
      fetchNextPage: () => {},
      isBarcode: true,
      error: barcodeQuery.error as Error | null,
      refetch: () => { void barcodeQuery.refetch(); },
    };
  }

  return {
    results: textResults,
    isLoading: textQuery.isLoading,
    isFetchingNextPage: textQuery.isFetchingNextPage,
    hasNextPage: textQuery.hasNextPage,
    fetchNextPage: () => { void textQuery.fetchNextPage(); },
    isBarcode: false,
    error: textQuery.error as Error | null,
    refetch: () => { void textQuery.refetch(); },
  };
}
