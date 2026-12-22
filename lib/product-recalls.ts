/**
 * Product recall lookup via the openFDA Food Enforcement API.
 *
 * Endpoint: https://api.fda.gov/food/enforcement.json
 * Coverage: US FDA-regulated food recalls (2004–present, updated weekly).
 * Does NOT cover USDA meat/poultry recalls or lawsuits.
 *
 * Matching strategy (in order of confidence):
 *   1. Barcode/UPC found in the recall's `code_info` OR `product_description`
 *      field. Both 12-digit (UPC-A) and 13-digit (EAN, leading-zero) variants
 *      are searched because FDA and Open Food Facts store them inconsistently.
 *   2. Brand matched to `recalling_firm` AND product name tokens in
 *      `product_description`.
 *
 * Results map to three states so the UI never overclaims safety:
 *   - "found"   → an active FDA recall matched this product
 *   - "clear"   → searched FDA data, no active recall matched
 *   - "unknown" → could not check (no key, request failed, nothing to search)
 */

import { buildRecallHealthCopy } from "@/lib/recall-health-copy";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { compareProduct } from "@/lib/recall-detail-model";
import {
  getFirmSearchTermsForBrand,
  normalizeFirmKey,
  resolveConsumerBrandName,
  resolveLogoKey,
} from "@/lib/brand-name-map";
import { hasBrandReportProductImage } from "@/lib/logo-assets";
import {
  FAMOUS_FIRM_SEARCH_TERMS,
  rankBrandReportsByFame,
  resolveFamousDisplayName,
  selectFamousBrandReports,
} from "@/lib/brand-fame";
import { enrichBrandReportsWithProductImages } from "@/lib/recall-detail-params";
import {
  getCuratedHomeBrandReports,
  HOME_BRAND_REPORT_COUNT,
  mergeLiveIntoCuratedHomeReports,
} from "@/lib/home-brand-reports";

const OPENFDA_KEY = process.env.EXPO_PUBLIC_OPENFDA_API_KEY ?? "";
const ENFORCEMENT_URL = "https://api.fda.gov/food/enforcement.json";
export const FDA_RECALLS_PAGE =
  "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts";
const REQUEST_TIMEOUT_MS = 8_000;

export type RecallStatus = "found" | "clear" | "unknown";

export interface RecallDetails {
  reason: string;
  firm: string;
  date: string;
  classification: string;
  status: string;
  recallNumber: string;
  /** @deprecated Use sourceUrl instead */
  url: string;
  productDescription: string;
  distributionPattern: string;
  codeInfo: string;
  productQuantity: string;
  voluntaryMandated: string;
  reportDate: string;
  /** When the FDA closed the recall (formatted like date); empty while it is ongoing. */
  terminationDate?: string;
  healthRiskSummary: string;
  classificationSummary: string;
  sourceUrl: string;
}

export interface RecallCheckResult {
  status: RecallStatus;
  details?: RecallDetails;
  /**
   * Present only when status is "clear": this exact product/brand matched a
   * *past* FDA recall that has since been terminated. Lets the UI say "no
   * active recall, but recalled before" instead of implying a clean history.
   */
  history?: RecallDetails;
  /**
   * Present only when status is "found": how the match was made.
   *   "upc"  → the scanned barcode appears in the FDA recall record (exact product)
   *   "name" → matched by brand/product name (same product family, not a confirmed unit match)
   */
  matchKind?: "upc" | "name";
}

export interface RecallCheckParams {
  barcode?: string;
  productName: string;
  brandName: string;
  /**
   * Checked ahead of time, nobody is waiting. Sent without our FDA key, so it counts
   * against this phone's own allowance (by IP address) and not the one all users share.
   */
  background?: boolean;
}

const recallCache = new Map<string, { result: RecallCheckResult; ts: number }>();
// The FDA publishes this data weekly, so half a day on the phone is still fresh.
const RECALL_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
/** A check that failed is tried again soon. */
const RECALL_UNKNOWN_TTL_MS = 60 * 1000;
const RECALL_STORAGE_KEY = "gutsy:recall-checks:v1";
const MAX_STORED_RECALLS = 400;
const recallInflight = new Map<string, Promise<RecallCheckResult>>();
/**
 * Bump this when matching logic changes so:
 *   - in-memory cached results from the old version are dropped (different cache key)
 *   - stored productInsight recall fields in the DB are ignored and re-checked live
 */
