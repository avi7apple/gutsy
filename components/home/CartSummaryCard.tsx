import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { CartSummaryCardSkeleton, FadeIn } from "@/components/SkeletonCard";
import { rp, rf } from "@/lib/hooks/use-responsive";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { swapGain, type CartReceipt } from "@/lib/home-cart";
import type { SwapSuggestion } from "@/lib/hooks/use-swap-suggestions";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

function formatTripDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function ScorePill({ score }: { score: number }) {
  const badge = getScoreRiskBadgeStyles(score);
  return (
    <View style={[styles.pill, { backgroundColor: badge.bg }]}>
      <View style={[styles.pillDot, { backgroundColor: badge.accent }]} />
      <Text style={[styles.pillText, { color: badge.text }]}>{score}</Text>
    </View>
  );
}

interface Props {
  receipt: CartReceipt | null;
  loading?: boolean;
  goalSwap: SwapSuggestion | null;
  tripActive: boolean;
  onOpenTrip: () => void;
  onShare: () => void;
  onSeeTrips: () => void;
  onStartTrip: () => void;
  onOpenSwap: (barcode: string) => void;
  /** Opens the scan result page for an item on the trip. */
  onOpenProduct: (barcode: string) => void;
  /** Staggers this section's reveal against the other Home sections. */
  revealDelay?: number;
}

/**
 * Home "Your last cart": a calm summary of the latest trip plus the next-trip
 * goal. The playful receipt lives on the share screen; this stays quiet.
 */
