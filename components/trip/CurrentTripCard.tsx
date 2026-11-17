import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { computeCartScore } from "@/lib/haul/haul-stats";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { gotItems, skippedItems, swapGain, swappedOutItems, tripSwapSummary } from "@/lib/trip/trip-logic";
import type { Trip, TripItem } from "@/lib/trip/types";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

interface CurrentTripCardProps {
  trip: Trip;
  finishing?: boolean;
  onKeepScanning: () => void;
  onFinish: () => void;
  onCancel: () => void;
  onRemoveItem: (key: string) => void;
}

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) {
    return (
      <View style={[styles.badge, { backgroundColor: ScanResultColors.neutralBg }]}>
        <Text style={[styles.badgeText, { color: ScanResultColors.textMuted }]}>—</Text>
      </View>
    );
  }
  const b = getScoreRiskBadgeStyles(score);
  return (
    <View style={[styles.badge, { backgroundColor: b.bg }]}>
      <Text style={[styles.badgeText, { color: b.text }]}>{score}</Text>
    </View>
  );
}

function swapLine(item: TripItem): string | null {
  if (!item.swappedFrom) return null;
  const from = item.swappedFrom;
  const fromLabel = from.brand || from.name;
  const gain = swapGain(item);
  return `Swapped from ${fromLabel}${from.score !== null ? ` (${from.score})` : ""}${gain && gain > 0 ? ` · +${gain}` : ""}`;
}

