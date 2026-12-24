import OnboardingButton from "@/components/onboarding/OnboardingButton";
import OnboardingChipGrid from "@/components/onboarding/OnboardingChipGrid";
import OnboardingRowList from "@/components/onboarding/OnboardingRowList";
import { ALLERGIES, DIETS, GOALS, SENSITIVITIES, toggleAnswer } from "@/components/onboarding/question-options";
import { Shimmer } from "@/components/SkeletonCard";
import { BorderRadius, Colors, Fonts, OnboardingButtonBar, Spacing } from "@/constants/theme";
import { syncEditedAnswersToAccount } from "@/lib/auth";
import { fromDraft, sameDraft, toDraft, type GutProfileDraft } from "@/lib/gut-profile-edit";
import { rf, rp, rs } from "@/lib/hooks/use-responsive";
import { getOnboardingProfile, saveEditedAnswers } from "@/lib/onboarding-storage";
import { setPreloadProfile } from "@/lib/preload/prepared-products";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const OLD_TRIGGER_ID = "old-trigger";

/** Everything that personalizes scores and swaps, editable after onboarding. */
export default function GutProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState<GutProfileDraft | null>(null);
  const [draft, setDraft] = useState<GutProfileDraft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getOnboardingProfile()
      .then((profile) => {
        const loaded = toDraft(profile);
        setSaved(loaded);
        setDraft(loaded);
      })
      .catch(() => Alert.alert("Error", "Couldn't load your gut profile. Please go back and try again."));
  }, []);

  const changed = saved !== null && draft !== null && !sameDraft(saved, draft);
  const update = (patch: Partial<GutProfileDraft>) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const handleBack = () => {
    if (saving) return;
    if (!changed) return router.back();
    Alert.alert("Discard changes?", "Your gut profile will stay as it was.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => router.back() },
    ]);
  };

  const handleSave = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await saveEditedAnswers(fromDraft(draft));
    } catch (error) {
      console.error("Failed to save gut profile:", error);
      Alert.alert("Error", "We couldn't save your gut profile. Please try again.");
      setSaving(false);
      return;
    }
    // Pages and swaps worked out for the old answers.
    setPreloadProfile(await getOnboardingProfile());
    for (const key of ["swap-suggestions", "onboardingProfileForScoring", "liveCategoryScores", "gutScore"]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
    const synced = await syncEditedAnswersToAccount();
    setSaving(false);
    if (synced) {
      router.back();
      return;
    }
    Alert.alert("Saved on this phone", "We'll copy it to your account next time you open Gutsy with a connection.", [
      { text: "OK", onPress: () => router.back() },
    ]);
  };

  const sensitivityOptions = draft?.oldTrigger
    ? [
        ...SENSITIVITIES.filter((o) => o.id !== "unsure"),
        { id: OLD_TRIGGER_ID, label: draft.oldTrigger, sublabel: "From your earlier answers", icon: "time-outline" as const },
      ]
    : SENSITIVITIES.filter((o) => o.id !== "unsure");

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Swiping back would drop unsaved changes without asking. */}
      <Stack.Screen options={{ gestureEnabled: !changed && !saving }} />
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={rp(22)} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Your gut profile</Text>
      </View>

      {!draft ? (
        <View style={styles.loading}>
          {[0, 1, 2, 3].map((i) => (
            <Shimmer key={i} width="100%" height={rs(64)} borderRadius={BorderRadius.lg} />
          ))}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.intro}>
            Changes apply to new scans, Discover and swaps. Past scans keep the score they had; scan again to update one.
          </Text>

          <Text style={styles.title}>Allergies</Text>
          <Text style={styles.subtitle}>We won&apos;t suggest a swap when its label lists one of these.</Text>
          <OnboardingChipGrid
            options={ALLERGIES}
            selectedIds={draft.allergies}
            onToggle={(id) => update({ allergies: toggleAnswer(draft.allergies, id, "none") })}
          />
          <Text style={styles.safety}>
            Product data can be incomplete, so always check the package if an allergy is serious.
          </Text>

          <Text style={styles.title}>Sensitivities</Text>
          <Text style={styles.subtitle}>Foods that bother you. They lower a product&apos;s score.</Text>
          <OnboardingRowList
            options={sensitivityOptions}
            selectedIds={draft.keepOldTrigger ? [...draft.sensitivities, OLD_TRIGGER_ID] : draft.sensitivities}
            onToggle={(id) =>
              id === OLD_TRIGGER_ID
                ? update({ keepOldTrigger: !draft.keepOldTrigger })
                : update({ sensitivities: toggleAnswer(draft.sensitivities, id, "unsure") })
            }
            multiSelect
          />

          <Text style={styles.title}>Diet</Text>
          <Text style={styles.subtitle}>Shapes the swaps we suggest. It doesn&apos;t change scores.</Text>
          <OnboardingRowList
            options={DIETS}
            selectedIds={DIETS.filter((d) => d.label === draft.diet).map((d) => d.id)}
            onToggle={(id) => update({ diet: DIETS.find((d) => d.id === id)?.label ?? draft.diet })}
            columns={2}
          />

          <Text style={styles.title}>Goal</Text>
          <Text style={styles.subtitle}>What Gutsy should watch for most.</Text>
          <OnboardingRowList
            options={GOALS}
            selectedIds={GOALS.filter((g) => g.label === draft.goal).map((g) => g.id)}
            onToggle={(id) => update({ goal: GOALS.find((g) => g.id === id)?.label ?? draft.goal })}
          />
        </ScrollView>
      )}

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
        <OnboardingButton title="Save changes" onPress={handleSave} disabled={!changed} loading={saving} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xxl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  backButton: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(24), color: Colors.text },
  loading: { flex: 1, paddingHorizontal: Spacing.xxl, paddingTop: rs(20), gap: rs(14) },
  content: { paddingHorizontal: Spacing.xxl, paddingBottom: Spacing.massive },
  intro: { fontFamily: Fonts.body, fontSize: rf(14), lineHeight: rf(20), color: Colors.textSecondary },
  title: { fontFamily: Fonts.cardTitle, fontSize: rf(19), color: Colors.text, marginTop: rs(28) },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: Colors.textSecondary,
    marginTop: rs(2),
    marginBottom: rs(12),
  },
  safety: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(19),
    color: Colors.textSecondary,
    marginTop: rs(12),
  },
  footer: { ...OnboardingButtonBar, borderTopWidth: 1, borderTopColor: Colors.border },
});
