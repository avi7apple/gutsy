/**
 * "This week" summary for the History tab: the average score of this week's
 * scans (Monday to Sunday, local time), each day's average, and the change
 * from last week. Pure so it can be tested without React Native.
 */

export type WeekDay = {
  /** One-letter label, M to S. */
  label: string;
  /** Average score of that day's scans, null when nothing was scanned. */
  average: number | null;
  /** Later than today. */
  future: boolean;
};

export type WeekSummary = {
  /** Average of this week's scored scans, null when there are none. */
  average: number | null;
  /** Rounded change from last week's average, null when either week has no scores (or last week isn't fully loaded). */
  change: number | null;
  days: WeekDay[];
  /** How many days so far this week have at least one scan. */
  activeDays: number;
};

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfWeek(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - sinceMonday);
  return d;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * `scans` are the loaded scans (newest first is fine, order doesn't matter).
 * Pass `olderScansExist` when more scans exist than were loaded: if the loaded
 * ones don't reach back to last Monday, last week's average would be partial,
 * so no change is reported.
 */
export function summarizeWeek(
  scans: { created_at: string; score: number | null }[],
  now: Date = new Date(),
  olderScansExist = false,
): WeekSummary {
  const weekStart = startOfWeek(now);
  const lastWeekStart = new Date(weekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const today = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - weekStart.getTime()) / DAY_MS,
  );

  const perDay: number[][] = DAY_LABELS.map(() => []);
  const daysWithScans = new Set<number>();
  const lastWeek: number[] = [];
  let oldest = Infinity;

  for (const scan of scans) {
    const t = new Date(scan.created_at);
    const ms = t.getTime();
    if (Number.isNaN(ms)) continue;
    oldest = Math.min(oldest, ms);
    if (t >= weekStart) {
      const local = new Date(t.getFullYear(), t.getMonth(), t.getDate());
      const index = Math.round((local.getTime() - weekStart.getTime()) / DAY_MS);
      if (index < 0 || index > 6) continue;
      daysWithScans.add(index);
      if (scan.score !== null) perDay[index].push(scan.score);
    } else if (t >= lastWeekStart && scan.score !== null) {
      lastWeek.push(scan.score);
    }
  }

  const average = mean(perDay.flat());
  const lastWeekComplete = !olderScansExist || oldest < lastWeekStart.getTime();
  const lastAverage = lastWeekComplete ? mean(lastWeek) : null;

  return {
    average: average === null ? null : Math.round(average),
    change: average === null || lastAverage === null ? null : Math.round(average) - Math.round(lastAverage),
    days: DAY_LABELS.map((label, i) => {
      const day = mean(perDay[i]);
      return { label, average: day === null ? null : Math.round(day), future: i > today };
    }),
    activeDays: daysWithScans.size,
  };
}