export function CartSummaryCard({
  receipt,
  loading = false,
  goalSwap,
  tripActive,
  onOpenTrip,
  onShare,
  onSeeTrips,
  onStartTrip,
  onOpenSwap,
  onOpenProduct,
  revealDelay = 0,
}: Props) {
  const tripLabel = tripActive ? "Open cart" : "Start trip";

  if (loading) {
    return (
      <View style={styles.section}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Your last cart</Text>
        </View>
        <CartSummaryCardSkeleton />
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Your last cart</Text>
        {receipt ? (
          <Pressable onPress={onSeeTrips} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>All trips</Text>
          </Pressable>
        ) : null}
      </View>

      <FadeIn visible={true} delay={revealDelay}>
      {receipt ? (
        <Pressable
          style={styles.card}
          onPress={onOpenTrip}
          accessibilityRole="button"
          accessibilityLabel={`Last trip, cart score ${receipt.cartScore}`}
        >
          <View style={styles.metaRow}>
            <Text style={styles.meta}>
              Trip #{receipt.tripNumber} · {formatTripDate(receipt.haul.createdAt)} · {receipt.haul.items.length} item
              {receipt.haul.items.length === 1 ? "" : "s"}
            </Text>
            <Pressable
              style={styles.shareBtn}
              onPress={onShare}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Share this cart"
            >
              <Ionicons name="share-outline" size={rp(16)} color="#3D4D40" />
            </Pressable>
          </View>

          <View style={styles.scoreRow}>
            <View style={styles.scoreValue}>
              <Text style={styles.scoreNumber}>{receipt.cartScore}</Text>
              <Text style={styles.scoreOutOf}>/100</Text>
            </View>
            <View style={styles.badges}>
              {receipt.trend != null && receipt.trend !== 0 ? (
                <View style={[styles.trendChip, receipt.trend < 0 && styles.trendChipDown]}>
                  <Ionicons
                    name={receipt.trend > 0 ? "arrow-up" : "arrow-down"}
                    size={rp(12)}
                    color={receipt.trend > 0 ? ScanResultColors.riskGreenText : ScanResultColors.riskAmberText}
                  />
                  <Text style={[styles.trendText, receipt.trend < 0 && styles.trendTextDown]}>
                    {Math.abs(receipt.trend)} vs last trip
                  </Text>
                </View>
              ) : null}
              {receipt.personalBest ? (
                <View style={styles.bestChip}>
                  <Ionicons name="star-outline" size={rp(12)} color={ScanResultColors.riskGreenDark} />
                  <Text style={styles.bestText}>Personal best</Text>
                </View>
              ) : null}
            </View>
          </View>

          {receipt.lines.length > 0 ? (
            <View>
              {receipt.lines.map((line, i) => (
                <Pressable
                  key={line.id}
                  style={({ pressed }) => [styles.itemRow, i > 0 && styles.itemDivider, pressed && line.barcode && styles.itemPressed]}
                  onPress={line.barcode ? () => onOpenProduct(line.barcode!) : undefined}
                  disabled={!line.barcode}
                  accessibilityRole={line.barcode ? "button" : undefined}
                  accessibilityLabel={`${line.name}, score ${line.score}${line.barcode ? ". Open product" : ""}`}
                >
                  <PreloadProduct barcode={line.barcode} />
                  <Text style={styles.itemName} numberOfLines={1}>
                    {line.name}
                  </Text>
                  <ScorePill score={line.score} />
                  {line.barcode ? (
                    <Ionicons name="chevron-forward" size={rp(16)} color={ScanResultColors.chevron} />
                  ) : null}
                </Pressable>
              ))}
              {receipt.moreCount > 0 ? (
                <Text style={styles.more}>
                  + {receipt.moreCount} more item{receipt.moreCount === 1 ? "" : "s"}
                </Text>
              ) : null}
            </View>
          ) : null}

          <GoalPanel
            receipt={receipt}
            goalSwap={goalSwap}
            tripLabel={tripLabel}
            onStartTrip={onStartTrip}
            onOpenSwap={onOpenSwap}
          />
        </Pressable>
      ) : (
        <View style={[styles.card, styles.emptyCard]}>
          <View style={styles.emptyIcon}>
            <Ionicons name="basket-outline" size={rp(24)} color={Colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Your first cart score shows up here</Text>
          <Text style={styles.emptyBody}>
            Start a trip, scan as you shop, and tap Got it on what goes in your cart.
          </Text>
          <Pressable style={styles.emptyBtn} onPress={onStartTrip} accessibilityRole="button">
            <Ionicons name={tripActive ? "basket-outline" : "scan"} size={rp(18)} color="#FFFFFF" />
            <Text style={styles.tripBtnText}>{tripActive ? "Open your cart" : "Start your first trip"}</Text>
          </Pressable>
        </View>
      )}
      </FadeIn>
    </View>
  );
}

function GoalPanel({
  receipt,
  goalSwap,
  tripLabel,
  onStartTrip,
  onOpenSwap,
}: {
  receipt: CartReceipt;
  goalSwap: SwapSuggestion | null;
  tripLabel: string;
  onStartTrip: () => void;
  onOpenSwap: (barcode: string) => void;
}) {
  const { cartScore, goal, streak } = receipt;
  const away = Math.max(goal - cartScore, 0);
  const filled = Math.min(streak, 3);
  const scoredCount = receipt.haul.items.filter((i) => i.score !== null).length;
  const gain = goalSwap ? swapGain(goalSwap.candidate.score, goalSwap.alternative.scores.gut_score, scoredCount) : 0;
  const altName = goalSwap?.alternative.product.brand || goalSwap?.alternative.product.name || "";
  const fromName = goalSwap?.candidate.brand || goalSwap?.candidate.name || "";
  const streakText =
    streak > 0 ? `${streak} better trip${streak === 1 ? "" : "s"} in a row` : "Beat this trip to start a streak";

  return (
    <View style={styles.goal}>
      <View style={styles.goalTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.goalTitle}>{cartScore >= 100 ? "Perfect cart" : `Next trip goal: ${goal}`}</Text>
          <Text style={styles.goalSub}>
            {cartScore >= 100 ? "Keep it at 100" : `${away} point${away === 1 ? "" : "s"} away`} · {streakText}
          </Text>
        </View>
        <View style={styles.streakDots} accessibilityLabel={streakText}>
          {[0, 1, 2, 3].map((i) =>
            i < filled ? (
              <View key={i} style={[styles.streakDot, styles.streakDotOn]}>
                <Ionicons name="checkmark" size={rp(11)} color="#FFFFFF" />
              </View>
            ) : (
              <View key={i} style={[styles.streakDot, styles.streakDotOff]} />
            ),
          )}
        </View>
      </View>

      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${Math.min(cartScore, 100)}%` }]} />
        {cartScore < 100 ? <View style={[styles.trackGoal, { left: `${goal}%` }]} /> : null}
      </View>

      <View style={styles.swapRow}>
        {goalSwap && gain >= 1 ? (
          <Pressable
            style={styles.swapInfo}
            onPress={() => onOpenSwap(goalSwap.alternative.product.barcode)}
            accessibilityRole="button"
          >
            <PreloadProduct barcode={goalSwap.alternative.product.barcode} />
            <DiscoverProductThumbnail
              barcode={goalSwap.alternative.product.barcode}
              name={goalSwap.alternative.product.name}
              brand={goalSwap.alternative.product.brand}
              imageUrl={goalSwap.alternative.product.imageUrl}
              style={styles.swapThumb}
            />
            <Text style={styles.swapText} numberOfLines={2}>
              Swap <Text style={styles.bold}>{fromName}</Text> for <Text style={styles.bold}>{altName}</Text> (+{gain})
              {gain >= away && away > 0 ? " and you're there" : " toward your goal"}
            </Text>
          </Pressable>
        ) : (
          <Text style={[styles.swapText, { flex: 1 }]}>Scan as you shop and beat {cartScore}.</Text>
        )}
        <Pressable style={styles.tripBtn} onPress={onStartTrip} accessibilityRole="button">
          <Text style={styles.tripBtnText}>{tripLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: rp(28) },
  headerRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: rp(12) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(18), color: Colors.text, letterSpacing: rp(-0.3) },
  link: { fontFamily: Fonts.button, fontSize: rf(14), color: Colors.primary },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: rp(22),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rp(16),
    gap: rp(14),
  },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: rp(10) },
  meta: { flex: 1, fontFamily: Fonts.button, fontSize: rp(12), color: ScanResultColors.textSecondary },
  shareBtn: {
    width: rp(34),
    height: rp(34),
    borderRadius: rp(17),
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: rp(-6) },
  scoreValue: { flexDirection: "row", alignItems: "baseline", gap: rp(3) },
  scoreNumber: { fontFamily: Fonts.scoreNumber, fontSize: rp(48), lineHeight: rp(52), letterSpacing: rp(-1.5), color: "#1F3A26" },
  scoreOutOf: { fontFamily: Fonts.button, fontSize: rp(14), color: ScanResultColors.textMuted },
  badges: { alignItems: "flex-end", gap: rp(6) },
  trendChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(4),
    height: rp(26),
    paddingHorizontal: rp(10),
    borderRadius: rp(999),
    backgroundColor: ScanResultColors.riskGreenBg,
  },
  trendChipDown: { backgroundColor: ScanResultColors.riskAmberBg },
  trendText: { fontFamily: Fonts.button, fontSize: rp(12), color: ScanResultColors.riskGreenText },
  trendTextDown: { color: ScanResultColors.riskAmberText },
  bestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(5),
    height: rp(26),
    paddingHorizontal: rp(10),
    borderRadius: rp(999),
    borderWidth: 1.5,
    borderColor: ScanResultColors.accent,
  },
  bestText: { fontFamily: Fonts.button, fontSize: rp(12), color: ScanResultColors.riskGreenDark },

  itemRow: { flexDirection: "row", alignItems: "center", gap: rp(10), paddingVertical: rp(9) },
  itemDivider: { borderTopWidth: 1, borderTopColor: ScanResultColors.divider },
  itemPressed: { opacity: 0.6 },
  itemName: { flex: 1, fontFamily: Fonts.productName, fontSize: rp(14), color: Colors.text },
  pill: { flexDirection: "row", alignItems: "center", gap: rp(5), height: rp(24), paddingHorizontal: rp(9), borderRadius: rp(999) },
  pillDot: { width: rp(7), height: rp(7), borderRadius: rp(4) },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rp(12) },
  more: { fontFamily: Fonts.button, fontSize: rp(13), color: ScanResultColors.textMuted, marginTop: rp(2) },

  goal: { backgroundColor: ScanResultColors.neutralBg, borderRadius: rp(16), padding: rp(12), gap: rp(10) },
  goalTop: { flexDirection: "row", alignItems: "center", gap: rp(10) },
  goalTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(14), color: Colors.text },
  goalSub: { fontFamily: Fonts.body, fontSize: rp(12), color: ScanResultColors.textSecondary, marginTop: rp(1) },
  streakDots: { flexDirection: "row", gap: rp(4) },
  streakDot: { width: rp(18), height: rp(18), borderRadius: rp(9), alignItems: "center", justifyContent: "center" },
  streakDotOn: { backgroundColor: ScanResultColors.riskGreen },
  streakDotOff: { borderWidth: 2, borderStyle: "dashed", borderColor: "#C9D3CB" },
  track: { height: rp(8), borderRadius: rp(4), backgroundColor: "#E3EAE4", overflow: "hidden" },
  trackFill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: rp(4), backgroundColor: ScanResultColors.accent },
  trackGoal: { position: "absolute", top: 0, bottom: 0, width: rp(2), backgroundColor: Colors.primary },
  swapRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(10),
    backgroundColor: "#FFFFFF",
    borderRadius: rp(12),
    padding: rp(8),
  },
  swapInfo: { flex: 1, flexDirection: "row", alignItems: "center", gap: rp(10) },
  swapThumb: { width: rp(36), height: rp(36), borderRadius: rp(9) },
  swapText: { flex: 1, fontFamily: Fonts.body, fontSize: rp(12.5), lineHeight: rp(17), color: "#3D4D40" },
  bold: { fontFamily: Fonts.pageTitle },
  tripBtn: { height: rp(34), paddingHorizontal: rp(12), borderRadius: rp(10), backgroundColor: Colors.primary, justifyContent: "center" },
  tripBtnText: { fontFamily: Fonts.button, fontSize: rp(13), color: "#FFFFFF" },

  emptyCard: { alignItems: "center", paddingVertical: rp(22) },
  emptyIcon: {
    width: rp(52),
    height: rp(52),
    borderRadius: rp(16),
    backgroundColor: ScanResultColors.imageBg,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(17), color: Colors.text, textAlign: "center" },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rp(14),
    lineHeight: rp(20),
    color: ScanResultColors.textSecondary,
    textAlign: "center",
    marginTop: rp(-6),
  },
  emptyBtn: {
    alignSelf: "stretch",
    height: rp(48),
    borderRadius: rp(14),
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(8),
  },
});
