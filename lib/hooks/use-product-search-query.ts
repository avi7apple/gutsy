import type { SearchFilterId } from "@/components/discover/v2/SearchParts";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { resolveCanonicalProduct } from "@/lib/canonical-product";
import { shouldRetryQuery } from "@/lib/network-errors";
import { normalizeOffImageUrl } from "@/lib/off-image";
import { getStoredSearch, storeSearch } from "@/lib/search-cache-storage";
import { suggestSpelling } from "@/lib/spelling";
import { IngredientsUnavailableError, searchOFFByTerm, searchOFFFullText, type ProductInfo } from "@/lib/product-lookup";
import { useInfiniteQuery, useQuery, type InfiniteData } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

/**
 * One search result: the search engine's hit, shown the moment it arrives. The list
 * shows no score (that needs a lookup per product); the product page scores it.
 */
export type SearchResult = { barcode: string; product: ProductInfo; fromTypoSearch: boolean };

const BARCODE_RE = /^\d{8,13}$/;
/** Hits per request while typing: about one screen once duplicates are folded. */
const LIVE_PAGE_SIZE = 15;
/** Fewer real matches than this and a typo-tolerant search fills in. */
const TYPO_SEARCH_BELOW = 5;
/** A typed search should feel instant; a request this slow is dropped and the last list stays. */
const LIVE_TIMEOUT_MS = 6_000;

// ── Query understanding ──────────────────────────────────────────────────────

/** Diet phrases people type into the box, mapped to the filter chips they mean. */
const INTENT_PHRASES: { re: RegExp; filter: SearchFilterId | null }[] = [
  { re: /\b(?:no|without|zero)[\s-]+added[\s-]+sugars?\b/g, filter: "noAddedSugar" },
  { re: /\b(?:sugar[\s-]*free|unsweetened|no[\s-]+sugar)\b/g, filter: "noAddedSugar" },
  { re: /\b(?:dairy[\s-]*free|non[\s-]*dairy|no[\s-]+dairy|lactose[\s-]*free)\b/g, filter: "dairyFree" },
  { re: /\b(?:gluten[\s-]*free|no[\s-]+gluten)\b/g, filter: "glutenFree" },
  // Wishes, not product words: dropped so "healthy granola" searches granola.
  { re: /\b(?:healthy|healthiest|best|good for (?:my |your )?gut)\b/g, filter: null },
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
    if (next !== text && filter) filters.add(filter);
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

/** Pack sizes and counts in a name ("5.7 oz", "10 ct", "share pack"): the same product in another size. */
const SIZE_WORD_RE = /^(?:\d+(?:\.\d+)?(?:oz|g|kg|ml|l|lb|ct|pk|pack|count|x)?|oz|g|kg|ml|lb|ct|pk|pack|packs|count|share|sharing|bar|bars)$/;

/**
 * A product's identity for spotting duplicates: brand words, then its name without
 * the brand repeated and without pack sizes. "kinder bueno" by Kinder and "bueno" by
 * Kinder are one product; "Bueno Mini" stays its own.
 */
export function productNameKey(p: Pick<ProductInfo, "name" | "brand">): string {
  const brand = words(p.brand ?? "").map(stem);
  const brandSet = new Set(brand);
  const name = words(p.name)
    .map(stem)
    .filter((w) => !brandSet.has(w) && !SIZE_WORD_RE.test(w) && !STOPWORDS.has(w));
  return `${brand.join(" ")}|${name.join(" ")}`;
}

/** OFF often has the same product several times (old/new barcode, a leading zero). Keep the first — the most scanned. */
function dedupe(products: ProductInfo[]): ProductInfo[] {
  const seenCodes = new Set<string>();
  const seenNames = new Set<string>();
  return products.filter((p) => {
    const code = canonicalBarcodeKey(p.barcode) || p.barcode.replace(/\D/g, "");
    const name = productNameKey(p);
    if (!code || seenCodes.has(code) || seenNames.has(name)) return false;
    seenCodes.add(code);
    seenNames.add(name);
    return true;
  });
}

// ── Query matching ──────────────────────────────────────────────────────────

/** True when every typed word starts a word of the product's name, brand or categories. */
export function productMatchesQuery(product: Pick<ProductInfo, "name" | "brand" | "categories">, terms: string): boolean {
  return matchesAllWords(product as ProductInfo, queryStems(terms));
}

/** Products named for every typed word first; otherwise the engine's order (most scanned first). */
function orderByMatch(products: ProductInfo[], terms: string): ProductInfo[] {
  const wanted = queryStems(terms).length;
  return products
    .map((p, i) => ({ p, i, exact: nameMatchCount(p, terms) >= wanted }))
    .sort((a, b) => (a.exact === b.exact ? a.i - b.i : a.exact ? -1 : 1))
    .map((x) => x.p);
}

export function searchDisplayUrl(url: string | undefined): string | undefined {
  return normalizeOffImageUrl(url) ?? url;
}

/** Only what the list can show finished: a name, a photo and an ingredient list. */
function isShowable(p: ProductInfo): boolean {
  return Boolean(p.name?.trim() && p.imageUrl && p.ingredients?.trim());
}

/**
 * Diet filters the search engine can apply itself, as OFF label tags. Asking the
 * engine for "granola" + no-added-sugar label returns dozens of real matches,
 * where filtering a page of popular granolas on the phone leaves one or two.
 * Labels are what the maker claims, so the ingredient check on the phone still
 * has the last word.
 */
const LABEL_CLAUSES: Partial<Record<SearchFilterId, string>> = {
  noAddedSugar: '(labels:"en:no-added-sugar" OR labels:"en:sugar-free")',
  glutenFree: '(labels:"en:no-gluten" OR labels:"en:gluten-free")',
  // Not "en:no-lactose": lactose-free milk and cheese are still dairy.
  dairyFree: '(labels:"en:dairy-free" OR labels:"en:vegan" OR labels:"en:no-milk")',
};

/** The engine clause for these filters, or "" when none of them has a label. */
export function labelClause(filters: SearchFilterId[]): string {
  return [...new Set(filters)]
    .sort()
    .map((f) => LABEL_CLAUSES[f])
    .filter(Boolean)
    .join(" AND ");
}

// ── Live search ─────────────────────────────────────────────────────────────

/**
 * Where results come from, in order: US products first, then English-label
 * products sold elsewhere. With a diet filter, labelled matches come before
 * plain ones (labels are sparse) — each in that US-then-elsewhere order.
 */
type Step = { labeled: boolean; market: "only" | "outside" };
type PageParam = { step: number; page: number };
type LivePage = { hits: SearchResult[]; next: PageParam | null; didYouMean: string | null };

function stepsFor(clause: string): Step[] {
  const plain: Step[] = [
    { labeled: false, market: "only" },
    { labeled: false, market: "outside" },
  ];
  return clause ? [{ labeled: true, market: "only" }, { labeled: true, market: "outside" }, ...plain] : plain;
}

function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return !!signal?.aborted || (error instanceof Error && error.name === "AbortError");
}

