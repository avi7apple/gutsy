import { Colors } from "@/constants/theme";
import { rp, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

interface CaptureButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export function CaptureButton({ onPress, disabled }: CaptureButtonProps) {
  const scale = useSharedValue(1);
  const ringScale = useSharedValue(1);
  const ringOpacity = useSharedValue(0.55);
  const innerGlow = useSharedValue(0);

  useEffect(() => {
    ringScale.value = withRepeat(
      withSequence(
        withTiming(1.38, { duration: 1100, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 800, easing: Easing.in(Easing.ease) }),
        withTiming(1, { duration: 600 }),
      ),
      -1,
      false,
    );
    ringOpacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 1100, easing: Easing.out(Easing.ease) }),
        withTiming(0, { duration: 800 }),
        withTiming(0.55, { duration: 0 }),
        withTiming(0.55, { duration: 600 }),
      ),
      -1,
      false,
    );
  }, []);

  const handlePressIn = () => {
    scale.value = withSpring(0.88, { damping: 14, stiffness: 280 });
    innerGlow.value = withTiming(1, { duration: 120 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 10, stiffness: 220 });
    innerGlow.value = withTiming(0, { duration: 200 });
  };

  const buttonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const ringAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  const glowAnimStyle = useAnimatedStyle(() => ({
    opacity: innerGlow.value * 0.3,
  }));

  return (
    <View style={styles.wrapper}>
      {/* Pulsing outer ring */}
      <Animated.View style={[styles.ring, ringAnimStyle]} pointerEvents="none" />

      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        disabled={disabled}
        style={styles.pressArea}
      >
        <Animated.View style={[styles.button, disabled && styles.buttonDisabled, buttonAnimStyle]}>
          {/* Inner highlight flash on press */}
          <Animated.View style={[StyleSheet.absoluteFill, styles.pressFlash, glowAnimStyle]} />
          <Ionicons
            name={disabled ? "time-outline" : "camera"}
            size={rs(28)}
            color={disabled ? "rgba(30,30,30,0.45)" : Colors.text}
          />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const BUTTON_SIZE = rs(72);
const RING_SIZE = rs(92);

const styles = StyleSheet.create({
  wrapper: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.75)",
  },
  pressArea: {
    borderRadius: BUTTON_SIZE / 2,
  },
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: "#FFFFFF",
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: rp(4) },
    shadowOpacity: 0.25,
    shadowRadius: rp(8),
    elevation: 8,
  },
  buttonDisabled: {
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  pressFlash: {
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: "#FFFFFF",
  },
});