export const RECALL_MATCH_VERSION = 2;

type RecallStorage = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };

/** Null in scripts that run without the app. */
function recallStorage(): RecallStorage | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@react-native-async-storage/async-storage").default as RecallStorage;
  } catch {
    return null;
  }
}

let recallsLoaded: Promise<void> | null = null;
let recallsSaveTimer: ReturnType<typeof setTimeout> | null = null;

/** Results from earlier sessions, so reopening the app doesn't ask the FDA again. */
function loadStoredRecalls(): Promise<void> {
  if (!recallsLoaded) {
    recallsLoaded = (async () => {
      try {
        const raw = await recallStorage()?.getItem(RECALL_STORAGE_KEY);
        const rows = raw ? (JSON.parse(raw) as [string, { result: RecallCheckResult; ts: number }][]) : [];
        for (const [key, entry] of rows) {
          if (Date.now() - entry.ts < RECALL_CACHE_TTL_MS && !recallCache.has(key)) recallCache.set(key, entry);
        }
      } catch {
        /* start empty */
      }
    })();
  }
  return recallsLoaded;
}

function saveRecallsSoon(): void {
  if (recallsSaveTimer) return;
  recallsSaveTimer = setTimeout(() => {
    recallsSaveTimer = null;
    const rows = [...recallCache].filter(([, e]) => e.result.status !== "unknown").slice(-MAX_STORED_RECALLS);
    void recallStorage()?.setItem(RECALL_STORAGE_KEY, JSON.stringify(rows)).catch(() => undefined);
  }, 1_000);
}

function rememberRecall(key: string, result: RecallCheckResult): RecallCheckResult {
  if (key) {
    recallCache.delete(key);
    recallCache.set(key, { result, ts: Date.now() });
    if (result.status !== "unknown") saveRecallsSoon();
  }
  return result;
}

/** Warm recall cache before scan-result navigation. */
export function prefetchProductRecall(params: RecallCheckParams): void {
  void checkProductRecall(params);
}

interface EnforcementRecord {
  status?: string;
  classification?: string;
  product_description?: string;
  reason_for_recall?: string;
  recalling_firm?: string;
  recall_number?: string;
  recall_initiation_date?: string;
  report_date?: string;
  termination_date?: string;
  code_info?: string;
  distribution_pattern?: string;
  product_quantity?: string;
  voluntary_mandated?: string;
}

const GENERIC_TOKENS = new Set([
  "the",
  "and",
  "with",
  "for",
  "from",
  "scanned",
  "product",
  "unknown",
  "brand",
  "original",
  "pack",
  "size",
  "flavor",
  "flavored",
]);

/**
 * Returns the UPC/EAN variants worth searching. FDA `code_info` usually carries
 * the 12-digit UPC-A while Open Food Facts hands us a 13-digit EAN with a
 * leading zero, so we search both forms (and a 14-digit GTIN if present).
 */
function barcodeVariants(barcode: string): string[] {
  const digits = (barcode || "").replace(/\D/g, "");
  if (digits.length < 8) return [];

  const variants = new Set<string>([digits]);
  if (digits.length === 13 && digits.startsWith("0")) {
    variants.add(digits.slice(1)); // 13-digit EAN -> 12-digit UPC-A
  }
  if (digits.length === 12) {
    variants.add("0" + digits); // 12-digit UPC-A -> 13-digit EAN
  }
  if (digits.length === 14 && digits.startsWith("0")) {
    variants.add(digits.slice(1));
    variants.add(digits.slice(2));
  }
  return [...variants];
}

function significantTokens(name: string): string[] {
  return (name || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !GENERIC_TOKENS.has(t))
    .sort((a, b) => b.length - a.length)
    .slice(0, 2);
}

