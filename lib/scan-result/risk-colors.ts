import { ScanResultColors } from "@/constants/theme";
import {
  getScoreTierKey,
  SCORE_TIER_ACCENT,
  SCORE_TIER_INK,
  SCORE_TIER_LABEL,
  type ScoreTierKey,
} from "@/lib/scan-result/score-tiers";

export { SCORE_TIER_BREAKS, getMeterPosition } from "@/lib/scan-result/score-tiers";

export type RiskDot = "red" | "amber" | "green";

export function getScoreRiskDot(score: number): RiskDot {
  if (score >= 70) return "green";
  if (score >= 40) return "amber";
  return "red";
}

export type ScoreTier = { label: "Poor" | "Okay" | "Good" | "Great"; color: string; accent: string; bg: string; text: string };

const TIER_SURFACE: Record<ScoreTierKey, { bg: string; text: string }> = {
  poor: { bg: ScanResultColors.riskRedBg, text: ScanResultColors.riskRedText },
  okay: { bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText },
  good: { bg: "#EFF6DF", text: "#3F6212" },
  great: { bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText },
};

/** The 4-tier classification for a product score: its label, colors and pill surface. */
export function getScoreTier(score: number): ScoreTier {
  const key = getScoreTierKey(score);
  return {
    label: SCORE_TIER_LABEL[key],
    color: SCORE_TIER_INK[key],
    accent: SCORE_TIER_ACCENT[key],
    ...TIER_SURFACE[key],
  };
}

/** Text / ring colour for a product score. */
export function getScoreRiskColor(score: number): string {
  return getScoreTier(score).color;
}

/** Pill colours for a product score (accent is the dot). */
export function getScoreRiskBadgeStyles(score: number): { bg: string; text: string; accent: string } {
  const { bg, text, accent } = getScoreTier(score);
  return { bg, text, accent };
}

/**
 * The four body areas (bloating, skin, digestion, energy) are scored 0–10 and described in
 * three words (low / some / high), so they keep a 3-step colour scale of their own.
 */
export function getAreaRiskColor(score10: number): string {
  const s = score10 * 10;
  if (s >= 70) return ScanResultColors.riskGreen;
  if (s >= 40) return ScanResultColors.riskAmber;
  return ScanResultColors.riskRed;
}

export function getAreaRiskBadgeStyles(score10: number): { bg: string; text: string; accent: string } {
  const s = score10 * 10;
  if (s >= 70) return { bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText, accent: ScanResultColors.riskGreen };
  if (s >= 40) return { bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText, accent: ScanResultColors.riskAmber };
  return { bg: ScanResultColors.riskRedBg, text: ScanResultColors.riskRedText, accent: ScanResultColors.riskRed };
}

export function getHealthGradeStyles(grade: string): { bg: string; text: string } {
  switch (grade) {
    case "Excellent":
    case "Good":
      return { bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText };
    case "Okay":
      return { bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText };
    case "Poor":
    case "Avoid":
    default:
      return { bg: ScanResultColors.riskRedBg, text: ScanResultColors.riskRedText };
  }
}

export function getIngredientLevelStyles(level: string): {
  dot: string;
  badgeBg: string;
  badgeText: string;
  badgeLabel: string;
} {
  switch (level) {
    case "hi":
      return {
        dot: ScanResultColors.riskRed,
        badgeBg: ScanResultColors.riskRedBg,
        badgeText: ScanResultColors.riskRedText,
        badgeLabel: "High risk",
      };
    case "med":
      return {
        dot: ScanResultColors.riskAmber,
        badgeBg: ScanResultColors.riskAmberBg,
        badgeText: ScanResultColors.riskAmberText,
        badgeLabel: "Warning",
      };
    case "ben":
      return {
        dot: ScanResultColors.riskGreen,
        badgeBg: ScanResultColors.riskGreenBg,
        badgeText: ScanResultColors.riskGreenText,
        badgeLabel: "Beneficial",
      };
    case "lo":
      return {
        dot: ScanResultColors.riskAmber,
        badgeBg: ScanResultColors.riskAmberBg,
        badgeText: ScanResultColors.riskAmberText,
        badgeLabel: "Low risk",
      };
    default:
      return {
        dot: ScanResultColors.chevron,
        badgeBg: ScanResultColors.neutralBg,
        badgeText: ScanResultColors.textSecondary,
        badgeLabel: "Neutral",
      };
  }
}

export function additivesDot(count: number): RiskDot {
  if (count >= 4) return "red";
  if (count >= 1) return "amber";
  return "green";
}

export function seedOilsDot(hasOils: boolean): RiskDot {
  return hasOils ? "red" : "green";
}

export function novaDot(level: string): RiskDot {
  if (level.includes("4")) return "red";
  if (level.includes("3")) return "amber";
  return "green";
}

export function sugarAliasDot(count: number): RiskDot {
  if (count >= 3) return "red";
  if (count >= 1) return "amber";
  return "green";
}

export function allergenDot(allergens: string[]): RiskDot {
  return allergens.length > 0 ? "amber" : "green";
}

export function packagingDot(packaging: string): RiskDot {
  const p = packaging.toLowerCase();
  if (p.includes("plastic")) return "red";
  if (p.includes("mixed") || p.includes("multi")) return "amber";
  return "green";
}

export function realFoodDot(ratio: number): RiskDot {
  if (ratio < 40) return "red";
  if (ratio <= 70) return "amber";
  return "green";
}

export function dotColorValue(dot: RiskDot): string {
  if (dot === "red") return ScanResultColors.riskRed;
  if (dot === "amber") return ScanResultColors.riskAmber;
  return ScanResultColors.riskGreen;
}

export function severityBadgeStyles(severity: string): { bg: string; text: string } {
  if (severity === "High") {
    return { bg: ScanResultColors.riskRedBg, text: ScanResultColors.riskRedText };
  }
  if (severity === "Benefit") {
    return { bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText };
  }
  if (severity === "Low–Med") {
    return { bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText };
  }
  if (severity === "Low") {
    return { bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText };
  }
  return { bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText };
}
