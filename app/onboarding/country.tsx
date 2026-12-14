import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import OnboardingQuestionLayout from "@/components/onboarding/OnboardingQuestionLayout";
import OnboardingRowList, {
  type OnboardingRowOption,
} from "@/components/onboarding/OnboardingRowList";
import { Fonts } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { marketForCountry } from "@/lib/market";
import {
  COUNTRY_OPTIONS,
  defaultCountry,
  deviceRegion,
} from "@/lib/onboarding-country";
import {
  getOnboardingProfile,
  saveOnboardingCountry,
} from "@/lib/onboarding-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

/**
 * "Where do you shop for groceries?" Second to last, just before diet: both
 * decide which swaps we show. The phone's region is picked already, so most
 * people answer with one tap. Only the US has products today; anyone else is
 * told so plainly and carries on.
 */
export default function CountryScreen() {
  const router = useRouter();
  const region = useMemo(() => deviceRegion(), []);
  const suggested = useMemo(() => defaultCountry(region), [region]);
  const [selectedId, setSelectedId] = useState<string>(suggested);
  const [goalPill, setGoalPill] = useState<string | null>(null);

  useEffect(() => {
    getOnboardingProfile().then((p) => {
      setGoalPill(p.goal);
      // Coming back to change it: show what they picked, not the phone's region.
      if (p.country && COUNTRY_OPTIONS.some((o) => o.code === p.country)) setSelectedId(p.country);
    });
  }, []);

  const options = useMemo<OnboardingRowOption[]>(
    () =>
      COUNTRY_OPTIONS.map((o) => ({
        id: o.code,
        label: o.label,
        renderTile: () => <Text style={styles.flag}>{o.flag}</Text>,
      })),
    [],
  );

  const notCovered = marketForCountry(selectedId) === null;

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    track("onboarding_question_answered", {
      question: "country",
      answer: selectedId,
      device_region: region ?? "unknown",
      kept_suggestion: selectedId === suggested,
    });
    saveOnboardingCountry(selectedId)
      .catch((err) => console.warn("[onboarding] Failed to save country:", err))
      .finally(() => router.push("/onboarding/diet" as Href));
  };

  return (
    <OnboardingQuestionLayout
      question="country"
      title="Where do you shop for groceries?"
      subtitle="So every swap is something you can find on your shelves."
      contextPill={goalPill ?? undefined}
      onBack={handleBack}
      footer={
        // The note sits with the button so it's always in view, whatever the screen height.
        <View style={styles.footer}>
          {notCovered ? (
            <View style={styles.note} accessibilityRole="text">
              <Ionicons name="information-circle" size={rf(18)} color="#325C3A" />
              <Text style={styles.noteText}>
                Swaps and search use US products for now. Scanning still works on your own groceries.
              </Text>
            </View>
          ) : null}
          <OnboardingCTA title="Continue" onPress={handleContinue} />
        </View>
      }
    >
      <OnboardingRowList
        options={options}
        selectedIds={[selectedId]}
        onToggle={(id) => setSelectedId(id)}
        columns={2}
      />
    </OnboardingQuestionLayout>
  );
}

const styles = StyleSheet.create({
  flag: { fontSize: rf(20), lineHeight: rf(26) },
  footer: { gap: rs(10) },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    paddingVertical: rs(10),
    paddingHorizontal: rs(12),
    borderRadius: rs(14),
    backgroundColor: "#F0F2E8",
  },
  noteText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: "#325C3A",
  },
});
