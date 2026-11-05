/**
 * Home "Your last cart" receipt + next-trip goal, derived from saved hauls
 * (newest first, as listHauls returns them). Pure — safe for Node tests.
 */
import { displayName, trendVsPrevious } from "@/lib/haul/haul-stats";
import type { Haul, HaulItem } from "@/lib/haul/types";

/** `barcode` is null for fresh items or ones we couldn't match — those have no product page. */
export type ReceiptLine = { id: string; name: string; score: number; barcode: string | null };

export type CartReceipt = {
  haul: Haul;
  tripNumber: number;
  cartScore: number;
  trend: number | null;
  personalBest: boolean;
  /** Best items first, plus the biggest drag if it isn't already shown. */
  lines: ReceiptLine[];
  moreCount: number;
  goal: number;
  /** Consecutive trips (ending with this one) that beat the trip before. */
  streak: number;
};

/** Home shows 4 items: the best three plus the one dragging the score down. */
const MAX_LINES = 4;

function isScored(item: HaulItem): item is HaulItem & { score: number } {
  return item.score !== null;
}

/** Next round-number target above the score: 78 → 80, 80 → 85, 97 → 100. */
export function nextGoal(score: number): number {
  return Math.min(100, (Math.floor(score / 5) + 1) * 5);
}

export function improvementStreak(scored: Haul[]): number {
  let streak = 0;
  for (let i = 0; i < scored.length - 1; i++) {
    if ((scored[i].cartScore as number) > (scored[i + 1].cartScore as number)) streak++;
    else break;
  }
  return streak;
}

export function buildCartReceipt(hauls: Haul[]): CartReceipt | null {
  const scored = hauls.filter((h) => h.cartScore !== null);
  const latest = scored[0];
  if (!latest) return null;

  const cartScore = latest.cartScore as number;
  const earlierBest = scored.slice(1).reduce((best, h) => Math.max(best, h.cartScore as number), -1);
  const items = latest.items.filter(isScored).sort((a, b) => b.score - a.score);

  const lines: ReceiptLine[] = items
    .slice(0, MAX_LINES - 1)
    .map((i) => ({ id: i.id, name: displayName(i), score: i.score, barcode: i.barcode }));
  const worst = items[items.length - 1];
  if (worst && !lines.some((l) => l.id === worst.id)) {
    lines.push({ id: worst.id, name: displayName(worst), score: worst.score, barcode: worst.barcode });
  } else if (items[MAX_LINES - 1]) {
    const last = items[MAX_LINES - 1];
    lines.push({ id: last.id, name: displayName(last), score: last.score, barcode: last.barcode });
  }

  return {
    haul: latest,
    tripNumber: hauls.length - hauls.indexOf(latest),
    cartScore,
    trend: trendVsPrevious(scored, 0),
    personalBest: scored.length > 1 && cartScore > earlierBest,
    lines,
    moreCount: Math.max(latest.items.length - lines.length, 0),
    goal: nextGoal(cartScore),
    streak: improvementStreak(scored),
  };
}

export type SwapCandidate = {
  key: string;
  barcode: string;
  name: string;
  brand: string | null;
  score: number;
  /** How many saved trips included it. */
  trips: number;
  inLatestTrip: boolean;
};

/** Below this an item is worth swapping (amber/red on the score scale). */
export const SWAP_SCORE_THRESHOLD = 60;

/**
 * Low-scoring packaged items from recent trips, most-bought first. Only items
 * with a barcode — that's what the alternatives engine can work from.
 */
export function pickSwapCandidates(hauls: Haul[], max = 3, recentTrips = 6): SwapCandidate[] {
  const recent = hauls.slice(0, recentTrips);
  const latestId = hauls[0]?.id;
  const byKey = new Map<string, SwapCandidate>();
  for (const haul of recent) {
    for (const item of haul.items) {
      if (!item.barcode || item.score === null || item.score >= SWAP_SCORE_THRESHOLD) continue;
      const existing = byKey.get(item.barcode);
      if (existing) {
        existing.trips += 1;
        existing.inLatestTrip ||= haul.id === latestId;
        continue;
      }
      byKey.set(item.barcode, {
        key: item.barcode,
        barcode: item.barcode,
        name: item.matchedName ?? item.name,
        brand: item.brand,
        score: item.score,
        trips: 1,
        inLatestTrip: haul.id === latestId,
      });
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.trips - a.trips || Number(b.inLatestTrip) - Number(a.inLatestTrip) || a.score - b.score)
    .slice(0, max);
}

/** Cart-score points a swap adds: the item's gain spread over the scored items. */
export function swapGain(itemScore: number, altScore: number, scoredItemCount: number): number {
  if (scoredItemCount <= 0) return 0;
  return Math.round((altScore - itemScore) / scoredItemCount);
}
