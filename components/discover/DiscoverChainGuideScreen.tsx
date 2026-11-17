import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverChainGuide } from "@/lib/discover-content";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SCREEN_BG = "#FAF8F3";

interface DiscoverChainGuideScreenProps {
  guide: DiscoverChainGuide;
  onBack: () => void;
}

function GuideChip({
  label,
  detail,
  variant,
}: {
  label: string;
  detail: string;
  variant: "good" | "limit";
}) {
  const isGood = variant === "good";
  return (
    <View
      style={[
        styles.chip,
        isGood ? styles.chipGood : styles.chipLimit,
      ]}
    >
      <Text style={[styles.chipLabel, isGood ? styles.chipLabelGood : styles.chipLabelLimit]}>
        {label}
      </Text>
      <Text style={styles.chipDetail}>{detail}</Text>
    </View>
  );
}

export function DiscoverChainGuideScreen({ guide, onBack }: DiscoverChainGuideScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={rp(24)} color="#325C3A" />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{guide.name}</Text>
          <Text style={styles.subtitle}>{guide.subtitle}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + rs(32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>Order this</Text>
        {guide.orderThis.map((item) => (
          <GuideChip
            key={item.label}
            label={item.label}
            detail={item.detail}
            variant="good"
          />
        ))}

        <Text style={[styles.sectionLabel, styles.sectionSpaced]}>Limit or skip</Text>
        {guide.limitOrSkip.map((item) => (
          <GuideChip
            key={item.label}
            label={item.label}
            detail={item.detail}
            variant="limit"
          />
        ))}

        <Text style={styles.disclaimer}>
          General guidance only — ingredients and recipes can vary by location.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(16),
    paddingBottom: rs(12),
    gap: rs(8),
  },
  backButton: {
    width: rs(44),
    height: rs(44),
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(22),
    color: "#1A1A1A",
    letterSpacing: rp(-0.3),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    marginTop: rs(2),
    lineHeight: rf(18),
  },
  content: {
    paddingHorizontal: rs(24),
    paddingTop: rs(8),
  },
  sectionLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(0.6),
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
    marginBottom: rs(12),
  },
  sectionSpaced: {
    marginTop: rs(24),
  },
  chip: {
    borderRadius: rs(14),
    borderWidth: 1,
    padding: rs(14),
    marginBottom: rs(10),
  },
  chipGood: {
    backgroundColor: "#F0F7EA",
    borderColor: "#C5DEB8",
  },
  chipLimit: {
    backgroundColor: "#FFF8ED",
    borderColor: "#F0D9B5",
  },
  chipLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    marginBottom: rs(6),
  },
  chipLabelGood: {
    color: "#325C3A",
  },
  chipLabelLimit: {
    color: "#B45309",
  },
  chipDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#4B5563",
    lineHeight: rf(19),
  },
  disclaimer: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    lineHeight: rf(17),
    marginTop: rs(20),
    textAlign: "center",
  },
});
