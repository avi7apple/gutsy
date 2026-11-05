import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingChipGrid, {
  type OnboardingChipOption,
} from "@/components/onboarding/OnboardingChipGrid";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { rf } from "@/lib/hooks/use-responsive";
import {
  getOnboardingProfile,
  saveOnboardingAllergies,
} from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text } from "react-native";

const ALLERGIES: OnboardingChipOption[] = [
  { id: "milk", label: "Milk" },
  { id: "eggs", label: "Eggs" },
  { id: "peanuts", label: "Peanuts" },
  { id: "treenuts", label: "Tree nuts" },
  { id: "wheat", label: "Wheat" },
  { id: "soy", label: "Soy" },
  { id: "fish", label: "Fish" },
  { id: "shellfish", label: "Shellfish" },
  { id: "sesame", label: "Sesame" },
  { id: "none", label: "None" },
];

export default function AllergiesScreen() {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [goalPill, setGoalPill] = useState<string | null>(null);


  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const toggle = (id: string) => {
    setPicked((prev) => {
      if (id === "none") return prev.includes("none") ? [] : ["none"];
      const withoutNone = prev.filter((p) => p !== "none");
      return withoutNone.includes(id)
        ? withoutNone.filter((p) => p !== id)
        : [...withoutNone, id];
    });
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (picked.length === 0) return;
    const ids = picked;
    track("onboarding_question_answered", {
      question: "allergies",
      answer_count: ids.filter((id) => id !== "none").length,
    });
    saveOnboardingAllergies(ids)
      .catch((err) =>
        console.warn("[onboarding] Failed to save allergies:", err),
      )
      .finally(() => router.push("/onboarding/triggers" as Href));
  };

  const liveDraft = useMemo(() => ({ allergies: picked }), [picked]);

  return (
    <OnboardingQuestionLayout
      question="allergies"
      title="Any food allergies?"
      subtitle="Tap one and watch the bar above change."
      contextPill={goalPill ?? undefined}
      onBack={handleBack}
      liveDraft={liveDraft}
      footer={<OnboardingCTA title="Continue" onPress={handleContinue} disabled={picked.length === 0} />}
    >
      <OnboardingChipGrid
        options={ALLERGIES}
        selectedIds={picked}
        onToggle={toggle}
      />
      <Text style={styles.safety}>
        Gutsy flags these on labels it can read. Product data can be incomplete, so always check the package if an
        allergy is serious.
      </Text>
    </OnboardingQuestionLayout>
  );
}

const styles = StyleSheet.create({
  safety: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(19),
    color: ScanResultColors.textSecondary,
  },
});
