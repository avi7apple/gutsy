import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { track, useTrackScreen } from "@/lib/analytics";
import {
  getOnboardingProfile,
  saveOnboardingDiet,
} from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useState } from "react";

const DIETS: OnboardingRowOption[] = [
  { id: "none", label: "No preference", icon: "restaurant-outline" },
  { id: "vegetarian", label: "Vegetarian", icon: "leaf-outline" },
  { id: "vegan", label: "Vegan", icon: "flower-outline" },
  { id: "gluten_free", label: "Gluten-free", icon: "ban-outline" },
  { id: "dairy_free", label: "Dairy-free", icon: "water-outline" },
  { id: "keto", label: "Keto / low-carb", icon: "flash-outline" },
];

export default function DietScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>("none");
  const [goalPill, setGoalPill] = useState<string | null>(null);

  useTrackScreen("onboarding_diet");

  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    const label = DIETS.find((d) => d.id === selectedId)?.label ?? selectedId;
    track("onboarding_diet_selected", { diet: label });
    saveOnboardingDiet(label)
      .catch((err) => console.warn("[onboarding] Failed to save diet:", err))
      .finally(() => router.push("/onboarding/household" as Href));
  };

  return (
    <OnboardingQuestionLayout
      step={5}
      title="Do you follow a diet?"
      subtitle="Swaps and Discover will only suggest foods that fit."
      contextPill={goalPill ?? undefined}
      onBack={handleBack}
      footer={<OnboardingCTA title="Continue" onPress={handleContinue} />}
    >
      <OnboardingRowList
        options={DIETS}
        selectedIds={[selectedId]}
        onToggle={(id) => setSelectedId(id)}
      />
    </OnboardingQuestionLayout>
  );
}
