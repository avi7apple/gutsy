import { Colors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { PhotoWizardStep } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export type CapturedPhoto = { uri: string; base64: string };

export const PHOTO_WIZARD_STEPS: Array<{
  step: PhotoWizardStep;
  label: string;
  title: string;
  instruction: string;
  frame: "square" | "tall";
}> = [
  {
    step: 1,
    label: "Product",
    title: "Photograph the front of the package",
    instruction: "Center the product name and brand in frame",
    frame: "square",
  },
  {
    step: 2,
    label: "Ingredients",
    title: "Capture the ingredients list",
    instruction: "Include sub-ingredients in parentheses",
    frame: "tall",
  },
  {
    step: 3,
    label: "Nutrition",
    title: "Capture the Nutrition Facts panel",
    instruction: "Make sure calories and serving size are visible",
    frame: "tall",
  },
];

export function getPhotoFrameDimensions(
  step: PhotoWizardStep,
  isSmallScreen: boolean,
): { width: number; height: number } {
  const scale = isSmallScreen ? 0.88 : 1;
  if (step === 1) {
    const size = rs(280 * scale);
    return { width: size, height: size };
  }
  return { width: rs(280 * scale), height: rs(320 * scale) };
}

interface ProductPhotoWizardProps {
  currentStep: PhotoWizardStep;
  captures: Partial<Record<"front" | "ingredients" | "nutrition", CapturedPhoto>>;
  reviewUri?: string;
  stepWarning?: string;
  isValidating?: boolean;
  onSelectStep: (step: PhotoWizardStep) => void;
  onRetake: () => void;
  onBack: () => void;
  onContinue: () => void;
}

const STEP_KEYS: Array<"front" | "ingredients" | "nutrition"> = ["front", "ingredients", "nutrition"];

export function ProductPhotoWizard({
  currentStep,
  captures,
  reviewUri,
  onSelectStep,
  onBack,
}: ProductPhotoWizardProps) {
  const stepMeta = PHOTO_WIZARD_STEPS[currentStep - 1];
  const inReview = !!reviewUri;

  return (
    <View style={styles.root}>
      <View style={styles.stepRow}>
        {PHOTO_WIZARD_STEPS.map((meta) => {
          const key = STEP_KEYS[meta.step - 1];
          const done = !!captures[key];
          const active = meta.step === currentStep;
          return (
            <Pressable
              key={meta.step}
              style={[styles.stepChip, active && styles.stepChipActive, done && styles.stepChipDone]}
              onPress={() => onSelectStep(meta.step)}
            >
              <Text style={[styles.stepChipText, active && styles.stepChipTextActive]}>
                {meta.step}. {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.stepTitle}>{stepMeta.title}</Text>
      <Text style={styles.stepInstruction}>{stepMeta.instruction}</Text>

      {currentStep > 1 && !inReview ? (
        <Pressable style={styles.backLink} onPress={onBack}>
          <Ionicons name="chevron-back" size={rp(18)} color={Colors.backgroundWhite} />
          <Text style={styles.backLinkText}>Back</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: "center",
    paddingHorizontal: rs(16),
    marginTop: rs(28),
    width: "100%",
  },
  stepRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: rs(8),
    marginBottom: rs(12),
  },
  stepChip: {
    paddingHorizontal: rs(10),
    paddingVertical: rs(6),
    borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  stepChipActive: {
    backgroundColor: Colors.backgroundWhite,
  },
  stepChipDone: {
    borderWidth: 1,
    borderColor: "rgba(142, 182, 109, 0.9)",
  },
  stepChipText: {
    fontSize: rf(12),
    fontWeight: "600",
    color: "rgba(255,255,255,0.85)",
  },
  stepChipTextActive: {
    color: Colors.text,
  },
  stepTitle: {
    fontSize: rf(16),
    fontWeight: "600",
    color: Colors.backgroundWhite,
    textAlign: "center",
    marginBottom: rs(4),
  },
  stepInstruction: {
    fontSize: rf(13),
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    marginBottom: rs(8),
    paddingHorizontal: rs(8),
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: rs(8),
    gap: rs(4),
  },
  backLinkText: {
    color: Colors.backgroundWhite,
    fontSize: rf(14),
    fontWeight: "600",
  },
});
