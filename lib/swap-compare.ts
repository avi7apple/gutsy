/**
 * "vs" facts for a Better Alternatives dropdown: the handful of label facts
 * where the scanned product and an alternative differ most, with who wins each.
 * Built from the same At-a-glance signals the scan result page shows, and from
 * per-100 g nutrition so both products are measured the same way.
 */
import { buildAtAGlance } from "@/lib/product-at-a-glance";
import { countProductAdditives } from "@/lib/product-ingredients";
import type { ProductInfo } from "@/lib/product-lookup";

export type SwapFactWinner = "alternative" | "scanned";

export type SwapFactRow = {
  key: string;
  label: string;
  scanned: string;
  alternative: string;
  winner: SwapFactWinner;
};

export type SwapComparison = {
  rows: SwapFactRow[];
  /** True when any row is a per-100 g nutrition number. */
  per100g: boolean;
  alternativeWins: number;
};

export const MAX_SWAP_FACT_ROWS = 5;

type Candidate = SwapFactRow & { weight: number };

type Per100g = {
  sugar_g?: number;
  protein_g?: number;
  fiber_g?: number;
  sodium_mg?: number;
  saturated_fat_g?: number;
};

/** Nutrition per 100 g, or null when the record's basis can't be converted. */
export function nutritionPer100g(product: ProductInfo): Per100g | null {
  const n = product.nutrition ?? {};
  let factor = 1;
  if (product.nutrition_basis === "per_serving") {
    if (!product.serving_g || product.serving_g <= 0) return null;
    factor = 100 / product.serving_g;
  }
  const scale = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v * factor : undefined);
  return {
    sugar_g: scale(n.sugar_g),
    protein_g: scale(n.protein_g),
    fiber_g: scale(n.fiber_g),
    sodium_mg: scale(n.sodium_mg),
    saturated_fat_g: scale(n.saturated_fat_g),
  };
}

function novaNumber(label: string): number | null {
  const m = /NOVA\s*(\d)/i.exec(label);
  return m ? Number(m[1]) : null;
}

function grams(v: number, unit: "g" | "mg"): string {
  if (unit === "mg") return `${Math.round(v)} mg`;
  return `${v < 10 ? Math.round(v * 10) / 10 : Math.round(v)} g`;
}

const NUMERIC: {
  key: keyof Per100g;
  label: string;
  unit: "g" | "mg";
  higherIsBetter: boolean;
  /** Smallest absolute per-100 g difference worth a row. */
  minDiff: number;
}[] = [
  { key: "sugar_g", label: "Sugar", unit: "g", higherIsBetter: false, minDiff: 2 },
  { key: "protein_g", label: "Protein", unit: "g", higherIsBetter: true, minDiff: 2 },
  { key: "fiber_g", label: "Fiber", unit: "g", higherIsBetter: true, minDiff: 1.5 },
  { key: "sodium_mg", label: "Sodium", unit: "mg", higherIsBetter: false, minDiff: 60 },
  { key: "saturated_fat_g", label: "Saturated fat", unit: "g", higherIsBetter: false, minDiff: 1 },
];

/**
 * Up to MAX_SWAP_FACT_ROWS rows, biggest differences first. Rows where the
 * scanned product wins are kept (shown honestly). Facts missing on either
 * side are left out.
 */
export function compareForSwap(scanned: ProductInfo, alternative: ProductInfo): SwapComparison {
  const a = buildAtAGlance(scanned);
  const b = buildAtAGlance(alternative);
  const out: Candidate[] = [];
  const push = (row: Omit<Candidate, "winner">, altBetter: boolean) =>
    out.push({ ...row, winner: altBetter ? "alternative" : "scanned" });

  // Seed oils: only meaningful when exactly one side has them.
  if (!!a.seedOils !== !!b.seedOils) {
    push({ key: "seedOils", label: "Seed oils", scanned: a.seedOils ?? "None", alternative: b.seedOils ?? "None", weight: 3 }, !b.seedOils);
  }

  const additivesA = countProductAdditives(scanned);
  const additivesB = countProductAdditives(alternative);
  if (additivesA !== additivesB) {
    const diff = Math.abs(additivesA - additivesB);
    push(
      { key: "additives", label: "Additives", scanned: String(additivesA), alternative: String(additivesB), weight: Math.min(3, 1 + diff / 2) },
      additivesB < additivesA,
    );
  }

  if ((a.sugarAliasCount > 0) !== (b.sugarAliasCount > 0)) {
    push(
      { key: "addedSugar", label: "Added sugar", scanned: a.sugarAliasCount > 0 ? "Yes" : "None", alternative: b.sugarAliasCount > 0 ? "Yes" : "None", weight: 2 },
      b.sugarAliasCount === 0,
    );
  }

  const novaA = novaNumber(a.processingLevel);
  const novaB = novaNumber(b.processingLevel);
  if (novaA !== null && novaB !== null && novaA !== novaB) {
    push(
      { key: "processing", label: "Processing", scanned: `NOVA ${novaA}`, alternative: `NOVA ${novaB}`, weight: 1.5 * Math.abs(novaA - novaB) },
      novaB < novaA,
    );
  }

  const na = nutritionPer100g(scanned);
  const nb = nutritionPer100g(alternative);
  if (na && nb) {
    for (const f of NUMERIC) {
      const va = na[f.key];
      const vb = nb[f.key];
      if (va === undefined || vb === undefined) continue;
      const diff = Math.abs(va - vb);
      const base = Math.max(va, vb);
      if (diff < f.minDiff || base <= 0 || diff / base < 0.15) continue;
      const altBetter = f.higherIsBetter ? vb > va : vb < va;
      push(
        { key: f.key, label: f.label, scanned: grams(va, f.unit), alternative: grams(vb, f.unit), weight: Math.min(2.5, (diff / base) * 2.5) },
        altBetter,
      );
    }
  }

  // Sugar grams and "added sugar" say the same thing; keep the stronger one.
  const sugar = out.find((r) => r.key === "sugar_g");
  const added = out.find((r) => r.key === "addedSugar");
  const deduped = sugar && added ? out.filter((r) => r !== (sugar.weight >= added.weight ? added : sugar)) : out;

  const sorted = [...deduped].sort((x, y) => y.weight - x.weight);
  const picked = sorted.slice(0, MAX_SWAP_FACT_ROWS);
  // Honesty: if the scanned product wins anything, show at least one such row.
  const bestLoss = sorted.find((r) => r.winner === "scanned");
  if (bestLoss && !picked.includes(bestLoss) && picked.length === MAX_SWAP_FACT_ROWS) {
    picked[picked.length - 1] = bestLoss;
  }
  const rows = picked.map(({ weight: _w, ...row }) => row);
  const per100g = rows.some((r) => NUMERIC.some((f) => f.key === r.key));
  return { rows, per100g, alternativeWins: rows.filter((r) => r.winner === "alternative").length };
}

/** "Wins 4 of 5. Lay's is better on sodium." */
export function swapComparisonSummary(c: SwapComparison, scannedShortName: string): string {
  const total = c.rows.length;
  if (total === 0) return "";
  const lead = c.alternativeWins === total ? `Wins all ${total}.` : `Wins ${c.alternativeWins} of ${total}.`;
  const losses = c.rows.filter((r) => r.winner === "scanned").map((r) => r.label.toLowerCase());
  if (losses.length === 0) return lead;
  return `${lead} ${scannedShortName} is better on ${losses.join(" and ")}.`;
}
