import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from "react-native-svg";

/** Bloating-frequency levels, worst to best — matches app/onboarding/bloating.tsx. */
const LEVEL_LABELS = ["After meals", "Few / week", "Few / month", "Rarely"];

const VB_WIDTH = 330;
const VB_HEIGHT = 204;
const CHART_LEFT = 78;
const CHART_RIGHT = 322;
const CHART_TOP = 18;
const CHART_BASE = 176;
const X_START = 92;
const X_MID = 200;
const X_GOAL = 308;

function levelY(level: number): number {
  // level 4 (After meals) → top of the grid; level 1 (Rarely) → bottom.
  return 24 + (4 - level) * 44;
}

/** A smooth line through 3 points, using symmetric control points (a simple, good-enough chart curve). */
function smoothPath(points: { x: number; y: number }[]): string {
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const midX = (p0.x + p1.x) / 2;
    d += ` C${midX},${p0.y} ${midX},${p1.y} ${p1.x},${p1.y}`;
  }
  return d;
}

interface BloatingGoalChartProps {
  /** 1 (Rarely) to 4 (After most meals) — the level the user picked in the questions. */
  startLevel: number;
  /**
   * The user's chosen onboarding goal (e.g. "Clearer skin"). Bloating
   * frequency is the only baseline Gutsy actually asks everyone, so the chart
   * always plots that — but when the goal isn't bloating itself, the title
   * and caption say so instead of implying this line tracks the user's goal.
   */
  goalLabel?: string | null;
}

const BLOAT_GOAL_LABEL = "Less bloating";

/**
 * "How often you bloat": a goal line from the user's own starting answer down
 * to Rarely by day 14, with a check-in point on day 7. The curve is a goal,
 * never claimed as a guaranteed result (see the caption under the chart).
 */
export default function BloatingGoalChart({
  startLevel,
  goalLabel,
}: BloatingGoalChartProps) {
  const isBloatGoal = !goalLabel || goalLabel === BLOAT_GOAL_LABEL;
  const start = Math.min(4, Math.max(1, startLevel));
  const alreadyThere = start === 1;
  const midLevel = alreadyThere ? 1 : Math.max(1, start - 1);
  const goalLevel = 1;

  const points = [
    { x: X_START, y: levelY(start) },
    { x: X_MID, y: levelY(midLevel) },
    { x: X_GOAL, y: levelY(goalLevel) },
  ];
  const linePath = smoothPath(points);
  const areaPath = `${linePath} L${X_GOAL},${CHART_BASE} L${X_START},${CHART_BASE} Z`;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>
          {isBloatGoal ? "How often you bloat" : "Your baseline: bloating"}
        </Text>
        <View style={styles.legend}>
          <View style={styles.legendSwatch} />
          <Text style={styles.legendText}>Your goal</Text>
        </View>
      </View>

      <View style={styles.chartBox}>
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
        >
          <Defs>
            <LinearGradient id="goalFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#97C459" stopOpacity={0.35} />
              <Stop offset="1" stopColor="#97C459" stopOpacity={0} />
            </LinearGradient>
          </Defs>

          {LEVEL_LABELS.map((label, i) => (
            <Line
              key={label}
              x1={CHART_LEFT}
              y1={levelY(4 - i)}
              x2={CHART_RIGHT}
              y2={levelY(4 - i)}
              stroke="#EEF2EF"
              strokeWidth={1}
            />
          ))}

          <Line
            x1={X_MID}
            y1={CHART_TOP}
            x2={X_MID}
            y2={CHART_BASE}
            stroke="#DDE5DF"
            strokeWidth={1}
            strokeDasharray="3 4"
          />
          <Line
            x1={X_GOAL}
            y1={CHART_TOP}
            x2={X_GOAL}
            y2={CHART_BASE}
            stroke="#DDE5DF"
            strokeWidth={1}
            strokeDasharray="3 4"
          />

          <Path d={areaPath} fill="url(#goalFill)" />
          <Path
            d={linePath}
            fill="none"
            stroke="#3B6D11"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="7 6"
          />

          {/* Day 7 check-in marker */}
          <Circle
            cx={X_MID}
            cy={levelY(midLevel)}
            r={6}
            fill="#FFFFFF"
            stroke="#3B6D11"
            strokeWidth={2.5}
          />

          {/* Goal marker, with a small checkmark */}
          <Circle cx={X_GOAL} cy={levelY(goalLevel)} r={8} fill="#3B6D11" />
          <Path
            d={`M${X_GOAL - 4},${levelY(goalLevel)} l3,3 l5,-6`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* "You now" marker, with a soft halo */}
          <Circle
            cx={X_START}
            cy={levelY(start)}
            r={13}
            fill="#E24B4A"
            fillOpacity={0.15}
          />
          <Circle
            cx={X_START}
            cy={levelY(start)}
            r={7}
            fill="#E24B4A"
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
        </Svg>

        {/* Chips and axis labels sit in plain RN views, positioned over the SVG, so the text stays crisp.
            Offsets below are relative to each dot's own center, so the chips track it at any level. */}
        <View
          pointerEvents="none"
          style={[
            styles.chip,
            styles.chipDark,
            styles.chipNow,
            { left: pctX(X_START + 6), top: pctY(levelY(start) - 25) },
          ]}
        >
          <Text style={styles.chipTextLight}>You now</Text>
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.chip,
            styles.chipGreen,
            styles.chipGoal,
            { left: pctX(X_GOAL - 14), top: pctY(levelY(goalLevel) - 26) },
          ]}
        >
          <Text style={styles.chipTextLight}>Goal</Text>
        </View>

        <View pointerEvents="none" style={styles.xAxisRow}>
          <Text style={[styles.xAxisLabel, { left: pctX(X_START) }]}>
            Today
          </Text>
          <Text style={[styles.xAxisLabel, { left: pctX(X_MID) }]}>
            Day 7 check-in
          </Text>
          <Text style={[styles.xAxisLabel, { left: pctX(X_GOAL) }]}>
            Day 14
          </Text>
        </View>

        {LEVEL_LABELS.map((label, i) => (
          <Text
            key={label}
            pointerEvents="none"
            numberOfLines={1}
            style={[styles.yAxisLabel, { top: pctY(levelY(4 - i)) }]}
          >
            {label}
          </Text>
        ))}
      </View>

      <Text style={styles.caption}>
        {alreadyThere
          ? "Already rare — your plan helps keep it that way."
          : isBloatGoal
            ? "A goal, not a promise. Your check-ins draw the real line."
            : `A goal, not a promise — tracked from day one as an early signal alongside ${goalLabel?.toLowerCase()}.`}
      </Text>
    </View>
  );
}

