import type { SearchFilterId } from "@/components/discover/v2/SearchParts";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import {
  adoptCanonicalProduct,
  getCachedCanonicalProduct,
  hydrateCanonicalProducts,
  recentlyFailed,
  resolveCanonicalProduct,
} from "@/lib/canonical-product";
import { shouldRetryQuery } from "@/lib/network-errors";
import { normalizeOffImageUrl } from "@/lib/off-image";
import { fillSharedProducts, readSharedProducts } from "@/lib/shared-product-cache";
import {
  lookupOffProductByBarcode,
  searchOFFByTerm,
  searchOFFFullText,
  searchUsdaByQuery,
  type ProductInfo,
} from "@/lib/product-lookup";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useMemo } from "react";

/**
 * One search result. `product` is the canonical record when it resolved in time
 * (the same record the scan page scores), otherwise the search hit itself.
 * `batch` is the order it arrived in: a later batch never jumps above an earlier one.
 */
export type SearchResult = { barcode: string; product: ProductInfo; resolved: boolean; batch: number };

const BARCODE_RE = /^\d{8,13}$/;
/** Hits per search-engine request. */
const PAGE_SIZE = 20;
/**
 * Results arrive in batches, each held back until its records and photos are
 * ready, so cards appear complete instead of filling in one by one. OFF answers
 * about five product reads at a time, so the first batch is one screenful (one
 * round of reads) and shows in ~3s; the next batch is warmed in the background
 * while the user looks, so scrolling finds it ready.
 */
const FIRST_BATCH = 6;
const BATCH = 10;
const USDA_FALLBACK_THRESHOLD = 5;
/** Caps on the wait for a slow network: whatever isn't ready by then fills in afterwards. */
const RECORD_BUDGET_MS = 5_000;
const PHOTO_BUDGET_MS = 2_000;
const OFF_FAST_TIMEOUT_MS = 3_500;

// ── Query understanding ──────────────────────────────────────────────────────

/** Diet phrases people type into the box, mapped to the filter chips they mean. */
const INTENT_PHRASES: { re: RegExp; filter: SearchFilterId }[] = [
  { re: /\b(?:no|without|zero)[\s-]+added[\s-]+sugars?\b/g, filter: "noAddedSugar" },
  { re: /\b(?:sugar[\s-]*free|unsweetened|no[\s-]+sugar)\b/g, filter: "noAddedSugar" },
  { re: /\b(?:dairy[\s-]*free|non[\s-]*dairy|no[\s-]+dairy|lactose[\s-]*free)\b/g, filter: "dairyFree" },
  { re: /\b(?:gluten[\s-]*free|no[\s-]+gluten)\b/g, filter: "glutenFree" },
  { re: /\b(?:healthy|healthiest|best|good for (?:my |your )?gut)\b/g, filter: "top" },
];

const STOPWORDS = new Set(["a", "an", "and", "the", "with", "for", "of", "in", "by", "to", "or"]);

export type ParsedSearch = {
  /** The words sent to the search engine, with diet phrases taken out. */
  terms: string;
  /** Filters the query asked for in words ("granola no added sugar" → noAddedSugar). */
  filters: SearchFilterId[];
};

