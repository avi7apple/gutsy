import { latinLetterRatio, NON_LATIN_SCRIPT } from "@/lib/market";

// Market checks (is this the US edition?) live in lib/market.ts.

/** Prefer English display name from OFF hit. */
export function pickUsEnglishName(raw: Record<string, unknown>): string {
  const candidates = [raw.product_name_en, raw.generic_name_en, raw.product_name, raw.generic_name, raw.brands];
  for (const c of candidates) {
    const text = String(c || "").trim();
    if (!text) continue;
    if (NON_LATIN_SCRIPT.test(text)) continue;
    if (latinLetterRatio(text) >= 0.35) return text;
  }
  return String(raw.product_name_en || raw.product_name || raw.brands || "").trim();
}
