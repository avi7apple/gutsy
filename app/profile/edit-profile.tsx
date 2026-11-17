import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { Shimmer } from "@/components/SkeletonCard";
import { BorderRadius, Colors, Fonts, OnboardingButtonBar, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { getOnboardingProfile, saveOnboardingGoal, saveOnboardingTrigger } from "@/lib/onboarding-storage";
import { fetchProfileSettings, updateProfileName } from "@/lib/profile-settings";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const GOALS = [
  "Reduce bloating",
  "Clear skin",
  "More energy",
  "Better digestion",
  "Eat cleaner / fewer additives",
];

const TRIGGERS = [
  "Dairy products",
  "Gluten / wheat",
  "Beans & legumes",
  "Spicy food",
  "Carbonated drinks",
  "Artificial sweeteners",
  "Not sure yet",
];

export default function EditProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState<string | null>(null);
  const [trigger, setTrigger] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    try {
      setLoading(true);
      const [settings, onboardingProfile] = await Promise.all([
        fetchProfileSettings(),
        getOnboardingProfile(),
      ]);
      setFullName(settings.fullName);
      setEmail(settings.email);
      setGoal(onboardingProfile.goal);
      setTrigger(onboardingProfile.trigger);
    } catch (error) {
      console.error("Failed to load profile settings:", error);
      Alert.alert("Error", "Couldn't load your profile. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      Alert.alert("Name required", "Please enter your full name.");
      return;
    }

    try {
      setSaving(true);
      await Promise.all([
        updateProfileName(trimmedName),
        goal ? saveOnboardingGoal(goal) : Promise.resolve(),
        trigger ? saveOnboardingTrigger(trigger) : Promise.resolve(),
      ]);
      await queryClient.invalidateQueries({ queryKey: ["authUser"] });
      await queryClient.invalidateQueries({ queryKey: ["userData"] });
      Alert.alert("Saved", "Your profile has been updated.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (error) {
      console.error("Failed to save profile:", error);
      Alert.alert("Error", "We couldn't save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={{ padding: Spacing.xxl, gap: rs(20), paddingTop: rs(80) }}>
          <Shimmer width="40%" height={rs(18)} />
          <Shimmer width="100%" height={rs(48)} borderRadius={BorderRadius.md} />
          <Shimmer width="40%" height={rs(18)} style={{ marginTop: rs(12) }} />
          <Shimmer width="100%" height={rs(48)} borderRadius={BorderRadius.md} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={rp(22)} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.groupLabel}>ABOUT YOU</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="Your full name"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
            autoCapitalize="words"
            autoCorrect={false}
          />

          <Text style={[styles.label, styles.secondaryLabel]}>Email</Text>
          <TextInput
            value={email}
            editable={false}
            style={[styles.input, styles.inputDisabled]}
            placeholderTextColor={Colors.textMuted}
          />
          <Text style={styles.helperText}>Your email comes from how you signed in, so it can&apos;t be changed here.</Text>
        </View>

        <Text style={styles.groupLabel}>YOUR GOAL</Text>
        <View style={styles.card}>
          {GOALS.map((label, i) => (
            <TouchableOpacity
              key={label}
              style={[styles.optionRow, i > 0 && styles.optionRowDivider]}
              onPress={() => setGoal(label)}
              activeOpacity={0.7}
            >
              <Text style={styles.optionLabel}>{label}</Text>
              <View style={[styles.radio, goal === label && styles.radioSelected]}>
                {goal === label && <Ionicons name="checkmark" size={rp(14)} color="#FFFFFF" />}
              </View>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.groupLabel}>FOODS YOU WATCH</Text>
        <Text style={styles.groupSubtitle}>Pick the one that tends to bother you most.</Text>
        <View style={styles.chipWrap}>
          {TRIGGERS.map((label) => {
            const selected = trigger === label;
            return (
              <TouchableOpacity
                key={label}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => setTrigger(label)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <OnboardingButton
          title={saving ? "Saving..." : "Save Changes"}
          onPress={handleSave}
          disabled={saving}
          loading={saving}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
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
  headerTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(24),
    color: Colors.text,
  },
  content: {
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.massive,
  },
  groupLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(13),
    letterSpacing: rp(0.4),
    color: Colors.textSecondary,
    marginHorizontal: rs(4),
    marginBottom: rs(8),
    marginTop: rs(20),
  },
  groupSubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    marginHorizontal: rs(4),
    marginTop: rs(-4),
    marginBottom: rs(10),
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xxl,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  label: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  secondaryLabel: {
    marginTop: Spacing.lg,
  },
  input: {
    backgroundColor: Colors.backgroundWhite,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: Colors.text,
  },
  inputDisabled: {
    color: Colors.textSecondary,
    backgroundColor: Colors.background,
  },
  helperText: {
    marginTop: Spacing.sm,
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textMuted,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: rs(52),
  },
  optionRowDivider: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  optionLabel: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.text,
  },
  radio: {
    width: rs(24),
    height: rs(24),
    borderRadius: rs(12),
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(8),
  },
  chip: {
    paddingHorizontal: rs(14),
    paddingVertical: rs(10),
    borderRadius: rp(999),
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    color: Colors.text,
  },
  chipTextSelected: {
    color: "#FFFFFF",
  },
  footer: {
    ...OnboardingButtonBar,
  },
});
