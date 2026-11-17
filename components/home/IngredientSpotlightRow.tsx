import { HomeSectionLabel } from "@/components/home/HomeSectionLabel";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { HomeIngredientSpotlight } from "@/lib/home-ingredient-spotlights";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import * as Haptics from "expo-haptics";
import React, { useEffect } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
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

function SpotlightCard({
  item,
  index,
  onPress,
}: {
  item: HomeIngredientSpotlight;
  index: number;
  onPress: (name: string) => void;
}) {
  const opacity = useSharedValue(0);
  const translateX = useSharedValue(16);

  useEffect(() => {
    opacity.value = withDelay(
      index * 80,
      withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }),
    );
    translateX.value = withDelay(
      index * 80,
      withTiming(0, { duration: 450, easing: Easing.out(Easing.cubic) }),
    );
  }, [index, opacity, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));

  const pill = riskPillStyles(item.riskLevel);

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress(item.name);
  };

  return (
    <Animated.View style={animatedStyle}>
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

interface IngredientSpotlightRowProps {
  spotlights: HomeIngredientSpotlight[];
  onPress: (name: string) => void;
}

export function IngredientSpotlightRow({ spotlights, onPress }: IngredientSpotlightRowProps) {
  if (spotlights.length === 0) return null;

  return (
    <View style={styles.section}>
      <HomeSectionLabel title="Ingredients to know" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {spotlights.map((item, index) => (
          <SpotlightCard key={item.name} item={item} index={index} onPress={onPress} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: rs(28),
  },
  scrollContent: {
    gap: rs(12),
    paddingRight: rs(4),
  },
  card: {
    width: rs(140),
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
