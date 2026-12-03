/**
 * The first page of recent searches, kept on the phone. Searching "oreo" again shows
 * the saved list at once while the fresh one loads (it always refreshes).
 *
 * Reads are synchronous (react-query's initialData is), so the saved pages are loaded
 * into memory once — call primeStoredSearches() when the search screen opens.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "gutsy.searchPages.v1";
const MAX_ENTRIES = 40;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const WRITE_DELAY_MS = 1_000;

type Entry = { page: unknown; at: number };

const memory = new Map<string, Entry>();
let primed: Promise<void> | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

/** Load saved pages into memory (once). Never throws. */
export function primeStoredSearches(): Promise<void> {
  if (!primed) {
    primed = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as [string, Entry][];
        const now = Date.now();
        for (const [key, entry] of saved) {
          if (now - entry.at < MAX_AGE_MS && !memory.has(key)) memory.set(key, entry);
        }
      })
      .catch(() => undefined);
  }
  return primed;
}

export function getStoredSearch(key: string): Entry | null {
  const entry = memory.get(key);
  if (!entry || Date.now() - entry.at > MAX_AGE_MS) return null;
  return entry;
}

export function storeSearch(key: string, page: unknown): void {
  memory.delete(key);
  memory.set(key, { page, at: Date.now() });
  while (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value as string);
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...memory])).catch(() => undefined);
  }, WRITE_DELAY_MS);
}
