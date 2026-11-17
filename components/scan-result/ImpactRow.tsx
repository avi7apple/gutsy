import { Fonts, ScanResultColors } from "@/constants/theme";
import { getAreaRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import type { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { rp, rf, rs, screen } from "@/lib/hooks/use-responsive";

export type ImpactAreaId = "bloat" | "skin" | "dig" | "energy";

export interface ImpactChip {
  id: ImpactAreaId;
  label: string;
  /** 0–10, higher is better for the user. */
  score: number;
  icon: keyof typeof Ionicons.glyphMap;
}

interface ImpactRowProps {
  chips: ImpactChip[];
  onSelect: (id: ImpactAreaId) => void;
}

/** What each 0–10 score means in plain words: [low, middle, high]. */
const WORDS: Record<ImpactAreaId, [string, string, string]> = {
  bloat: ["High", "Some", "Low"],
  dig: ["Poor", "Fair", "Good"],
  energy: ["Crash", "Dips", "Steady"],
  skin: ["Risky", "Mild", "Clear"],
};

export function impactWord(id: ImpactAreaId, score: number): string {
  return WORDS[id][score >= 7 ? 2 : score >= 4 ? 1 : 0];
}

/** "For your gut": one tappable chip per area, with a word instead of a bare number. */
export function ImpactRow({ chips, onSelect }: ImpactRowProps) {
  // Four across needs about 360pt; on narrower phones two per row keeps every word whole.
  const twoPerRow = screen.width < 360;
  return (
    <View style={styles.wrap}>
      <Text style={styles.eyebrow}>For your gut</Text>
      <View style={[styles.row, twoPerRow && styles.rowWrap]}>
        {chips.map((chip) => {
          const badge = getAreaRiskBadgeStyles(chip.score);
          const word = impactWord(chip.id, chip.score);
          return (
            <Pressable
              key={chip.id}
              style={[styles.chip, twoPerRow && styles.chipHalf]}
              onPress={() => onSelect(chip.id)}
              accessibilityRole="button"
              accessibilityLabel={`${chip.label}: ${word}, ${chip.score} out of 10`}
            >
              <Text style={styles.label} numberOfLines={1}>
                {chip.label}
              </Text>
              <View style={[styles.pill, { backgroundColor: badge.bg }]}>
                <View style={[styles.dot, { backgroundColor: badge.accent }]} />
                <Text style={[styles.pillText, { color: badge.text }]} numberOfLines={1}>
                  {word}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: rs(8) },
  eyebrow: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(11),
    letterSpacing: rp(1),
    textTransform: "uppercase",
    color: "#5F6E62",
  },
  row: { flexDirection: "row", gap: rs(6) },
  rowWrap: { flexWrap: "wrap" },
  chipHalf: { flexBasis: "48%" },
  chip: {
    flex: 1,
    minWidth: rs(0),
    gap: rs(5),
    paddingVertical: rs(10),
    paddingHorizontal: rs(8),
    borderRadius: rs(14),
    backgroundColor: ScanResultColors.neutralBg,
    minHeight: rs(44),
  },
  label: { fontFamily: Fonts.button, fontSize: rf(11), color: "#5F6E62" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: rs(4),
    height: rs(22),
    paddingHorizontal: rs(7),
    borderRadius: rs(999),
    maxWidth: "100%",
  },
  dot: { width: rs(6), height: rs(6), borderRadius: rs(3) },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(11), flexShrink: 1 },
});
