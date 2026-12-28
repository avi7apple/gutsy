import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { ShoppingListCard } from "@/components/history/ShoppingListCard";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { rp } from "@/lib/hooks/use-responsive";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { closeCartSheet, useCartSheetOpen } from "@/lib/trip/cart-sheet-state";
import { cartView } from "@/lib/trip/cart-view";
import { finishTrip } from "@/lib/trip/finish-trip";
import { gotItems, skippedItems, swapGain, swappedOutItems } from "@/lib/trip/trip-logic";
import { endTrip, removeFromTrip } from "@/lib/trip/trip-store";
import type { Trip, TripItem } from "@/lib/trip/types";
import { useLiveTrip } from "@/lib/trip/use-live-trip";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const OPEN = { duration: 320, easing: Easing.out(Easing.cubic) } as const;
const TAB_PATHS = new Set(["/", "/discover", "/scan", "/history", "/profile"]);

const CLOSE = { duration: 220, easing: Easing.in(Easing.cubic) } as const;

function ScoreBadge({ score, large }: { score: number | null; large?: boolean }) {
  const b = score === null ? null : getScoreRiskBadgeStyles(score);
  return (
    <View style={[styles.badge, large && styles.badgeLarge, { backgroundColor: b ? b.bg : ScanResultColors.neutralBg }]}>
      <Text style={[styles.badgeText, large && styles.badgeTextLarge, { color: b ? b.text : ScanResultColors.textMuted }]}>
        {score ?? "—"}
      </Text>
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

function ItemRow({ item, muted, onOpen }: { item: TripItem; muted?: boolean; onOpen: (barcode: string) => void }) {
  const swapped = swapLine(item);
  const { barcode } = item;
  return (
    <View style={styles.itemRow}>
      <Pressable
        style={styles.itemMain}
        onPress={barcode ? () => onOpen(barcode) : undefined}
        disabled={!barcode}
        accessibilityRole={barcode ? "button" : undefined}
        accessibilityLabel={`${item.name}${item.score !== null ? `, score ${item.score}` : ""}`}
      >
        <PreloadProduct barcode={barcode} />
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
      </Pressable>
      <Pressable
        onPress={() => void removeFromTrip(item.key)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.name}`}
      >
        <Ionicons name="close-circle" size={rp(22)} color={Colors.textMuted} />
      </Pressable>
    </View>
  );
}

function Section({ label, items, muted, onOpen }: { label?: string; items: TripItem[]; muted?: boolean; onOpen: (barcode: string) => void }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      {label ? <Text style={styles.sectionLabel}>{label}</Text> : null}
      {[...items].reverse().map((item) => (
        <ItemRow key={item.key} item={item} muted={muted} onOpen={onOpen} />
      ))}
    </View>
  );
}

/** What else happened on the trip; a hint while the cart is empty; nothing otherwise. */
function summary(trip: Trip): string | null {
  const { swaps } = cartView(trip);
  const skipped = skippedItems(trip).length;
  const parts = [
    swaps.count > 0
      ? `${swaps.count} ${swaps.count === 1 ? "swap" : "swaps"}${swaps.points > 0 ? ` · +${swaps.points} pts` : ""}`
      : null,
    skipped > 0 ? `${skipped} skipped` : null,
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(" · ");
  return trip.items.length === 0 ? "Scan items and tap Got it or Skip" : null;
}

/**
 * The open trip's full cart, pulled up over whichever tab you're on. Drawn once
 * by the tabs layout; pages opened from it cover it, so going back returns here.
 */
export function CartSheet() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const trip = useLiveTrip();
  const wanted = useCartSheetOpen() && !!trip;
  // Stays drawn while it slides away.
  const [drawn, setDrawn] = useState(false);
  // What to show on the way out, once finishing or cancelling has cleared the trip.
  const [lastTrip, setLastTrip] = useState<Trip | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [receiptAfterHome, setReceiptAfterHome] = useState<string | null>(null);
  const offset = useSharedValue(windowHeight);

  if (trip && trip !== lastTrip) setLastTrip(trip);
  if (wanted && !drawn) setDrawn(true);

  useEffect(() => {
    if (wanted) {
      offset.value = withTiming(0, OPEN);
      return;
    }
    offset.value = withTiming(windowHeight, CLOSE, (done) => {
      if (done) runOnJS(setDrawn)(false);
    });
  }, [wanted, windowHeight, offset]);

  // A link or a button on a page opened from the cart can land on another tab: the
  // cart belonged to the one it was opened on.
  const openedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) {
      openedOn.current = null;
    } else if (TAB_PATHS.has(pathname)) {
      openedOn.current ??= pathname;
      if (openedOn.current !== pathname) closeCartSheet();
    }
  }, [wanted, pathname]);

  // A page pushed over the tabs freezes them. Pushed in the same moment as the switch to
  // Home, it froze the scanner before it could let go of the camera and the white status bar.
  useEffect(() => {
    if (!receiptAfterHome || pathname === "/scan") return;
    const timer = setTimeout(() => {
      setReceiptAfterHome(null);
      router.push({ pathname: "/haul", params: { id: receiptAfterHome } });
    }, 50);
    return () => clearTimeout(timer);
  }, [receiptAfterHome, pathname, router]);

  // The trip can end elsewhere (signing out): don't reopen with the next one.
  useEffect(() => {
    if (trip === null) closeCartSheet();
  }, [trip]);

  useEffect(() => {
    if (!wanted) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      closeCartSheet();
      return true;
    });
    return () => subscription.remove();
  }, [wanted]);

  const drag = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          offset.value = Math.max(0, e.translationY);
        })
        .onEnd((e) => {
          if (e.translationY > 110 || e.velocityY > 900) runOnJS(closeCartSheet)();
          else offset.value = withTiming(0, OPEN);
        }),
    [offset],
  );

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, offset.value / windowHeight) }));

  const onScanner = pathname === "/scan";

  const openProduct = useCallback(
    (barcode: string) => router.push(`/scan-result?barcode=${encodeURIComponent(barcode)}&viewOnly=1`),
    [router],
  );

  const keepScanning = () => {
    closeCartSheet();
    if (!onScanner) router.push("/(tabs)/scan");
  };

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      const haul = await finishTrip();
      if (!haul) return;
      closeCartSheet();
      if (onScanner) {
        // Closing the receipt shouldn't land back in the camera: Home first, then the receipt (below).
        setReceiptAfterHome(haul.id);
        router.navigate("/(tabs)");
      } else {
        router.push({ pathname: "/haul", params: { id: haul.id } });
      }
    } catch (error) {
      console.warn("[trip] finish failed:", error);
      Alert.alert("Couldn't finish the trip", "Please try again.");
    } finally {
      setFinishing(false);
    }
  };

  const cancel = () => {
    Alert.alert("Cancel this trip?", "The products you've marked will be cleared.", [
      { text: "Keep trip", style: "cancel" },
      { text: "Cancel trip", style: "destructive", onPress: () => void endTrip("cancelled") },
    ]);
  };

  const shown = trip ?? lastTrip;
  if (!drawn || !shown) return null;

  const view = cartView(shown);
  const detail = summary(shown);
  const got = gotItems(shown);
  const cantFinish = got.length === 0 || finishing;

  return (
    <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={closeCartSheet} pointerEvents={wanted ? "auto" : "none"}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeCartSheet} accessibilityRole="button" accessibilityLabel="Close cart" />
      </Animated.View>

      <Animated.View
        style={[styles.sheet, { maxHeight: windowHeight - insets.top - rp(40), paddingBottom: Math.max(insets.bottom, rp(14)) }, sheetStyle]}
      >
        <GestureDetector gesture={drag}>
          <View style={styles.head}>
            <View style={styles.handle} />
            <View style={styles.summaryRow}>
              <View style={styles.summaryText}>
                <Text style={styles.title} accessibilityRole="header">
                  {view.forgotten ? "Still shopping?" : "Your cart"}
                </Text>
                <Text style={styles.count}>{view.title}</Text>
                {detail ? <Text style={[styles.sub, view.swaps.count > 0 && styles.subSwaps]}>{detail}</Text> : null}
              </View>
              <View style={styles.scoreWrap} accessible accessibilityLabel={view.score === null ? "No cart score yet" : `Cart score ${view.score}`}>
                <ScoreBadge score={view.score} large />
                <Text style={styles.scoreCaption}>cart score</Text>
              </View>
            </View>
          </View>
        </GestureDetector>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {shown.items.length === 0 ? (
            <Text style={styles.empty}>Nothing yet. Scan your first product in the store.</Text>
          ) : null}
          <Section items={got} onOpen={openProduct} />
          <Section label="SWAPPED OUT" items={swappedOutItems(shown)} muted onOpen={openProduct} />
          <Section label="LEFT ON THE SHELF" items={skippedItems(shown)} muted onOpen={openProduct} />
          <ShoppingListCard />
        </ScrollView>

        <View style={styles.actions}>
          <Pressable style={[styles.btn, styles.secondaryBtn]} onPress={keepScanning} accessibilityRole="button">
            <Ionicons name="scan" size={rp(18)} color={Colors.primary} />
            <Text style={styles.secondaryText}>Keep scanning</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, styles.primaryBtn, cantFinish && styles.disabled]}
            onPress={() => void finish()}
            disabled={cantFinish}
            accessibilityRole="button"
            accessibilityState={{ disabled: cantFinish }}
          >
            <Text style={styles.primaryText}>Finish trip</Text>
          </Pressable>
        </View>
        <Pressable onPress={cancel} style={styles.cancel} accessibilityRole="button">
          <Text style={styles.cancelText}>Cancel trip</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, justifyContent: "flex-end", zIndex: 200, elevation: 200 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: rp(28),
    borderTopRightRadius: rp(28),
  },
  head: { paddingHorizontal: rp(20), paddingBottom: rp(14) },
  handle: {
    alignSelf: "center",
    width: rp(40),
    height: rp(5),
    borderRadius: rp(3),
    backgroundColor: ScanResultColors.chevron,
    marginTop: rp(10),
    marginBottom: rp(14),
  },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: rp(12) },
  summaryText: { flex: 1 },
  title: { fontFamily: Fonts.pageTitle, fontSize: rp(24), color: Colors.text },
  count: { fontFamily: Fonts.button, fontSize: rp(14), color: Colors.text, marginTop: rp(2) },
  sub: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textSecondary, marginTop: rp(2) },
  subSwaps: { fontFamily: Fonts.smallLabel, color: ScanResultColors.riskGreenText },
  scoreWrap: { alignItems: "center", gap: rp(4) },
  scoreCaption: { fontFamily: Fonts.button, fontSize: rp(11), color: Colors.textSecondary },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { paddingHorizontal: rp(20), paddingBottom: rp(16) },
  empty: { fontFamily: Fonts.body, fontSize: rp(14), color: Colors.textSecondary, paddingVertical: rp(10) },
  section: { gap: rp(8), marginBottom: rp(14) },
  sectionLabel: { fontFamily: Fonts.sectionHeader, fontSize: rp(11), letterSpacing: rp(1), color: Colors.textSecondary },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(10),
    backgroundColor: Colors.surface,
    borderRadius: rp(14),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingVertical: rp(10),
    paddingHorizontal: rp(12),
  },
  itemMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: rp(10) },
  itemText: { flex: 1, minWidth: 0 },
  itemName: { fontFamily: Fonts.productName, fontSize: rp(14), color: Colors.text },
  itemNameMuted: { color: Colors.textSecondary },
  itemBrand: { fontFamily: Fonts.body, fontSize: rp(12), color: Colors.textMuted, marginTop: rp(1) },
  swapRow: { flexDirection: "row", alignItems: "center", gap: rp(4), marginTop: rp(2) },
  swapText: { flex: 1, fontFamily: Fonts.smallLabel, fontSize: rp(12), color: ScanResultColors.riskGreenText },
  badge: { minWidth: rp(40), height: rp(30), borderRadius: rp(9), alignItems: "center", justifyContent: "center", paddingHorizontal: rp(8) },
  badgeLarge: { minWidth: rp(64), height: rp(52), borderRadius: rp(16) },
  badgeText: { fontFamily: Fonts.scoreNumber, fontSize: rp(14) },
  badgeTextLarge: { fontSize: rp(24) },
  actions: {
    flexDirection: "row",
    gap: rp(10),
    paddingHorizontal: rp(20),
    paddingTop: rp(12),
    borderTopWidth: 1,
    borderTopColor: ScanResultColors.border,
  },
  btn: { flex: 1, height: rp(50), borderRadius: rp(14), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: rp(6) },
  secondaryBtn: { borderWidth: 1.5, borderColor: Colors.primary, backgroundColor: Colors.surface },
  primaryBtn: { backgroundColor: Colors.primary },
  secondaryText: { fontFamily: Fonts.button, fontSize: rp(15), color: Colors.primary },
  primaryText: { fontFamily: Fonts.button, fontSize: rp(15), color: "#FFFFFF" },
  disabled: { opacity: 0.5 },
  cancel: { alignSelf: "center", paddingVertical: rp(10), paddingHorizontal: rp(16) },
  cancelText: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textSecondary },
});