async function engineSearch(
  terms: string,
  clause: string,
  page: number,
  signal: AbortSignal | undefined,
  mode: { prefix?: boolean; fuzzy?: boolean; market?: "only" | "outside" },
): Promise<{ hits: ProductInfo[]; hasMore: boolean }> {
  try {
    const { products, pageCount } = await searchOFFFullText(terms, {
      page,
      pageSize: LIVE_PAGE_SIZE,
      clause,
      signal,
      timeoutMs: LIVE_TIMEOUT_MS,
      complete: true,
      ...mode,
    });
    return { hits: products.filter(isShowable), hasMore: page < pageCount };
  } catch (error) {
    if (isAbort(error, signal) || clause || mode.fuzzy || mode.market === "outside") throw error;
    // Full-text search is down or throttled: the classic CGI search still honours
    // whole words (slower, so only as a fallback). It can't filter for finished
    // products, so the phone does.
    const products = await searchOFFByTerm(terms, LIVE_PAGE_SIZE, null, {
      page,
      host: "us",
      preferEnglish: true,
      preferCgi: true,
    });
    if (products.length === 0 && page === 1) throw error;
    return { hits: products.filter(isShowable), hasMore: products.length >= LIVE_PAGE_SIZE };
  }
}

const asResults = (products: ProductInfo[], fromTypoSearch: boolean): SearchResult[] =>
  products.map((p) => ({ barcode: p.barcode, product: p, fromTypoSearch }));

/** The words to send: mid-word, a last word too short for the engine is matched on the phone instead. */
function engineTerms(terms: string): { send: string; finished: string; lastIsPartial: boolean } {
  const typed = terms.split(" ").filter(Boolean);
  const finished = typed.slice(0, -1).join(" ");
  const lastIsPartial = typed.length > 1 && typed[typed.length - 1].length < 2;
  return { send: lastIsPartial ? finished : terms, finished, lastIsPartial };
}

/** Enough rows to fill the screen: show them rather than wait for the products sold outside the US. */
const ENOUGH_TO_SHOW = 8;
/** Outside pages asked for along with page one but not waited for: the next page picks them up. */
const askedAhead = new Map<string, Promise<{ hits: ProductInfo[]; hasMore: boolean } | null>>();
const MAX_ASKED_AHEAD = 5;

