/**
 * Device cache of the last authenticated user id. Lets auth-keyed React Query
 * caches (e.g. ["recentScans", userId]) resolve to the persisted cache key on
 * the very first render of a cold start, before the async session restore
 * finishes — instead of a useless ["recentScans", "anon"] pass.
 *
 * Cleared on sign-out. If the primed id ever mismatches the real user (account
 * switch on the same device), React Query treats them as different keys and
 * the correct data replaces it within the first auth resolution.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "gutsy_last_user_id_v1";

let primedUserId: string | null = null;
let primingPromise: Promise<void> | null = null;

async function primeLastUserId(): Promise<void> {
  if (primingPromise) return primingPromise;
  primingPromise = (async () => {
    try {
      primedUserId = await AsyncStorage.getItem(STORAGE_KEY);
    } catch {
      primedUserId = null;
    }
  })();
  return primingPromise;
}

void primeLastUserId();

/** Synchronous accessor; null until primed or when no user was cached. */
export function getPrimedLastUserId(): string | null {
  return primedUserId;
}

/** The same id for callers that can wait for the first read from storage. */
export async function readLastUserId(): Promise<string | null> {
  await primeLastUserId();
  return primedUserId;
}

export async function writeLastUserId(userId: string): Promise<void> {
  if (!userId || primedUserId === userId) return;
  primedUserId = userId;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, userId);
  } catch {
    // non-fatal
  }
}

export async function clearLastUserId(): Promise<void> {
  primedUserId = null;
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
