/**
 * Where a scan's explanation text comes from (the rules route, phases 2–3).
 *
 * - "rules": no AI text calls on a scan. The chip sheets come from the scoring
 *   engine's own reasons (lib/chip-explanations.ts), the verdict from the score
 *   and health flags (lib/verdict.ts), the owner from lib/brand-owners.ts.
 * - "ai": the previous path (scan_explain + product_summary).
 *
 * To switch back without a code change, build with EXPO_PUBLIC_SCAN_TEXT_SOURCE=ai.
 */
export type ScanTextSource = "rules" | "ai";

export const SCAN_TEXT_SOURCE: ScanTextSource =
  process.env.EXPO_PUBLIC_SCAN_TEXT_SOURCE === "ai" ? "ai" : "rules";