export async function fetchLivePage(
  terms: string,
  clause: string,
  param: PageParam,
  signal?: AbortSignal,
): Promise<LivePage> {
  const steps = stepsFor(clause);
  const stems = queryStems(terms);
  const { send, finished, lastIsPartial } = engineTerms(terms);
  const run = (words: string, step: Step, page: number) =>
    engineSearch(words, step.labeled ? clause : "", page, signal, { prefix: true, market: step.market });
  const keep = (hits: ProductInfo[]) => orderByMatch(dedupe(hits.filter((p) => matchesAllWords(p, stems))), terms);
  const after = (step: number, hasMore: boolean, page: number): PageParam | null =>
    hasMore ? { step, page: page + 1 } : step + 1 < steps.length ? { step: step + 1, page: 1 } : null;

  const step = steps[param.step];
  // The first page asks for the US and the rest of the world at once: a search with
  // only a couple of US products still fills the screen in one round trip.
  const pairedOutside = param.page === 1 && step.market === "only" ? steps[param.step + 1] : undefined;
  const outsideCall = pairedOutside?.market === "outside" ? run(send, pairedOutside, 1).catch(() => null) : null;

  const aheadKey = `${terms}|${clause}`;
  const ahead = param.page === 1 && step.market === "outside" ? askedAhead.get(aheadKey) : undefined;
  askedAhead.delete(aheadKey);
  let { hits, hasMore } = (await ahead) ?? (await run(send, step, param.page));
  let matched = keep(hits);
  if (matched.length === 0 && !lastIsPartial && finished && param.page === 1) {
    ({ hits, hasMore } = await run(finished, step, param.page));
    matched = keep(hits);
  }
  let next = after(param.step, hasMore, param.page);

  // The US list ended on this page: add the paired outside page and continue after it.
  if (outsideCall && !hasMore && matched.length >= ENOUGH_TO_SHOW) {
    askedAhead.set(aheadKey, outsideCall);
    if (askedAhead.size > MAX_ASKED_AHEAD) askedAhead.delete(askedAhead.keys().next().value as string);
    return { hits: asResults(matched, false), next, didYouMean: null };
  }
  const outside = outsideCall && !hasMore ? await outsideCall : null;
  if (!hasMore && outside) {
    const shown = new Set(matched.map((p) => canonicalBarcodeKey(p.barcode) || p.barcode));
    const extra = keep(outside.hits).filter((p) => !shown.has(canonicalBarcodeKey(p.barcode) || p.barcode));
    matched = dedupe([...matched, ...extra]);
    next = after(param.step + 1, outside.hasMore, 1);
  }

  const first = param.step === 0 && param.page === 1;
  if (!first || matched.length >= TYPO_SEARCH_BELOW) {
    return { hits: asResults(matched, false), next, didYouMean: null };
  }

  // Few real matches: maybe a typo. Words are allowed one edit each.
  let didYouMean: string | null = null;
  let extra: ProductInfo[] = [];
  try {
    const fuzzy = await engineSearch(terms, "", 1, signal, { fuzzy: true });
    didYouMean = suggestSpelling(terms, fuzzy.hits);
    if (didYouMean) {
      const fixedStems = queryStems(didYouMean);
      extra = orderByMatch(dedupe(fuzzy.hits.filter((p) => matchesAllWords(p, fixedStems))), didYouMean);
    }
  } catch (error) {
    if (isAbort(error, signal)) throw error;
  }
  const shown = new Set(matched.map((p) => canonicalBarcodeKey(p.barcode) || p.barcode));
  extra = dedupe([...matched, ...extra]).filter((p) => !shown.has(canonicalBarcodeKey(p.barcode) || p.barcode));
  return { hits: [...asResults(matched, false), ...asResults(extra, true)], next, didYouMean };
}

async function fetchBarcodeProduct(barcode: string): Promise<SearchResult | null> {
  // Ingredients didn't load: still list the product by name, just without a score.
  const product = await resolveCanonicalProduct(barcode).catch((error) => {
    if (error instanceof IngredientsUnavailableError && error.product) return error.product;
    throw error;
  });
  if (!product) return null;
  return { barcode, product: { ...product, imageUrl: searchDisplayUrl(product.imageUrl) }, fromTypoSearch: false };
}

export type ProductSearchResult = {
  results: SearchResult[];
  /** What the query was understood as (search words + diet filters). */
  parsed: ParsedSearch;
  /** Nothing to show yet for this query (no earlier list to narrow either). */
  isLoading: boolean;
  /** A request for the typed text is still out; the list on screen is from a shorter query. */
  isUpdating: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  isBarcode: boolean;
  /** A corrected spelling the typo search found ("cherios" → "cheerios"). */
  didYouMean: string | null;
  error: Error | null;
  refetch: () => void;
};

type LiveData = InfiniteData<LivePage, PageParam>;