function formatDate(raw: string | undefined): string {
  if (!raw || raw.length !== 8) return raw ?? "";
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

function buildUrl(searchExpr: string, limit: number, sort?: string, withKey = true): string {
  const keyParam = OPENFDA_KEY && withKey ? `&api_key=${OPENFDA_KEY}` : "";
  const sortParam = sort ? `&sort=${sort}` : "";
  return `${ENFORCEMENT_URL}?search=${searchExpr}&limit=${limit}${sortParam}${keyParam}`;
}

/**
 * Runs an enforcement query. openFDA returns HTTP 404 with a NOT_FOUND error
 * body when there are simply no matches — that is treated as an empty result,
 * not a failure. Other non-OK responses throw so the caller falls back to
 * "unknown".
 */
async function queryEnforcement(
  searchExpr: string,
  limit = 5,
  sort?: string,
  withKey = true,
): Promise<EnforcementRecord[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(buildUrl(searchExpr, limit, sort, withKey), {
      signal: controller.signal,
    });
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`openFDA ${res.status}`);
    const data = (await res.json()) as { results?: EnforcementRecord[] };
    return Array.isArray(data.results) ? data.results : [];
  } finally {
    clearTimeout(timeout);
  }
}

/** Pick the most recent record that is still an active ("Ongoing") recall. */
function pickActive(records: EnforcementRecord[]): EnforcementRecord | null {
  const active = records
    .filter((r) => (r.status ?? "").toLowerCase() === "ongoing")
    .sort((a, b) =>
      (b.recall_initiation_date ?? "").localeCompare(a.recall_initiation_date ?? ""),
    );
  return active[0] ?? null;
}

/** Pick the most recent record regardless of status (active or terminated). */
function pickMostRecent(records: EnforcementRecord[]): EnforcementRecord | null {
  const sorted = [...records].sort((a, b) =>
    (b.recall_initiation_date ?? "").localeCompare(a.recall_initiation_date ?? ""),
  );
  return sorted[0] ?? null;
}

function recordToDetails(record: EnforcementRecord): RecallDetails {
  const reason = record.reason_for_recall ?? "Unspecified reason";
  const classification = record.classification ?? "";
  const { classificationSummary, healthRiskSummary } = buildRecallHealthCopy(
    reason,
    classification,
  );

  return {
    reason,
    firm: record.recalling_firm ?? "Unknown firm",
    date: formatDate(record.recall_initiation_date),
    classification,
    status: record.status ?? "",
    recallNumber: record.recall_number ?? "",
    url: FDA_RECALLS_PAGE,
    productDescription: record.product_description ?? "",
    distributionPattern: record.distribution_pattern ?? "",
    codeInfo: record.code_info ?? "",
    productQuantity: record.product_quantity ?? "",
    voluntaryMandated: record.voluntary_mandated ?? "",
    reportDate: formatDate(record.report_date),
    terminationDate: formatDate(record.termination_date),
    healthRiskSummary,
    classificationSummary,
    sourceUrl: FDA_RECALLS_PAGE,
  };
}

function toResult(record: EnforcementRecord): RecallCheckResult {
  return {
    status: "found",
    details: recordToDetails(record),
  };
}

/** Fetch a single recall by its FDA recall number (e.g. H-0835-2026). */
export async function fetchRecallByNumber(
  recallNumber: string,
): Promise<RecallDetails | null> {
  if (!OPENFDA_KEY || !recallNumber.trim()) return null;

  try {
    const encoded = encodeURIComponent(recallNumber.trim());
    const records = await queryEnforcement(`recall_number.exact:"${encoded}"`, 1);
    const record = records[0];
    return record ? recordToDetails(record) : null;
  } catch {
    return null;
  }
}

export async function checkProductRecall(
  params: RecallCheckParams,
): Promise<RecallCheckResult> {
  if (!OPENFDA_KEY) return { status: "unknown" };

  const cacheKey =
    (canonicalBarcodeKey(params.barcode ?? "") ||
    `${params.productName?.trim() ?? ""}|${params.brandName?.trim() ?? ""}`) +
    `:v${RECALL_MATCH_VERSION}`;
  await loadStoredRecalls();
  const cached = recallCache.get(cacheKey);
  if (cached) {
    const failed = cached.result.status === "unknown";
    // Someone opened a product whose check ahead of time failed: ask again now.
    const maxAge = failed ? (params.background ? RECALL_UNKNOWN_TTL_MS : 0) : RECALL_CACHE_TTL_MS;
    if (Date.now() - cached.ts < maxAge) return cached.result;
  }
  // A check already running for this product (a prefetch on tap) is shared, not repeated.
  const running = recallInflight.get(cacheKey);
  if (running) {
    if (params.background) return running;
    const result = await running;
    if (result.status !== "unknown") return result;
  }
  const check = runRecallCheck(params, cacheKey).finally(() => recallInflight.delete(cacheKey));
  recallInflight.set(cacheKey, check);
  return check;
}

