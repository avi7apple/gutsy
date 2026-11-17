import { BorderRadius, Colors, Fonts, Spacing } from "@/constants/theme";
import { rp, rf } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useRef } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

const ACTION_WIDTH = rp(92);
const SLIDE_MS = 180;
const COLLAPSE_MS = 220;

function DeleteAction({ progress, onPress }: { progress: SharedValue<number>; onPress: () => void }) {
  const blockStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.35, 1], [0, 0.85, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.9, 1], Extrapolation.CLAMP) }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.value, [0.2, 0.8, 1], [0.6, 1, 1.08], Extrapolation.CLAMP) }],
  }));
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Delete scan" style={styles.actionHit}>
      <Animated.View style={[styles.action, blockStyle]}>
        <Animated.View style={iconStyle}>
          <Ionicons name="trash-outline" size={rp(22)} color="#FFFFFF" />
        </Animated.View>
        <Text style={styles.actionText}>Delete</Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * A list row you swipe left to delete. Opening the action gives a light haptic;
 * tapping it slides the row away, closes the gap, and only then calls
 * `onDeleted` — the parent decides when the delete is really committed (undo).
 */
export function SwipeToDeleteRow({ children, onDeleted }: { children: React.ReactNode; onDeleted: () => void }) {
  const swipeable = useRef<SwipeableMethods>(null);
  const measured = useSharedValue(0);
  const slide = useSharedValue(0);
  const collapse = useSharedValue(0);
  const removing = useRef(false);

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -slide.value * 420 }],
    opacity: 1 - slide.value,
  }));
  const frameStyle = useAnimatedStyle(() =>
    measured.value > 0 && collapse.value > 0
      ? { height: measured.value * (1 - collapse.value), overflow: "hidden" as const }
      : {},
  );

  const remove = useCallback(() => {
    if (removing.current) return;
    removing.current = true;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    slide.value = withTiming(1, { duration: SLIDE_MS, easing: Easing.in(Easing.cubic) });
    collapse.value = withTiming(1, { duration: COLLAPSE_MS, easing: Easing.inOut(Easing.cubic) });
    // Hand over once the gap has closed. (Timer, not an animation callback: keeps this on the JS side.)
    setTimeout(onDeleted, SLIDE_MS + COLLAPSE_MS - 40);
  }, [collapse, onDeleted, slide]);

  return (
    <Animated.View
      style={frameStyle}
      onLayout={(e) => {
        if (collapse.value === 0) measured.value = e.nativeEvent.layout.height;
      }}
    >
      <Animated.View style={rowStyle}>
        <ReanimatedSwipeable
          ref={swipeable}
          friction={1.4}
          overshootRight={false}
          rightThreshold={ACTION_WIDTH * 0.4}
          onSwipeableWillOpen={() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)}
          renderRightActions={(progress) => <DeleteAction progress={progress} onPress={remove} />}
        >
          {children}
        </ReanimatedSwipeable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  actionHit: { width: ACTION_WIDTH, paddingLeft: Spacing.sm, marginBottom: Spacing.md },
  action: {
    flex: 1,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.error,
    alignItems: "center",
    justifyContent: "center",
    gap: rp(4),
  },
  actionText: { fontFamily: Fonts.button, fontSize: rf(12), color: "#FFFFFF" },
});