function pctX(vbValue: number): `${number}%` {
  return `${(vbValue / VB_WIDTH) * 100}%`;
}

function pctY(vbValue: number): `${number}%` {
  return `${(vbValue / VB_HEIGHT) * 100}%`;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rs(22),
    padding: rs(16),
    paddingBottom: rs(12),
    gap: rs(6),
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: ScanResultColors.textPrimary,
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
  },
  legendSwatch: {
    width: rs(14),
    borderTopWidth: 2.5,
    borderStyle: "dashed",
    borderTopColor: ScanResultColors.riskGreenDark,
  },
  legendText: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    fontWeight: "700",
    color: ScanResultColors.textSecondary,
  },
  chartBox: {
    width: "100%",
    aspectRatio: VB_WIDTH / VB_HEIGHT,
    marginTop: rs(4),
  },
  chip: {
    position: "absolute",
    height: rs(22),
    paddingHorizontal: rs(10),
    borderRadius: rs(11),
    alignItems: "center",
    justifyContent: "center",
  },
  chipDark: {
    backgroundColor: ScanResultColors.textPrimary,
  },
  chipGreen: {
    backgroundColor: ScanResultColors.riskGreenDark,
  },
  chipNow: {
    transform: [{ translateX: -30 }, { translateY: -11 }],
  },
  chipGoal: {
    transform: [{ translateX: -24 }, { translateY: -11 }],
  },
  chipTextLight: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(11),
    color: "#FFFFFF",
  },
  xAxisRow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: rs(2),
  },
  xAxisLabel: {
    position: "absolute",
    transform: [{ translateX: -24 }],
    fontFamily: Fonts.cardTitle,
    fontSize: rf(10),
    fontWeight: "800",
    color: ScanResultColors.textSecondary,
    width: rs(80),
    textAlign: "center",
  },
  yAxisLabel: {
    position: "absolute",
    left: 0,
    transform: [{ translateY: -8 }],
    fontFamily: Fonts.cardTitle,
    fontSize: rf(10),
    fontWeight: "700",
    color: ScanResultColors.textMuted,
  },
  caption: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    lineHeight: rf(15),
    color: ScanResultColors.textMuted,
    paddingTop: rs(2),
  },
});
