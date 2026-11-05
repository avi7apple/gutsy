import type { Haul, HaulItem } from "@/lib/haul/types";
import { computeCartScore } from "@/lib/haul/haul-stats";
import type { Trip, TripDecision, TripItem, TripSwapSource } from "@/lib/trip/types";

/** Score under this counts as "left a poor product on the shelf". */
export const LOW_SCORE_THRESHOLD = 40;

export function tripItemKey(barcode: string | null | undefined, name: string): string {
  const code = barcode?.trim();
  if (code) return `b:${code}`;
  return `n:${name.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

/**
 * Record a decision. Re-scanning the same product replaces the earlier
 * decision and moves it to the end, rather than adding a duplicate.
 */
export function applyDecision(
  trip: Trip,
  input: { name: string; brand: string | null; barcode: string | null; score: number | null },
  decision: TripDecision,
  now: Date = new Date(),
): Trip {
  const key = tripItemKey(input.barcode, input.name);
  const previous = trip.items.find((i) => i.key === key);
  const item: TripItem = {
    key,
    name: input.name,
    brand: input.brand,
    barcode: input.barcode,
    score: input.score,
    decision,
    decidedAt: now.toISOString(),
    // Re-scanning a swapped-in product and keeping it is still that swap.
    ...(decision === "got" && previous?.swappedFrom ? { swappedFrom: previous.swappedFrom } : {}),
  };
  return { ...trip, items: [...trip.items.filter((i) => i.key !== key), item] };
}

type TripProductInput = { name: string; brand: string | null; barcode: string | null; score: number | null };

/**
 * Put `replacement` in the cart instead of `original`. The original is kept
 * as "swapped_out" (never counted twice, whether it was undecided or already
 * "got"); the replacement is "got" and remembers what it replaced.
 */
export function applySwap(
  trip: Trip,
  original: TripProductInput,
  replacement: TripProductInput,
  now: Date = new Date(),
): Trip {
  const originalKey = tripItemKey(original.barcode, original.name);
  const replacementKey = tripItemKey(replacement.barcode, replacement.name);
  if (originalKey === replacementKey) return trip;
  const at = now.toISOString();
  const source: TripSwapSource = {
    key: originalKey,
    name: original.name,
    brand: original.brand,
    barcode: original.barcode,
    score: original.score,
  };
  const out: TripItem = { key: originalKey, ...productFields(original), decision: "swapped_out", decidedAt: at };
  const inn: TripItem = { key: replacementKey, ...productFields(replacement), decision: "got", decidedAt: at, swappedFrom: source };
  const rest = trip.items.filter((i) => i.key !== originalKey && i.key !== replacementKey);
  return { ...trip, items: [...rest, out, inn] };
}

function productFields(p: TripProductInput): Pick<TripItem, "name" | "brand" | "barcode" | "score"> {
  return { name: p.name, brand: p.brand, barcode: p.barcode, score: p.score };
}

/** Points a swap gained, when both scores are known. */
export function swapGain(item: TripItem): number | null {
  const from = item.swappedFrom?.score;
  return item.swappedFrom && typeof from === "number" && typeof item.score === "number" ? item.score - from : null;
}

/** Items in the cart that went in as swaps. */
export function swappedInItems(trip: Trip): TripItem[] {
  return trip.items.filter((i) => i.decision === "got" && !!i.swappedFrom);
}

/** "1 swap · +38 pts" summary numbers for a trip. */
export function tripSwapSummary(trip: Trip): { count: number; points: number } {
  const swaps = swappedInItems(trip);
  return { count: swaps.length, points: swaps.reduce((sum, i) => sum + (swapGain(i) ?? 0), 0) };
}

export function removeTripItem(trip: Trip, key: string): Trip {
  return { ...trip, items: trip.items.filter((i) => i.key !== key) };
}

export function gotItems(trip: Trip): TripItem[] {
  return trip.items.filter((i) => i.decision === "got");
}

export function skippedItems(trip: Trip): TripItem[] {
  return trip.items.filter((i) => i.decision === "skipped");
}

export function swappedOutItems(trip: Trip): TripItem[] {
  return trip.items.filter((i) => i.decision === "swapped_out");
}

function toHaulItem(item: TripItem, index: number): HaulItem {
  return {
    id: `${item.key}-${index}`,
    name: item.name,
    brand: item.brand,
    kind: "packaged",
    score: item.score,
    matchedName: item.name,
    barcode: item.barcode,
  };
}

/** Turn a finished trip into a haul for the Groceries history and share card. */
export function tripToHaul(trip: Trip, now: Date = new Date()): Haul {
  const items = gotItems(trip).map(toHaulItem);
  return {
    id: `${now.getTime()}`,
    createdAt: now.toISOString(),
    items,
    cartScore: computeCartScore(items),
    source: "trip",
    skipped: skippedItems(trip).map((i) => ({ name: i.name, brand: i.brand, score: i.score })),
    swaps: swappedInItems(trip).map((i) => ({
      from: {
        name: i.swappedFrom!.name,
        brand: i.swappedFrom!.brand,
        score: i.swappedFrom!.score,
        barcode: i.swappedFrom!.barcode,
      },
      to: { name: i.name, brand: i.brand, score: i.score, barcode: i.barcode },
    })),
  };
}

/** How many low-scoring products were left on the shelf. */
export function countSkippedLow(skipped: { score: number | null }[] | undefined): number {
  return (skipped ?? []).filter((s) => s.score !== null && s.score < LOW_SCORE_THRESHOLD).length;
}
