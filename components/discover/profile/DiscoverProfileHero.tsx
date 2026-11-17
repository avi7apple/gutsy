import { CachedImage } from "@/components/ui/CachedImage";
import { LogoBadge } from "@/components/ui/LogoBadge";
import { DiscoverProfileMetricsSkeleton } from "@/components/discover/profile/DiscoverProfileSkeleton";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { ImageSourcePropType, StyleSheet, Text, View } from "react-native";

const LOGO_SIZE = 60;

interface DiscoverProfileHeroProps {
  name: string;
  subtitle: string;
  about?: string;
  accentColor?: string;
  logoSource: ImageSourcePropType | null;
  logoBackground: string;
  productCount: number;
  productLabel?: string;
  activeRecallCount?: number;
  recallCount: number;
  caseCount?: number;
  recallsLoading?: boolean;
  metricsLoading?: boolean;
  brandChips?: string[];
}

export function DiscoverProfileHero({
  name,
  subtitle,
  about,
  accentColor = "#325C3A",
  logoSource,
  logoBackground,
  productCount,
  productLabel = "Products",
  activeRecallCount = 0,
  recallCount,
  caseCount = 0,
  recallsLoading = false,
  metricsLoading = false,
  brandChips = [],
}: DiscoverProfileHeroProps) {
  const recallStat = recallsLoading ? "—" : String(recallCount);

  return (
    <View style={styles.wrap}>
      <View style={styles.identityRow}>
        <View style={[styles.logoWell, { backgroundColor: logoBackground }]}>
          {logoSource ? (
            <CachedImage
              source={logoSource}
              style={styles.logoImage}
              contentFit="cover"
              priority="high"
              recyclingKey={`profile-${name}`}
              accessibilityLabel={`${name} logo`}
            />
          ) : (
            <LogoBadge label={name} source={null} accentColor={accentColor} size={LOGO_SIZE} />
          )}
        </View>

        <View style={styles.identityText}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
          {brandChips.length > 0 ? (
            <Text style={styles.brands} numberOfLines={1}>
              {brandChips.join(" · ")}
            </Text>
          ) : null}
        </View>
      </View>

      {about ? (
        <Text style={styles.about} numberOfLines={3}>
          {about}
        </Text>
      ) : null}

      {metricsLoading ? (
        <DiscoverProfileMetricsSkeleton />
      ) : (
        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{productCount}</Text>
            <Text style={styles.metricLabel}>{productLabel}</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metric}>
            <Text
              style={[
                styles.metricValue,
                activeRecallCount > 0 && !recallsLoading ? styles.metricValueAlert : null,
              ]}
            >
              {recallStat}
            </Text>
            <Text style={styles.metricLabel}>
              {activeRecallCount > 0 ? `Recalls (${activeRecallCount} active)` : "FDA recalls"}
            </Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{caseCount}</Text>
            <Text style={styles.metricLabel}>Cases</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const logoWellSize = rs(LOGO_SIZE);

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: rs(20),
    paddingTop: rs(4),
    paddingBottom: rs(12),
    backgroundColor: "#FAF8F3",
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
  },
  logoWell: {
    width: logoWellSize,
    height: logoWellSize,
    borderRadius: rs(14),
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E0DDD6",
  },
  logoImage: {
    width: "100%",
    height: "100%",
  },
  identityText: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(21),
    color: "#1A1A1A",
    letterSpacing: rp(-0.4),
    lineHeight: rf(25),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
    marginTop: rs(3),
    lineHeight: rf(18),
  },
  brands: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
    marginTop: rs(6),
  },
  about: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(19),
    marginTop: rs(12),
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: rs(16),
    paddingTop: rs(16),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E8E4DD",
  },
  metric: {
    flex: 1,
    alignItems: "center",
  },
  metricValue: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(18),
    color: "#1A1A1A",
    letterSpacing: rp(-0.2),
  },
  metricValueAlert: {
    color: ScanResultColors.riskRedText,
  },
  metricLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    color: ScanResultColors.textMuted,
    marginTop: rs(3),
    textTransform: "uppercase",
    letterSpacing: rp(0.5),
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: rs(28),
    backgroundColor: "#E8E4DD",
  },
});
