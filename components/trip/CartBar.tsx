import { Colors, Fonts } from "@/constants/theme";
import { rp } from "@/lib/hooks/use-responsive";
import { getScoreTierKey, type ScoreTierKey } from "@/lib/scan-result/score-tiers";
import { openCartSheet } from "@/lib/trip/cart-sheet-state";
import { cartView } from "@/lib/trip/cart-view";
import type { Trip } from "@/lib/trip/types";
import { useLiveTrip } from "@/lib/trip/use-live-trip";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

const CART_BAR_HEIGHT = rp(60);
const CART_BAR_GAP = rp(10);
/** Room the bar takes above whatever it sits on. */
export const CART_BAR_SPACE = CART_BAR_HEIGHT + CART_BAR_GAP;

/** Extra bottom padding a tab needs so the bar never covers its last row. 0 with no trip open. */
export function useCartBarSpace(): number {
  return useLiveTrip() ? CART_BAR_SPACE : 0;
}

/** Score tiers as seen on brand green, where the usual dark green would vanish. */
const TIER_ON_GREEN: Record<ScoreTierKey, string> = {
  poor: "#F79A99",
  okay: "#F5B84F",
  good: "#B7E08F",
  great: "#B7E08F",
};

export function scoreColorOnGreen(score: number | null): string {
  return score === null ? "rgba(255,255,255,0.45)" : TIER_ON_GREEN[getScoreTierKey(score)];
}

const RING = rp(42);
const RING_STROKE = rp(4);
const RING_RADIUS = (RING - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function MiniRing({ score }: { score: number | null }) {
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={RING / 2} cy={RING / 2} r={RING_RADIUS} stroke="rgba(255,255,255,0.2)" strokeWidth={RING_STROKE} fill="none" />
        {score !== null ? (
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={RING_RADIUS}
            stroke={scoreColorOnGreen(score)}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${RING_LENGTH} ${RING_LENGTH}`}
            strokeDashoffset={RING_LENGTH * (1 - Math.min(100, Math.max(0, score)) / 100)}
            rotation="-90"
            origin={`${RING / 2}, ${RING / 2}`}
          />
        ) : null}
      </Svg>
      <Text style={styles.ringText}>{score ?? "–"}</Text>
    </View>
  );
}

/**
 * The open shopping trip, floating above the tab bar (and over the camera).
 * Tap it or pull it up to open the cart. `from` names the screen for analytics.
 */
export function CartBar({ trip, from, disabled }: { trip: Trip; from: string; disabled?: boolean }) {
  // "Still shopping?" depends on the time, so look again when the app comes back.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") setNow(new Date());
    });
    return () => subscription.remove();
  }, []);
  const view = cartView(trip, now);

  const rise = useSharedValue(CART_BAR_SPACE);
  useEffect(() => {
    rise.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [rise]);
  const riseStyle = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }] }));

  const { count } = view;
  const pull = useMemo(() => {
    const open = () => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      openCartSheet(from, count);
    };
    return Gesture.Pan()
      .enabled(!disabled)
      .activeOffsetY(-10)
      .failOffsetY(10)
      .failOffsetX([-24, 24])
      .onStart(() => {
        runOnJS(open)();
      });
  }, [from, count, disabled]);

  return (
    <GestureDetector gesture={pull}>
      <Animated.View style={[styles.wrap, riseStyle]}>
        <Pressable
          style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
          onPress={() => openCartSheet(from, count)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={view.accessibilityLabel}
        >
          <Ionicons name="basket-outline" size={rp(24)} color="#FFFFFF" />
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1}>
              {view.title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {view.subtitle}
            </Text>
          </View>
          <MiniRing score={view.score} />
          <Ionicons name="chevron-up" size={rp(18)} color="#FFFFFF" />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: CART_BAR_GAP },
  bar: {
    height: CART_BAR_HEIGHT,
    borderRadius: rp(22),
    paddingLeft: rp(18),
    paddingRight: rp(16),
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    backgroundColor: Colors.primary,
  },
  pressed: { backgroundColor: Colors.primaryDark },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: Fonts.pageTitle, fontSize: rp(15), color: "#FFFFFF" },
  subtitle: { fontFamily: Fonts.button, fontSize: rp(12), color: "#D4E8C2", marginTop: rp(1) },
  ring: { width: RING, height: RING, alignItems: "center", justifyContent: "center" },
  ringText: { fontFamily: Fonts.scoreNumber, fontSize: rp(14), color: "#FFFFFF" },
});
