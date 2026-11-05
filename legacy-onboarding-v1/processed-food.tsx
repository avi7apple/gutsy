import OnboardingOptionCard from "@/components/onboarding/OnboardingOptionCard";
import OnboardingScreenLayout from "@/components/onboarding/OnboardingScreenLayout";
import { ONBOARDING_TOTAL_STEPS, Spacing } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import { saveOnboardingProcessedFood } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const PROCESSED_FOOD_OPTIONS = [
  { id: "multiple", label: "Multiple times a day" },
  { id: "once_twice", label: "Once or twice a day" },
  { id: "few_week", label: "A few times a week" },
  { id: "rarely", label: "Rarely" },
] as const;

const CURRENT_STEP = 6;

export default function ProcessedFoodScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleSelect = (id: string, label: string) => {
    setSelectedId(id);
    saveOnboardingProcessedFood(label)
      .catch((err) => console.warn("[onboarding] Failed to save processed-food answer:", err))
      .finally(() => router.push("/onboarding/building-profile" as Href));
  };

  return (
    <OnboardingScreenLayout
      step={CURRENT_STEP}
      totalSteps={ONBOARDING_TOTAL_STEPS}
      eyebrow="Personalize"
      title="How often do you eat packaged or processed food?"
      subtitle="Most processed foods hide 8–12 additives under unfamiliar names. We translate all of them."
      onBack={handleBack}
    >
      <View style={styles.cards}>
        {PROCESSED_FOOD_OPTIONS.map((option) => (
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
