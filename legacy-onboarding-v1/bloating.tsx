import OnboardingOptionCard from "@/components/onboarding/OnboardingOptionCard";
import OnboardingScreenLayout from "@/components/onboarding/OnboardingScreenLayout";
import { ONBOARDING_TOTAL_STEPS, Spacing } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import { saveOnboardingBloating } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const BLOATING_OPTIONS = [
  { id: "every_meal", label: "Almost every meal" },
  { id: "several_week", label: "Several times a week" },
  { id: "few_month", label: "A few times a month" },
  { id: "rarely", label: "Rarely or never" },
] as const;

const CURRENT_STEP = 4;

export default function BloatingScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleSelect = (id: string, label: string) => {
    setSelectedId(id);
    saveOnboardingBloating(label)
      .catch((err) => console.warn("[onboarding] Failed to save bloating answer:", err))
      .finally(() => router.push("/onboarding/digestion" as Href));
  };

  return (
    <OnboardingScreenLayout
      step={CURRENT_STEP}
      totalSteps={ONBOARDING_TOTAL_STEPS}
      eyebrow="Personalize"
      title="How often do you feel bloated after eating?"
      subtitle="You're not alone — over 70% of our users feel the same. We'll show you exactly which ingredients are causing it."
      onBack={handleBack}
    >
      <View style={styles.cards}>
        {BLOATING_OPTIONS.map((option) => (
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