async function runRecallCheck(params: RecallCheckParams, cacheKey: string): Promise<RecallCheckResult> {
  const withKey = !params.background;
  try {
    const variants = barcodeVariants(params.barcode ?? "");
    const brand = params.brandName?.trim() ?? "";
    const tokens = significantTokens(params.productName);
    const hasUsableBrand = brand.length > 0 && brand.toLowerCase() !== "unknown brand";

    // Run barcode-based and brand/name-based searches in parallel and pool
    // every record found — a product should surface a recall whether we can
    // prove the exact scanned unit's lot matches or not. The FDA recall page
    // (and our recall-detail screen) always lists the affected lots/codes, so
    // the user can check their own package against those once we point them
    // at the recall — we don't need an exact batch match to flag it.
    const [byUpcRecords, byNameRecords] = await Promise.all([
      variants.length > 0
        ? queryEnforcement(
            `(${variants
              .flatMap((v) => [`code_info:%22${v}%22`, `product_description:%22${v}%22`])
              .join("+")})`,
            5,
            undefined,
            withKey,
          )
        : Promise.resolve([] as EnforcementRecord[]),
      hasUsableBrand && tokens.length > 0
        ? queryEnforcement(
            `(${getFirmSearchTermsForBrand(brand)
              .map((t) => `recalling_firm:%22${encodeURIComponent(t)}%22`)
              // The brand may be named only in the product text (Gatorade is recalled by PepsiCo).
              .concat(`product_description:%22${encodeURIComponent(brand)}%22`)
              .join("+OR+")})+AND+product_description:(${tokens
              .map(encodeURIComponent)
              .join("+OR+")})`,
            // Newest first and a wider net: the product check below drops other products, so the
            // latest recall isn't lost behind five older ones.
            25,
            "report_date:desc",
            withKey,
          )
        : Promise.resolve([] as EnforcementRecord[]),
    ]);

    // A UPC hit is the exact product. A name/brand hit only shares a company and a word or two,
    // so it must also be the same product: a Mars bar is not a recalled Combos snack.
    const sameProductByName = byNameRecords.filter(
      (r) => compareProduct(params.productName, brand, r.product_description ?? "", r.recalling_firm) === "same",
    );

    const activeByUpc = pickActive(byUpcRecords);
    if (activeByUpc) {
      return rememberRecall(cacheKey, { ...toResult(activeByUpc), matchKind: "upc" });
    }

    const activeByName = pickActive(sameProductByName);
    if (activeByName) {
      return rememberRecall(cacheKey, { ...toResult(activeByName), matchKind: "name" });
    }

    const allRecords = [...byUpcRecords, ...sameProductByName];

    // No active recall — but check whether this exact product/brand has a
    // resolved recall on file so we can still tell the user about it.
    const pastRecall = pickMostRecent(allRecords);
    if (pastRecall) {
      return rememberRecall(cacheKey, {
        status: "clear",
        history: recordToDetails(pastRecall),
      });
    }

    return rememberRecall(cacheKey, { status: "clear" });
  } catch {
    return rememberRecall(cacheKey, { status: "unknown" });
  }
}

export type BrandReport = {
  id: string;
  displayName: string;
  firmName: string;
  recallNumber: string;
  classification: string;
  reasonSnippet: string;
  initiatedDate: string;
  /** openFDA enforcement status */
  recallStatus: "ongoing" | "terminated";
  details: RecallDetails;
  logoKey?: string;
  /** Bundled recall product photo (matches logo-assets brand-products registry). */
  productImageKey?: string;
  /** Remote product photo from Open Food Facts or scan data. */
  productImageUrl?: string;
};

function firstSentence(text: string): string {
  const match = text.match(/^[^.!?]+[.!?]?/);
  return match ? match[0].trim() : text.trim();
}

