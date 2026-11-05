import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const PRIMARY = ScanResultColors.primary;

export type OnboardingChipOption = { id: string; label: string };

interface OnboardingChipGridProps {
  options: OnboardingChipOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}

/** A 2-column grid of tappable chips (e.g. allergy checkboxes), styled like the option cards. */
export default function OnboardingChipGrid({ options, selectedIds, onToggle }: OnboardingChipGridProps) {
  const handlePress = (id: string) => {
    if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
    onToggle(id);
  };

  return (
    <View style={styles.grid}>
      {options.map((opt) => {
        const selected = selectedIds.includes(opt.id);
        return (
          <Pressable
            key={opt.id}
            onPress={() => handlePress(opt.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
            style={({ pressed }) => [
              styles.chip,
              selected && styles.chipSelected,
              pressed && { transform: [{ scale: 0.97 }] },
            ]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
              {opt.label}
            </Text>
            <View style={[styles.box, selected && styles.boxSelected]}>
              {selected ? <Ionicons name="checkmark" size={rf(12)} color="#FFFFFF" /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(10),
  },
  chip: {
    flexBasis: "46%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    minHeight: rs(56),
    paddingHorizontal: rs(16),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: ScanResultColors.border,
  },
  chipSelected: {
    borderColor: PRIMARY,
    backgroundColor: "#F5FAF1",
  },
  box: {
    flexShrink: 0,
    width: rs(22),
    height: rs(22),
    borderRadius: rs(7),
    borderWidth: 2,
    borderColor: "#C9D3CB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  boxSelected: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  label: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: ScanResultColors.textPrimary,
  },
  labelSelected: {
    color: ScanResultColors.riskGreenText,
  },
});
