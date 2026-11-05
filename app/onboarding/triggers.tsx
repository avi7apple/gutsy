import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { track, useTrackScreen } from "@/lib/analytics";
import {
  getOnboardingProfile,
  saveOnboardingSensitivities,
} from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";

const SENSITIVITIES: OnboardingRowOption[] = [
  {
    id: "lactose",
    label: "Lactose",
    sublabel: "Milk, cream, soft cheese",
    icon: "ice-cream-outline",
  },
  {
    id: "gluten",
    label: "Gluten",
    sublabel: "Celiac or sensitive",
    icon: "pizza-outline",
  },
  {
    id: "fodmap",
    label: "High-FODMAP foods",
    sublabel: "Onion, garlic, beans · common with IBS",
    icon: "nutrition-outline",
  },
  {
    id: "sweeteners",
    label: "Sweeteners",
    sublabel: "Sucralose, sorbitol, erythritol",
    icon: "cube-outline",
  },
  {
    id: "gums",
    label: "Gums and emulsifiers",
    sublabel: "Carrageenan, guar gum, polysorbate 80",
    icon: "flask-outline",
  },
  {
    id: "caffeine",
    label: "Caffeine",
    sublabel: "Coffee, energy drinks, some sodas",
    icon: "cafe-outline",
  },
  {
    id: "unsure",
    label: "Not sure yet",
    sublabel: "Gutsy will help you spot patterns",
    icon: "help-circle-outline",
  },
];

export default function SensitivitiesScreen() {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [goalPill, setGoalPill] = useState<string | null>(null);

  useTrackScreen("onboarding_sensitivities");

  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const toggle = (id: string) => {
    setPicked((prev) => {
      if (id === "unsure") return prev.includes("unsure") ? [] : ["unsure"];
      const withoutUnsure = prev.filter((p) => p !== "unsure");
      return withoutUnsure.includes(id)
        ? withoutUnsure.filter((p) => p !== id)
        : [...withoutUnsure, id];
    });
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (picked.length === 0) return;
    track("onboarding_sensitivities_selected", { sensitivities: picked });
    // Save every selected sensitivity — fixes the earlier bug where only the
    // first tap was persisted even though this screen is multi-select.
    saveOnboardingSensitivities(picked)
      .catch((err) =>
        console.warn("[onboarding] Failed to save sensitivities:", err),
      )
      .finally(() => router.push("/onboarding/diet" as Href));
  };

  const liveDraft = useMemo(() => ({ sensitivities: picked }), [picked]);
  const answeredCount = picked.filter((p) => p !== "unsure").length;

  return (
    <OnboardingQuestionLayout
      step={4}
      title="Anything that doesn't sit right?"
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
