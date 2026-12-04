/**
 * Shared results of the Open Food Facts searches Better Alternatives runs
 * (public.swap_search_cache).
 *
 * A live swap search takes 2–4 s and OFF often refuses it. Any search another user
 * already ran comes back here in one fast query, for every search a swap load needs.
 * Rows are trimmed raw OFF search rows, mapped with mapOffSearchRows — the same
 * code a live search uses — so the swaps and their scores don't change.
 *
 * Only the swap-search-cache Edge Function writes rows (it runs the search on OFF
 * itself); the app names searches that are missing or more than a week old, so
 * popular ones renew weekly.
 *
 * Rows read are also kept on the phone (the last MAX_DEVICE_ROWS searches), so a
 * second scan of the same kind of product needs no network for its swap searches.
 * A kept row is used without asking the server while it's under a week old; older
 * ones are re-read from the server and still used if that read fails.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { mapOffSearchRows, type ProductInfo } from "@/lib/product-lookup";
import { supabase } from "@/lib/supabase";
import { SWAP_SEARCH_KEY_RE } from "@/lib/swap-search-key";

export { swapSearchKey } from "@/lib/swap-search-key";

/** Must equal VERSION in supabase/functions/swap-search-cache/index.ts. */
const SWAP_SEARCH_VERSION = 1;
/** Rows this old are still used, but a refresh is requested. */
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** Rows older than this are ignored (the live search runs instead). */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * The caller stops waiting much sooner (product-alternatives' SHARED_SEARCH_WAIT_MS);
 * a read that lands after that is still kept on the phone for the next scan.
 */
const READ_TIMEOUT_MS = 6_000;
const BATCH_WINDOW_MS = 15;
const REFRESH_DELAY_MS = 800;
const MAX_REFRESH_PER_CALL = 6;
/** When the table or function isn't reachable (not deployed, offline), stop asking for a while. */
const OFF_DURATION_MS = 10 * 60_000;

let readsOffUntil = 0;
let refreshOffUntil = 0;

// ── Rows kept on the phone. ──

const DEVICE_PREFIX = `gutsy.swapSearch.v${SWAP_SEARCH_VERSION}:`;
const DEVICE_INDEX_KEY = `gutsy.swapSearch.v${SWAP_SEARCH_VERSION}.index`;
/** ~100 KB per search, so about 4 MB at most. */
const MAX_DEVICE_ROWS = 40;

type DeviceRow = { fetchedAt: number; products: unknown };
/** Mapped results this session, so a row is parsed and mapped once. */
const mapped = new Map<string, { fetchedAt: number; products: ProductInfo[] }>();
let deviceIndex: Promise<string[]> | null = null;

function loadDeviceIndex(): Promise<string[]> {
  if (!deviceIndex) {
    deviceIndex = AsyncStorage.getItem(DEVICE_INDEX_KEY)
      .then((raw) => (raw ? (JSON.parse(raw) as string[]) : []))
      .catch(() => []);
  }
  return deviceIndex;
}

async function readDeviceRow(key: string): Promise<DeviceRow | null> {
  try {
    const raw = await AsyncStorage.getItem(DEVICE_PREFIX + key);
    if (!raw) return null;
    const row = JSON.parse(raw) as DeviceRow;
    return Date.now() - row.fetchedAt > MAX_AGE_MS ? null : row;
  } catch {
    return null;
  }
}

/** Saves run one after another so the index never loses an entry. */
let saveChain: Promise<void> = Promise.resolve();

function saveDeviceRow(key: string, row: DeviceRow): void {
  saveChain = saveChain
    .then(async () => {
      const index = await loadDeviceIndex();
      const next = [...index.filter((k) => k !== key), key];
      const evicted = next.splice(0, Math.max(0, next.length - MAX_DEVICE_ROWS));
      deviceIndex = Promise.resolve(next);
      await AsyncStorage.setItem(DEVICE_PREFIX + key, JSON.stringify(row));
      await AsyncStorage.setItem(DEVICE_INDEX_KEY, JSON.stringify(next));
      if (evicted.length > 0) await AsyncStorage.multiRemove(evicted.map((k) => DEVICE_PREFIX + k));
    })
    .catch(() => undefined);
}

function remember(key: string, fetchedAt: number, products: unknown): ProductInfo[] {
  const list = mapOffSearchRows(products, undefined, { usOnly: true, preferEnglish: true });
  mapped.set(key, { fetchedAt, products: list });
  return list;
}


// ── Reads, batched: the searches one swap load starts together become one query. ──

type Row = { query: string; products: unknown; fetched_at: string };
type Waiter = { key: string; resolve: (rows: Row | null | undefined) => void };
let pending: Waiter[] = [];
let batchTimer: ReturnType<typeof setTimeout> | null = null;

function flushReads(): void {
  batchTimer = null;
  const waiters = pending;
  pending = [];
  const keys = [...new Set(waiters.map((w) => w.key))];
  const done = (byKey: Map<string, Row> | null) => {
    // undefined = couldn't read; null = read, no row.
    for (const w of waiters) w.resolve(byKey ? (byKey.get(w.key) ?? null) : undefined);
  };
  const query = supabase
    .from("swap_search_cache")
    .select("query, products, fetched_at")
    .in("query", keys)
    .eq("version", SWAP_SEARCH_VERSION)
    .gte("fetched_at", new Date(Date.now() - MAX_AGE_MS).toISOString());
  // Keep every row that arrives, even after the waiters gave up, so the next scan has it.
  void Promise.resolve(query).then((res) => {
    if (res.error) return;
    for (const r of (res.data ?? []) as Row[]) {
      saveDeviceRow(r.query, { fetchedAt: new Date(r.fetched_at).getTime(), products: r.products });
    }
  }, () => undefined);
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS));
  Promise.race([query, timeout])
    .then((res) => {
      if (!res) return done(null);
      if (res.error) {
        readsOffUntil = Date.now() + OFF_DURATION_MS;
        return done(null);
      }
      done(new Map(((res.data ?? []) as Row[]).map((r) => [r.query, r])));
    })
    .catch(() => {
      readsOffUntil = Date.now() + OFF_DURATION_MS;
      done(null);
    });
}

