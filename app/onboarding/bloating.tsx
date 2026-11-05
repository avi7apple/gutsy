import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { rs } from "@/lib/hooks/use-responsive";
import {
  getOnboardingProfile,
  saveOnboardingBloating,
} from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

type BloatingOption = { id: string; label: string; level: number };

const OPTIONS: BloatingOption[] = [
  { id: "meal", label: "After most meals", level: 4 },
  { id: "week", label: "A few times a week", level: 3 },
  { id: "month", label: "A few times a month", level: 2 },
  { id: "rare", label: "Rarely", level: 1 },
];

function FrequencyTile({
  level,
  selected,
}: {
  level: number;
  selected: boolean;
}) {
  return (
    <View style={styles.tileBars}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            styles.tileBar,
            { height: rs(5 + i * 4) },
            {
              backgroundColor:
                i < level
                  ? selected
                    ? ScanResultColors.riskGreenDark
                    : ScanResultColors.textMuted
                  : "#DCE3DD",
            },
          ]}
        />
      ))}
    </View>
  );
}

const ROW_OPTIONS: OnboardingRowOption[] = OPTIONS.map((o) => ({
  id: o.id,
  label: o.label,
  renderTile: (selected: boolean) => (
    <FrequencyTile level={o.level} selected={selected} />
  ),
}));

export default function BloatingScreen() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [goalPill, setGoalPill] = useState<string | null>(null);


  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (!selectedId) return;
    const label = OPTIONS.find((o) => o.id === selectedId)?.label ?? selectedId;
    track("onboarding_question_answered", {
      question: "bloating",
      answer: label,
    });
    saveOnboardingBloating(label)
      .catch((err) =>
        console.warn("[onboarding] Failed to save bloating answer:", err),
      )
      .finally(() => router.push("/onboarding/allergies" as Href));
  };

  return (
    <OnboardingQuestionLayout
      question="bloating"
      title="How often do you feel bloated after eating?"
      subtitle="Helps us explain what matters in your scans."
      contextPill={goalPill ?? undefined}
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
        options={ROW_OPTIONS}
        selectedIds={selectedId ? [selectedId] : []}
        onToggle={(id) => setSelectedId(id)}
      />
    </OnboardingQuestionLayout>
  );
}

const styles = StyleSheet.create({
  tileBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
    gap: rs(3),
    height: rs(20),
  },
  tileBar: {
    width: rs(4),
    borderRadius: rs(2),
  },
});
