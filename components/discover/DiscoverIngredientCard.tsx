import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverIngredient } from "@/lib/discover-ingredients";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import * as Haptics from "expo-haptics";
import React, { useEffect } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import type { AdditiveRiskLevel } from "@/lib/additive-profiles";

function riskPillStyles(level: AdditiveRiskLevel) {
  switch (level) {
    case "high":
      return {
        bg: ScanResultColors.riskRedBg,
        text: ScanResultColors.riskRedText,
        border: ScanResultColors.riskRedText,
      };
    case "moderate":
      return {
        bg: ScanResultColors.riskAmberBg,
        text: ScanResultColors.riskAmberText,
        border: ScanResultColors.riskAmberText,
      };
    default:
      return {
        bg: ScanResultColors.riskGreenBg,
        text: ScanResultColors.riskGreenText,
        border: ScanResultColors.riskGreenText,
      };
  }
}

interface DiscoverIngredientCardProps {
  item: DiscoverIngredient;
  index?: number;
  onPress: (name: string) => void;
  animate?: boolean;
  style?: object;
}

export function DiscoverIngredientCard({
  item,
  index = 0,
  onPress,
  animate = true,
  style,
}: DiscoverIngredientCardProps) {
  const opacity = useSharedValue(animate ? 0 : 1);
  const translateY = useSharedValue(animate ? 12 : 0);
  const staggerMs = index * 80;

  useEffect(() => {
    if (!animate) return;
    opacity.value = withDelay(
      staggerMs,
      withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      staggerMs,
      withTiming(0, { duration: 450, easing: Easing.out(Easing.cubic) }),
    );
  }, [animate, index, opacity, staggerMs, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const pill = riskPillStyles(item.riskLevel);

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress(item.name);
  };

  return (
    <Animated.View style={[styles.wrap, animatedStyle, style]}>
      <TouchableOpacity
        style={styles.card}
        onPress={handlePress}
        activeOpacity={0.85}
      >
        <View style={[styles.pill, { backgroundColor: pill.bg, borderColor: `${pill.border}33` }]}>
          <Text style={[styles.pillText, { color: pill.text }]}>{item.riskLabel}</Text>
        </View>
        <Text style={styles.name} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={styles.teaser} numberOfLines={3}>
          {item.teaser}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
  },
  card: {
    minHeight: rs(132),
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(14),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: rp(1) },
    shadowOpacity: 0.05,
    shadowRadius: rp(3),
    elevation: 1,
  },
  pill: {
    alignSelf: "flex-start",
    paddingHorizontal: rs(8),
    paddingVertical: rs(3),
    borderRadius: rs(8),
    borderWidth: 1,
    marginBottom: rs(8),
  },
  pillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    letterSpacing: rp(0.3),
  },
  name: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#1A1A1A",
    lineHeight: rf(18),
    marginBottom: rs(6),
  },
  teaser: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(15),
  },
});
