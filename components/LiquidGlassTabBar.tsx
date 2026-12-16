import { GlassContainer, GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { DesignIcon, type DesignIconName } from "@/components/scan-result/DesignIcons";
import { CartBar, scoreColorOnGreen } from "@/components/trip/CartBar";
import { Colors, Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { cartView } from "@/lib/trip/cart-view";
import { useLiveTrip } from "@/lib/trip/use-live-trip";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** True on iOS 26+, where the bar is real Liquid Glass. Elsewhere it is a frosted white pill. */
const HAS_GLASS = Platform.OS === "ios" && isLiquidGlassAvailable();

const BAR_HEIGHT = 68;
const TAB_HEIGHT = 52;
const SCAN_SIZE = 54;

// Text on glass stays near-black: lighter greys lose contrast against whatever scrolls behind it.
const INK = "#1A1A1A";
const ACTIVE_TEXT = "#1F3A26";
// A translucent fill, so the glass shows through the active tab instead of a flat block.
const ACTIVE_BG = HAS_GLASS ? "rgba(142,182,109,0.32)" : "#EAF3DE";

/** A fluid spring: settles smoothly without overshoot, like a bead sliding on a wire. */
const BUBBLE_SPRING = { damping: 26, stiffness: 220, mass: 1.1 } as const;
/** A snappier spring for the icon scale pop — should feel crisper than the bubble. */
const ICON_SPRING = { damping: 18, stiffness: 260, mass: 0.7 } as const;

type TabBox = { x: number; w: number };

const TAB_ICONS: Record<string, DesignIconName> = {
  index: "home",
  discover: "discover",
  scan: "scan",
  history: "history",
  profile: "profile",
};

const TAB_LABELS: Record<string, string> = {
  index: "Home",
  discover: "Discover",
  scan: "Scan",
  history: "History",
  profile: "Profile",
};

/**
 * A single non-scan tab button with a smooth icon scale-up on focus.
 * Uses the *real* active tab (not the drag preview) for the animation so
 * the icon pops on actual navigation and doesn't flicker during a pan.
 */
function TabButton({
  icon,
  label,
  routeKey,
  isActive,    // real active (drives the scale animation)
  isFocused,   // visual focus including drag preview (drives colours)
  onLayout,
  onPress,
}: {
  icon: DesignIconName;
  label: string;
  routeKey: string;
  isActive: boolean;
  isFocused: boolean;
  onLayout: (key: string, x: number, w: number) => void;
  onPress: () => void;
}) {
  const scale = useSharedValue(isActive ? 1.1 : 1);
  const labelOpacity = useSharedValue(isActive ? 1 : 0.65);

  useEffect(() => {
    scale.value = withSpring(isActive ? 1.1 : 1, ICON_SPRING);
    labelOpacity.value = withTiming(isActive ? 1 : 0.65, {
      duration: 200,
      easing: Easing.out(Easing.quad),
    });
  }, [isActive, scale, labelOpacity]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: labelOpacity.value,
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={isActive ? { selected: true } : {}}
      accessibilityLabel={label}
      onLayout={(e) => onLayout(routeKey, e.nativeEvent.layout.x, e.nativeEvent.layout.width)}
      onPress={onPress}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
    >
      <Animated.View style={iconStyle}>
        <DesignIcon name={icon} color={isFocused ? ACTIVE_TEXT : INK} size={rp(22)} />
      </Animated.View>
      <Animated.Text
        style={[styles.label, { color: isFocused ? ACTIVE_TEXT : INK }, isFocused && styles.labelActive, textStyle]}
        numberOfLines={1}
      >
        {label}
      </Animated.Text>
    </Pressable>
  );
}

/** The floating bottom navigation: one pill of glass lifted off the screen edge, scan button in the middle. */
export function LiquidGlassTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const trip = useLiveTrip();
  const isScanFocused = state.routes[state.index]?.name === "scan";

  // Sits just above the home indicator, never flush with the screen edge.
  const bottom = Math.max(insets.bottom - 6, 14);

  const tabRoutes = state.routes.filter((r) => r.name !== "scan");
  const activeTab = tabRoutes.findIndex((r) => r.key === state.routes[state.index]?.key);

  // Where each tab sits inside the bar, measured once laid out.
  const boxes = useRef<Record<string, TabBox>>({});
  const [measured, setMeasured] = useState(false);
  const bubbleX = useSharedValue(0);
  const bubbleW = useSharedValue(0);
  const targetX = useSharedValue(0);
  const dragging = useSharedValue(0);
  const edges = useSharedValue<number[]>([]); // [x0, w0, x1, w1, …] for the tab routes, in order
  const [preview, setPreview] = useState<number | null>(null);

  const onTabLayout = useCallback(
    (key: string, x: number, w: number) => {
      boxes.current[key] = { x, w };
      if (tabRoutes.every((r) => boxes.current[r.key])) {
        edges.value = tabRoutes.flatMap((r) => [boxes.current[r.key].x, boxes.current[r.key].w]);
        setMeasured(true);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tabRoutes.length, edges],
  );

  // Slide to the newly selected tab (jump straight there the first time).
  const placed = useRef(false);
  useEffect(() => {
    if (!measured || activeTab < 0) return;
    const box = boxes.current[tabRoutes[activeTab].key];
    if (!box) return;
    targetX.value = box.x;
    if (!placed.current) {
      placed.current = true;
      bubbleX.value = box.x;
      bubbleW.value = box.w;
      return;
    }
    bubbleW.value = withSpring(box.w, BUBBLE_SPRING);
    bubbleX.value = withSpring(box.x, BUBBLE_SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measured, activeTab]);

  const goToTab = useCallback(
    (index: number) => {
      const route = tabRoutes[index];
      if (route && route.key !== state.routes[state.index]?.key) navigation.navigate(route.name, route.params);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.index, navigation, tabRoutes.length],
  );

  const preview_ = useCallback((index: number | null) => {
    setPreview(index);
    if (index !== null) void Haptics.selectionAsync().catch(() => undefined);
  }, []);

  // Press and drag along the bar: the bubble follows the finger and picks the tab it ends on.
  const nearest = (x: number, list: number[]): number => {
    "worklet";
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < list.length; i += 2) {
      const d = Math.abs(x - (list[i] + list[i + 1] / 2));
      if (d < bestDistance) {
        bestDistance = d;
        best = i / 2;
      }
    }
    return best;
  };

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-8, 8])
        .failOffsetY([-24, 24])
        .onStart(() => {
          // Only a real drag lifts the bubble, so plain taps stay a clean slide.
          dragging.value = withSpring(1, BUBBLE_SPRING);
        })
        .onUpdate((e) => {
          const list = edges.value;
          if (list.length === 0) return;
          const first = list[0];
          const lastIndex = list.length - 2;
          const lastEnd = list[lastIndex] + list[lastIndex + 1];
          // The bubble centre follows the finger, held inside the tab range.
          const centre = Math.min(Math.max(e.x, first + bubbleW.value / 2), lastEnd - bubbleW.value / 2);
          bubbleX.value = centre - bubbleW.value / 2;
          const i = nearest(e.x, list);
          runOnJS(preview_)(i);
        })
        .onEnd((e) => {
          const list = edges.value;
          if (list.length === 0) return;
          const i = nearest(e.x, list);
          const x = list[i * 2];
          targetX.value = x;
          bubbleW.value = withSpring(list[i * 2 + 1], BUBBLE_SPRING);
          bubbleX.value = withSpring(x, { ...BUBBLE_SPRING, velocity: e.velocityX });
          runOnJS(goToTab)(i);
        })
        .onFinalize(() => {
          dragging.value = withSpring(0, BUBBLE_SPRING);
          runOnJS(setPreview)(null);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [goToTab, preview_],
  );

  const bubbleStyle = useAnimatedStyle(() => {
    // While travelling the bubble stretches toward where it's going, then settles back.
    const gap = Math.abs(targetX.value - bubbleX.value);
    const stretch = 1 + Math.min(gap / Math.max(bubbleW.value, 1), 0.6) * 0.3;
    const lift = 1 + dragging.value * 0.1;
    return {
      width: bubbleW.value,
      opacity: bubbleW.value > 0 ? 1 : 0,
      transform: [{ translateX: bubbleX.value }, { scaleX: stretch * lift }, { scaleY: lift }],
    };
  });

  const shownTab = preview ?? activeTab;

  // The scan screen has its own controls; every hook above still runs so the order never changes.
  if (isScanFocused) {
    return null;
  }

  return (
    <View style={[styles.container, { bottom }]} pointerEvents="box-none">
      {trip ? <CartBar trip={trip} from={state.routes[state.index]?.name ?? "index"} /> : null}
      <BarShell>
        <GestureDetector gesture={pan}>
          <View style={styles.row} accessibilityRole="tablist">
            <Animated.View pointerEvents="none" style={[styles.bubble, bubbleStyle]} />
            {state.routes.map((route, index) => {
              const isScan = route.name === "scan";
              const icon = TAB_ICONS[route.name] ?? "home";
              const { options } = descriptors[route.key];
              const label = (options.tabBarLabel as string) ?? TAB_LABELS[route.name] ?? route.name;

              const params =
                route.name === "scan"
                  ? { ...route.params, previousTab: state.routes[state.index].name }
                  : route.params;

              if (isScan) {
                return (
                  <Pressable
                    key={route.key}
                    accessibilityRole="button"
                    accessibilityLabel="Scan a product"
                    onPress={() => navigation.navigate(route.name, params)}
                    style={({ pressed }) => [
                      styles.scanButton,
                      // During a trip the button wears the cart score's color.
                      trip && { borderWidth: rs(4), borderColor: scoreColorOnGreen(cartView(trip).score) },
                      pressed && styles.pressed,
                    ]}
                  >
                    <DesignIcon name={icon} color="#FFFFFF" size={rp(24)} strokeWidth={2.2} />
                  </Pressable>
                );
              }

              const isActive = state.routes[state.index]?.key === route.key;
              const isFocused = tabRoutes[shownTab]?.key === route.key;
              return (
                <TabButton
                  key={route.key}
                  icon={icon}
                  label={label}
                  routeKey={route.key}
                  isActive={isActive}
                  isFocused={isFocused}
                  onLayout={onTabLayout}
                  onPress={() => navigation.navigate(route.name, params)}
                />
              );
            })}
          </View>
        </GestureDetector>
      </BarShell>
    </View>
  );
}

/**
 * One piece of real iOS 26 Liquid Glass for the whole bar. Everything on it (the active tab,
 * the scan button) is a plain fill, never a second glass layer on top of the first.
 */
function BarShell({ children }: { children: React.ReactNode }) {
  if (HAS_GLASS) {
    return (
      <GlassContainer spacing={rs(12)}>
        <GlassView
          glassEffectStyle="regular"
          colorScheme="light"
          tintColor="rgba(255,255,255,0.72)"
          isInteractive
          style={styles.glassBar}
        >
          {children}
        </GlassView>
      </GlassContainer>
    );
  }
  return (
    <View style={styles.bar}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: rs(16),
    right: rs(16),
    zIndex: 100,
  },
  glassBar: {
    height: rs(BAR_HEIGHT),
    borderRadius: rs(BAR_HEIGHT / 2),
    paddingHorizontal: rs(8),
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: rs(2),
  },
  bubble: {
    position: "absolute",
    left: 0,
    top: (rs(BAR_HEIGHT) - rs(TAB_HEIGHT)) / 2,
    height: rs(TAB_HEIGHT),
    borderRadius: rs(TAB_HEIGHT / 2),
    backgroundColor: ACTIVE_BG,
  },
  // Frosted white pill for devices without Liquid Glass.
  bar: {
    height: rs(BAR_HEIGHT),
    borderRadius: rs(BAR_HEIGHT / 2),
    paddingHorizontal: rs(8),
    backgroundColor: "rgba(255,255,255,0.96)",
    borderWidth: 1,
    borderColor: "#E3E8E4",
    ...Platform.select({
      ios: {
        shadowColor: "#1E2D23",
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.16,
        shadowRadius: 16,
      },
      android: { elevation: 14 },
    }),
  },
  tab: {
    flex: 1,
    height: rs(TAB_HEIGHT),
    borderRadius: rs(TAB_HEIGHT / 2),
    alignItems: "center",
    justifyContent: "center",
    gap: rs(3),
  },
  label: { fontFamily: Fonts.tabBarLabel, fontSize: rf(11) },
  labelActive: { fontFamily: Fonts.pageTitle },
  scanButton: {
    width: rs(SCAN_SIZE),
    height: rs(SCAN_SIZE),
    borderRadius: rs(SCAN_SIZE / 2),
    marginHorizontal: rs(6),
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    // No drop shadow on glass: the system lights the glass itself.
    ...(HAS_GLASS
      ? {}
      : Platform.select({
          ios: { shadowColor: Colors.primary, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 7 },
          android: { elevation: 6 },
        })),
  },
  pressed: { opacity: 0.75 },
});