function recordToBrandReport(
  record: EnforcementRecord,
  options: { includeTerminated?: boolean } = {},
): BrandReport | null {
  const statusRaw = (record.status ?? "").toLowerCase();
  const isOngoing = statusRaw === "ongoing";
  if (!isOngoing && !options.includeTerminated) return null;

  const firmName = record.recalling_firm ?? "Unknown firm";
  const productDescription = record.product_description ?? "";
  const firmKey = normalizeFirmKey(firmName);
  if (!firmKey) return null;

  const details = recordToDetails(record);
  const logoKey = resolveLogoKey(firmName);
  return {
    id: firmKey,
    displayName: resolveFamousDisplayName(firmName, productDescription, resolveConsumerBrandName),
    firmName,
    recallNumber: details.recallNumber,
    classification: details.classification || "Unknown",
    reasonSnippet: firstSentence(details.reason),
    initiatedDate: details.date,
    recallStatus: isOngoing ? "ongoing" : "terminated",
    details,
    logoKey,
    ...(logoKey && hasBrandReportProductImage(logoKey) ? { productImageKey: logoKey } : {}),
  };
}

function dedupeBrandReports(reports: BrandReport[]): BrandReport[] {
  const byFirm = new Map<string, BrandReport>();
  for (const report of reports) {
    const existing = byFirm.get(report.id);
    if (!existing || report.initiatedDate > existing.initiatedDate) {
      byFirm.set(report.id, report);
    }
  }
  return rankBrandReportsByFame([...byFirm.values()]);
}

function dedupeByRecallNumber(reports: BrandReport[]): BrandReport[] {
  const byRecall = new Map<string, BrandReport>();
  for (const report of reports) {
    const key = report.recallNumber || `${report.id}-${report.initiatedDate}`;
    if (!byRecall.has(key)) {
      byRecall.set(key, report);
    }
  }
  return [...byRecall.values()].sort((a, b) =>
    b.initiatedDate.localeCompare(a.initiatedDate),
  );
}

/** Fetch ongoing FDA recalls for specific recalling_firm search terms. */
export async function fetchBrandReportsByFirmTerms(
  terms: string[],
  limit = 5,
): Promise<BrandReport[]> {
  const cleaned = terms.map((t) => t.trim()).filter(Boolean);
  if (cleaned.length === 0) return [];

  if (!OPENFDA_KEY) return [];

  try {
    const clauses = cleaned.map(
      (term) => `recalling_firm:${encodeURIComponent(term)}`,
    );
    const records = await queryEnforcement(
      `status:"Ongoing"+AND+(${clauses.join("+OR+")})`,
      Math.max(limit * 3, 15),
      "recall_initiation_date:desc",
    );
    return dedupeByRecallNumber(
      records
        .map((record) => recordToBrandReport(record))
        .filter((r): r is BrandReport => r !== null),
    ).slice(0, limit);
  } catch {
    return [];
  }
}

const ENTITY_RECALL_HISTORY_LIMIT = 50;

/** Full FDA recall history (active + terminated) for firm search terms. */
export async function fetchBrandReportHistoryByFirmTerms(
  terms: string[],
  limit = ENTITY_RECALL_HISTORY_LIMIT,
): Promise<BrandReport[]> {
  try {
    return await fetchBrandReportHistoryByFirmTermsOrThrow(terms, limit);
  } catch {
    return [];
  }
}

/**
 * Same lookup as fetchBrandReportHistoryByFirmTerms, but rethrows instead of
 * swallowing failures. Use this where the caller needs to distinguish
 * "checked, found nothing" from "couldn't check" (e.g. a food-safety verdict)
 * — silently treating a network/API failure as an empty, successful result
 * is exactly the bug that produces a false "verified clean" status.
 */
export async function fetchBrandReportHistoryByFirmTermsOrThrow(
  terms: string[],
  limit = ENTITY_RECALL_HISTORY_LIMIT,
): Promise<BrandReport[]> {
  const cleaned = terms.map((t) => t.trim()).filter(Boolean);
  if (cleaned.length === 0) return [];

  if (!OPENFDA_KEY) {
    throw new Error("openFDA API key is not configured — recall check unavailable");
  }

  const clauses = cleaned.map(
    (term) => `recalling_firm:${encodeURIComponent(term)}`,
  );
  const records = await queryEnforcement(
    `(${clauses.join("+OR+")})`,
    Math.min(Math.max(limit * 2, 30), 100),
    "recall_initiation_date:desc",
  );
  return dedupeByRecallNumber(
    records
      .map((record) => recordToBrandReport(record, { includeTerminated: true }))
      .filter((r): r is BrandReport => r !== null),
  ).slice(0, limit);
}

