import { BorderRadius, Colors, Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export type ScoreFilter = "all" | "green" | "yellow" | "red";

const TIER_DOT_COLOR: Record<ScoreFilter, string> = {
  all: Colors.primary,
  green: "#4A9B3A",
  yellow: "#D48B1A",
  red: "#C94040",
};

const TIER_ACTIVE_BG: Record<ScoreFilter, string> = {
  all: Colors.primary,
  green: "#4A9B3A",
  yellow: "#D48B1A",
  red: "#C94040",
};

const TIER_LABEL: Record<ScoreFilter, string> = {
  all: "All",
  green: "Good",
  yellow: "Fair",
  red: "Poor",
};

const CHIP_KEYS: ScoreFilter[] = ["all", "green", "yellow", "red"];

type Props = {
  active: ScoreFilter;
  onChange: (filter: ScoreFilter) => void;
  counts: Record<ScoreFilter, number>;
};

export function DiscoverSearchScoreFilter({ active, onChange, counts }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={styles.scroll}
    >
      {CHIP_KEYS.map((key) => {
        const isActive = active === key;
        const count = counts[key];
        const dotColor = TIER_DOT_COLOR[key];
        const activeBg = TIER_ACTIVE_BG[key];

        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            style={({ pressed }) => [
              styles.chip,
              isActive && { backgroundColor: activeBg, borderColor: activeBg },
              pressed && styles.chipPressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            {!isActive ? (
              <View style={[styles.dot, { backgroundColor: dotColor }]} />
            ) : null}
            <Text style={[styles.label, isActive && styles.labelActive]}>
              {TIER_LABEL[key]}
            </Text>
            {count > 0 ? (
              <Text style={[styles.count, isActive && styles.countActive]}>
                {count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      <View style={styles.endSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    backgroundColor: "#FAF8F3",
    borderBottomWidth: 1,
    borderBottomColor: "#ECE7DD",
  },
  row: {
    flexDirection: "row",
    gap: rs(6),
    paddingHorizontal: rs(16),
    paddingVertical: rs(10),
    alignItems: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    paddingHorizontal: rs(13),
    paddingVertical: rs(6),
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
    borderColor: "#DDD8CF",
    backgroundColor: "#FFFFFF",
  },
  chipPressed: {
    opacity: 0.75,
  },
  dot: {
    width: rs(7),
    height: rs(7),
    borderRadius: rs(4),
  },
  label: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: "#5A5550",
    letterSpacing: 0.1,
  },
  labelActive: {
    color: "#FFFFFF",
  },
  count: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: "#9CA3AF",
  },
  countActive: {
    color: "rgba(255,255,255,0.8)",
  },
  endSpacer: {
    width: rs(4),
  },
});
