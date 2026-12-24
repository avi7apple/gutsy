import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList from "@/components/onboarding/OnboardingRowList";
import { SENSITIVITIES, toggleAnswer } from "@/components/onboarding/question-options";
import { track } from "@/lib/analytics";
import {
  getOnboardingProfile,
  saveOnboardingSensitivities,
} from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";

export default function SensitivitiesScreen() {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [goalPill, setGoalPill] = useState<string | null>(null);


  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const toggle = (id: string) => setPicked((prev) => toggleAnswer(prev, id, "unsure"));

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (picked.length === 0) return;
    track("onboarding_question_answered", {
      question: "sensitivities",
      answer_count: answeredCount,
    });
    // Save every selected sensitivity — fixes the earlier bug where only the
    // first tap was persisted even though this screen is multi-select.
    saveOnboardingSensitivities(picked)
      .catch((err) =>
        console.warn("[onboarding] Failed to save sensitivities:", err),
      )
      .finally(() => router.push("/onboarding/country" as Href));
  };

  const liveDraft = useMemo(() => ({ sensitivities: picked }), [picked]);
  const answeredCount = picked.filter((p) => p !== "unsure").length;

  return (
    <OnboardingQuestionLayout
      question="triggers"
      title="What doesn't sit right?"
      subtitle="Not allergies, just foods that bother you."
      contextPill={goalPill ?? undefined}
      onBack={handleBack}
      liveDraft={liveDraft}
      footer={
        <OnboardingCTA
          title={
            answeredCount > 0
              ? `Continue · ${answeredCount} selected`
              : "Continue"
          }
          onPress={handleContinue}
          disabled={picked.length === 0}
        />
      }
    >
      <OnboardingRowList
        options={SENSITIVITIES}
        selectedIds={picked}
        onToggle={toggle}
        multiSelect
      />
    </OnboardingQuestionLayout>
  );
}
