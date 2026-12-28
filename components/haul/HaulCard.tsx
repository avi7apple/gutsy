import { GutsyScoreRing } from "@/components/scan-result/GutsyScoreRing";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { displayName, haulSwapLine, itemCountLabel, pickBestAndWorst, scoredItems } from "@/lib/haul/haul-stats";
import type { Haul } from "@/lib/haul/types";
import { countSkippedLow, LOW_SCORE_THRESHOLD } from "@/lib/trip/trip-logic";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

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
            <GutsyScoreRing score={haul.cartScore as number} size={rp(150)} caption="Cart score" />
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

      <Text style={styles.watermark}>gutsyai.co</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: HAUL_CARD_WIDTH,
    height: HAUL_CARD_HEIGHT,
    backgroundColor: ScanResultColors.background,
    borderRadius: rp(24),
    paddingHorizontal: rp(28),
    paddingTop: rp(32),
    paddingBottom: rp(24),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    justifyContent: "space-between",
  },
  top: { alignItems: "center" },
  brand: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(16),
    color: ScanResultColors.primary,
    marginBottom: rp(14),
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(28),
    color: ScanResultColors.textPrimary,
    textAlign: "center",
  },
  date: {
    fontFamily: Fonts.body,
    fontSize: rp(14),
    color: ScanResultColors.textSecondary,
    marginTop: rp(4),
  },
  hero: { alignItems: "center" },
  heroCount: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(40),
    color: ScanResultColors.primary,
  },
  heroSub: {
    fontFamily: Fonts.body,
    fontSize: rp(13),
    color: ScanResultColors.textMuted,
    marginTop: rp(8),
  },
  skipped: {
    fontFamily: Fonts.productName,
    fontSize: rp(13),
    color: ScanResultColors.riskGreenText,
    textAlign: "center",
    marginTop: rp(8),
  },
  trendPill: {
    marginTop: rp(10),
    borderRadius: rp(999),
    paddingHorizontal: rp(12),
    paddingVertical: rp(5),
  },
  trendUp: { backgroundColor: ScanResultColors.riskGreenBg },
  trendDown: { backgroundColor: ScanResultColors.riskAmberBg },
  trendText: { fontFamily: Fonts.badge, fontSize: rp(12) },
  trendUpText: { color: ScanResultColors.riskGreenText },
  trendDownText: { color: ScanResultColors.riskAmberText },
  rows: { gap: rp(10) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScanResultColors.card,
    borderRadius: rp(16),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rp(14),
    gap: rp(12),
  },
  rowText: { flex: 1 },
  rowLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rp(10),
    letterSpacing: rp(1),
    color: ScanResultColors.textSecondary,
  },
  rowName: {
    fontFamily: Fonts.productName,
    fontSize: rp(15),
    color: ScanResultColors.textPrimary,
    marginTop: rp(3),
  },
  rowBadge: {
    minWidth: rp(44),
    height: rp(36),
    borderRadius: rp(10),
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: rp(8),
  },
  rowBadgeText: { fontFamily: Fonts.scoreNumber, fontSize: rp(17) },
  watermark: {
    fontFamily: Fonts.body,
    fontSize: rp(12),
    color: ScanResultColors.textMuted,
    textAlign: "center",
  },
});