function readRow(key: string): Promise<Row | null | undefined> {
  return new Promise((resolve) => {
    pending.push({ key, resolve });
    if (!batchTimer) batchTimer = setTimeout(flushReads, BATCH_WINDOW_MS);
  });
}

// ── Refresh requests, batched and sent once per search per session. ──

const refreshRequested = new Set<string>();
let refreshQueue: string[] = [];
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

function requestRefresh(key: string): void {
  if (refreshRequested.has(key) || Date.now() < refreshOffUntil) return;
  refreshRequested.add(key);
  refreshQueue.push(key);
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    const queue = refreshQueue;
    refreshQueue = [];
    for (let i = 0; i < queue.length; i += MAX_REFRESH_PER_CALL) {
      const queries = queue.slice(i, i + MAX_REFRESH_PER_CALL);
      void supabase.functions
        .invoke("swap-search-cache", { body: { queries }, method: "POST" })
        .then((res) => {
          if (res.error) refreshOffUntil = Date.now() + OFF_DURATION_MS;
        })
        .catch(() => {
          refreshOffUntil = Date.now() + OFF_DURATION_MS;
        });
    }
  }, REFRESH_DELAY_MS);
}

/**
 * The shared results for one swap search, mapped like a live search; [] when OFF
 * found nothing. null when there's no usable row (the caller searches live).
 * Missing or week-old rows are queued for a refresh. Never throws.
 */
export async function readSharedSwapSearch(key: string): Promise<ProductInfo[] | null> {
  if (!SWAP_SEARCH_KEY_RE.test(key)) return null;
  const fresh = (fetchedAt: number) => Date.now() - fetchedAt <= REFRESH_AFTER_MS;

  // 1. Already mapped this session, or kept on the phone and under a week old: no network.
  const inMemory = mapped.get(key);
  if (inMemory && fresh(inMemory.fetchedAt)) return inMemory.products;
  const device = inMemory ? null : await readDeviceRow(key);
  if (device && fresh(device.fetchedAt)) return remember(key, device.fetchedAt, device.products);
  const stale = inMemory?.products ?? (device ? remember(key, device.fetchedAt, device.products) : null);

  // 2. The server's row (it may have been refreshed since).
  if (Date.now() < readsOffUntil) return stale;
  const row = await readRow(key);
  if (row === undefined) return stale;
  const fetchedAt = row ? new Date(row.fetched_at).getTime() : 0;
  if (!row || !fresh(fetchedAt)) requestRefresh(key);
  if (!row) return stale;
  return remember(key, fetchedAt, row.products);
}