/** Earlier results narrowed on the phone to what's typed now, shown while the new request runs. */
function narrowed(previous: LiveData | undefined, terms: string): LiveData | undefined {
  const page = previous?.pages[0];
  if (!page) return undefined;
  const stems = queryStems(terms);
  const hits = previous!.pages.flatMap((p) => p.hits).filter((r) => matchesAllWords(r.product, stems));
  if (hits.length === 0) return undefined;
  return { pages: [{ hits, next: null, didYouMean: null }], pageParams: [previous!.pageParams[0]] };
}

const SEARCH_KEY_VERSION = "live-v2";

/**
 * Search as you type. Each settled keystroke asks the engine (word-start match on
 * the last word), cancels the request for what was typed before, and shows hits
 * right away. A search made on this phone before shows its saved first page at
 * once while the fresh one loads.
 * @param filters chips switched on in the screen; together with the diet words
 * in the query they narrow the search on the engine, not just on the phone.
 */
export function useProductSearchQuery(query: string, filters: SearchFilterId[] = []): ProductSearchResult {
  const trimmed = query.trim();
  const isBarcode = BARCODE_RE.test(trimmed);
  const parsed = useMemo(() => parseSearchQuery(trimmed), [trimmed]);
  const clause = labelClause([...parsed.filters, ...filters]);
  const storeKey = `${SEARCH_KEY_VERSION}|${parsed.terms}|${clause}`;

  const barcodeQuery = useQuery({
    queryKey: ["productSearch", "barcode", trimmed],
    queryFn: () => fetchBarcodeProduct(trimmed),
    enabled: isBarcode,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: shouldRetryQuery,
  });

  const stored = getStoredSearch(storeKey);
  const textQuery = useInfiniteQuery({
    queryKey: ["productSearch", SEARCH_KEY_VERSION, parsed.terms, clause],
    queryFn: ({ pageParam, signal }) => fetchLivePage(parsed.terms, clause, pageParam, signal),
    initialPageParam: { step: 0, page: 1 } as PageParam,
    getNextPageParam: (last: LivePage) => last.next ?? undefined,
    initialData: stored
      ? { pages: [stored.page as LivePage], pageParams: [{ step: 0, page: 1 } as PageParam] }
      : undefined,
    // A saved page shows at once but is always refreshed in the background.
    initialDataUpdatedAt: stored ? 0 : undefined,
    placeholderData: (previous) => narrowed(previous as LiveData | undefined, parsed.terms),
    enabled: !isBarcode && parsed.terms.length >= 2,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    // A typed search is replaced by the next keystroke; one quick retry at most.
    retry: (count, error) => count < 1 && shouldRetryQuery(count, error),
  });

  // Save the first page of a real (not placeholder) answer for next time.
  const firstPage = textQuery.isPlaceholderData ? undefined : textQuery.data?.pages[0];
  useEffect(() => {
    if (firstPage && firstPage.hits.length > 0 && textQuery.isFetchedAfterMount) storeSearch(storeKey, firstPage);
  }, [firstPage, storeKey, textQuery.isFetchedAfterMount]);

  const textResults = useMemo(() => {
    const seen = new Set<string>();
    const seenNames = new Set<string>();
    const out: SearchResult[] = [];
    for (const page of textQuery.data?.pages ?? []) {
      for (const r of page.hits) {
        // Each page is deduped on its own; the same product can come back on a later page.
        const key = canonicalBarcodeKey(r.barcode) || r.barcode;
        const name = productNameKey(r.product);
        if (seen.has(key) || seenNames.has(name)) continue;
        seen.add(key);
        seenNames.add(name);
        out.push({ ...r, product: { ...r.product, imageUrl: searchDisplayUrl(r.product.imageUrl) } });
      }
    }
    return out;
  }, [textQuery.data]);

  if (isBarcode) {
    const hit = barcodeQuery.data ?? null;
    return {
      results: hit ? [hit] : [],
      parsed,
      isLoading: barcodeQuery.isLoading,
      isUpdating: false,
      isFetchingNextPage: false,
      hasNextPage: false,
      fetchNextPage: () => {},
      isBarcode: true,
      didYouMean: null,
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
    isUpdating: (textQuery.isPlaceholderData || Boolean(stored)) && textQuery.isFetching && !textQuery.isFetchingNextPage,
    isFetchingNextPage: textQuery.isFetchingNextPage,
    hasNextPage: textQuery.hasNextPage,
    fetchNextPage: () => {
      void textQuery.fetchNextPage();
    },
    isBarcode: false,
    didYouMean: textQuery.isPlaceholderData ? null : (textQuery.data?.pages[0]?.didYouMean ?? null),
    error: textQuery.error as Error | null,
    refetch: () => {
      void textQuery.refetch();
    },
  };
}
