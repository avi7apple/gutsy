/**
 * Product photos from the FDA's own recall announcements
 * (fda.gov/safety/recalls-market-withdrawals-safety-alerts/…). Companies post
 * label photos of the exact recalled package there, so this is the most
 * accurate photo source we have. openFDA enforcement records don't link to
 * these pages, so we match them ourselves — strictly:
 *   - same company (firm-name words), AND
 *   - announced within ANNOUNCEMENT_WINDOW_DAYS of the recall's start, AND
 *   - at least one shared product word (a firm's other recall never matches).
 */
import type { BrandReport } from "@/lib/product-recalls";
import AsyncStorage from "@react-native-async-storage/async-storage";

const FDA_ORIGIN = "https://www.fda.gov";
const FEED_URL = `${FDA_ORIGIN}/datatables-json/recalls-market-withdrawals.json`;
const FEED_CACHE_KEY = "fda-announcements:v1";
const FEED_TTL_MS = 12 * 60 * 60 * 1000;
/** Keep only announcements this recent in the device cache (the feed spans years). */
const FEED_KEEP_DAYS = 150;
const ANNOUNCEMENT_WINDOW_DAYS = 45;
const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 20_000;

type FeedRow = {
  path: string;
  field_change_date_2?: string;
  field_brand_name?: string;
  field_product_description?: string;
  field_company_name?: string;
};

export type Announcement = { path: string; date: number; company: string; text: string };

const STOP_WORDS = new Set(
  "the and with for from inc llc co corp company lp gp ltd food foods recall recalls recalling issues issue voluntary nationwide because possible due product products certain select undeclared allergen health risk brand alert announces expands".split(
    " ",
  ),
);
const FIRM_NOISE = new Set(["inc", "llc", "co", "corp", "company", "lp", "gp", "ltd", "the", "dba", "food", "foods"]);

function decode(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

function productWords(text: string): Set<string> {
  return new Set(
    decode(text)
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w)),
  );
}

function firmWords(firm: string): Set<string> {
  return new Set(
    decode(firm)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !FIRM_NOISE.has(w)),
  );
}

const isSubset = (a: Set<string>, b: Set<string>) => [...a].every((w) => b.has(w));

/** "09/23/2026" → epoch ms */
function parseFeedDate(value: string | undefined): number | null {
  const m = value?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2])) : null;
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let feedPromise: Promise<Announcement[]> | null = null;

/** Recent FDA recall announcements, cached on device for FEED_TTL_MS. */
export function loadAnnouncements(): Promise<Announcement[]> {
  feedPromise ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(FEED_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as { ts: number; rows: Announcement[] };
        if (Date.now() - cached.ts < FEED_TTL_MS) return cached.rows;
      }
    } catch {
      // fall through to a fresh fetch
    }
    try {
      const res = await fetchWithTimeout(FEED_URL);
      if (!res.ok) return [];
      const rows = (await res.json()) as FeedRow[];
      const cutoff = Date.now() - FEED_KEEP_DAYS * DAY_MS;
      const slim: Announcement[] = [];
      for (const row of rows) {
        const date = parseFeedDate(row.field_change_date_2);
        if (!date || date < cutoff || !row.path || !row.field_company_name) continue;
        slim.push({
          path: row.path,
          date,
          company: decode(row.field_company_name),
          text: `${decode(row.field_brand_name ?? "")} ${decode(row.field_product_description ?? "")} ${row.path
            .split("/")
            .pop()!
            .replace(/-/g, " ")}`,
        });
      }
      await AsyncStorage.setItem(FEED_CACHE_KEY, JSON.stringify({ ts: Date.now(), rows: slim })).catch(() => undefined);
      return slim;
    } catch {
      feedPromise = null; // allow a retry later
      return [];
    }
  })();
  return feedPromise;
}

/** The announcement for this recall, or null if none matches strictly. Pure — exported for tests. */
export function matchAnnouncement(report: BrandReport, announcements: Announcement[]): Announcement | null {
  const started = Date.parse(report.initiatedDate || report.details.date);
  if (!Number.isFinite(started)) return null;
  const firm = firmWords(report.firmName);
  if (firm.size === 0) return null;
  const product = productWords(report.details.productDescription.slice(0, 300));

  let best: { a: Announcement; gap: number } | null = null;
  for (const a of announcements) {
    const gap = Math.abs(a.date - started) / DAY_MS;
    if (gap > ANNOUNCEMENT_WINDOW_DAYS) continue;
    const company = firmWords(a.company);
    if (company.size === 0 || !(isSubset(firm, company) || isSubset(company, firm))) continue;
    const words = productWords(a.text);
    if (![...product].some((w) => words.has(w))) continue;
    if (!best || gap < best.gap) best = { a, gap };
  }
  return best?.a ?? null;
}

export type AnnouncementImage = { url: string; alt: string };

/** Recall label photos on an announcement page, with their alt text, in page order. */
export function extractAnnouncementImages(html: string): AnnouncementImage[] {
  const out: AnnouncementImage[] = [];
  for (const tag of html.match(/<img\b[^>]*>/g) ?? []) {
    const src = tag.match(/src="(\/files\/styles\/recall_image[^"]+)"/)?.[1];
    if (!src) continue;
    const url = `${FDA_ORIGIN}${src.replace(/&amp;/g, "&")}`;
    if (out.some((i) => i.url === url)) continue;
    out.push({ url, alt: decode(tag.match(/alt="([^"]*)"/)?.[1] ?? "") });
  }
  return out;
}

/** Announcements often show several products; prefer the photo captioned like this one. */
export function pickImageForProduct(images: AnnouncementImage[], productDescription: string): string | null {
  if (images.length === 0) return null;
  const product = productWords(productDescription.slice(0, 200));
  let best = images[0];
  let bestScore = -1;
  for (const image of images) {
    const alt = productWords(`${image.alt} ${image.url.split("/").pop()!.replace(/[_-]/g, " ")}`);
    const score = [...product].filter((w) => alt.has(w)).length;
    if (score > bestScore) {
      best = image;
      bestScore = score;
    }
  }
  return best.url;
}

/** First label photo from this recall's FDA announcement, or null. */
export async function findAnnouncementPhoto(report: BrandReport): Promise<string | null> {
  const announcement = matchAnnouncement(report, await loadAnnouncements());
  if (!announcement) return null;
  try {
    const res = await fetchWithTimeout(`${FDA_ORIGIN}${announcement.path}`);
    if (!res.ok) return null;
    return pickImageForProduct(extractAnnouncementImages(await res.text()), report.details.productDescription);
  } catch {
    return null;
  }
}
