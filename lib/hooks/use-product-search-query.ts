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
import { fetchSharedProductsNow, readSharedProducts } from "@/lib/shared-product-cache";
import { suggestSpelling } from "@/lib/spelling";
import {
  lookupOffProductByBarcode,
  searchOFFByTerm,
  searchOFFFullText,
  searchUsdaByQuery,
  type ProductInfo,
} from "@/lib/product-lookup";
import { useInfiniteQuery, useQuery, type InfiniteData } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useMemo } from "react";

/**
 * One search result: the search engine's hit, shown the moment it arrives. Its
 * score comes later from the canonical record (see fillSearchRecords), the same
 * record the scan page scores.
 */
export type SearchResult = { barcode: string; product: ProductInfo; fromTypoSearch: boolean };

const BARCODE_RE = /^\d{8,13}$/;
/** Hits per request while typing: about one screen once duplicates are folded. */
const LIVE_PAGE_SIZE = 15;
/** Fewer real matches than this and a typo-tolerant search fills in. */
const TYPO_SEARCH_BELOW = 5;
/** USDA is slow (~1 s+): only when a search found nothing at all. */
const USDA_FALLBACK_THRESHOLD = 1;
/** A typed search should feel instant; a request this slow is dropped and the last list stays. */
const LIVE_TIMEOUT_MS = 6_000;
/** Caps on the wait for one product's record and sharp photo while filling scores. */
const RECORD_BUDGET_MS = 6_000;
const PHOTO_BUDGET_MS = 2_500;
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

/**
 * Same brand, same label nutrition and same first ingredients: one product sold under
 * several barcodes with different names ("Bueno" and "Bueno Crispy Creamy Chocolate
 * Bar"). Null until the record is loaded with enough data to compare.
 */
export function productRecordKey(p: ProductInfo): string | null {
  const n = p.nutrition ?? {};
  const nums = [n.calories, n.sugar_g, n.fat_g, n.protein_g];
  if (nums.some((v) => typeof v !== "number" || !Number.isFinite(v))) return null;
  const firstIngredients = words(p.ingredients ?? "").slice(0, 4).join(" ");
  if (!firstIngredients) return null;
  const brand = words(p.brand ?? "").map(stem).join(" ");
  if (!brand) return null;
  return `${brand}|${nums.map((v) => Math.round(v as number)).join(",")}|${p.nutrition_basis ?? "per_100g"}|${firstIngredients}`;
}

/** Loaded, but missing ingredients or label nutrition: it can't get a proper score. */
export function hasThinData(p: ProductInfo): boolean {
  const n = p.nutrition ?? {};
  const hasNutrition = [n.calories, n.sugar_g, n.fat_g, n.protein_g, n.carbs_g].some(
    (v) => typeof v === "number" && Number.isFinite(v),
  );
  return !p.ingredients?.trim() || !hasNutrition;
}

function after<T>(ms: number, value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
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

// ── Filling in scores and sharp photos ──────────────────────────────────────

const recordReads = new Map<string, Promise<ProductInfo | null>>();
const photoLoads = new Map<string, Promise<boolean>>();
const readyPhotos = new Set<string>();
const fillListeners = new Set<() => void>();
let notifyTimer: ReturnType<typeof setTimeout> | null = null;

/** Batches "a photo or record finished" into one re-render. */
function notifyFill(): void {
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    for (const listener of fillListeners) listener();
  }, 80);
}

export function subscribeSearchFill(listener: () => void): () => void {
  fillListeners.add(listener);
  return () => fillListeners.delete(listener);
}

function warmPhoto(url: string): Promise<boolean> {
  let load = photoLoads.get(url);
  if (!load) {
    load = Image.prefetch(url, "memory-disk")
      .then((ok) => {
        if (ok) {
          readyPhotos.add(url);
          notifyFill();
        }
        return ok;
      })
      .catch(() => false);
    photoLoads.set(url, load);
    if (photoLoads.size > 300) photoLoads.delete(photoLoads.keys().next().value as string);
  }
  return load;
}

/** The sharp photo is downloaded, so swapping to it won't flash an empty box. */
export function isSearchPhotoReady(url: string | undefined): boolean {
  return !!url && readyPhotos.has(url);
}

/**
 * Open the connection to the photo server before the first result needs it.
 * From far away the handshake alone is ~1 s; photos then share the one
 * connection (HTTP/2). expo-image has its own connection pool, so this goes
 * through expo-image, not fetch.
 */
export function warmUpSearchPhotos(): void {
  void Image.prefetch(
    "https://images.openfoodfacts.org/images/products/001/600/027/5263/front_en.77.100.jpg",
    "memory",
  ).catch(() => false);
}

