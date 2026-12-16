import { computeCartScore } from "@/lib/haul/haul-stats";
import { gotItems, tripSwapSummary } from "@/lib/trip/trip-logic";
import type { Trip } from "@/lib/trip/types";

/** With nothing scanned for this long, the bar asks if the trip is still going. */
export const FORGOTTEN_TRIP_MS = 4 * 60 * 60 * 1000;

export type CartView = {
  /** Products in the cart (skipped and swapped-out ones don't count). */
  count: number;
  /** The score the receipt will show, or null until something in the cart has one. */
  score: number | null;
  swaps: { count: number; points: number };
  forgotten: boolean;
  title: string;
  subtitle: string;
  accessibilityLabel: string;
};

/** When something was last added, skipped or swapped; the start of the trip if nothing was. */
function lastActivity(trip: Trip): number {
  const times = [trip.startedAt, ...trip.items.map((i) => i.decidedAt)]
    .map((iso) => new Date(iso).getTime())
    .filter((t) => Number.isFinite(t));
  return times.length > 0 ? Math.max(...times) : 0;
}

/** Everything the cart bar and the pull-up cart show about the open trip. */
export function cartView(trip: Trip, now: Date = new Date()): CartView {
  const got = gotItems(trip);
  const score = computeCartScore(got);
  const items = `${got.length} ${got.length === 1 ? "item" : "items"}`;
  const forgotten = now.getTime() - lastActivity(trip) >= FORGOTTEN_TRIP_MS;
  return {
    count: got.length,
    score,
    swaps: tripSwapSummary(trip),
    forgotten,
    title: got.length === 0 ? "Cart is empty" : `${items} in cart`,
    subtitle: forgotten ? "Still shopping?" : "Shopping trip",
    accessibilityLabel: [
      "Open your cart",
      got.length === 0 ? "empty" : items,
      score === null ? null : `cart score ${score}`,
      forgotten ? "still shopping?" : null,
    ]
      .filter(Boolean)
      .join(", "),
  };
}