export function parseSearchQuery(raw: string): ParsedSearch {
  let text = raw.toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ").trim();
  const filters = new Set<SearchFilterId>();
  for (const { re, filter } of INTENT_PHRASES) {
    const next = text.replace(re, " ");
    if (next !== text) filters.add(filter);
    text = next;
  }
  const terms = text.replace(/\s+/g, " ").trim();
  // "healthy" alone is still something to search for, not an empty query.
  return terms ? { terms, filters: [...filters] } : { terms: raw.trim().toLowerCase(), filters: [] };
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(?:ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function queryStems(terms: string): string[] {
  return words(terms)
    .filter((w) => !STOPWORDS.has(w))
    .map(stem);
}

/**
 * Every query word must appear in the product's name, brand or categories —
 * whole word or word start, plurals folded ("oreos" matches "Oreo"). Search
 * engines match loosely; this keeps "Cookies with oreo pieces" in and a random
 * popular product out.
 */
function matchesAllWords(product: ProductInfo, stems: string[]): boolean {
  if (stems.length === 0) return true;
  const haystack = words([product.name, product.brand ?? "", product.categories ?? ""].join(" ")).map(stem);
  const joined = haystack.join("");
  return stems.every((s) => haystack.some((w) => w.startsWith(s)) || (s.length >= 5 && joined.includes(s)));
}

/** Name words weigh more than category words: a product called "Oreo" beats one filed under oreo. */
export function nameMatchCount(product: ProductInfo, terms: string): number {
  const stems = queryStems(terms);
  const nameWords = words(`${product.name} ${product.brand ?? ""}`).map(stem);
  return stems.filter((s) => nameWords.some((w) => w.startsWith(s))).length;
}

/** OFF often has the same product several times (old/new barcode, a leading zero). Keep the first — the most scanned. */
function dedupe(products: ProductInfo[]): ProductInfo[] {
  const seenCodes = new Set<string>();
  const seenNames = new Set<string>();
  return products.filter((p) => {
    const code = canonicalBarcodeKey(p.barcode) || p.barcode.replace(/\D/g, "");
    const name = `${words(p.brand ?? "").join(" ")}|${words(p.name).map(stem).join(" ")}`;
    if (!code || seenCodes.has(code) || seenNames.has(name)) return false;
    seenCodes.add(code);
    seenNames.add(name);
    return true;
  });
}

// ── Loading a complete page ──────────────────────────────────────────────────

function after<T>(ms: number, value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

// Shared across batches and the background warm-up, so a product is read and a photo
// downloaded once even when both ask for it.
const recordReads = new Map<string, Promise<ProductInfo | null>>();
const photoLoads = new Map<string, Promise<boolean>>();

function warmPhoto(url: string): Promise<boolean> {
  let load = photoLoads.get(url);
  if (!load) {
    load = Image.prefetch(url, "memory-disk").catch(() => false);
    photoLoads.set(url, load);
    if (photoLoads.size > 300) photoLoads.delete(photoLoads.keys().next().value as string);
  }
  return load;
}

function displayUrl(url: string | undefined): string | undefined {
  return normalizeOffImageUrl(url) ?? url;
}

/**
 * The full lookup (OFF + USDA, then fallbacks) runs a few at a time and can take
 * several seconds each, which is why scores used to trickle in. OFF's product
 * endpoint alone answers in ~1.5s; a record with label nutrition and ingredients
 * is as good as the full lookup and becomes canonical directly. Only incomplete
 * ones take the slow path.
 */
async function recordFor(barcode: string, deadline: number, sharedHit = false): Promise<ProductInfo | null> {
  const cached = getCachedCanonicalProduct(barcode);
  if (cached || recentlyFailed(barcode)) return cached;
  const key = canonicalBarcodeKey(barcode) || barcode;
  let read = recordReads.get(key);
  // The shared cache already gave us OFF's record and it wasn't complete: reading OFF
  // again would return the same thing, so go straight to the full lookup.
  if (!read && sharedHit) read = Promise.resolve(null);
  if (!read) {
    read = lookupOffProductByBarcode(barcode, OFF_FAST_TIMEOUT_MS)
      .then((off) => (off ? adoptCanonicalProduct({ ...off, barcode }) : null))
      .catch(() => null)
      .finally(() => recordReads.delete(key));
    recordReads.set(key, read);
  }
  const fast = await read;
  if (fast) return fast;
  if (recentlyFailed(barcode)) return null;
  return resolveCanonicalProduct(barcode, null, { timeoutMs: Math.max(0, deadline - Date.now()) })
    .then((p) => (p && getCachedCanonicalProduct(barcode)) ?? null)
    .catch(() => null);
}

/** Resolve each hit to its canonical record and warm its photo, all hits at once. */
async function completeBatch(hits: ProductInfo[]): Promise<SearchResult[]> {
  await hydrateCanonicalProducts();
  const deadline = Date.now() + RECORD_BUDGET_MS;
  // Start every photo while the records load.
  for (const hit of hits) {
    const hitUrl = displayUrl(hit.imageUrl);
    if (hitUrl) void warmPhoto(hitUrl);
  }
  // One query for every product someone has searched before, instead of an OFF read each.
  const needed = hits
    .map((h) => h.barcode)
    .filter(
      (b) => !getCachedCanonicalProduct(b) && !recentlyFailed(b) && !recordReads.has(canonicalBarcodeKey(b) || b),
    );
  const shared = await readSharedProducts(needed);
  for (const [barcode, info] of shared) adoptCanonicalProduct({ ...info, barcode });
  // The rest get cached on the server for the next person.
  fillSharedProducts(needed.filter((b) => !shared.has(b)));
  return Promise.all(
    hits.map(async (hit): Promise<SearchResult> => {
      const record = await recordFor(hit.barcode, deadline, shared.has(hit.barcode));
      // Keep the search hit's photo when the record has none.
      const product = record ? { ...record, imageUrl: record.imageUrl ?? hit.imageUrl } : hit;
      const url = displayUrl(product.imageUrl);
      if (url) await Promise.race([warmPhoto(url), after(PHOTO_BUDGET_MS, false)]);
      // `batch` is set from the page's position once it lands in the list.
      return { barcode: hit.barcode, product: { ...product, imageUrl: url }, resolved: record !== null, batch: 0 };
    }),
  );
}

/**
 * Diet filters the search engine can apply itself, as OFF label tags. Asking the
 * engine for "granola" + no-added-sugar label returns dozens of real matches,
 * where filtering a page of popular granolas on the phone leaves one or two.
 * Labels are what the maker claims, so the ingredient check on the phone still
 * has the last word. "top" is a Gutsy score, which only the app knows.
 */
const LABEL_CLAUSES: Partial<Record<SearchFilterId, string>> = {
  noAddedSugar: '(labels_tags:"en:no-added-sugar" OR labels_tags:"en:sugar-free")',
  glutenFree: '(labels_tags:"en:no-gluten" OR labels_tags:"en:gluten-free")',
  // Not "en:no-lactose": lactose-free milk and cheese are still dairy.
  dairyFree: '(labels_tags:"en:dairy-free" OR labels_tags:"en:vegan" OR labels_tags:"en:no-milk")',
};

/** The engine clause for these filters, or "" when none of them has a label. */
export function labelClause(filters: SearchFilterId[]): string {
  return [...new Set(filters)]
    .sort()
    .map((f) => LABEL_CLAUSES[f])
    .filter(Boolean)
    .join(" ");
}

/**
 * Where the next batch comes from: labelled matches first (once they run out the
 * plain search continues; labels are sparse), engine page, offset in that page.
 */
type PageParam = { labeled: boolean; page: number; offset: number };
type SearchPage = { results: SearchResult[]; next: PageParam | null };

async function findHits(
  terms: string,
  page: number,
  clause: string,
): Promise<{ hits: ProductInfo[]; hasMore: boolean }> {
  try {
    const { products, pageCount } = await searchOFFFullText(terms, { page, pageSize: PAGE_SIZE, clause });
    return { hits: products, hasMore: page < pageCount };
  } catch (error) {
    // Full-text search is down or throttled: the classic CGI search still honours the words
    // (not the labels; the phone-side filter covers those).
    if (clause) return { hits: [], hasMore: false };
    const products = await searchOFFByTerm(terms, PAGE_SIZE, null, {
      page,
      host: "us",
      preferEnglish: true,
      preferCgi: true,
    });
    if (products.length === 0 && page === 1) throw error;
    return { hits: products, hasMore: products.length >= PAGE_SIZE };
  }
}

type EnginePage = { matched: ProductInfo[]; hasMore: boolean };
// One engine request feeds two batches (and the warm-up): keep it for a few minutes.
const enginePages = new Map<string, { at: number; page: Promise<EnginePage> }>();
const ENGINE_PAGE_TTL_MS = 5 * 60_000;

function enginePage(terms: string, clause: string, param: PageParam): Promise<EnginePage> {
  const key = `${terms}|${param.labeled ? clause : ""}|${param.page}`;
  const kept = enginePages.get(key);
  if (kept && Date.now() - kept.at < ENGINE_PAGE_TTL_MS) return kept.page;
  const page = (async (): Promise<EnginePage> => {
    const stems = queryStems(terms);
    const { hits, hasMore } = await findHits(terms, param.page, param.labeled ? clause : "");
    let matched = hits.filter((p) => matchesAllWords(p, stems));
    // USDA only when OFF really has little: it's slower and its photos are sparse.
    if (!param.labeled && param.page === 1 && matched.length < USDA_FALLBACK_THRESHOLD) {
      const usda = await searchUsdaByQuery(terms, 10).catch(() => [] as ProductInfo[]);
      matched = [...matched, ...usda.filter((p) => matchesAllWords(p, stems))];
    }
    return { matched: dedupe(matched), hasMore };
  })();
  page.catch(() => enginePages.delete(key));
  enginePages.set(key, { at: Date.now(), page });
  if (enginePages.size > 40) enginePages.delete(enginePages.keys().next().value as string);
  return page;
}

function batchSize(param: PageParam, clause: string): number {
  const first = param.page === 1 && param.offset === 0 && param.labeled === Boolean(clause);
  return first ? FIRST_BATCH : BATCH;
}

function nextParam(param: PageParam, size: number, source: EnginePage): PageParam | null {
  if (param.offset + size < source.matched.length) return { ...param, offset: param.offset + size };
  if (source.hasMore) return { labeled: param.labeled, page: param.page + 1, offset: 0 };
  return param.labeled ? { labeled: false, page: 1, offset: 0 } : null;
}

function notSeen(products: ProductInfo[], seen: Set<string>): ProductInfo[] {
  return products.filter((p) => !seen.has(canonicalBarcodeKey(p.barcode) || p.barcode));
}

/** Read the next batch's records and photos ahead of time, so scrolling finds it ready. */
async function warmBatch(terms: string, clause: string, param: PageParam, seen: Set<string>): Promise<void> {
  const source = await enginePage(terms, clause, param);
  const hits = notSeen(source.matched.slice(param.offset, param.offset + batchSize(param, clause)), seen);
  await completeBatch(hits);
}

async function fetchProductBatch(
  terms: string,
  clause: string,
  param: PageParam,
  seen: Set<string>,
): Promise<SearchPage> {
  let at: PageParam | null = param;
  // Skip over batches that turn out empty (everything already shown) instead of returning nothing.
  for (let hops = 0; at && hops < 4; hops++) {
    const source = await enginePage(terms, clause, at);
    const size = batchSize(at, clause);
    const hits = notSeen(source.matched.slice(at.offset, at.offset + size), seen);
    const next = nextParam(at, size, source);
    if (hits.length > 0 || !next) {
      const results = await completeBatch(hits);
      if (next) {
        const shown = new Set(seen);
        for (const r of results) shown.add(canonicalBarcodeKey(r.barcode) || r.barcode);
        void warmBatch(terms, clause, next, shown).catch(() => undefined);
      }
      return { results, next };
    }
    at = next;
  }
  return { results: [], next: at };
}

async function fetchBarcodeProduct(barcode: string): Promise<SearchResult | null> {
  const product = await resolveCanonicalProduct(barcode);
  if (!product) return null;
  const url = normalizeOffImageUrl(product.imageUrl) ?? product.imageUrl;
  if (url) await Promise.race([Image.prefetch(url, "memory-disk").catch(() => false), after(PHOTO_BUDGET_MS, false)]);
  return { barcode, product: { ...product, imageUrl: url }, resolved: true, batch: 0 };
}

export type ProductSearchResult = {
  results: SearchResult[];
  /** What the query was understood as (search words + diet filters). */
  parsed: ParsedSearch;
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  isBarcode: boolean;
  error: Error | null;
  refetch: () => void;
};

/**
 * @param filters chips switched on in the screen; together with the diet words in
 * the query they narrow the search on the engine, not just on the phone.
 */
export function useProductSearchQuery(query: string, filters: SearchFilterId[] = []): ProductSearchResult {
  const trimmed = query.trim();
  const isBarcode = BARCODE_RE.test(trimmed);
  const parsed = useMemo(() => parseSearchQuery(trimmed), [trimmed]);
  const clause = labelClause([...parsed.filters, ...filters]);

  const barcodeQuery = useQuery({
    queryKey: ["productSearch", "barcode", trimmed],
    queryFn: () => fetchBarcodeProduct(trimmed),
    enabled: isBarcode,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: shouldRetryQuery,
  });

  const textQuery = useInfiniteQuery({
    // Keyed by words + engine filters: "granola no added sugar" and "granola" + the chip share results.
    queryKey: ["productSearch", "v3", parsed.terms, clause],
    queryFn: ({ pageParam, client, queryKey }) => {
      // Later batches skip products an earlier batch already showed (only earlier ones:
      // a refetch of the first batch must not count its own old results).
      const prev = client.getQueryData<{ pages: SearchPage[]; pageParams: PageParam[] }>(queryKey);
      const at = (prev?.pageParams ?? []).findIndex(
        (p) => p.labeled === pageParam.labeled && p.page === pageParam.page && p.offset === pageParam.offset,
      );
      const earlier = at >= 0 ? prev!.pages.slice(0, at) : (prev?.pages ?? []);
      const seen = new Set(earlier.flatMap((p) => p.results.map((r) => canonicalBarcodeKey(r.barcode) || r.barcode)));
      return fetchProductBatch(parsed.terms, clause, pageParam, seen);
    },
    initialPageParam: { labeled: Boolean(clause), page: 1, offset: 0 } as PageParam,
    getNextPageParam: (last: SearchPage) => last.next ?? undefined,
    // Tapping a chip re-asks the engine; keep today's list (filtered on the phone) up meanwhile.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === parsed.terms ? previous : undefined),
    enabled: !isBarcode && parsed.terms.length >= 2,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: shouldRetryQuery,
  });

  const textResults = useMemo(
    () => (textQuery.data?.pages ?? []).flatMap((p, batch) => p.results.map((r) => ({ ...r, batch }))),
    [textQuery.data],
  );

  if (isBarcode) {
    const hit = barcodeQuery.data ?? null;
    return {
      results: hit ? [hit] : [],
      parsed,
      isLoading: barcodeQuery.isLoading,
      isFetchingNextPage: false,
      hasNextPage: false,
      fetchNextPage: () => {},
      isBarcode: true,
      error: barcodeQuery.error as Error | null,
      refetch: () => {
        void barcodeQuery.refetch();
      },
    };
  }

  return {
    results: textResults,
    parsed,
    isLoading: textQuery.isLoading,
    isFetchingNextPage: textQuery.isFetchingNextPage,
    hasNextPage: textQuery.hasNextPage,
    fetchNextPage: () => {
      void textQuery.fetchNextPage();
    },
    isBarcode: false,
    error: textQuery.error as Error | null,
    refetch: () => {
      void textQuery.refetch();
    },
  };
}
