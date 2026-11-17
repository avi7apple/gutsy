import { Fonts, ScanResultColors, Shadows } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { BrandReport } from "@/lib/product-recalls";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

function classificationBadgeStyles(classification: string) {
  const lower = classification.toLowerCase();
  if (lower.includes("class i") && !lower.includes("class ii") && !lower.includes("class iii")) {
    return { bg: "#FEE2E2", text: "#B91C1C", border: "#FECACA" };
  }
  if (lower.includes("class ii")) {
    return { bg: "#FEF3C7", text: "#92400E", border: "#FDE68A" };
  }
  return { bg: "#F3F4F6", text: "#6B7280", border: "#E5E7EB" };
}

interface DiscoverBrandReportRowProps {
  report: BrandReport;
  locked: boolean;
  onPress: () => void;
}

export function DiscoverBrandReportRow({ report, locked, onPress }: DiscoverBrandReportRowProps) {
  const pill = classificationBadgeStyles(report.classification);

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${report.displayName} brand report, ${report.classification}`}
    >
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.brandName} numberOfLines={1}>
            {report.displayName}
          </Text>
          <View style={[styles.classPill, { backgroundColor: pill.bg, borderColor: pill.border }]}>
            <Text style={[styles.classPillText, { color: pill.text }]}>
              {report.classification}
            </Text>
          </View>
        </View>
        <Text style={styles.reason} numberOfLines={2}>
          {report.reasonSnippet}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={rs(16)} color="#C0BBB3" style={styles.chevron} />

      {locked ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <BlurView
            intensity={Platform.OS === "ios" ? 20 : 50}
            tint="light"
            style={[StyleSheet.absoluteFill, styles.lockOverlay]}
          >
            <Ionicons name="lock-closed" size={rs(14)} color="#325C3A" />
            <Text style={styles.lockText}>Unlock brand reports</Text>
          </BlurView>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(12),
    gap: rs(12),
    overflow: "hidden",
    ...Shadows.sm,
  },
  rowPressed: {
    opacity: 0.7,
    backgroundColor: "#F7F4EF",
  },
  content: {
    flex: 1,
    gap: rs(3),
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
  },
  brandName: {
    fontFamily: Fonts.productName,
    fontSize: rf(14),
    color: "#1A1A1A",
    flexShrink: 1,
  },
  classPill: {
    paddingHorizontal: rs(7),
    paddingVertical: rs(2),
    borderRadius: rs(6),
    borderWidth: 1,
    flexShrink: 0,
  },
  classPillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    letterSpacing: rp(0.15),
  },
  reason: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(16),
  },
  chevron: {
    flexShrink: 0,
  },
  lockOverlay: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(6),
    borderRadius: rs(16),
  },
  lockText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: "#325C3A",
  },
});
