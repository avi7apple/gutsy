import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { track, useTrackScreen } from "@/lib/analytics";
import { markOnboardingQuestionnaireComplete } from "@/lib/onboarding-progress";
import {
  getOnboardingProfile,
  saveOnboardingHousehold,
} from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useState } from "react";

const HOUSEHOLDS: OnboardingRowOption[] = [
  {
    id: "me",
    label: "Just me",
    sublabel: "Scores built around you",
    icon: "person-outline",
  },
  {
    id: "partner",
    label: "Me and a partner",
    sublabel: "Add their allergies later in Profile",
    icon: "people-outline",
  },
  {
    id: "family",
    label: "A family with kids",
    sublabel: "Also flags dyes and caffeine for kids",
    icon: "home-outline",
  },
];

export default function HouseholdScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [goalPill, setGoalPill] = useState<string | null>(null);

  useTrackScreen("onboarding_household");

  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (!selectedId) return;
    const label =
      HOUSEHOLDS.find((h) => h.id === selectedId)?.label ?? selectedId;
    track("onboarding_household_selected", { household: label });
    saveOnboardingHousehold(label)
      .then(() => {
        // Last of the 6 questions — the funnel milestone every later paywall
        // step can be measured as a conversion rate against.
        track("onboarding_questionnaire_completed");
        return markOnboardingQuestionnaireComplete();
      })
      .catch((err) =>
        console.warn("[onboarding] Failed to save household:", err),
      )
      .finally(() => router.push("/onboarding/building-profile" as Href));
  };

  return (
    <OnboardingQuestionLayout
      step={6}
      title="Who do you shop for?"
      subtitle="Last one. This decides which extra flags and recalls you see."
      contextPill={goalPill ?? undefined}
      onBack={handleBack}
      footer={
        <OnboardingCTA
          title="Build my profile"
          onPress={handleContinue}
          disabled={!selectedId}
        />
      }
    >
      <OnboardingRowList
        options={HOUSEHOLDS}
        selectedIds={selectedId ? [selectedId] : []}
        onToggle={(id) => setSelectedId(id)}
      />
    </OnboardingQuestionLayout>
  );
}
