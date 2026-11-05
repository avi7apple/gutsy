import OnboardingOptionCard from "@/components/onboarding/OnboardingOptionCard";
import OnboardingScreenLayout from "@/components/onboarding/OnboardingScreenLayout";
import { ONBOARDING_TOTAL_STEPS, Spacing } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import { saveOnboardingDigestion } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const DIGESTION_OPTIONS = [
  { id: "good", label: "🙂 Generally good" },
  { id: "occasional", label: "🙁 Occasional issues (1–2x/week)" },
  { id: "frequent", label: "😟 Frequent issues (several times/week)" },
  { id: "daily", label: "🤢 Daily discomfort" },
] as const;

const CURRENT_STEP = 5;

export default function DigestionScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleSelect = (id: string, label: string) => {
    setSelectedId(id);
    saveOnboardingDigestion(label)
      .catch((err) => console.warn("[onboarding] Failed to save digestion answer:", err))
      .finally(() => router.push("/onboarding/processed-food" as Href));
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  return (
    <OnboardingScreenLayout
      step={CURRENT_STEP}
      totalSteps={ONBOARDING_TOTAL_STEPS}
      eyebrow="Personalize"
      title="How would you describe your overall digestion?"
      subtitle="This helps us identify which ingredient categories are most likely affecting you."
      onBack={handleBack}
    >
      <View style={styles.cards}>
        {DIGESTION_OPTIONS.map((option) => (
          <OnboardingOptionCard
            key={option.id}
            label={option.label}
            selected={selectedId === option.id}
            onPress={() => handleSelect(option.id, option.label)}
          />
        ))}
      </View>
    </OnboardingScreenLayout>
  );
}

const styles = StyleSheet.create({
  cards: {
    gap: rs(Spacing.lg),
  },
});
