import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { track, useTrackScreen } from "@/lib/analytics";
import { saveOnboardingGoal } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";

const GOALS: OnboardingRowOption[] = [
  {
    id: "bloat",
    label: "Less bloating",
    sublabel: "Flag gums, sweeteners and other common culprits",
    icon: "water-outline",
  },
  {
    id: "digestion",
    label: "Better digestion",
    sublabel: "Favor fiber and gut-friendly foods",
    icon: "leaf-outline",
  },
  {
    id: "energy",
    label: "Steadier energy",
    sublabel: "Watch added sugar and refined carbs",
    icon: "flash-outline",
  },
  {
    id: "skin",
    label: "Clearer skin",
    sublabel: "Watch dairy, sugar and inflammatory oils",
    icon: "sparkles-outline",
  },
  {
    id: "clean",
    label: "Fewer additives",
    sublabel: "Name every dye, preservative and emulsifier",
    icon: "flask-outline",
  },
];

export default function GoalScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useTrackScreen("onboarding_goal");

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (!selectedId) return;
    const label = GOALS.find((g) => g.id === selectedId)?.label ?? selectedId;
    track("onboarding_goal_selected", { goal: label });
    saveOnboardingGoal(label)
      .catch((err) => console.warn("[onboarding] Failed to save goal:", err))
      .finally(() => router.push("/onboarding/bloating" as Href));
  };

  return (
    <OnboardingQuestionLayout
      step={1}
      title="What do you want Gutsy to help with most?"
      subtitle="We'll build your plan around it."
      onBack={handleBack}
      footer={
        <OnboardingCTA
          title="Continue"
          onPress={handleContinue}
          disabled={!selectedId}
        />
      }
    >
      <OnboardingRowList
        options={GOALS}
        selectedIds={selectedId ? [selectedId] : []}
        onToggle={(id) => setSelectedId(id)}
      />
    </OnboardingQuestionLayout>
  );
}
