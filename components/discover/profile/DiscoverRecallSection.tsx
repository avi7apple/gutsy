import { Fonts, ScanResultColors } from "@/constants/theme";
import {
  DiscoverRecallThumbnail,
  discoverSafetyThumbnailInset,
} from "@/components/discover/profile/DiscoverSafetyThumbnail";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { BrandReport } from "@/lib/product-recalls";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { DiscoverSectionCard } from "./DiscoverSectionCard";

function classificationStyles(classification: string) {
  const lower = classification.toLowerCase();
  if (lower.includes("class i") && !lower.includes("class ii") && !lower.includes("class iii")) {
    return {
      bg: ScanResultColors.riskRedBg,
      text: ScanResultColors.riskRedText,
    };
  }
  if (lower.includes("class ii")) {
    return {
      bg: ScanResultColors.riskAmberBg,
      text: ScanResultColors.riskAmberText,
    };
  }
  return {
    bg: ScanResultColors.neutralBg,
    text: ScanResultColors.textMuted,
  };
}

interface DiscoverRecallRowProps {
  report: BrandReport;
  entityId?: string;
  onPress: () => void;
}

export function DiscoverRecallRow({ report, entityId, onPress }: DiscoverRecallRowProps) {
  const pill = classificationStyles(report.classification);
  const isActive = (report.recallStatus ?? "ongoing") === "ongoing";

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <TouchableOpacity style={styles.row} onPress={handlePress} activeOpacity={0.85}>
      <DiscoverRecallThumbnail report={report} entityId={entityId} />
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <View style={styles.pillRow}>
            <View style={[styles.pill, { backgroundColor: pill.bg }]}>
              <Text style={[styles.pillText, { color: pill.text }]}>{report.classification}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                isActive ? styles.statusPillActive : styles.statusPillPast,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  isActive ? styles.statusPillTextActive : styles.statusPillTextPast,
                ]}
              >
                {isActive ? "Active" : "Closed"}
              </Text>
            </View>
          </View>
          <Text style={styles.date}>{report.initiatedDate}</Text>
        </View>
        <Text style={styles.reason} numberOfLines={2}>
          {report.reasonSnippet}
        </Text>
        <Text style={styles.firm} numberOfLines={1}>
          {report.firmName}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={rp(18)} color={ScanResultColors.textMuted} />
    </TouchableOpacity>
  );
}

interface DiscoverRecallSectionProps {
  recalls: BrandReport[];
  isLoading: boolean;
  onRecallPress: (report: BrandReport) => void;
}

export function DiscoverRecallSection({
  recalls,
  isLoading,
  onRecallPress,
}: DiscoverRecallSectionProps) {
  if (isLoading) {
    return (
      <DiscoverSectionCard title="FDA Recalls">
        <View style={styles.loading}>
          <ActivityIndicator color="#325C3A" size="small" />
          <Text style={styles.loadingText}>Checking openFDA…</Text>
        </View>
      </DiscoverSectionCard>
    );
  }

  if (recalls.length === 0) {
    return (
      <DiscoverSectionCard
        title="FDA Recalls"
        footer="No active FDA recalls matched this store or brand. This reflects published FDA data for packaged foods only — not in-store kitchen items or USDA meat recalls."
      >
        <View style={styles.empty}>
          <Ionicons name="shield-checkmark-outline" size={rp(22)} color="#325C3A" />
          <Text style={styles.emptyTitle}>No active recalls found</Text>
          <Text style={styles.emptyBody}>
            We searched FDA enforcement data and found no ongoing recalls linked to this name.
          </Text>
        </View>
      </DiscoverSectionCard>
    );
  }

  return (
    <DiscoverSectionCard
      title="FDA Recalls"
      footer="Source: FDA Enforcement Report via openFDA. Tap a recall for full details."
    >
      {recalls.map((report, index) => (
        <View key={report.recallNumber || report.id}>
          <DiscoverRecallRow report={report} onPress={() => onRecallPress(report)} />
          {index < recalls.length - 1 ? <View style={styles.divider} /> : null}
        </View>
      ))}
    </DiscoverSectionCard>
  );
}

const styles = StyleSheet.create({
  loading: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingVertical: rs(8),
  },
  loadingText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
  },
  empty: {
    alignItems: "center",
    paddingVertical: rs(8),
    gap: rs(6),
  },
  emptyTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(19),
    textAlign: "center",
  },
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
    alignItems: "flex-start",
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
    maxWidth: "100%",
  },
  statusPill: {
    paddingHorizontal: rs(8),
    paddingVertical: rs(3),
    borderRadius: rs(8),
  },
  statusPillActive: {
    backgroundColor: ScanResultColors.riskRedBg,
  },
  statusPillPast: {
    backgroundColor: ScanResultColors.neutralBg,
  },
  statusPillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    letterSpacing: rp(0.2),
  },
  statusPillTextActive: {
    color: ScanResultColors.riskRedText,
  },
  statusPillTextPast: {
    color: ScanResultColors.textMuted,
  },
  pillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    letterSpacing: rp(0.2),
  },
  date: {
    fontFamily: Fonts.timestamp,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
  },
  reason: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#1A1A1A",
    lineHeight: rf(19),
    marginBottom: rs(4),
  },
  firm: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
  },
  divider: {
    height: rp(1),
    backgroundColor: "#ECE7DD",
    marginLeft: discoverSafetyThumbnailInset,
  },
});
