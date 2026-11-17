import { Fonts, ScanResultColors, Shadows } from "@/constants/theme";
import { LogoBadge } from "@/components/ui/LogoBadge";
import { getBrandReportLogoSource } from "@/lib/logo-assets";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { BrandReport } from "@/lib/product-recalls";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

function classificationStyles(classification: string) {
  const lower = classification.toLowerCase();
  if (lower.includes("class i") && !lower.includes("class ii") && !lower.includes("class iii")) {
    return {
      bg: ScanResultColors.riskRedBg,
      text: ScanResultColors.riskRedText,
      border: ScanResultColors.riskRedText,
    };
  }
  if (lower.includes("class ii")) {
    return {
      bg: ScanResultColors.riskAmberBg,
      text: ScanResultColors.riskAmberText,
      border: ScanResultColors.riskAmberText,
    };
  }
  return {
    bg: ScanResultColors.neutralBg,
    text: ScanResultColors.textMuted,
    border: ScanResultColors.textMuted,
  };
}

interface HomeBrandReportCardProps {
  report: BrandReport;
  locked: boolean;
  onPress: () => void;
}

export function HomeBrandReportCard({ report, locked, onPress }: HomeBrandReportCardProps) {
  const pill = classificationStyles(report.classification);
  const logoSource = report.logoKey ? getBrandReportLogoSource(report.logoKey) : null;

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={handlePress}
      activeOpacity={0.9}
    >
      <View style={styles.logoRow}>
        <LogoBadge
          label={report.displayName}
          source={logoSource}
          size={rp(36)}
          rounded="square"
          padded
        />
        <View style={[styles.classPill, { backgroundColor: pill.bg, borderColor: `${pill.border}33` }]}>
          <Text style={[styles.classPillText, { color: pill.text }]}>
            {report.classification}
          </Text>
        </View>
      </View>

      <Text style={styles.brandName} numberOfLines={1}>
        {report.displayName}
      </Text>
      <Text style={styles.reason} numberOfLines={2}>
        {report.reasonSnippet}
      </Text>
      <Text style={styles.date}>{report.initiatedDate}</Text>

      {locked ? (
        <View style={styles.lockOverlay} pointerEvents="none">
          <BlurView
            intensity={Platform.OS === "ios" ? 28 : 60}
            tint="light"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.lockContent}>
            <Ionicons name="lock-closed" size={rp(18)} color="#325C3A" />
            <Text style={styles.lockText}>Unlock brand reports</Text>
          </View>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const CARD_WIDTH = rs(200);

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    minHeight: rs(132),
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(14),
    overflow: "hidden",
    ...Shadows.sm,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: rs(10),
  },
  classPill: {
    paddingHorizontal: rs(8),
    paddingVertical: rs(3),
    borderRadius: rs(8),
    borderWidth: 1,
    maxWidth: rs(90),
  },
  classPillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(9),
    letterSpacing: rp(0.2),
  },
  brandName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#1A1A1A",
    marginBottom: rs(4),
  },
  reason: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(16),
    marginBottom: rs(8),
    minHeight: rs(32),
  },
  date: {
    fontFamily: Fonts.timestamp,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
  },
  lockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  lockContent: {
    alignItems: "center",
    gap: rs(6),
    paddingHorizontal: rs(12),
  },
  lockText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12),
    color: "#325C3A",
    textAlign: "center",
  },
});
