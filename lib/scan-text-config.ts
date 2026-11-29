/**
 * Where a scan's explanation text comes from (the rules route, phases 2–3).
 *
 * - "rules": the chip explanations ("For your gut" sheets) are written from the
 *   scoring engine's own reasons (lib/chip-explanations.ts). scan_explain only
 *   asks the AI for the short summary.
 * - "ai": the previous path (scan_explain writes everything).
 *
 * To switch back without a code change, build with EXPO_PUBLIC_SCAN_TEXT_SOURCE=ai.
 */
export type ScanTextSource = "rules" | "ai";

export const SCAN_TEXT_SOURCE: ScanTextSource =
  process.env.EXPO_PUBLIC_SCAN_TEXT_SOURCE === "ai" ? "ai" : "rules";