function ItemRow({ item, muted, onRemove }: { item: TripItem; muted?: boolean; onRemove: () => void }) {
  const swapped = swapLine(item);
  return (
    <View style={styles.itemRow}>
      <View style={styles.itemText}>
        <Text style={[styles.itemName, muted && styles.itemNameMuted]} numberOfLines={1}>
          {item.name}
        </Text>
        {swapped ? (
          <View style={styles.swapRow}>
            <Ionicons name="swap-horizontal" size={rp(13)} color={ScanResultColors.riskGreenDark} />
            <Text style={styles.swapText} numberOfLines={1}>
              {swapped}
            </Text>
          </View>
        ) : item.brand ? (
          <Text style={styles.itemBrand} numberOfLines={1}>
            {item.brand}
          </Text>
        ) : null}
      </View>
      <ScoreBadge score={item.score} />
      <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`}>
        <Ionicons name="close-circle" size={rp(22)} color={Colors.textMuted} />
      </Pressable>
    </View>
  );
}

export function CurrentTripCard({
  trip,
  finishing,
  onKeepScanning,
  onFinish,
  onCancel,
  onRemoveItem,
}: CurrentTripCardProps) {
  const got = [...gotItems(trip)].reverse();
  const skipped = [...skippedItems(trip)].reverse();
  const swappedOut = [...swappedOutItems(trip)].reverse();
  const swaps = tripSwapSummary(trip);
  const cartScore = computeCartScore(got);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.liveDot} />
        <Text style={styles.headerLabel}>SHOPPING TRIP</Text>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryText}>
          <Text style={styles.summaryTitle}>
            {got.length} in your cart
          </Text>
          {swaps.count > 0 ? (
            <Text style={styles.summarySwaps}>
              {swaps.count} {swaps.count === 1 ? "swap" : "swaps"}
              {swaps.points > 0 ? ` · +${swaps.points} pts` : ""}
              {skipped.length > 0 ? ` · ${skipped.length} skipped` : ""}
            </Text>
          ) : (
            <Text style={styles.summarySub}>
              {skipped.length} skipped · scan items and tap Got it or Skip
            </Text>
          )}
        </View>
        {cartScore !== null ? <ScoreBadge score={cartScore} /> : null}
      </View>

      {got.length === 0 && skipped.length === 0 ? (
        <Text style={styles.empty}>Nothing yet. Scan your first product in the store.</Text>
      ) : null}

      {got.length > 0 ? (
        <View style={styles.section}>
          {got.map((item) => (
            <ItemRow key={item.key} item={item} onRemove={() => onRemoveItem(item.key)} />
          ))}
        </View>
      ) : null}

      {swappedOut.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>SWAPPED OUT</Text>
          {swappedOut.map((item) => (
            <ItemRow key={item.key} item={item} muted onRemove={() => onRemoveItem(item.key)} />
          ))}
        </View>
      ) : null}

      {skipped.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>LEFT ON THE SHELF</Text>
          {skipped.map((item) => (
            <ItemRow key={item.key} item={item} muted onRemove={() => onRemoveItem(item.key)} />
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable style={[styles.btn, styles.secondaryBtn]} onPress={onKeepScanning} accessibilityRole="button">
          <Ionicons name="scan" size={rp(18)} color={Colors.primary} />
          <Text style={styles.secondaryText}>Keep scanning</Text>
        </Pressable>
        <Pressable
          style={[styles.btn, styles.primaryBtn, (got.length === 0 || finishing) && styles.disabled]}
          onPress={onFinish}
          disabled={got.length === 0 || finishing}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>Finish trip</Text>
        </Pressable>
      </View>
      <Pressable onPress={onCancel} style={styles.cancel} accessibilityRole="button">
        <Text style={styles.cancelText}>Cancel trip</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: rp(20),
    backgroundColor: Colors.surface,
    borderRadius: rp(20),
    borderWidth: 1.5,
    borderColor: ScanResultColors.imageBorder,
    padding: rp(18),
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: rp(7) },
  liveDot: { width: rp(8), height: rp(8), borderRadius: rp(4), backgroundColor: ScanResultColors.riskGreen },
  headerLabel: { fontFamily: Fonts.sectionHeader, fontSize: rp(11), letterSpacing: rp(1.1), color: ScanResultColors.riskGreenText },
  summaryRow: { flexDirection: "row", alignItems: "center", marginTop: rp(10), gap: rp(12) },
  summaryText: { flex: 1 },
  summaryTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(22), color: Colors.text },
  summarySub: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textSecondary, marginTop: rp(2) },
  summarySwaps: { fontFamily: Fonts.smallLabel, fontSize: rp(13), color: ScanResultColors.riskGreenText, marginTop: rp(2) },
  swapRow: { flexDirection: "row", alignItems: "center", gap: rp(4), marginTop: rp(2) },
  swapText: { flex: 1, fontFamily: Fonts.smallLabel, fontSize: rp(12), color: ScanResultColors.riskGreenText },
  empty: { fontFamily: Fonts.body, fontSize: rp(14), color: Colors.textMuted, marginTop: rp(14) },
  section: { marginTop: rp(14), gap: rp(8) },
  sectionLabel: { fontFamily: Fonts.sectionHeader, fontSize: rp(11), letterSpacing: rp(1), color: Colors.textSecondary },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(10),
    backgroundColor: ScanResultColors.background,
    borderRadius: rp(12),
    paddingVertical: rp(10),
    paddingHorizontal: rp(12),
  },
  itemText: { flex: 1 },
  itemName: { fontFamily: Fonts.productName, fontSize: rp(14), color: Colors.text },
  itemNameMuted: { color: Colors.textSecondary },
  itemBrand: { fontFamily: Fonts.body, fontSize: rp(12), color: Colors.textMuted, marginTop: rp(1) },
  badge: { minWidth: rp(40), height: rp(30), borderRadius: rp(9), alignItems: "center", justifyContent: "center", paddingHorizontal: rp(8) },
  badgeText: { fontFamily: Fonts.scoreNumber, fontSize: rp(14) },
  actions: { flexDirection: "row", gap: rp(10), marginTop: rp(18) },
  btn: { flex: 1, height: rp(50), borderRadius: rp(14), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: rp(6) },
  secondaryBtn: { borderWidth: 1.5, borderColor: Colors.primary, backgroundColor: Colors.surface },
  primaryBtn: { backgroundColor: Colors.primary },
  secondaryText: { fontFamily: Fonts.button, fontSize: rp(15), color: Colors.primary },
  primaryText: { fontFamily: Fonts.button, fontSize: rp(15), color: "#FFFFFF" },
  disabled: { opacity: 0.5 },
  cancel: { alignSelf: "center", paddingVertical: rp(10), marginTop: rp(4) },
  cancelText: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textMuted },
});