export function searchDisplayUrl(url: string | undefined): string | undefined {
  return normalizeOffImageUrl(url) ?? url;
}

/**
 * OFF's product endpoint answers in ~1.5 s; a record with label nutrition and
 * ingredients is as good as the full lookup and becomes canonical directly.
 * Only incomplete ones take the slow path.
 */
async function recordFor(barcode: string, deadline: number, sharedHit = false): Promise<ProductInfo | null> {
  const cached = getCachedCanonicalProduct(barcode);
  if (cached || recentlyFailed(barcode)) return cached;
  const key = canonicalBarcodeKey(barcode) || barcode;
  let read = recordReads.get(key);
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

const filling = new Set<string>();

/**
 * Records our server fetched that lack ingredients or label nutrition. They'd never
 * get a proper score, so the row is tagged "Not enough data" at once instead of
 * waiting on a full lookup that can't do better.
 */
const thinRecords = new Map<string, ProductInfo>();

export function getThinSearchRecord(barcode: string): ProductInfo | null {
  return thinRecords.get(canonicalBarcodeKey(barcode) || barcode) ?? null;
}

/** Adopt a cached record as the product's canonical one, or remember it as thin. */
function takeShared(barcode: string, info: ProductInfo): void {
  const record = { ...info, barcode };
  if (hasThinData(record)) thinRecords.set(canonicalBarcodeKey(barcode) || barcode, record);
  else adoptCanonicalProduct(record);
}

/**
 * Load the canonical record (score) and sharp photo for results on screen.
 * Called once typing pauses, never per letter: OFF allows ~100 product reads a
 * minute. Products someone searched before come from our shared cache in one
 * query; the rest are read from OFF a few at a time and cached for the next person.
 */
export async function fillSearchRecords(hits: ProductInfo[]): Promise<void> {
  await hydrateCanonicalProducts();
  for (const hit of hits) {
    const url = searchDisplayUrl(hit.imageUrl);
    if (url) void warmPhoto(url);
  }
  const todo = hits.filter((h) => {
    const key = canonicalBarcodeKey(h.barcode) || h.barcode;
    if (filling.has(key)) return false;
    if (getThinSearchRecord(h.barcode)) return false;
    const cached = getCachedCanonicalProduct(h.barcode);
    if (cached) {
      const url = searchDisplayUrl(cached.imageUrl);
      if (url) void warmPhoto(url);
      return false;
    }
    return !recentlyFailed(h.barcode);
  });
  if (todo.length === 0) return;
  for (const h of todo) filling.add(canonicalBarcodeKey(h.barcode) || h.barcode);
  try {
    const needed = todo.map((h) => h.barcode);
    // At the same time: read what's already cached, and have our server fetch the
    // rest from OFF in one go (it isn't held to the phone's per-device limit; it
    // skips products it already has). Only what neither gets is read from OFF here.
    const fetching = fetchSharedProductsNow(needed).catch(() => new Map<string, ProductInfo>());
    const shared = await readSharedProducts(needed).catch(() => new Map<string, ProductInfo>());
    for (const [barcode, info] of shared) takeShared(barcode, info);
    if (shared.size > 0) notifyFill();
    const fetched = needed.every((b) => shared.has(b)) ? new Map<string, ProductInfo>() : await fetching;
    for (const b of shared.keys()) fetched.delete(b);
    for (const [barcode, info] of fetched) {
      takeShared(barcode, info);
      shared.set(barcode, info);
    }
    if (fetched.size > 0) notifyFill();
    const deadline = Date.now() + RECORD_BUDGET_MS;
    await Promise.all(
      todo.map(async (hit) => {
        const record = getThinSearchRecord(hit.barcode)
          ? null
          : await recordFor(hit.barcode, deadline, shared.has(hit.barcode));
        const url = searchDisplayUrl(record?.imageUrl);
        if (url) await Promise.race([warmPhoto(url), after(PHOTO_BUDGET_MS, false)]);
        notifyFill();
      }),
    );
  } finally {
    for (const h of todo) filling.delete(canonicalBarcodeKey(h.barcode) || h.barcode);
  }
}

/**
 * Diet filters the search engine can apply itself, as OFF label tags. Asking the
 * engine for "granola" + no-added-sugar label returns dozens of real matches,
 * where filtering a page of popular granolas on the phone leaves one or two.
 * Labels are what the maker claims, so the ingredient check on the phone still
 * has the last word. "top" is a Gutsy score, which only the app knows.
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
    .join(" ");
}

// ── Live search ─────────────────────────────────────────────────────────────

/**
 * Where the next page comes from: labelled matches first (once they run out the
 * plain search continues; labels are sparse), then the engine page.
 */
type PageParam = { labeled: boolean; page: number };
type LivePage = { hits: SearchResult[]; next: PageParam | null; didYouMean: string | null };

function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return !!signal?.aborted || (error instanceof Error && error.name === "AbortError");
}

