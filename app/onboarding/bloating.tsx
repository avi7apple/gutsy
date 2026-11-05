import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { track, useTrackScreen } from "@/lib/analytics";
import { rf, rs } from "@/lib/hooks/use-responsive";
import {
  getOnboardingProfile,
  saveOnboardingBloating,
} from "@/lib/onboarding-storage";
import { Ionicons } from "@expo/vector-icons";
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

  useTrackScreen("onboarding_bloating");

  useEffect(() => {
    getOnboardingProfile().then((p) => setGoalPill(p.goal));
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (!selectedId) return;
    const label = OPTIONS.find((o) => o.id === selectedId)?.label ?? selectedId;
    track("onboarding_bloating_selected", { bloating: label });
    saveOnboardingBloating(label)
      .catch((err) =>
        console.warn("[onboarding] Failed to save bloating answer:", err),
      )
      .finally(() => router.push("/onboarding/allergies" as Href));
  };

  return (
    <OnboardingQuestionLayout
      step={2}
      title="How often do you feel bloated after eating?"
      subtitle="This is your starting point. We'll check back on it."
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

      <View style={styles.noteRow}>
        <Ionicons
          name="calendar-outline"
          size={rf(20)}
          color={ScanResultColors.riskGreenDark}
        />
        <Text style={styles.noteText}>
          In 14 days we&apos;ll ask again, so you can see if things are
          changing.
        </Text>
      </View>
    </OnboardingQuestionLayout>
  );
}

const styles = StyleSheet.create({
  tileBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
    gap: rs(3),
    width: "100%",
    height: "100%",
  },
  tileBar: {
    width: rs(4),
    borderRadius: rs(2),
  },
  noteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    padding: rs(12),
    borderRadius: rs(14),
    backgroundColor: ScanResultColors.neutralBg,
  },
  noteText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    fontWeight: "600",
    color: "#3D4D40",
  },
});
