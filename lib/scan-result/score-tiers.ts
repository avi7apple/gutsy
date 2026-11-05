/**
 * The one score classification used everywhere a product score is shown:
 * Poor below 40, Okay 40–59, Good 60–79, Great 80 and up. Pure (no React Native)
 * so it can be tested and used inside animations.
 */
export const SCORE_TIER_BREAKS = { okay: 40, good: 60, great: 80 } as const;

export type ScoreTierKey = "poor" | "okay" | "good" | "great";

export const SCORE_TIER_LABEL: Record<ScoreTierKey, "Poor" | "Okay" | "Good" | "Great"> = {
  poor: "Poor",
  okay: "Okay",
  good: "Good",
  great: "Great",
};

/** Bright tone: dots, meter blocks, filter chips. */
export const SCORE_TIER_ACCENT: Record<ScoreTierKey, string> = {
  poor: "#E24B4A",
  okay: "#EF9F27",
  good: "#97C459",
  great: "#3B6D11",
};

/** Darker tone: the score number itself and rings, readable on white. */
export const SCORE_TIER_INK: Record<ScoreTierKey, string> = {
  poor: "#C62F2E",
  okay: "#B26A00",
  good: "#5A8F1B",
  great: "#3B6D11",
};

export function getScoreTierKey(score: number): ScoreTierKey {
  if (score >= SCORE_TIER_BREAKS.great) return "great";
  if (score >= SCORE_TIER_BREAKS.good) return "good";
  if (score >= SCORE_TIER_BREAKS.okay) return "okay";
  return "poor";
}

/**
 * Where the marker sits on a meter of four equal blocks (Poor, Okay, Good, Great), 0–100.
 * The tiers cover uneven score ranges, so the marker moves through the block its score falls in.
 */
export function getMeterPosition(score: number): number {
  const edges = [0, SCORE_TIER_BREAKS.okay, SCORE_TIER_BREAKS.good, SCORE_TIER_BREAKS.great, 100];
  const s = Math.min(Math.max(score, 0), 100);
  const next = edges.findIndex((edge, i) => i > 0 && s < edge);
  const block = next === -1 ? 3 : next - 1;
  return ((block + (s - edges[block]) / (edges[block + 1] - edges[block])) / 4) * 100;
}
