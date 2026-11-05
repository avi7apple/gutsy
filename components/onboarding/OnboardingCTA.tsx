import * as Haptics from "expo-haptics";
import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { onboardingCtaStyles as styles } from "./OnboardingQuestionLayout";

interface OnboardingCTAProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  caption?: string;
}

/** The sticky green pill CTA used on every onboarding screen — matches the real scan-result CTA. */
export default function OnboardingCTA({ title, onPress, disabled, caption }: OnboardingCTAProps) {
  const handlePress = () => {
    if (disabled) return;
    if (process.env.EXPO_OS === "ios") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <View>
      <TouchableOpacity
        onPress={handlePress}
        disabled={disabled}
        activeOpacity={0.85}
        style={[styles.cta, disabled && styles.ctaDisabled]}
      >
        <Text style={styles.ctaText}>{title}</Text>
      </TouchableOpacity>
      {caption ? <Text style={styles.ctaCaption}>{caption}</Text> : null}
    </View>
  );
}