async function engineSearch(
  terms: string,
  clause: string,
  page: number,
  signal: AbortSignal | undefined,
  mode: { prefix?: boolean; fuzzy?: boolean },
): Promise<{ hits: ProductInfo[]; hasMore: boolean }> {
  try {
    const { products, pageCount } = await searchOFFFullText(terms, {
      page,
      pageSize: LIVE_PAGE_SIZE,
      clause,
      signal,
      timeoutMs: LIVE_TIMEOUT_MS,
      ...mode,
    });
    return { hits: products, hasMore: page < pageCount };
  } catch (error) {
    if (isAbort(error, signal) || clause || mode.fuzzy) throw error;
    // Full-text search is down or throttled: the classic CGI search still honours
    // whole words (slower, so only as a fallback).
    const products = await searchOFFByTerm(terms, LIVE_PAGE_SIZE, null, {
      page,
      host: "us",
      preferEnglish: true,
      preferCgi: true,
    });
    if (products.length === 0 && page === 1) throw error;
    return { hits: products, hasMore: products.length >= LIVE_PAGE_SIZE };
  }
}

const asResults = (products: ProductInfo[], fromTypoSearch: boolean): SearchResult[] =>
  products.map((p) => ({ barcode: p.barcode, product: p, fromTypoSearch }));

export async function fetchLivePage(
  terms: string,
  clause: string,
  param: PageParam,
  signal?: AbortSignal,
): Promise<LivePage> {
  const stems = queryStems(terms);
  const typedWords = terms.split(" ").filter(Boolean);
  // Mid-word, the last word can be too short for the engine ("oreo t") or a word it
  // ignores ("peanut but"). Then search the finished words and narrow on the phone.
  const finished = typedWords.slice(0, -1).join(" ");
  const lastIsPartial = typedWords.length > 1 && typedWords[typedWords.length - 1].length < 2;
  const search = (words: string) =>
    engineSearch(words, param.labeled ? clause : "", param.page, signal, { prefix: true });
  let { hits, hasMore } = await search(lastIsPartial ? finished : terms);
  let matched = orderByMatch(dedupe(hits.filter((p) => matchesAllWords(p, stems))), terms);
  if (matched.length === 0 && !lastIsPartial && finished) {
    ({ hits, hasMore } = await search(finished));
    matched = orderByMatch(dedupe(hits.filter((p) => matchesAllWords(p, stems))), terms);
  }
  const next: PageParam | null = hasMore
    ? { labeled: param.labeled, page: param.page + 1 }
    : param.labeled
      ? { labeled: false, page: 1 }
      : null;

  const first = param.page === 1 && param.labeled === Boolean(clause);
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

  if (matched.length + extra.length < USDA_FALLBACK_THRESHOLD && !param.labeled) {
    const usda = await searchUsdaByQuery(terms, 10).catch(() => [] as ProductInfo[]);
    return { hits: asResults(usda.filter((p) => matchesAllWords(p, stems)), false), next: null, didYouMean };
  }
  return { hits: [...asResults(matched, false), ...asResults(extra, true)], next, didYouMean };
}

async function fetchBarcodeProduct(barcode: string): Promise<SearchResult | null> {
  const product = await resolveCanonicalProduct(barcode);
  if (!product) return null;
  const url = searchDisplayUrl(product.imageUrl);
  if (url) await Promise.race([warmPhoto(url), after(PHOTO_BUDGET_MS, false)]);
  return { barcode, product: { ...product, imageUrl: url }, fromTypoSearch: false };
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

/**
 * Search as you type. Each settled keystroke asks the engine (word-start match
 * on the last word), cancels the request for what was typed before, and shows
 * hits right away; scores fill in through fillSearchRecords.
 * @param filters chips switched on in the screen; together with the diet words
 * in the query they narrow the search on the engine, not just on the phone.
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
    queryKey: ["productSearch", "live-v1", parsed.terms, clause],
    queryFn: ({ pageParam, signal }) => fetchLivePage(parsed.terms, clause, pageParam, signal),
    initialPageParam: { labeled: Boolean(clause), page: 1 } as PageParam,
    getNextPageParam: (last: LivePage) => last.next ?? undefined,
    placeholderData: (previous) => narrowed(previous as LiveData | undefined, parsed.terms),
    enabled: !isBarcode && parsed.terms.length >= 2,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    // A typed search is replaced by the next keystroke; one quick retry at most.
    retry: (count, error) => count < 1 && shouldRetryQuery(count, error),
  });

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
    isUpdating: textQuery.isPlaceholderData && textQuery.isFetching,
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
