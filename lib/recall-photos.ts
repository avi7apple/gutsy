/**
 * Product photos for recall stories. Accuracy over coverage: a wrong photo on
 * a recall is worse than an icon. Sources, in order:
 *   0. the label photo in the FDA's own recall announcement (fda-announcements.ts);
 *   1. a UPC printed in the FDA notice, looked up on Open Food Facts (exact);
 *   2. an Open Food Facts name search, accepted only when the hit is the same
 *      brand AND shares at least two product words with the recalled product.
 * Results (including "no photo") are cached on device per recall.
 */
import { findAnnouncementPhoto } from "@/lib/fda-announcements";
import { pickNameSearchHit, searchTermsFor, type NameSearchHit } from "@/lib/recall-photo-match";
import { lookupRecallProductImageUrl } from "@/lib/recall-detail-params";
import type { BrandReport, RecallDetails } from "@/lib/product-recalls";
import AsyncStorage from "@react-native-async-storage/async-storage";

const CACHE_KEY = "recall-photos:v8";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** A miss may just be a slow Open Food Facts response — retry it sooner. */
const MISS_TTL_MS = 6 * 60 * 60 * 1000;
const SEARCH_URL = "https://search.openfoodfacts.org/search";
const SEARCH_TIMEOUT_MS = 8000;

type CacheEntry = { url: string | null; ts: number };
const ttl = (entry: CacheEntry) => (entry.url ? CACHE_TTL_MS : MISS_TTL_MS);
let memory: Record<string, CacheEntry> | null = null;

async function loadCache(): Promise<Record<string, CacheEntry>> {
  if (memory) return memory;
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    memory = raw ? (JSON.parse(raw) as Record<string, CacheEntry>) : {};
  } catch {
    memory = {};
  }
  return memory;
}

async function saveCache(): Promise<void> {
  if (!memory) return;
  const now = Date.now();
  for (const [k, v] of Object.entries(memory)) if (now - v.ts > ttl(v)) delete memory[k];
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(memory)).catch(() => undefined);
}

/** Cached photo for a recall: a URL, null (checked, none), or undefined (not checked yet). */
export async function getCachedRecallPhoto(key: string): Promise<string | null | undefined> {
  const cache = await loadCache();
  const entry = cache[key];
  if (!entry || Date.now() - entry.ts > ttl(entry)) return undefined;
  return entry.url;
}

async function searchByName(brand: string, description: string): Promise<string | null> {
  const terms = searchTermsFor(brand, description);
  if (!terms) return null;

  const query = `${brand} ${terms.productWords.slice(0, 5).join(" ")}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    // image_front_url is the 400px photo; the small 200px one looks soft on a story card.
    const res = await fetch(
      `${SEARCH_URL}?q=${encodeURIComponent(query)}&page_size=12&fields=product_name,brands,image_front_url,image_front_small_url`,
      { signal: controller.signal, headers: { "User-Agent": "Gutsy/1.0" } },
    );
    if (!res.ok) throw new Error(`OFF search ${res.status}`);
    const data = (await res.json()) as { hits?: NameSearchHit[] };
    return pickNameSearchHit(brand, description, data.hits ?? []);
  } finally {
    clearTimeout(timer);
  }
}

export function recallPhotoKey(report: BrandReport): string {
  return report.recallNumber || `${report.id}-${report.initiatedDate}`;
}

/** Same lookup as findRecallPhoto, for screens that only have the recall's details (e.g. recall detail). */
export function findRecallPhotoForDetails(details: RecallDetails, brand: string): Promise<string | null> {
  const status = details.status.toLowerCase() === "ongoing" ? "ongoing" : "terminated";
  const report: BrandReport = {
    id: details.firm.toLowerCase(),
    displayName: brand || details.firm,
    firmName: details.firm,
    recallNumber: details.recallNumber,
    classification: details.classification || "Unknown",
    reasonSnippet: details.reason,
    initiatedDate: details.date,
    recallStatus: status,
    details,
  };
  return findRecallPhoto(report, brand || details.firm);
}

/** Find (and cache) a trustworthy product photo for one recall, or null. */
export async function findRecallPhoto(report: BrandReport, brand: string): Promise<string | null> {
  const key = recallPhotoKey(report);
  const cached = await getCachedRecallPhoto(key);
  if (cached !== undefined) return cached;

  // Each source is tried even if an earlier one failed. A network error is not
  // a "no photo" answer, so a miss after any error isn't cached — the next
  // load tries again instead of showing the fallback for hours.
  let url: string | null = null;
  let failed = false;
  const sources: (() => Promise<string | null | undefined>)[] = [
    () => findAnnouncementPhoto(report),
    () => lookupRecallProductImageUrl(report.details),
    () => searchByName(brand, report.details.productDescription),
  ];
  for (const source of sources) {
    try {
      url = (await source()) ?? null;
    } catch {
      failed = true;
    }
    if (url) break;
  }
  if (!url && failed) return null;
  const cache = await loadCache();
  cache[key] = { url, ts: Date.now() };
  await saveCache();
  return url;
}
