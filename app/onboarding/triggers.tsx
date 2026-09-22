import OnboardingOptionCard from "@/components/onboarding/OnboardingOptionCard";
import OnboardingScreenLayout from "@/components/onboarding/OnboardingScreenLayout";
import { ONBOARDING_TOTAL_STEPS, Spacing } from "@/constants/theme";
import { rs } from "@/lib/hooks/use-responsive";
import { saveOnboardingTrigger } from "@/lib/onboarding-storage";
import { useRouter, type Href } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const TRIGGERS = [
  { id: "dairy", label: "Dairy products" },
  { id: "gluten", label: "Gluten / wheat" },
  { id: "beans", label: "Beans & legumes" },
  { id: "spicy", label: "Spicy food" },
  { id: "carbonated", label: "Carbonated drinks" },
  { id: "sweeteners", label: "Artificial sweeteners" },
  { id: "notsure", label: "Not sure yet" },
] as const;

const CURRENT_STEP = 2;

export default function TriggersScreen() {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleTrigger = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (id === "notsure") {
        if (next.has("notsure")) next.delete("notsure");
        else return new Set(["notsure"]);
        return next;
      }
      if (next.has(id)) next.delete(id);
      else {
        next.delete("notsure");
        next.add(id);
      }
      return next;
    });
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleContinue = () => {
    if (selectedIds.size === 0) return;
    const firstId = Array.from(selectedIds)[0];
    const label = TRIGGERS.find((t) => t.id === firstId)?.label ?? firstId;
    saveOnboardingTrigger(label)
      .catch((err) => console.warn("[onboarding] Failed to save trigger:", err))
      .finally(() => router.push("/onboarding/energy-mood" as Href));
  };

  return (
    <OnboardingScreenLayout
      step={CURRENT_STEP}
      totalSteps={ONBOARDING_TOTAL_STEPS}
      eyebrow="Personalize"
      title="What makes you feel worse after eating?"
      subtitle="We'll highlight these in every scan — automatically."
      onBack={handleBack}
      primaryLabel="Continue"
      onPrimaryPress={handleContinue}
      primaryDisabled={selectedIds.size === 0}
    >
      <View style={styles.cards}>
        {TRIGGERS.map((trigger) => (
          <OnboardingOptionCard
            key={trigger.id}
            label={trigger.label}
            selected={selectedIds.has(trigger.id)}
            onPress={() => toggleTrigger(trigger.id)}
            multiSelect
          />
        ))}
      </View>
    </OnboardingScreenLayout>
  );
}

const styles = StyleSheet.create({
  cards: {
    gap: rs(Spacing.md + 2),
  },
});
