/**
 * What the share cards show for one haul. Pure — safe for Node tests.
 * Built to flatter: best items lead, low scorers stay off the card, and the
 * headline picks the strongest true thing to say about the trip.
 */
import { displayName } from "@/lib/haul/haul-stats";
import type { Haul, HaulSwapProduct } from "@/lib/haul/types";

export type ShareStyle = "receipt" | "forest" | "swap";

export type ShareLine = { id: string; name: string; score: number };

export type ShareSwap = {
  from: HaulSwapProduct & { score: number };
  to: HaulSwapProduct & { score: number };
  gain: number;
};

export type ShareModel = {
  haulId: string;
  tripNumber: number;
  createdAt: string;
  cartScore: number | null;
  trend: number | null;
  personalBest: boolean;
  itemCount: number;
  /** Items worth showing off (score ≥ SHOW_THRESHOLD), best first. */
  lines: ShareLine[];
  /** Items on the trip that aren't printed on the card. */
  moreCount: number;
  swapCount: number;
  swapGain: number;
  bestSwap: ShareSwap | null;
  /** One line for the share screen and the Forest card. */
  headline: string;
  defaultStyle: ShareStyle;
};

/** Below this an item is left off the card — nobody shares their worst buy. */
export const SHOW_THRESHOLD = 60;
const MAX_LINES = 6;

/** `hauls` newest first (as listHauls returns them); `haul` must be one of them or new. */
export function buildShareModel(haul: Haul, hauls: Haul[]): ShareModel {
  const index = hauls.findIndex((h) => h.id === haul.id);
  const older = index === -1 ? hauls : hauls.slice(index + 1);
  const previousScored = older.find((h) => h.cartScore !== null);
  const cartScore = haul.cartScore;
  const trend = cartScore !== null && previousScored ? cartScore - (previousScored.cartScore as number) : null;
  const earlierBest = older.reduce((best, h) => Math.max(best, h.cartScore ?? -1), -1);
  const personalBest = cartScore !== null && older.some((h) => h.cartScore !== null) && cartScore > earlierBest;

  const scored = haul.items
    .filter((i): i is typeof i & { score: number } => i.score !== null)
    .sort((a, b) => b.score - a.score);
  const lines = scored
    .filter((i) => i.score >= SHOW_THRESHOLD)
    .slice(0, MAX_LINES)
    .map((i) => ({ id: i.id, name: displayName(i), score: i.score }));

  const swaps = (haul.swaps ?? [])
    .filter((s) => s.from.score !== null && s.to.score !== null)
    .map((s) => ({
      from: { ...s.from, score: s.from.score as number },
      to: { ...s.to, score: s.to.score as number },
      gain: (s.to.score as number) - (s.from.score as number),
    }))
    .filter((s) => s.gain > 0)
    .sort((a, b) => b.gain - a.gain);
  const swapGain = swaps.reduce((sum, s) => sum + s.gain, 0);

  const headline = personalBest
    ? "Best cart yet."
    : trend !== null && trend > 0
      ? `Up ${trend} from last trip.`
      : swaps.length > 0
        ? `${swaps.length} smarter swap${swaps.length === 1 ? "" : "s"} this trip.`
        : "Fresh from the store.";

  const tripNumber = index === -1 ? hauls.length + 1 : hauls.length - index;

  return {
    haulId: haul.id,
    tripNumber,
    createdAt: haul.createdAt,
    cartScore,
    trend,
    personalBest,
    itemCount: haul.items.length,
    lines,
    moreCount: Math.max(haul.items.length - lines.length, 0),
    swapCount: swaps.length,
    swapGain,
    bestSwap: swaps[0] ?? null,
    headline,
    // A before/after is the most shareable story; then a personal best; else the receipt.
    defaultStyle: swaps.length > 0 ? "swap" : personalBest ? "forest" : "receipt",
  };
}

export function availableShareStyles(model: ShareModel): ShareStyle[] {
  return model.bestSwap ? ["receipt", "forest", "swap"] : ["receipt", "forest"];
}

/** Share-screen subtitle — pride framing, always true. */
export function shareScreenTagline(model: ShareModel): string {
  if (model.personalBest) return "Your best cart yet. Worth showing off.";
  if (model.trend !== null && model.trend > 0) return `Up ${model.trend} from last trip. Show it off.`;
  if (model.bestSwap) return "You made a smart swap. Pass it on.";
  return "Show friends what's in your cart.";
}
