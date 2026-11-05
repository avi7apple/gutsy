import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { track } from "@/lib/analytics";
import { markOnboardingQuestionnaireComplete } from "@/lib/onboarding-progress";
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


  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    const label = DIETS.find((d) => d.id === selectedId)?.label ?? selectedId;
    track("onboarding_question_answered", { question: "diet", answer: label });
    saveOnboardingDiet(label)
      .then(() => markOnboardingQuestionnaireComplete())
      .catch((err) => console.warn("[onboarding] Failed to save diet:", err))
      .finally(() => router.push("/onboarding/building-profile" as Href));
  };

  return (
    <OnboardingQuestionLayout
      question="diet"
      title="Do you follow a diet?"
      subtitle="Last one. It shapes the swaps we suggest."
      contextPill={goalPill ?? undefined}
      onBack={handleBack}
      footer={<OnboardingCTA title="Build my profile" onPress={handleContinue} />}
    >
      <OnboardingRowList
        options={DIETS}
        selectedIds={[selectedId]}
        onToggle={(id) => setSelectedId(id)}
      />
    </OnboardingQuestionLayout>
  );
}
