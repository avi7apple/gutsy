import { Fonts, ScanResultColors } from "@/constants/theme";
import {
  DiscoverCaseThumbnail,
  discoverSafetyThumbnailInset,
} from "@/components/discover/profile/DiscoverSafetyThumbnail";
import {
  getCategoryLabel,
  type DiscoverNotableCase,
} from "@/lib/discover-notable-cases";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { DiscoverSectionCard } from "./DiscoverSectionCard";

function statusLabel(status: DiscoverNotableCase["status"]): string {
  switch (status) {
    case "ongoing":
      return "Ongoing";
    case "settled":
      return "Settled";
    case "resolved":
      return "Resolved";
  }
}

function categoryColor(category: DiscoverNotableCase["category"]): string {
  switch (category) {
    case "outbreak":
      return ScanResultColors.riskRedText;
    case "lawsuit":
      return "#7C3AED";
    case "settlement":
      return "#B45309";
    case "regulatory":
      return "#325C3A";
    case "investigation":
      return ScanResultColors.textSecondary;
  }
}

interface DiscoverCaseRowProps {
  notableCase: DiscoverNotableCase;
  onPress: () => void;
}

export function DiscoverCaseRow({ notableCase, onPress }: DiscoverCaseRowProps) {
  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <TouchableOpacity style={styles.row} onPress={handlePress} activeOpacity={0.85}>
      <DiscoverCaseThumbnail entityId={notableCase.entityId} label={notableCase.title} />
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <View style={styles.pillRow}>
            <View
              style={[
                styles.pill,
                { backgroundColor: `${categoryColor(notableCase.category)}18` },
              ]}
            >
              <Text style={[styles.pillText, { color: categoryColor(notableCase.category) }]}>
                {getCategoryLabel(notableCase.category)}
              </Text>
            </View>
            <View style={styles.statusPill}>
              <Text style={styles.statusText}>{statusLabel(notableCase.status)}</Text>
            </View>
          </View>
          <Text style={styles.year}>{notableCase.year}</Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {notableCase.title}
        </Text>
        <Text style={styles.summary} numberOfLines={2}>
          {notableCase.summary}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={rp(18)} color={ScanResultColors.textMuted} />
    </TouchableOpacity>
  );
}

interface DiscoverNotableCasesSectionProps {
  cases: DiscoverNotableCase[];
  onCasePress: (notableCase: DiscoverNotableCase) => void;
}

export function DiscoverNotableCasesSection({
  cases,
  onCasePress,
}: DiscoverNotableCasesSectionProps) {
  if (cases.length === 0) return null;

  return (
    <DiscoverSectionCard
      title="Notable Cases"
      footer="Summaries for education. See source links for full details. Not legal advice."
    >
      {cases.map((notableCase, index) => (
        <View key={notableCase.id}>
          <DiscoverCaseRow notableCase={notableCase} onPress={() => onCasePress(notableCase)} />
          {index < cases.length - 1 ? <View style={styles.divider} /> : null}
        </View>
      ))}
    </DiscoverSectionCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(12),
    minHeight: rs(68),
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: rs(6),
    gap: rs(8),
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(6),
    flex: 1,
  },
  pill: {
    paddingHorizontal: rs(8),
    paddingVertical: rs(3),
    borderRadius: rs(8),
  },
  pillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    letterSpacing: rp(0.2),
  },
  statusPill: {
    paddingHorizontal: rs(8),
    paddingVertical: rs(3),
    borderRadius: rs(8),
    backgroundColor: ScanResultColors.neutralBg,
  },
  statusText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    color: ScanResultColors.textMuted,
  },
  year: {
    fontFamily: Fonts.timestamp,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#1A1A1A",
    lineHeight: rf(19),
    marginBottom: rs(4),
  },
  summary: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(17),
  },
  divider: {
    height: rp(1),
    backgroundColor: "#ECE7DD",
    marginLeft: discoverSafetyThumbnailInset,
  },
});
