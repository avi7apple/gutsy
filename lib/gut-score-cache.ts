import type { GutScoreData } from "@/lib/hooks/use-gut-score-query";
import { writeCachedGutScore } from "@/lib/hooks/use-gut-score-query";
import type { ScanResult } from "@/types/scan";
import type { QueryClient } from "@tanstack/react-query";

export function getGutScoreDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function extractGutScoreFromScan(scan: {
  gut_score?: number | null;
  bloat_score?: number | null;
  skin_score?: number | null;
  digestion_score?: number | null;
  energy_score?: number | null;
  analysis?: unknown;
}): number | null {
  if (typeof scan.gut_score === "number") return scan.gut_score;
  const fromAnalysis = (scan.analysis as { gut_score?: number } | null)?.gut_score;
  if (typeof fromAnalysis === "number") return fromAnalysis;
  if (typeof scan.bloat_score === "number") return scan.bloat_score;
  return null;
}

function clamp100(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

function subScoresFromScan(scan: ScanResult): GutScoreData["subScores"] {
  const bloat = scan.bloat_score;
  const bloatingDisplay =
    bloat == null ? 50 : bloat <= 10 ? clamp100(bloat * 10) : clamp100(bloat);

  return {
    bloating: bloatingDisplay,
    skin: typeof scan.skin_score === "number" ? clamp100(scan.skin_score * 10) : 50,
    digestion:
      typeof scan.digestion_score === "number" ? clamp100(scan.digestion_score * 10) : 50,
    energy: typeof scan.energy_score === "number" ? clamp100(scan.energy_score * 10) : 50,
  };
}

/**
 * Immediately patch today's gut score cache when a scan is logged as eaten.
 * If today already had logged meals, we only nudge the cache and rely on refetch
 * for an exact average. Otherwise we replace onboarding/backfill with this scan.
 */
export function optimisticallyUpdateGutScoreCache(
  queryClient: QueryClient,
  scan: ScanResult,
  targetDate: Date = new Date(),
): void {
  const scanGut = extractGutScoreFromScan(scan);
  if (scanGut == null) return;

  const dateKey = getGutScoreDateKey(targetDate);
  const queryKey = ["gutScore", dateKey] as const;
  const prev = queryClient.getQueryData<GutScoreData>(queryKey);
  const roundedGut = Math.round(scanGut);
  const subScores = subScoresFromScan(scan);

  if (!prev || prev.scoreSource !== "scans") {
    const next: GutScoreData = {
      gutScore: roundedGut,
      subScores,
      scoreSource: "scans",
    };
    queryClient.setQueryData<GutScoreData>(queryKey, next);
    void writeCachedGutScore(next);
    return;
  }

  // Already showing today's logged meals — blend toward the new scan for instant feedback.
  const blended = Math.round((prev.gutScore + roundedGut) / 2);
  const next: GutScoreData = {
    gutScore: blended,
    subScores: {
      bloating: Math.round((prev.subScores.bloating + subScores.bloating) / 2),
      skin: Math.round((prev.subScores.skin + subScores.skin) / 2),
      digestion: Math.round((prev.subScores.digestion + subScores.digestion) / 2),
      energy: Math.round((prev.subScores.energy + subScores.energy) / 2),
    },
    scoreSource: "scans",
  };
  queryClient.setQueryData<GutScoreData>(queryKey, next);
  void writeCachedGutScore(next);
}

export function invalidateAfterLogAsEaten(queryClient: QueryClient): void {
  const todayKey = getGutScoreDateKey(new Date());
  queryClient.invalidateQueries({ queryKey: ["scansForDay", todayKey] });
  queryClient.invalidateQueries({ queryKey: ["scansForDay"] });
  queryClient.invalidateQueries({ queryKey: ["allScans"] });
  queryClient.invalidateQueries({ queryKey: ["recentScans"] });
  queryClient.invalidateQueries({ queryKey: ["weekData"] });
  queryClient.invalidateQueries({ queryKey: ["gutScore"] });
  queryClient.invalidateQueries({ queryKey: ["userStats"] });

  void queryClient.refetchQueries({ queryKey: ["gutScore", todayKey] });
  void queryClient.refetchQueries({ queryKey: ["gutScore"] });
  void queryClient.refetchQueries({ queryKey: ["userStats"] });
  void queryClient.refetchQueries({ queryKey: ["weekData"] });
}
