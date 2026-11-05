import type { Haul, HaulItem } from "@/lib/haul/types";

export function computeCartScore(items: { score: number | null }[]): number | null {
  const scored = items.filter((i) => i.score !== null);
  if (scored.length === 0) return null;
  const sum = scored.reduce((acc, i) => acc + (i.score as number), 0);
  return Math.round(sum / scored.length);
}

export function scoredItems(items: HaulItem[]): HaulItem[] {
  return items.filter((i) => i.score !== null);
}

export function pickBestAndWorst(items: HaulItem[]): { best: HaulItem | null; worst: HaulItem | null } {
  const scored = scoredItems(items);
  if (scored.length === 0) return { best: null, worst: null };
  const sorted = [...scored].sort((a, b) => (b.score as number) - (a.score as number));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  // With a single scored item there is no meaningful "worst".
  return { best, worst: worst.id === best.id ? null : worst };
}

/** Change in cart score versus the previous haul, or null when there's nothing to compare. */
export function trendVsPrevious(hauls: Haul[], index: number): number | null {
  const current = hauls[index]?.cartScore;
  const previous = hauls[index + 1]?.cartScore;
  if (current == null || previous == null) return null;
  return current - previous;
}

export function displayName(item: HaulItem): string {
  const base = item.matchedName ?? item.name;
  if (item.brand && !base.toLowerCase().includes(item.brand.toLowerCase())) {
    return `${item.brand} ${base}`;
  }
  return base;
}

export function itemCountLabel(count: number): string {
  return `${count} item${count === 1 ? "" : "s"}`;
}

/** "Swapped Lay's (40) for Snackish (78) · +38", or "Made 3 swaps · +95 pts". */
export function haulSwapLine(haul: Haul): string | null {
  const swaps = haul.swaps ?? [];
  if (swaps.length === 0) return null;
  const gain = (s: (typeof swaps)[number]) =>
    s.from.score !== null && s.to.score !== null ? s.to.score - s.from.score : 0;
  if (swaps.length === 1) {
    const s = swaps[0];
    const label = (p: { name: string; brand: string | null; score: number | null }) =>
      `${p.brand || p.name}${p.score !== null ? ` (${p.score})` : ""}`;
    const g = gain(s);
    return `Swapped ${label(s.from)} for ${label(s.to)}${g > 0 ? ` · +${g}` : ""}`;
  }
  const total = swaps.reduce((sum, s) => sum + Math.max(0, gain(s)), 0);
  return `Made ${swaps.length} swaps${total > 0 ? ` · +${total} pts` : ""}`;
}
