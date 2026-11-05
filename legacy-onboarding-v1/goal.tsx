import OnboardingOptionCard from "@/components/onboarding/OnboardingOptionCard";
import OnboardingScreenLayout from "@/components/onboarding/OnboardingScreenLayout";
import { ONBOARDING_TOTAL_STEPS, Spacing } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import { saveOnboardingGoal } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const GOALS = [
  { id: "bloat", emoji: "🎈", label: "Reduce bloating", subLabel: "Most common — seed oils and emulsifiers are often the culprit." },
  { id: "skin", emoji: "✨", label: "Clear skin", subLabel: "Inflammatory additives affect 1 in 3 people's complexion." },
  { id: "energy", emoji: "⚡", label: "More energy", subLabel: "Hidden sugars and refined carbs are the #1 energy crasher." },
  { id: "digestion", emoji: "🥗", label: "Better digestion", subLabel: "Gums, thickeners, and preservatives are common offenders." },
  { id: "cleaner", emoji: "🧴", label: "Eat cleaner / fewer additives", subLabel: "The average product has 8–12 additives. We name them all." },
];

const CURRENT_STEP = 1;

export default function GoalScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleSelectGoal = (id: string, label: string) => {
    setSelectedId(id);
    saveOnboardingGoal(label)
      .catch((err) => console.warn("[onboarding] Failed to save goal:", err))
      .finally(() => router.push("/onboarding/triggers" as Href));
  };

  return (
    <OnboardingScreenLayout
      step={CURRENT_STEP}
      totalSteps={ONBOARDING_TOTAL_STEPS}
      eyebrow="Personalize"
      title="What matters most to you?"
      subtitle="We'll tune every scan around your top goal."
      onBack={handleBack}
    >
      <View style={styles.cards}>
        {GOALS.map((goal) => (
          <OnboardingOptionCard
            key={goal.id}
            emoji={goal.emoji}
            label={goal.label}
            subLabel={goal.subLabel}
            selected={selectedId === goal.id}
            onPress={() => handleSelectGoal(goal.id, goal.label)}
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
