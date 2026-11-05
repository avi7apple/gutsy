import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveAuthenticatedUser } from "@/lib/auth-session";
import { applyDecision, applySwap, removeTripItem, tripItemKey } from "@/lib/trip/trip-logic";
import type { Trip, TripDecision } from "@/lib/trip/types";

// One open shopping trip per user, kept on-device. The Scan screen and the
// Groceries tab both read it, so changes are broadcast to subscribers.
const KEY_PREFIX = "gutsy:trip:v1:";

type Listener = (trip: Trip | null) => void;
const listeners = new Set<Listener>();
let cache: { key: string; trip: Trip | null } | null = null;

async function storageKey(): Promise<string> {
  try {
    const { user } = await resolveAuthenticatedUser();
    return `${KEY_PREFIX}${user?.id ?? "anon"}`;
  } catch {
    return `${KEY_PREFIX}anon`;
  }
}

async function write(trip: Trip | null): Promise<void> {
  const key = await storageKey();
  cache = { key, trip };
  try {
    if (trip) await AsyncStorage.setItem(key, JSON.stringify(trip));
    else await AsyncStorage.removeItem(key);
  } finally {
    listeners.forEach((l) => l(trip));
  }
}

export async function getActiveTrip(): Promise<Trip | null> {
  const key = await storageKey();
  if (cache?.key === key) return cache.trip;
  let trip: Trip | null = null;
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    trip = parsed && Array.isArray(parsed.items) ? (parsed as Trip) : null;
  } catch {
    trip = null;
  }
  cache = { key, trip };
  return trip;
}

export function subscribeToTrip(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Starts a trip, or returns the one already open. */
export async function startTrip(): Promise<Trip> {
  const existing = await getActiveTrip();
  if (existing) return existing;
  const trip: Trip = { id: `${Date.now()}`, startedAt: new Date().toISOString(), items: [] };
  await write(trip);
  return trip;
}

export async function recordTripDecision(
  input: { name: string; brand: string | null; barcode: string | null; score: number | null },
  decision: TripDecision,
): Promise<void> {
  const trip = await getActiveTrip();
  if (!trip) return;
  await write(applyDecision(trip, input, decision));
}

type TripProduct = { name: string; brand: string | null; barcode: string | null; score: number | null };

// The trip as it was right before the latest swap, so it can be undone from
// either screen that offers Undo. Only the latest swap is undoable.
let lastSwap: { tripId: string; originalKey: string; before: Trip } | null = null;

/** Swap `original` for `replacement` in the open trip. False when no trip is open. */
export async function swapInTrip(original: TripProduct, replacement: TripProduct): Promise<boolean> {
  const trip = await getActiveTrip();
  if (!trip) return false;
  lastSwap = { tripId: trip.id, originalKey: tripItemKey(original.barcode, original.name), before: trip };
  await write(applySwap(trip, original, replacement));
  return true;
}

/** Whether the swap that replaced this product can still be undone. */
export function canUndoSwap(originalKey: string): boolean {
  return lastSwap?.originalKey === originalKey && cache?.trip?.id === lastSwap.tripId;
}

/** Undo the latest swap of this product (restores the trip exactly as it was). */
export async function undoSwap(originalKey: string): Promise<void> {
  const trip = await getActiveTrip();
  if (!trip || !lastSwap || lastSwap.originalKey !== originalKey || lastSwap.tripId !== trip.id) return;
  const before = lastSwap.before;
  lastSwap = null;
  await write(before);
}

export async function removeFromTrip(key: string): Promise<void> {
  const trip = await getActiveTrip();
  if (!trip) return;
  await write(removeTripItem(trip, key));
}

export async function endTrip(): Promise<void> {
  await write(null);
}
