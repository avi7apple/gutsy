import { Colors } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

type WelcomePaginationDotsProps = {
  count: number;
  activeIndex: number;
};

const DOT_SIZE = rs(8);
const ACTIVE_WIDTH = rs(24);

function PaginationDot({ active }: { active: boolean }) {
  const width = useSharedValue(active ? ACTIVE_WIDTH : DOT_SIZE);

  useEffect(() => {
    width.value = withSpring(active ? ACTIVE_WIDTH : DOT_SIZE, {
      damping: 18,
      stiffness: 220,
    });
  }, [active, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: width.value,
  }));

  return (
    <Animated.View
      style={[styles.dot, active ? styles.dotActive : styles.dotInactive, animatedStyle]}
      accessibilityState={{ selected: active }}
    />
  );
}

export function WelcomePaginationDots({ count, activeIndex }: WelcomePaginationDotsProps) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {Array.from({ length: count }, (_, index) => (
        <PaginationDot key={index} active={index === activeIndex} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    paddingTop: rs(4),
    paddingBottom: rs(8),
  },
  dot: {
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
  dotActive: {
    backgroundColor: Colors.primary,
  },
  dotInactive: {
    backgroundColor: "#D1D5DB",
  },
});
