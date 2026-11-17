import { cardStyles } from "@/components/scan-result/scan-result-styles";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface NotAboutYouCardProps {
  /** "protein bar" — reads in "The same protein bar can be fine for one person…". */
  productNoun: string;
  /** Concern flags the full result has (held back until it's scored for the user). */
  flagCount: number;
  ingredientCount: number;
}

/**
 * Onboarding's first demo scan stops after the score: this card says why the
 * score isn't personal yet and what the questions unlock. The counts come from
 * the real result, so nothing is promised that the rescore won't show.
 */
export default function NotAboutYouCard({ productNoun, flagCount, ingredientCount }: NotAboutYouCardProps) {
  const rows = [
    {
      icon: "person-outline" as const,
      title: "Your personal score",
      detail: "Re-scored with your allergies and triggers",
    },
    {
      icon: "shield-checkmark-outline" as const,
      title: "Allergy and trigger check",
      detail: ingredientCount > 0 ? `All ${ingredientCount} ingredients against your list` : "Against your own list",
    },
    ...(flagCount > 0
      ? [
          {
            icon: "flag-outline" as const,
            title: `${flagCount} things to know about this bar`,
            detail: "Sugar, oils, additives and more",
          },
        ]
      : []),
    { icon: "swap-horizontal-outline" as const, title: "A better swap for you", detail: "That fits your answers" },
  ];

  return (
    <View style={[cardStyles.card, styles.card]}>
      <View style={styles.badge}>
        <Ionicons name="lock-closed" size={rf(11)} color={ScanResultColors.riskGreenText} />
        <Text style={styles.badgeText}>Unlocks after a few quick questions</Text>
      </View>
      <Text style={styles.title}>This score isn&apos;t about you yet</Text>
      <Text style={styles.subtitle}>The same {productNoun} can be fine for one person and a bad pick for another.</Text>
      <View style={styles.rows}>
        {rows.map((row, i) => (
          <View key={row.title} style={[styles.row, i < rows.length - 1 && styles.rowBorder]}>
            <View style={styles.iconTile}>
              <Ionicons name={row.icon} size={rf(18)} color={ScanResultColors.riskGreenDark} />
            </View>
            <View style={styles.text}>
              <Text style={styles.name}>{row.title}</Text>
              <Text style={styles.detail}>{row.detail}</Text>
            </View>
            <Ionicons name="lock-closed" size={rf(15)} color="#B4C0B7" />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), paddingTop: rs(18), paddingBottom: rs(6), paddingHorizontal: rs(16) },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    height: rs(24),
    paddingHorizontal: rs(9),
    borderRadius: rs(12),
    backgroundColor: ScanResultColors.riskGreenBg,
    marginBottom: rs(10),
  },
  badgeText: { fontFamily: Fonts.cardTitle, fontSize: rf(11), color: ScanResultColors.riskGreenText },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(20), letterSpacing: rp(-0.3), color: ScanResultColors.textPrimary },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: ScanResultColors.textSecondary,
    marginTop: rs(4),
  },
  rows: { marginTop: rs(6) },
  row: { flexDirection: "row", alignItems: "center", gap: rs(12), paddingVertical: rs(12) },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: ScanResultColors.divider },
  iconTile: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(12),
    backgroundColor: ScanResultColors.riskGreenBg,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ScanResultColors.textPrimary },
  detail: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    lineHeight: rf(16),
    color: ScanResultColors.textSecondary,
    marginTop: rs(2),
  },
});
