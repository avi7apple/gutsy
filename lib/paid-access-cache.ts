/**
 * Device cache of the last-known paid-access result so cold starts don't flash
 * the paywall lock at paying users while the RevenueCat/Supabase verification
 * round-trip runs. Mirrors the primed-initial pattern in use-gut-score-query.
 *
 * Background verification always runs and corrects this value; the cache only
 * seeds the first render.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "gutsy_paid_access_v1";
// Subscription state is slow-moving and background verification corrects
// within seconds of launch — a week-old seed is still a better first guess
// than "locked".
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type CachedPaidAccess = {
  userId: string;
  hasPaidAccess: boolean;
  checkedAt: number;
};

let primed: CachedPaidAccess | null = null;
let primingPromise: Promise<void> | null = null;

async function primeInitialPaidAccess(): Promise<void> {
  if (primingPromise) return primingPromise;
  primingPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as CachedPaidAccess;
      if (
        typeof parsed?.userId === "string" &&
        typeof parsed?.hasPaidAccess === "boolean" &&
        typeof parsed?.checkedAt === "number" &&
        Date.now() - parsed.checkedAt <= MAX_AGE_MS
      ) {
        primed = parsed;
      }
    } catch {
      primed = null;
    }
  })();
  return primingPromise;
}

// Kick off priming at module load (non-blocking).
void primeInitialPaidAccess();

/** Synchronous accessor for the seeded value; null = no usable cache yet. */
export function getPrimedPaidAccess(): boolean | null {
  return primed?.hasPaidAccess ?? null;
}

export async function writePaidAccessCache(userId: string, hasPaidAccess: boolean): Promise<void> {
  const entry: CachedPaidAccess = { userId, hasPaidAccess, checkedAt: Date.now() };
  primed = entry;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Cache write failures are non-fatal — verification still ran.
  }
}

export async function clearPaidAccessCache(): Promise<void> {
  primed = null;
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
