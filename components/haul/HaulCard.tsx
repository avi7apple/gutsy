import { GutsyScoreRing } from "@/components/scan-result/GutsyScoreRing";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { displayName, haulSwapLine, itemCountLabel, pickBestAndWorst, scoredItems } from "@/lib/haul/haul-stats";
import type { Haul } from "@/lib/haul/types";
import { countSkippedLow, LOW_SCORE_THRESHOLD } from "@/lib/trip/trip-logic";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

/** 9:16, sized for stories. Captured to PNG by react-native-view-shot. */
export const HAUL_CARD_WIDTH = 360;
export const HAUL_CARD_HEIGHT = 640;

interface HaulCardProps {
  haul: Haul;
  /** Cart-score change versus the previous haul, if there is one. */
  trend?: number | null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric" });
}

function ItemRow({ label, name, score }: { label: string; name: string; score: number }) {
  const badge = getScoreRiskBadgeStyles(score);
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowName} numberOfLines={2}>
          {name}
        </Text>
      </View>
      <View style={[styles.rowBadge, { backgroundColor: badge.bg }]}>
        <Text style={[styles.rowBadgeText, { color: badge.text }]}>{score}</Text>
      </View>
    </View>
  );
}

export function HaulCard({ haul, trend }: HaulCardProps) {
  const { best, worst } = pickBestAndWorst(haul.items);
  const scoredCount = scoredItems(haul.items).length;
  const hasScore = haul.cartScore !== null;
  const skippedLow = countSkippedLow(haul.skipped);
  const swapLine = haulSwapLine(haul);

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Text style={styles.brand}>Gutsy</Text>
        <Text style={styles.title}>My grocery haul</Text>
        <Text style={styles.date}>{formatDate(haul.createdAt)}</Text>
      </View>

      <View style={styles.hero}>
        {hasScore ? (
          <>
            <GutsyScoreRing score={haul.cartScore as number} size={150} caption="Cart score" />
            {trend != null && trend !== 0 ? (
              <View style={[styles.trendPill, trend > 0 ? styles.trendUp : styles.trendDown]}>
                <Text style={[styles.trendText, trend > 0 ? styles.trendUpText : styles.trendDownText]}>
                  {trend > 0 ? "+" : ""}
                  {trend} vs last haul
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <Text style={styles.heroCount}>{itemCountLabel(haul.items.length)}</Text>
        )}
        <Text style={styles.heroSub}>
          {itemCountLabel(haul.items.length)} · {scoredCount} scored
        </Text>
        {swapLine ? (
          <Text style={styles.skipped} numberOfLines={2}>
            {swapLine}
          </Text>
        ) : null}
        {skippedLow > 0 ? (
          <Text style={styles.skipped}>
            Left {skippedLow} product{skippedLow === 1 ? "" : "s"} scoring under {LOW_SCORE_THRESHOLD} on the shelf
          </Text>
        ) : null}
      </View>

      <View style={styles.rows}>
        {best ? <ItemRow label="BEST FIND" name={displayName(best)} score={best.score as number} /> : null}
        {worst ? <ItemRow label="WORTH A SECOND LOOK" name={displayName(worst)} score={worst.score as number} /> : null}
      </View>

      <Text style={styles.watermark}>gutsy.app</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: HAUL_CARD_WIDTH,
    height: HAUL_CARD_HEIGHT,
    backgroundColor: ScanResultColors.background,
    borderRadius: 24,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    justifyContent: "space-between",
  },
  top: { alignItems: "center" },
  brand: {
    fontFamily: Fonts.pageTitle,
    fontSize: 16,
    color: ScanResultColors.primary,
    marginBottom: 14,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: 28,
    color: ScanResultColors.textPrimary,
    textAlign: "center",
  },
  date: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: ScanResultColors.textSecondary,
    marginTop: 4,
  },
  hero: { alignItems: "center" },
  heroCount: {
    fontFamily: Fonts.pageTitle,
    fontSize: 40,
    color: ScanResultColors.primary,
  },
  heroSub: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: ScanResultColors.textMuted,
    marginTop: 8,
  },
  skipped: {
    fontFamily: Fonts.productName,
    fontSize: 13,
    color: ScanResultColors.riskGreenText,
    textAlign: "center",
    marginTop: 8,
  },
  trendPill: {
    marginTop: 10,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  trendUp: { backgroundColor: ScanResultColors.riskGreenBg },
  trendDown: { backgroundColor: ScanResultColors.riskAmberBg },
  trendText: { fontFamily: Fonts.badge, fontSize: 12 },
  trendUpText: { color: ScanResultColors.riskGreenText },
  trendDownText: { color: ScanResultColors.riskAmberText },
  rows: { gap: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScanResultColors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: 14,
    gap: 12,
  },
  rowText: { flex: 1 },
  rowLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: 10,
    letterSpacing: 1,
    color: ScanResultColors.textSecondary,
  },
  rowName: {
    fontFamily: Fonts.productName,
    fontSize: 15,
    color: ScanResultColors.textPrimary,
    marginTop: 3,
  },
  rowBadge: {
    minWidth: 44,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  rowBadgeText: { fontFamily: Fonts.scoreNumber, fontSize: 17 },
  watermark: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: ScanResultColors.textMuted,
    textAlign: "center",
  },
});
