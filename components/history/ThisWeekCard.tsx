import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import type { WeekSummary } from "@/lib/history/week-summary";
import { getScoreTierKey, SCORE_TIER_ACCENT } from "@/lib/scan-result/score-tiers";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { rp } from "@/lib/hooks/use-responsive";

const RING_SIZE = rp(76);
const STROKE = 8;
const RADIUS = (RING_SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function changeLabel(change: number): string {
  if (change === 0) return "Same as last week";
  return `${change > 0 ? "+" : "−"}${Math.abs(change)} vs last week`;
}

/** Top of the Scans list: this week's average score, the change from last week, and a dot per day. */
export function ThisWeekCard({ summary }: { summary: WeekSummary }) {
  const { average, change, days, activeDays } = summary;
  const arc = average === null ? null : SCORE_TIER_ACCENT[getScoreTierKey(average)];
  const sinceMonday = days.filter((d) => !d.future).length;

  return (
    <View style={styles.card}>
      <View
        style={styles.ring}
        accessible
        accessibilityRole="image"
        accessibilityLabel={average === null ? "No scores yet this week" : `This week's average score ${average}`}
      >
        <Svg width={RING_SIZE} height={RING_SIZE}>
          <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RADIUS} stroke="#EEF2EF" strokeWidth={STROKE} fill="none" />
          {arc && average !== null ? (
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={arc}
              strokeWidth={STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${(CIRCUMFERENCE * Math.max(average, 1)) / 100} ${CIRCUMFERENCE}`}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          ) : null}
        </Svg>
        <View style={styles.ringCenter}>
          <Text style={styles.ringNumber}>{average ?? "–"}</Text>
          <Text style={styles.ringCaption}>avg</Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>This week</Text>
          {change !== null ? (
            <Text style={[styles.change, change < 0 && styles.changeDown]}>{changeLabel(change)}</Text>
          ) : average === null ? (
            <Text style={styles.changeMuted}>Nothing yet</Text>
          ) : null}
        </View>
        <View
          style={styles.days}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Scanned on ${activeDays} of ${sinceMonday} days so far this week`}
        >
          {days.map((day, i) => (
            <View key={i} style={styles.day}>
              <View
                style={[
                  styles.dot,
                  day.future
                    ? styles.dotFuture
                    : day.average === null
                      ? styles.dotEmpty
                      : { backgroundColor: SCORE_TIER_ACCENT[getScoreTierKey(day.average)] },
                ]}
              />
              <Text style={styles.dayLabel}>{day.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(16),
    marginTop: rp(16),
    padding: rp(16),
    borderRadius: rp(20),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    backgroundColor: "#FFFFFF",
  },
  ring: { width: RING_SIZE, height: RING_SIZE },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  ringNumber: { fontFamily: Fonts.scoreNumber, fontSize: rp(24), lineHeight: rp(26), color: Colors.text },
  ringCaption: { fontFamily: Fonts.button, fontSize: rp(10), color: Colors.textSecondary },
  body: { flex: 1, gap: rp(12) },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: rp(8) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rp(16), color: Colors.text },
  change: { fontFamily: Fonts.button, fontSize: rp(12), color: "#3F6212" },
  changeDown: { color: ScanResultColors.riskAmberText },
  changeMuted: { fontFamily: Fonts.button, fontSize: rp(12), color: Colors.textSecondary },
  days: { flexDirection: "row", justifyContent: "space-between" },
  day: { alignItems: "center", gap: rp(4) },
  dot: { width: rp(22), height: rp(22), borderRadius: rp(11) },
  dotEmpty: { backgroundColor: ScanResultColors.neutralBg, borderWidth: 1, borderColor: ScanResultColors.border },
  dotFuture: { borderWidth: 2, borderStyle: "dashed", borderColor: "#D4DCD6" },
  dayLabel: { fontFamily: Fonts.button, fontSize: rp(10), color: Colors.textSecondary },
});
