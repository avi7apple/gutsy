import AsyncStorage from "@react-native-async-storage/async-storage";
import { track } from "@/lib/analytics";
import { resolveAuthenticatedUser } from "@/lib/auth-session";
import {
  applyDecision,
  applySwap,
  gotItems,
  removeTripItem,
  skippedItems,
  tripItemKey,
  tripSwapSummary,
} from "@/lib/trip/trip-logic";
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

/** Starts a trip, or returns the one already open. `from` is the screen it was started on. */
export async function startTrip(from: "home" | "scanner" | "history"): Promise<Trip> {
  const existing = await getActiveTrip();
  if (existing) return existing;
  const trip: Trip = { id: `${Date.now()}`, startedAt: new Date().toISOString(), items: [] };
  track("trip_started", { from });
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
  // Swaps are the product's main promise; the score gain shows if they're worth it.
  track("swap_made", {
    original_name: original.name,
    original_score: original.score,
    replacement_name: replacement.name,
    replacement_score: replacement.score,
    score_gain:
      original.score != null && replacement.score != null ? replacement.score - original.score : null,
  });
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
  track("swap_undone");
  await write(before);
}

export async function removeFromTrip(key: string): Promise<void> {
  const trip = await getActiveTrip();
  if (!trip) return;
  await write(removeTripItem(trip, key));
}

/** Closes the open trip. "finished" saved it as a haul; "cancelled" threw it away. */
export async function endTrip(outcome: "finished" | "cancelled"): Promise<void> {
  const trip = await getActiveTrip();
  if (trip) {
    const swaps = tripSwapSummary(trip);
    track(outcome === "finished" ? "trip_finished" : "trip_cancelled", {
      items: trip.items.length,
      got: gotItems(trip).length,
      skipped: skippedItems(trip).length,
      swaps: swaps.count,
      swap_points: swaps.points,
      minutes: Math.round((Date.now() - new Date(trip.startedAt).getTime()) / 60000),
    });
  }
  await write(null);
}
