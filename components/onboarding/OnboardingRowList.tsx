import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

const PRIMARY = ScanResultColors.primary;

/** One calm tile colour: rainbow tiles implied meanings the options don't have. */
const TINT = { bg: "#F0F2E8", ink: "#325C3A" };

export type OnboardingRowOption = {
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  /** Custom left-tile content (e.g. frequency bars) instead of an icon. */
  renderTile?: (selected: boolean) => React.ReactNode;
};

interface OnboardingRowListProps {
  options: OnboardingRowOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  /** Square checkmark tiles (multi-select) vs. round ones (single-select). */
  multiSelect?: boolean;
}

function OptionCard({
  option,
  selected,
  multiSelect,
  onPress,
}: {
  option: OnboardingRowOption;
  selected: boolean;
  multiSelect: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number) =>
    Animated.spring(scale, { toValue: to, friction: 7, tension: 300, useNativeDriver: true }).start();
  const tint = TINT;

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={() => press(0.97)}
        onPressOut={() => press(1)}
        accessibilityRole={multiSelect ? "checkbox" : "radio"}
        accessibilityState={multiSelect ? { checked: selected } : { selected }}
        style={[styles.card, selected && styles.cardSelected]}
      >
        <View style={[styles.tile, { backgroundColor: selected ? ScanResultColors.riskGreenBg : tint.bg }]}>
          {option.renderTile ? (
            option.renderTile(selected)
          ) : option.icon ? (
            <Ionicons name={option.icon} size={rf(20)} color={selected ? ScanResultColors.riskGreenDark : tint.ink} />
          ) : null}
        </View>
        <View style={styles.textBlock}>
          <Text style={styles.label}>{option.label}</Text>
          {option.sublabel ? <Text style={styles.sublabel}>{option.sublabel}</Text> : null}
        </View>
        <View
          style={[styles.check, multiSelect ? styles.checkSquare : styles.checkRound, selected && styles.checkSelected]}
        >
          {selected ? <Ionicons name="checkmark" size={rf(14)} color="#FFFFFF" /> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Separate tappable option cards: tinted icon tile, label/sublabel, and a check on the right. */
export default function OnboardingRowList({
  options,
  selectedIds,
  onToggle,
  multiSelect = false,
}: OnboardingRowListProps) {
  const handlePress = (id: string) => {
    if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
    onToggle(id);
  };

  return (
    <View style={styles.list}>
      {options.map((opt) => (
        <OptionCard
          key={opt.id}
          option={opt}
          selected={selectedIds.includes(opt.id)}
          multiSelect={multiSelect}
          onPress={() => handlePress(opt.id)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: rs(10),
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
    minHeight: rs(68),
    paddingVertical: rs(12),
    paddingHorizontal: rs(14),
    borderRadius: rs(18),
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: ScanResultColors.border,
  },
  cardSelected: {
    borderColor: PRIMARY,
    backgroundColor: "#F5FAF1",
  },
  tile: {
    flexShrink: 0,
    width: rs(44),
    height: rs(44),
    borderRadius: rs(14),
    alignItems: "center",
    justifyContent: "center",
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    lineHeight: rf(20),
    color: ScanResultColors.textPrimary,
  },
  sublabel: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(17),
    color: ScanResultColors.textSecondary,
    marginTop: rs(2),
  },
  check: {
    flexShrink: 0,
    width: rs(24),
    height: rs(24),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#C9D3CB",
  },
  checkRound: {
    borderRadius: rs(12),
  },
  checkSquare: {
    borderRadius: rs(7),
  },
  checkSelected: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
});
