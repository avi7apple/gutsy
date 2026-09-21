import { HomeBrandReportCard } from "@/components/home/HomeBrandReportCard";
import { HomeBrandReportCardSkeleton } from "@/components/home/HomeBrandReportCardSkeleton";
import { HomeSectionLabel } from "@/components/home/HomeSectionLabel";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { HOME_BRAND_REPORT_COUNT } from "@/lib/home-brand-reports";
import type { BrandReport } from "@/lib/product-recalls";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

interface HomeBrandReportsSectionProps {
  reports: BrandReport[];
  isLoading: boolean;
  hasPaidAccess: boolean;
  onReportPress: (report: BrandReport) => void;
  onUnlockPress: () => void;
  animatedStyle?: object;
}

export function HomeBrandReportsSection({
  reports,
  isLoading,
  hasPaidAccess,
  onReportPress,
  onUnlockPress,
  animatedStyle,
}: HomeBrandReportsSectionProps) {
  if (!isLoading && reports.length === 0) {
    return null;
  }

  return (
    <Animated.View style={[styles.section, animatedStyle]}>
      <HomeSectionLabel title="Brand reports" />
      <Text style={styles.subtitle}>Safety track record for brands you scan most</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {isLoading
          ? Array.from({ length: HOME_BRAND_REPORT_COUNT }, (_, i) => (
              <HomeBrandReportCardSkeleton key={i} />
            ))
          : reports.map((report) => (
              <HomeBrandReportCard
                key={report.id}
                report={report}
                locked={!hasPaidAccess}
                onPress={() => {
                  if (hasPaidAccess) {
                    onReportPress(report);
                  } else {
                    onUnlockPress();
                  }
                }}
              />
            ))}
      </ScrollView>
      <Text style={styles.attribution}>
        Source: FDA Enforcement Report via openFDA
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: rs(20),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
    marginTop: rs(-6),
    marginBottom: rs(12),
    lineHeight: rf(18),
  },
  scrollContent: {
    gap: rs(12),
    paddingRight: rs(4),
  },
  attribution: {
    fontFamily: Fonts.body,
    fontSize: rf(10),
    color: ScanResultColors.textMuted,
    marginTop: rs(10),
    lineHeight: rf(14),
  },
});