async function fetchFamousFirmRecalls(): Promise<BrandReport[]> {
  const clauses = FAMOUS_FIRM_SEARCH_TERMS.map(
    (term) => `recalling_firm:${encodeURIComponent(term)}`,
  );
  const records = await queryEnforcement(
    `status:"Ongoing"+AND+(${clauses.join("+OR+")})`,
    40,
    "recall_initiation_date:desc",
  );
  return records
    .map((r) => recordToBrandReport(r))
    .filter((r): r is BrandReport => r !== null);
}

async function fetchLiveBrandReports(limit: number): Promise<BrandReport[]> {
  const overFetch = Math.max(limit * 8, 60);
  const [generalRecords, famousFirmReports] = await Promise.all([
    queryEnforcement(`status:"Ongoing"`, overFetch, "recall_initiation_date:desc"),
    fetchFamousFirmRecalls().catch(() => [] as BrandReport[]),
  ]);

  const generalReports = generalRecords
    .map((r) => recordToBrandReport(r))
    .filter((r): r is BrandReport => r !== null);

  const merged = dedupeBrandReports([...famousFirmReports, ...generalReports]);
  return selectFamousBrandReports(merged, limit);
}

/** Home feed: curated household brands with logos; live FDA data when available. */
export async function searchBrandReports(
  query: string,
  limit = 10,
): Promise<BrandReport[]> {
  const term = query.trim();
  if (term.length < 2 || !OPENFDA_KEY) return [];
  try {
    const q = encodeURIComponent(term);
    const records = await queryEnforcement(
      `recalling_firm:${q}+OR+product_description:${q}+OR+reason_for_recall:${q}`,
      Math.max(limit * 3, 15),
      "recall_initiation_date:desc",
    );
    return dedupeByRecallNumber(
      records
        .map((r) => recordToBrandReport(r, { includeTerminated: true }))
        .filter((r): r is BrandReport => r !== null),
    ).slice(0, limit);
  } catch {
    return [];
  }
}

export async function fetchHomeBrandReports(
  limit = HOME_BRAND_REPORT_COUNT,
): Promise<BrandReport[]> {
  const clamped = Math.min(Math.max(limit, 1), HOME_BRAND_REPORT_COUNT);
  const curated = getCuratedHomeBrandReports().slice(0, clamped);

  if (!OPENFDA_KEY) {
    return curated;
  }

  try {
    const live = await fetchLiveBrandReports(HOME_BRAND_REPORT_COUNT * 3);
    const merged = mergeLiveIntoCuratedHomeReports(live).slice(0, clamped);
    return enrichBrandReportsWithProductImages(merged);
  } catch {
    return enrichBrandReportsWithProductImages(curated);
  }
}

function yyyymmdd(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}${m}${d}`;
}

const CLASS_RANK: Record<string, number> = { "Class I": 0, "Class II": 1, "Class III": 2 };

/**
 * Real ongoing food recalls the FDA reported in the last `days` days, one per
 * recalling firm (its most serious, then most recent). No curated fallbacks:
 * an empty list means nothing to show.
 */
// openFDA's max page size. The FDA reports ~90–110 food recalls a month, so one
// page always covers a 30-day window.
export async function fetchRecentRecallReports(days = 30, limit = 1000): Promise<BrandReport[]> {
  if (!OPENFDA_KEY) return [];
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  const records = await queryEnforcement(
    `report_date:[${yyyymmdd(start)}+TO+${yyyymmdd(end)}]`,
    limit,
    "report_date:desc",
  );

  const byFirm = new Map<string, BrandReport>();
  for (const record of records) {
    const report = recordToBrandReport(record);
    if (!report) continue;
    const existing = byFirm.get(report.id);
    const rank = (r: BrandReport) => CLASS_RANK[r.classification] ?? 3;
    if (
      !existing ||
      rank(report) < rank(existing) ||
      (rank(report) === rank(existing) && report.details.reportDate > existing.details.reportDate)
    ) {
      byFirm.set(report.id, report);
    }
  }
  return [...byFirm.values()];
}
