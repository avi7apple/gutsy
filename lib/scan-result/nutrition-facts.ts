/**
 * Pure helpers for the Nutrition facts dropdown: serving size, % Daily Value,
 * plain-word ratings and the one-line "for your gut" note. Values arrive per
 * 100 g (that's how ScanResult.nutrition is stored); "per serving" is derived
 * from the serving weight printed on the label.
 */
import type { ScanNutrition } from "@/types/scan";

export type NutrientKey = "calories" | "fat_g" | "saturated_fat_g" | "sodium_mg" | "carbs_g" | "fiber_g" | "sugar_g" | "protein_g";

/** FDA Daily Values for a 2,000 calorie diet. Sugars have no Daily Value. */
const DAILY_VALUES: Partial<Record<NutrientKey, number>> = {
  fat_g: 78,
  saturated_fat_g: 20,
  sodium_mg: 2300,
  carbs_g: 275,
  fiber_g: 28,
  protein_g: 50,
};

export type RatingTone = "good" | "watch" | "high";
export type Rating = { label: string; tone: RatingTone };

/** "1½ cup (39 g)" → 39. Only grams count: a volume alone can't give a weight. */
export function parseServingGrams(display: string | undefined | null): number | undefined {
  if (!display) return undefined;
  const bracketed = display.match(/\(\s*(\d+(?:\.\d+)?)\s*g\s*\)/i);
  const plain = display.match(/(\d+(?:\.\d+)?)\s*g\b/i);
  const grams = Number((bracketed ?? plain)?.[1]);
  return Number.isFinite(grams) && grams > 0 && grams <= 1000 ? grams : undefined;
}

export function hasNutrition(n: ScanNutrition | undefined | null): n is ScanNutrition {
  return !!n && Object.values(n).some((v) => typeof v === "number" && Number.isFinite(v));
}

/** Per-100 g values scaled to a serving (or returned as-is when `grams` is 100). */
export function scaleNutrition(per100: ScanNutrition, grams: number): ScanNutrition {
  const out: ScanNutrition = {};
  for (const [k, v] of Object.entries(per100)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = (v * grams) / 100;
  }
  return out;
}

export function dailyValuePercent(key: NutrientKey, amount: number | undefined): number | undefined {
  const dv = DAILY_VALUES[key];
  if (dv == null || amount == null) return undefined;
  return Math.round((amount / dv) * 100);
}

// Ratings are judged per 100 g, so a small serving can't hide a salty product.
export function rateSugar(per100: number): Rating {
  if (per100 <= 5) return { label: "Low", tone: "good" };
  if (per100 <= 15) return { label: "Some", tone: "watch" };
  return { label: "High", tone: "high" };
}

export function rateFiber(per100: number): Rating {
  if (per100 >= 3) return { label: "Good", tone: "good" };
  if (per100 >= 1.5) return { label: "Some", tone: "watch" };
  return { label: "Low", tone: "watch" };
}

export function rateSodium(per100Mg: number): Rating {
  if (per100Mg <= 120) return { label: "Low", tone: "good" };
  if (per100Mg <= 600) return { label: "Watch", tone: "watch" };
  return { label: "High", tone: "high" };
}

/** One sentence on what these numbers mean for digestion, or null when nothing stands out. */
export function gutNote(per100: ScanNutrition): string | null {
  const sugar = per100.sugar_g;
  const fiber = per100.fiber_g;
  const sodium = per100.sodium_mg;
  if (sugar != null && sugar > 15) return "High sugar can feed less-friendly gut bacteria and cause bloating.";
  if (sodium != null && sodium > 600) return "A lot of sodium can pull water into your gut and leave you bloated.";
  if (sugar != null && sugar <= 5 && fiber != null && fiber >= 3) return "Low sugar and plenty of fiber make this gentle on digestion.";
  if (fiber != null && fiber < 1.5) return "Very little fiber means less food for your good gut bacteria.";
  if (sugar != null && sugar <= 5) return "Low sugar means fewer bloating triggers.";
  return null;
}

/** 140 → "140", 2.5 → "2.5", 0.5 → "0.5": whole numbers stay whole, small ones keep one decimal. */
export function formatAmount(value: number): string {
  if (value >= 10) return String(Math.round(value));
  return String(Math.round(value * 10) / 10);
}
