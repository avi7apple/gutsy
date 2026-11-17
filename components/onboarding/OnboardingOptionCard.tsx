import { Fonts, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const PRIMARY = "#325C3A";

interface OnboardingOptionCardProps {
  label: string;
  subLabel?: string;
  emoji?: string;
  selected: boolean;
  onPress: () => void;
  /** Renders a check affordance on the right when selected (multi-select lists). */
  multiSelect?: boolean;
}

/**
 * Unified selectable option card for onboarding questions. White surface,
 * subtle shadow, primary-green selected state, and a light haptic on tap.
 */
export default function OnboardingOptionCard({
  label,
  subLabel,
  emoji,
  selected,
  onPress,
  multiSelect = false,
}: OnboardingOptionCardProps) {
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handlePress}
      style={[
        styles.card,
        isSmallScreen ? styles.cardTight : undefined,
        selected && styles.cardSelected,
      ]}
    >
      {emoji ? (
        <Text style={[styles.emoji, isSmallScreen ? styles.emojiTight : undefined]}>{emoji}</Text>
      ) : null}
      <View style={styles.labelBlock}>
        <Text style={[styles.label, isSmallScreen ? styles.labelTight : undefined]}>{label}</Text>
        {subLabel ? (
          <Text style={[styles.subLabel, isSmallScreen ? styles.subLabelTight : undefined]}>{subLabel}</Text>
        ) : null}
      </View>
      {multiSelect ? (
        <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
          {selected ? <Ionicons name="checkmark" size={rp(14)} color="#FFFFFF" /> : null}
        </View>
      ) : selected ? (
        <Ionicons name="checkmark-circle" size={rp(22)} color={PRIMARY} style={styles.trailingCheck} />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    minHeight: rs(72),
    paddingVertical: rs(Spacing.xl),
    paddingHorizontal: rs(Spacing.xxl),
    borderRadius: rs(16),
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    ...Shadows.sm,
  },
  cardTight: {
    minHeight: rs(64),
    paddingVertical: rs(Spacing.lg + 2),
    paddingHorizontal: rs(Spacing.xl),
  },
  cardSelected: {
    borderColor: PRIMARY,
    backgroundColor: "rgba(50, 92, 58, 0.06)",
  },
  emoji: {
    fontSize: rf(26),
    marginRight: rs(Spacing.lg),
  },
  emojiTight: {
    fontSize: rf(22),
    marginRight: rs(Spacing.md),
  },
  labelBlock: {
    flex: 1,
  },
  label: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#2E2E2E",
  },
  labelTight: {
    fontSize: rf(13),
  },
  subLabel: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: "#9CA3AF",
    marginTop: rs(2),
    lineHeight: rf(16),
  },
  subLabelTight: {
    fontSize: rf(11),
    lineHeight: rf(15),
  },
  trailingCheck: {
    marginLeft: rs(Spacing.md),
  },
  checkbox: {
    width: rs(22),
    height: rs(22),
    borderRadius: rs(6),
    borderWidth: 1.5,
    borderColor: "#C7CDC9",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: rs(Spacing.md),
  },
  checkboxSelected: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
});
