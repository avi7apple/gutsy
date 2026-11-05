import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { track } from "@/lib/analytics";
import { asksBloating, BLOATING_NOT_ASKED } from "@/lib/onboarding-quiz";
import { saveOnboardingBloating, saveOnboardingGoal } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";

const GOALS: OnboardingRowOption[] = [
  {
    id: "bloat",
    label: "Less bloating",
    sublabel: "Gums, sweeteners and other common culprits",
    icon: "water-outline",
  },
  {
    id: "digestion",
    label: "Better digestion",
    sublabel: "Fiber and how processed your food is",
    icon: "leaf-outline",
  },
  {
    id: "energy",
    label: "Steadier energy",
    sublabel: "Added sugar and refined carbs",
    icon: "flash-outline",
  },
  {
    id: "skin",
    label: "Clearer skin",
    sublabel: "Dairy, sugar and seed oils",
    icon: "sparkles-outline",
  },
  {
    id: "clean",
    label: "Fewer additives",
    sublabel: "Dyes, preservatives and emulsifiers",
    icon: "flask-outline",
  },
];

export default function GoalScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);


  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (!selectedId) return;
    const label = GOALS.find((g) => g.id === selectedId)?.label ?? selectedId;
    track("onboarding_question_answered", { question: "goal", answer: label });
    void (async () => {
      try {
        await saveOnboardingGoal(label);
        if (!asksBloating(label)) {
          await saveOnboardingBloating(BLOATING_NOT_ASKED);
          track("onboarding_question_skipped", { question: "bloating", goal: label });
        }
      } catch (err) {
        console.warn("[onboarding] Failed to save goal:", err);
      }
      router.push((asksBloating(label) ? "/onboarding/bloating" : "/onboarding/allergies") as Href);
    })();
  };

  return (
    <OnboardingQuestionLayout
      question="goal"
      title="What should Gutsy watch for most?"
      subtitle="We'll explain your scans with this in mind."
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
