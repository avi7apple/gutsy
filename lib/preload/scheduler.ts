/**
 * Decides what to load next for the product cards in view. No app imports: the
 * work itself is passed in (lib/preload/index.ts), so the order can be tested.
 *
 *   - "full": cards on screen. The whole product page, then its swaps.
 *   - "near": cards just below the screen. Product data, photo and recall check
 *     only: no AI text, since most are never opened.
 *
 * Order: saved scans (one query), product records (one batch), full pages (three at
 * a time), near cards, then swaps one at a time once nothing else is left. A card that
 * scrolls away before its turn is dropped.
 */

export type PreloadTarget = {
  /** Unique per page: "p:<barcode>" or "s:<scan id>". */
  id: string;
  barcode?: string;
  scanId?: string;
  /** The name and brand the card's link carries, when it pins the product by them. */
  curated?: { name: string; brand: string } | null;
  /** False for swap cards on a product page: their own swaps wait until they're opened. */
  swaps?: boolean;
};

export type PreloadDeps = {
  hasRecord(t: PreloadTarget): boolean;
  /** Load records for these products in one go, through our server. */
  fetchRecords(ts: PreloadTarget[]): Promise<void>;
  fetchScans(ts: PreloadTarget[]): Promise<void>;
  /** Build the whole product page. */
  prepare(t: PreloadTarget): Promise<void>;
  isPrepared(t: PreloadTarget): boolean;
  /** Photo and recall check. */
  warm(t: PreloadTarget): Promise<void>;
  loadSwaps(t: PreloadTarget): Promise<void>;
  hasSwaps(t: PreloadTarget): boolean;
  /** Open Food Facts is blocking this phone right now. */
  isBlocked(): boolean;
  now?(): number;
};

export const FULL_AT_ONCE = 3;
/** Products the server couldn't get: the phone may look up this many itself per minute. */
export const PHONE_LOOKUPS_PER_MIN = 6;
/** Don't retry something that just failed (or came back empty) for this long. */
export const RETRY_AFTER_MS = 2 * 60_000;
const SWAPS_RETRY_AFTER_MS = 10 * 60_000;
const RECHECK_MS = 10_000;

export function createPreloadScheduler(deps: PreloadDeps) {
  const now = deps.now ?? Date.now;
  let full: PreloadTarget[] = [];
  let near: PreloadTarget[] = [];
  const running = new Set<string>();
  /** "<step>:<id>" → when it was last tried. */
  const tried = new Map<string, number>();
  let phoneLookups: number[] = [];
  let batchRunning = false;
  let swapsRunning = false;
  let recheck: ReturnType<typeof setTimeout> | null = null;

  const triedLately = (step: string, id: string, forMs = RETRY_AFTER_MS) => {
    const at = tried.get(`${step}:${id}`);
    return at != null && now() - at < forMs;
  };
  const markTried = (step: string, id: string) => {
    if (tried.size > 2_000) tried.clear();
    tried.set(`${step}:${id}`, now());
  };

  const wantsSwaps = (t: PreloadTarget) =>
    t.swaps !== false && deps.isPrepared(t) && !deps.hasSwaps(t) && !triedLately("swaps", t.id, SWAPS_RETRY_AFTER_MS);

  /** Nothing left to do for this card, so it needn't be asked about again for now. */
  function isDone(t: PreloadTarget): boolean {
    return deps.isPrepared(t) && (t.swaps === false || deps.hasSwaps(t) || triedLately("swaps", t.id, SWAPS_RETRY_AFTER_MS));
  }

  function mayLookUpFromPhone(): boolean {
    if (deps.isBlocked()) return false;
    phoneLookups = phoneLookups.filter((at) => now() - at < 60_000);
    return phoneLookups.length < PHONE_LOOKUPS_PER_MIN;
  }

  function batch(step: string, ts: PreloadTarget[], work: (ts: PreloadTarget[]) => Promise<void>) {
    batchRunning = true;
    for (const t of ts) markTried(step, t.id);
    void work(ts)
      .catch(() => undefined)
      .then(() => {
        batchRunning = false;
        pump();
      });
  }

  function start(t: PreloadTarget, step: string, work: (t: PreloadTarget) => Promise<void>) {
    running.add(t.id);
    markTried(step, t.id);
    void work(t)
      .catch(() => undefined)
      .then(() => {
        running.delete(t.id);
        pump();
      });
  }

  function pump(): void {
    const all = [...full, ...near];

    if (!batchRunning) {
      const scans = all.filter((t) => t.scanId && !deps.isPrepared(t) && !triedLately("scan", t.id));
      if (scans.length > 0) {
        batch("scan", scans, deps.fetchScans);
      } else {
        const records = all.filter(
          (t) => t.barcode && !t.scanId && !t.curated && !deps.hasRecord(t) && !triedLately("record", t.id),
        );
        if (records.length > 0) batch("record", records, deps.fetchRecords);
      }
    }

    let waitingForPhone = false;
    const canRun = (t: PreloadTarget): boolean => {
      if (deps.hasRecord(t)) return true;
      // Give the server batch its chance first.
      if (!t.curated && (batchRunning || !triedLately("record", t.id))) return false;
      if (!mayLookUpFromPhone()) {
        waitingForPhone = true;
        return false;
      }
      return true;
    };

    for (const t of full) {
      if (running.size >= FULL_AT_ONCE) break;
      if (!t.barcode || t.scanId || running.has(t.id) || deps.isPrepared(t) || triedLately("full", t.id)) continue;
      if (!canRun(t)) continue;
      if (!deps.hasRecord(t)) phoneLookups.push(now());
      start(t, "full", deps.prepare);
    }

    for (const t of near) {
      if (running.size >= FULL_AT_ONCE) break;
      // Near cards never spend the phone's own lookups.
      if (!t.barcode || t.scanId || running.has(t.id) || !deps.hasRecord(t) || deps.isPrepared(t) || triedLately("near", t.id)) continue;
      start(t, "near", deps.warm);
    }

    if (running.size === 0 && !batchRunning && !swapsRunning && !deps.isBlocked()) {
      const next = full.find(wantsSwaps);
      if (next) {
        swapsRunning = true;
        markTried("swaps", next.id);
        void deps
          .loadSwaps(next)
          .catch(() => undefined)
          .then(() => {
            swapsRunning = false;
            pump();
          });
      }
    }

    if (waitingForPhone && !recheck) {
      recheck = setTimeout(() => {
        recheck = null;
        pump();
      }, RECHECK_MS);
    }
  }

  return {
    /** The cards in view now, first to load first. Replaces the previous list. */
    setWanted(onScreen: PreloadTarget[], justBelow: PreloadTarget[]): void {
      full = onScreen;
      const ids = new Set(onScreen.map((t) => t.id));
      near = justBelow.filter((t) => !ids.has(t.id));
      pump();
    },
    isDone,
    /** A record arrived: start its page now instead of when the whole batch is back. */
    recordArrived(): void {
      if (batchRunning) pump();
    },
    /** For sign-out and tests. */
    reset(): void {
      full = [];
      near = [];
      tried.clear();
      phoneLookups = [];
      if (recheck) clearTimeout(recheck);
      recheck = null;
    },
  };
}
