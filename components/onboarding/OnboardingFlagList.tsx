import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

export type OnboardingFlagTone = "red" | "amber" | "green";

export type OnboardingFlagItem = {
  id: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  name: string;
  detail: string;
  tone: OnboardingFlagTone;
  pill: string;
};

const TONE_STYLES: Record<OnboardingFlagTone, { tile: string; ink: string; pillBg: string; pillText: string }> = {
  red: {
    tile: ScanResultColors.riskRedBg,
    ink: ScanResultColors.riskRedText,
    pillBg: ScanResultColors.riskRedBg,
    pillText: ScanResultColors.riskRedText,
  },
  amber: {
    tile: ScanResultColors.riskAmberBg,
    ink: ScanResultColors.riskAmberText,
    pillBg: ScanResultColors.riskAmberBg,
    pillText: ScanResultColors.riskAmberText,
  },
  green: {
    tile: ScanResultColors.riskGreenBg,
    ink: ScanResultColors.riskGreenDark,
    pillBg: ScanResultColors.riskGreenBg,
    pillText: ScanResultColors.riskGreenText,
  },
};

interface OnboardingFlagListProps {
  title: string;
  items: OnboardingFlagItem[];
}

/** The scan-result "flag list" card shape — icon tile, name/detail, a colored pill — reused for onboarding reveals. */
export default function OnboardingFlagList({ title, items }: OnboardingFlagListProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.count}>{items.length}</Text>
      </View>
      {items.map((item, i) => {
        const tone = TONE_STYLES[item.tone];
        return (
          <View key={item.id} style={[styles.row, i < items.length - 1 && styles.rowDivider]}>
            <View style={[styles.tile, { backgroundColor: tone.tile }]}>
              <Ionicons name={item.icon} size={rf(18)} color={tone.ink} />
            </View>
            <View style={styles.textBlock}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
            <View style={[styles.pill, { backgroundColor: tone.pillBg }]}>
              <Text style={[styles.pillText, { color: tone.pillText }]}>{item.pill}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(20),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rs(18),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    marginBottom: rs(4),
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(17),
    color: ScanResultColors.textPrimary,
  },
  count: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: ScanResultColors.textSecondary,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(12),
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ScanResultColors.divider,
  },
  tile: {
    flexShrink: 0,
    width: rs(36),
    height: rs(36),
    borderRadius: rs(12),
    alignItems: "center",
    justifyContent: "center",
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    lineHeight: rf(19),
    color: ScanResultColors.textPrimary,
  },
  detail: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    lineHeight: rf(16),
    color: ScanResultColors.textSecondary,
    marginTop: rs(2),
  },
  pill: {
    flexShrink: 0,
    height: rs(24),
    paddingHorizontal: rs(9),
    borderRadius: rs(12),
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12),
  },
});
