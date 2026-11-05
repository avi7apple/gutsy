import type { AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import {
  archetypeMatchPolicy,
  isArchetypeDowngrade,
  meetsPeerGutDelta,
  MIN_GUT_DELTA,
  ALTERNATIVE_GREEN_MIN,
  ALTERNATIVE_MEDIUM_HIGH_MIN,
  ALTERNATIVE_CATEGORY_LEADER_MIN,
} from "@/lib/alternative-archetypes";
import type { ComputedScores } from "@/lib/scoring-engine";
import type { ScanResult } from "@/types/scan";
import type { ProductInfo } from "@/lib/product-lookup";

function countAdditives(ingredients?: string): number {
  if (!ingredients) return 0;
  const text = ingredients.toLowerCase();
  let n = (text.match(/\be\d{3}[a-z]?\b/g) ?? []).length;
  const additiveTerms = [
    "high fructose corn syrup",
    "aspartame",
    "sucralose",
    "acesulfame",
    "monosodium glutamate",
    "msg",
    "sodium benzoate",
    "potassium sorbate",
    "artificial flavor",
    "artificial color",
    "red 40",
    "caramel color",
  ];
  for (const term of additiveTerms) {
    if (text.includes(term)) n++;
  }
  return n;
}

export type AlternativeComparison = {
  gut_score?: number;
  nutrition?: ScanResult["nutrition"];
  ingredients?: string;
  archetype?: AlternativeArchetypeId;
};

/** Block swaps that are materially worse on sugar/fiber despite score quirks. */
const SUGAR_DOWNGRADE_MARGIN_G = 4;

export function failsNutritionDowngradeGuard(
  current: AlternativeComparison,
  candidate: ProductInfo,
): boolean {
  const curNut = current.nutrition ?? {};
  const altNut = candidate.nutrition ?? {};

  const curSugar = curNut.sugar_g ?? 0;
  const altSugar = altNut.sugar_g ?? 0;
  // Per 100 g. +4 g still blocks plain → sweetened swaps (flavored yogurt is
  // 10 g+), but not chips with 3.6 g (≈1 g a serving) for a 0 g chip.
  if (curSugar <= 8 && altSugar > curSugar + SUGAR_DOWNGRADE_MARGIN_G) return true;

  // Unknown fiber isn't low fiber: only compare when the candidate reports it.
  const curFiber = curNut.fiber_g ?? 0;
  const altFiber = altNut.fiber_g;
  // Only block fiber downgrade when sugar is not clearly improved (e.g. zero-sugar swaps).
  if (typeof altFiber === "number" && curFiber >= 5 && altFiber + 2 < curFiber && altSugar >= curSugar) return true;

  return false;
}

/**
 * Yuka-grade eligibility: +15 Gutsy minimum, tier-aware, nutrition downgrade guard.
 */
export function isEligibleAlternative(
  current: AlternativeComparison,
  candidate: ProductInfo,
  candidateScores: ComputedScores,
  candidateArchetype: AlternativeArchetypeId,
): boolean {
  if (failsNutritionDowngradeGuard(current, candidate)) return false;

  const currentGut = Math.round(current.gut_score ?? 0);
  const candidateGut = Math.round(candidateScores.gut_score ?? 0);
  const delta = candidateGut - currentGut;

  const currentArchetype = current.archetype ?? "standard";
  const policy = archetypeMatchPolicy(currentArchetype, candidateArchetype);

  if (!policy.crossTierAllowed && isArchetypeDowngrade(currentArchetype, candidateArchetype)) {
    return false;
  }

  if (policy.sameTier) {
    return delta >= MIN_GUT_DELTA;
  }

  if (isArchetypeDowngrade(currentArchetype, candidateArchetype)) {
    return false;
  }

  return delta >= policy.minDelta;
}

/**
 * Same-tier peer picks for top-tier products when strict +15 yields zero.
 * Requires matching archetype, no tier downgrade, and candidate gut >= current.
 */
export function isPeerEligibleAlternative(
  current: AlternativeComparison,
  candidate: ProductInfo,
  candidateScores: ComputedScores,
  candidateArchetype: AlternativeArchetypeId,
): boolean {
  if (failsNutritionDowngradeGuard(current, candidate)) return false;

  const currentArchetype = current.archetype ?? "standard";
  if (currentArchetype !== candidateArchetype) return false;
  if (isArchetypeDowngrade(currentArchetype, candidateArchetype)) return false;

  const currentGut = Math.round(current.gut_score ?? 0);
  const candidateGut = Math.round(candidateScores.gut_score ?? 0);
  return meetsPeerGutDelta(currentGut, candidateGut);
}

/** @deprecated Use isEligibleAlternative */
export function isBetterAlternative(
  current: AlternativeComparison,
  candidate: ProductInfo,
  candidateScores: ComputedScores,
): boolean {
  return isEligibleAlternative(
    current,
    candidate,
    candidateScores,
    current.archetype ?? "standard",
  );
}

/** Rank key for alternatives — higher is better (category leaders). */
export function alternativeRankScore(
  current: AlternativeComparison,
  candidate: ProductInfo,
  candidateScores: ComputedScores,
  candidateArchetype: AlternativeArchetypeId,
): number {
  const curNut = current.nutrition ?? {};
  const altNut = candidate.nutrition ?? {};
  const gut = (candidateScores.gut_score ?? 0) * 1000;
  const sugarGain = Math.max(0, (curNut.sugar_g ?? 0) - (altNut.sugar_g ?? 0)) * 10;
  const calGain = Math.max(0, (curNut.calories ?? 0) - (altNut.calories ?? 0));
  const fiberGain = Math.max(0, (altNut.fiber_g ?? 0) - (curNut.fiber_g ?? 0)) * 8;
  const sodiumGain = Math.max(0, ((curNut.sodium_mg ?? 0) - (altNut.sodium_mg ?? 0)) / 10);
  const addGain =
    Math.max(0, countAdditives(current.ingredients) - countAdditives(candidate.ingredients)) * 5;

  const currentArchetype = current.archetype ?? "standard";
  const sameTierBonus = currentArchetype === candidateArchetype ? 50 : 0;

  return gut + sugarGain + calGain + fiberGain + sodiumGain + addGain + sameTierBonus;
}

export type RankedAlternativeCandidate = {
  scores: ComputedScores;
  rank: number;
  fame: number;
  completeness: number;
  sameTier: boolean;
};

function compareCandidatesWithinBucket(
  a: RankedAlternativeCandidate,
  b: RankedAlternativeCandidate,
): number {
  if (b.rank !== a.rank) return b.rank - a.rank;
  const aGut = a.scores.gut_score ?? 0;
  const bGut = b.scores.gut_score ?? 0;
  if (bGut !== aGut) return bGut - aGut;
  if (a.sameTier !== b.sameTier) return a.sameTier ? -1 : 1;
  if (b.fame !== a.fame) return b.fame - a.fame;
  if (b.completeness !== a.completeness) return b.completeness - a.completeness;
  return 0;
}

function tieredAlternativeSelection<T extends RankedAlternativeCandidate>(
  scored: T[],
  maxCount: number,
  minEligible: number,
): T[] {
  const eligible = scored.filter((entry) => (entry.scores.gut_score ?? 0) >= minEligible);
  const greens = eligible
    .filter((entry) => (entry.scores.gut_score ?? 0) >= ALTERNATIVE_GREEN_MIN)
    .sort(compareCandidatesWithinBucket);
  const mediumHigh = eligible
    .filter((entry) => {
      const gut = entry.scores.gut_score ?? 0;
      return gut >= ALTERNATIVE_MEDIUM_HIGH_MIN && gut < ALTERNATIVE_GREEN_MIN;
    })
    .sort(compareCandidatesWithinBucket);
  const leaders = eligible
    .filter((entry) => {
      const gut = entry.scores.gut_score ?? 0;
      return gut >= ALTERNATIVE_CATEGORY_LEADER_MIN && gut < ALTERNATIVE_MEDIUM_HIGH_MIN;
    })
    .sort(compareCandidatesWithinBucket);
  const improved =
    minEligible < ALTERNATIVE_CATEGORY_LEADER_MIN
      ? eligible
          .filter((entry) => {
            const gut = entry.scores.gut_score ?? 0;
            return gut >= minEligible && gut < ALTERNATIVE_CATEGORY_LEADER_MIN;
          })
          .sort(compareCandidatesWithinBucket)
      : [];

  const combined = [...greens, ...mediumHigh];
  if (combined.length >= maxCount) {
    return combined.slice(0, maxCount);
  }
  const withLeaders = [...combined, ...leaders];
  if (withLeaders.length >= maxCount) {
    return withLeaders.slice(0, maxCount);
  }
  return [...withLeaders, ...improved].slice(0, maxCount);
}

function resolveAlternativeMinEligible(currentGut?: number): number {
  if (typeof currentGut !== "number") return ALTERNATIVE_CATEGORY_LEADER_MIN;
  return Math.max(40, Math.round(currentGut) + MIN_GUT_DELTA);
}

/** Green (≥70) first, then medium-high (65–69), then category leaders (58–64). */
export function selectTopAlternatives<T extends RankedAlternativeCandidate>(
  scored: T[],
  maxCount: number,
  currentGut?: number,
): T[] {
  return tieredAlternativeSelection(scored, maxCount, resolveAlternativeMinEligible(currentGut));
}

export type PeerScoredCandidate = RankedAlternativeCandidate & {
  product: ProductInfo;
};

/**
 * Best-available picks when strict +15 yields zero: same category, no tier downgrade,
 * candidate gut at or above current (greens preferred via tiered selection).
 */
export function isBestAvailableEligibleAlternative(
  current: AlternativeComparison,
  candidate: ProductInfo,
  candidateScores: ComputedScores,
  candidateArchetype: AlternativeArchetypeId,
): boolean {
  if (failsNutritionDowngradeGuard(current, candidate)) return false;

  const currentArchetype = current.archetype ?? "standard";
  if (isArchetypeDowngrade(currentArchetype, candidateArchetype)) return false;

  const currentGut = Math.round(current.gut_score ?? 0);
  const candidateGut = Math.round(candidateScores.gut_score ?? 0);
  return candidateGut >= currentGut;
}

/** Same-tier peer picks: prefer green scores, then medium-high, then leaders. */
export function selectPeerAlternatives<T extends PeerScoredCandidate>(
  scored: T[],
  maxCount: number,
  currentGut?: number,
): T[] {
  const minEligible = Math.min(
    ALTERNATIVE_CATEGORY_LEADER_MIN,
    typeof currentGut === "number" ? Math.max(40, Math.round(currentGut)) : ALTERNATIVE_CATEGORY_LEADER_MIN,
  );
  return tieredAlternativeSelection(scored, maxCount, minEligible);
}

/** Category-leader fallback: prefer higher scores, then top greens in the leaf. */
export function selectBestAvailableAlternatives<T extends PeerScoredCandidate>(
  scored: T[],
  maxCount: number,
  currentGut: number,
): T[] {
  const roundedCurrent = Math.round(currentGut);
  const strictlyBetter = scored.filter(
    (entry) => (entry.scores.gut_score ?? 0) > roundedCurrent,
  );
  const pool = strictlyBetter.length > 0 ? strictlyBetter : scored;
  const minEligible = Math.min(
    ALTERNATIVE_CATEGORY_LEADER_MIN,
    Math.max(40, roundedCurrent),
  );
  return tieredAlternativeSelection(pool, maxCount, minEligible);
}
