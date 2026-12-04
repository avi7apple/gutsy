import { CurrentTripCard } from "@/components/trip/CurrentTripCard";
import { ShoppingListCard } from "@/components/history/ShoppingListCard";
import { FadeIn, ShoppingHistorySkeleton } from "@/components/SkeletonCard";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { itemCountLabel, trendVsPrevious } from "@/lib/haul/haul-stats";
import { listHauls, saveHaul, syncHauls } from "@/lib/haul/haul-store";
import type { Haul } from "@/lib/haul/types";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { tripToHaul } from "@/lib/trip/trip-logic";
import { endTrip, removeFromTrip, startTrip } from "@/lib/trip/trip-store";
import { useActiveTrip } from "@/lib/trip/use-active-trip";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

function swapCountLabel(count: number): string {
  if (count === 0) return "no swaps";
  return count === 1 ? "1 swap" : `${count} swaps`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/**
 * Shopping half of the History tab: the shopping-trip entry point (or the trip
 * in progress) and past hauls. `header` is the shared History title + toggle.
 */
export function ShoppingHistory({ header }: { header: React.ReactNode }) {
  const router = useRouter();
  const [hauls, setHauls] = useState<Haul[] | null>(null);
  const trip = useActiveTrip();
  const [finishing, setFinishing] = useState(false);

  const goScan = () => router.push("/(tabs)/scan");

  const handleStartTrip = async () => {
    await startTrip("history");
    goScan();
  };

  const handleFinishTrip = async () => {
    if (!trip || finishing) return;
    setFinishing(true);
    try {
      const haul = tripToHaul(trip);
      await saveHaul(haul);
      await endTrip("finished");
      router.push({ pathname: "/haul", params: { id: haul.id } });
    } catch (error) {
      console.warn("[history] finish trip failed:", error);
      Alert.alert("Couldn't finish the trip", "Please try again.");
    } finally {
      setFinishing(false);
    }
  };

  const handleCancelTrip = () => {
    Alert.alert("Cancel this trip?", "The products you've marked will be cleared.", [
      { text: "Keep trip", style: "cancel" },
      { text: "Cancel trip", style: "destructive", onPress: () => void endTrip("cancelled") },
    ]);
  };

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void listHauls().then((list) => {
        if (!cancelled) setHauls(list);
      });
      void syncHauls().then((changed) => {
        if (changed && !cancelled) void listHauls().then((list) => !cancelled && setHauls(list));
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const showInitialLoading = trip === undefined || hauls === null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {header}

        {showInitialLoading ? (
          <ShoppingHistorySkeleton />
        ) : (
        <FadeIn visible={true}>
        <ShoppingListCard />
        {trip ? (
          <CurrentTripCard
            trip={trip}
            finishing={finishing}
            onKeepScanning={goScan}
            onFinish={() => void handleFinishTrip()}
            onCancel={handleCancelTrip}
            onRemoveItem={(key) => void removeFromTrip(key)}
          />
        ) : trip === null ? (
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <Ionicons name="basket-outline" size={rp(28)} color={Colors.primary} />
            </View>
            <Text style={styles.heroTitle}>Going shopping?</Text>
            <Text style={styles.heroBody}>
              Start a trip, then scan products as you shop. Tap Got it or Skip on each one and we&apos;ll build
              your cart score as you go.
            </Text>
            <Pressable
              style={styles.heroBtn}
              onPress={() => void handleStartTrip()}
              accessibilityRole="button"
              accessibilityLabel="Start a shopping trip"
            >
              <Ionicons name="scan" size={rp(20)} color="#FFFFFF" />
              <Text style={styles.heroBtnText}>Start a shopping trip</Text>
            </Pressable>
            <Pressable
              style={styles.heroLink}
              onPress={() => router.push("/haul")}
              accessibilityRole="button"
              accessibilityLabel="Post a haul photo"
            >
              <Ionicons name="camera-outline" size={rp(16)} color={Colors.primary} />
              <Text style={styles.heroLinkText}>Already home? Post a haul photo</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Your hauls</Text>
        {hauls === null ? null : hauls.length === 0 ? (
          <Text style={styles.empty}>No hauls yet. Your first one will show up here.</Text>
        ) : (
          <View style={styles.list}>
            {hauls.map((haul, index) => {
              const trend = trendVsPrevious(hauls, index);
              const badge = haul.cartScore !== null ? getScoreRiskBadgeStyles(haul.cartScore) : null;
              return (
                <Pressable
                  key={haul.id}
                  style={styles.row}
                  onPress={() => router.push({ pathname: "/haul", params: { id: haul.id } })}
                  accessibilityRole="button"
                >
                  <View style={[styles.tile, { backgroundColor: badge ? badge.bg : ScanResultColors.neutralBg }]}>
                    <Text style={[styles.tileScore, { color: badge ? badge.text : ScanResultColors.textMuted }]}>
                      {haul.cartScore ?? "—"}
                    </Text>
                    <Text style={[styles.tileCaption, { color: badge ? badge.text : ScanResultColors.textMuted }]}>
                      cart
                    </Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowDate}>{formatDate(haul.createdAt)}</Text>
                    <Text style={styles.rowMeta}>
                      {itemCountLabel(haul.items.length)} · {swapCountLabel(haul.swaps?.length ?? 0)}
                    </Text>
                  </View>
                  {trend != null && trend !== 0 ? (
                    <Text style={[styles.trend, trend > 0 ? styles.trendUp : styles.trendDown]}>
                      {trend > 0 ? "+" : ""}
                      {trend}
                    </Text>
                  ) : null}
                  <Ionicons name="chevron-forward" size={rp(18)} color={Colors.textMuted} />
                </Pressable>
              );
            })}
          </View>
        )}
        </FadeIn>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: rp(24), paddingTop: rp(16), paddingBottom: rp(140) },

  hero: {
    marginTop: rp(20),
    backgroundColor: Colors.surface,
    borderRadius: rp(20),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rp(20),
    alignItems: "center",
  },
  heroIcon: {
    width: rp(56),
    height: rp(56),
    borderRadius: rp(16),
    backgroundColor: ScanResultColors.imageBg,
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(22), color: Colors.text, marginTop: rp(14) },
  heroBody: {
    fontFamily: Fonts.body,
    fontSize: rp(14),
    lineHeight: rp(20),
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: rp(6),
  },
  heroBtn: {
    marginTop: rp(18),
    alignSelf: "stretch",
    height: rp(52),
    borderRadius: rp(16),
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(8),
  },
  heroBtnText: { fontFamily: Fonts.button, fontSize: rp(16), color: "#FFFFFF" },
  heroLink: { flexDirection: "row", alignItems: "center", gap: rp(6), marginTop: rp(14), paddingVertical: rp(6) },
  heroLinkText: { fontFamily: Fonts.button, fontSize: rp(14), color: Colors.primary },

  sectionTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(18), color: Colors.text, marginTop: rp(28), marginBottom: rp(12) },
  empty: { fontFamily: Fonts.body, fontSize: rp(14), color: Colors.textMuted },
  list: { gap: rp(10) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(14),
    backgroundColor: Colors.surface,
    borderRadius: rp(20),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rp(14),
  },
  rowText: { flex: 1 },
  rowDate: { fontFamily: Fonts.productName, fontSize: rp(15), color: Colors.text },
  rowMeta: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textSecondary, marginTop: rp(3) },
  tile: { width: rp(56), height: rp(56), borderRadius: rp(16), alignItems: "center", justifyContent: "center" },
  tileScore: { fontFamily: Fonts.scoreNumber, fontSize: rp(20), lineHeight: rp(22) },
  tileCaption: { fontFamily: Fonts.button, fontSize: rp(10) },
  trend: { fontFamily: Fonts.badge, fontSize: rp(13) },
  trendUp: { color: ScanResultColors.riskGreenText },
  trendDown: { color: ScanResultColors.riskAmberText },
});
