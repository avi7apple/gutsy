import OnboardingOptionCard from "@/components/onboarding/OnboardingOptionCard";
import OnboardingScreenLayout from "@/components/onboarding/OnboardingScreenLayout";
import { ONBOARDING_TOTAL_STEPS, Spacing } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import { saveOnboardingEnergyMood } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const ENERGY_MOOD_OPTIONS = [
  { id: "energized", label: "⚡ Energized and focused" },
  { id: "tired", label: "😴 Tired or sluggish" },
  { id: "bloated", label: "😣 Bloated or uncomfortable" },
  { id: "varies", label: "🌀 It varies a lot" },
] as const;

const CURRENT_STEP = 3;

export default function EnergyMoodScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleSelect = (id: string, label: string) => {
    setSelectedId(id);
    saveOnboardingEnergyMood(label)
      .catch((err) => console.warn("[onboarding] Failed to save energy/mood:", err))
      .finally(() => router.push("/onboarding/bloating" as Href));
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  return (
    <OnboardingScreenLayout
      step={CURRENT_STEP}
      totalSteps={ONBOARDING_TOTAL_STEPS}
      eyebrow="Personalize"
      title="How do you usually feel 30–60 min after eating?"
      subtitle="Energy crashes after meals are often caused by specific food compounds."
      onBack={handleBack}
    >
      <View style={styles.cards}>
        {ENERGY_MOOD_OPTIONS.map((option) => (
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
