import AsyncStorage from "@react-native-async-storage/async-storage";
import { MAX_HAULS, mergeHauls, type HaulTombstone } from "@/lib/haul/haul-merge";
import { fetchRemoteHauls, markRemoteHaulsDeleted, uploadHauls } from "@/lib/haul/haul-remote";
import type { Haul } from "@/lib/haul/types";
import { getLocalUserId } from "@/lib/local-user";

const KEY_PREFIX = "gutsy:hauls:v1:";
const TOMBSTONE_PREFIX = "gutsy:hauls:deleted:v1:";
/** Screens ask on every focus; the account is read at most this often. */
const SYNC_MIN_INTERVAL_MS = 30_000;

// The phone keeps its own copy and reads it first (instant, works offline).
// Signed-in users' hauls are also saved to the account (public.user_hauls), so
// they show on every phone they sign in on: saves and deletes are sent right
// away, and syncHauls() merges the account's copies back in (lib/haul/haul-merge.ts).
// The trip in progress is not synced (lib/trip/trip-store.ts).

const listeners = new Set<() => void>();

/** Called after this phone's list changes: a save, a deletion, or a sync that brought something in. */
export function subscribeToHauls(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function announce(): void {
  listeners.forEach((l) => l());
}

async function readJson<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/** Local writes (and a sync's read-merge-write) run one at a time, so none is lost. */
let writeChain: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = writeChain.then(task, task);
  writeChain = next.catch(() => undefined);
  return next;
}

/** Newest first. */
export async function listHauls(): Promise<Haul[]> {
  const userId = await getLocalUserId();
  return readJson<Haul>(`${KEY_PREFIX}${userId ?? "anon"}`);
}

export async function saveHaul(haul: Haul): Promise<void> {
  const userId = await getLocalUserId();
  const saved: Haul = { ...haul, updatedAt: new Date().toISOString() };
  await serial(async () => {
    const key = `${KEY_PREFIX}${userId ?? "anon"}`;
    const existing = await readJson<Haul>(key);
    const next = [saved, ...existing.filter((h) => h.id !== saved.id)].slice(0, MAX_HAULS);
    await AsyncStorage.setItem(key, JSON.stringify(next));
  });
  announce();
  // If this fails (offline), the next sync uploads it: it's newer here than on the account.
  if (userId) void uploadHauls(userId, [saved]);
}

export async function deleteHaul(id: string): Promise<void> {
  const userId = await getLocalUserId();
  const tombstone: HaulTombstone = { id, deletedAt: new Date().toISOString() };
  await serial(async () => {
    const key = `${KEY_PREFIX}${userId ?? "anon"}`;
    const existing = await readJson<Haul>(key);
    await AsyncStorage.setItem(key, JSON.stringify(existing.filter((h) => h.id !== id)));
    if (!userId) return;
    // Kept until the account has the deletion, so another phone can't bring it back.
    const tombKey = `${TOMBSTONE_PREFIX}${userId}`;
    const tombs = await readJson<HaulTombstone>(tombKey);
    await AsyncStorage.setItem(tombKey, JSON.stringify([...tombs.filter((t) => t.id !== id), tombstone]));
  });
  announce();
  if (userId) void pushDeletions(userId, [tombstone]);
}

async function pushDeletions(userId: string, tombs: HaulTombstone[]): Promise<void> {
  if (tombs.length === 0) return;
  if (!(await markRemoteHaulsDeleted(userId, tombs))) return;
  const done = new Set(tombs.map((t) => t.id));
  await serial(async () => {
    const tombKey = `${TOMBSTONE_PREFIX}${userId}`;
    const left = (await readJson<HaulTombstone>(tombKey)).filter((t) => !done.has(t.id));
    await AsyncStorage.setItem(tombKey, JSON.stringify(left));
  });
}

let syncing: Promise<boolean> | null = null;
let lastSync: { userId: string; at: number } | null = null;

/**
 * Brings this phone and the account in line: downloads hauls made on other phones,
 * uploads ones made or edited here, applies deletions both ways. Resolves true when
 * this phone's list changed (re-read it with listHauls). Signed-out users: no-op.
 * Never throws.
 */
export function syncHauls(options?: { force?: boolean }): Promise<boolean> {
  syncing ??= runSync(options?.force ?? false).finally(() => {
    syncing = null;
  });
  return syncing;
}

async function runSync(force: boolean): Promise<boolean> {
  try {
    const userId = await getLocalUserId();
    if (!userId) return false;
    if (!force && lastSync?.userId === userId && Date.now() - lastSync.at < SYNC_MIN_INTERVAL_MS) return false;

    const remote = await fetchRemoteHauls(userId);
    if (!remote) return false;
    lastSync = { userId, at: Date.now() };

    const key = `${KEY_PREFIX}${userId}`;
    const tombKey = `${TOMBSTONE_PREFIX}${userId}`;
    const result = await serial(async () => {
      const local = await readJson<Haul>(key);
      const tombs = await readJson<HaulTombstone>(tombKey);
      const merged = mergeHauls(local, tombs, remote);
      if (merged.changed) await AsyncStorage.setItem(key, JSON.stringify(merged.hauls));
      // Deletions the account already has (or never had the haul for) are done.
      const pending = new Set(merged.deletions.map((t) => t.id));
      if (tombs.some((t) => !pending.has(t.id))) {
        await AsyncStorage.setItem(tombKey, JSON.stringify(tombs.filter((t) => pending.has(t.id))));
      }
      return merged;
    });

    if (result.changed) announce();
    if (result.upload.length > 0) void uploadHauls(userId, result.upload);
    if (result.deletions.length > 0) void pushDeletions(userId, result.deletions);
    return result.changed;
  } catch (error) {
    console.warn("[hauls] sync failed:", error);
    return false;
  }
}
