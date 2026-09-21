/**
 * The ONLY ingredients allowed to be "neutral" (riskLevel 0): substances with
 * no physiological effect at food doses. Everything else in the DB — and every
 * unknown ingredient — must be positive, moderate, or negative.
 *
 * This file must stay tiny. If you're tempted to add something here, it
 * probably belongs in another category as riskLevel 1.
 */

import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const INERT_ENTRIES: IngredientDbEntry[] = [
  { pattern: /purified water|filtered water|spring water|mineral water|\bwater\b/, displayName: "Water", impact: "neutral", riskLevel: 0, tier: "main", category: "inert",
    why: "Primary hydration base; generally fine, though flavored or sweetened drinks built on water still carry the rest of the formulation's downsides." },
  { pattern: /\bice\b(?! cream)/, displayName: "Ice", impact: "neutral", riskLevel: 0, tier: "micro", category: "inert",
    why: "Frozen water; no physiological effect beyond hydration." },
  { pattern: /\bnitrogen\b/, displayName: "Nitrogen", impact: "neutral", riskLevel: 0, tier: "micro", category: "inert", eNumbers: ["e941"],
    why: "Inert packaging and widget gas that displaces oxygen to keep food fresh; biologically inactive." },
  { pattern: /\boxygen\b|\bair\b(?=,|\)|$)/, displayName: "Air", impact: "neutral", riskLevel: 0, tier: "micro", category: "inert", eNumbers: ["e948"],
    why: "Whipping gas with no physiological effect at food exposure." },
  { pattern: /\bargon\b|\bhelium\b/, displayName: "Inert Gas", impact: "neutral", riskLevel: 0, tier: "micro", category: "inert", eNumbers: ["e938", "e939"],
    why: "Inert packaging gases; biologically inactive." },
];

/** True if a display name / token matches an inert (genuinely neutral) entry. */
export function isKnownInert(name: string): boolean {
  const text = name.toLowerCase().trim();
  if (!text) return false;
  return INERT_ENTRIES.some((entry) => entry.pattern.test(text));
}
