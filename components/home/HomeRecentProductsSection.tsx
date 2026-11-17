import { FadeIn, RecentScansSkeleton } from "@/components/SkeletonCard";
import { RecentProductCard, type RecentProductScan } from "@/components/home/RecentProductCard";
import { Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface HomeRecentProductsSectionProps {
  scans: RecentProductScan[];
  loading: boolean;
  onPressScan: (id: string) => void;
  onSeeAll: () => void;
  onScanPress: () => void;
  /** Staggers this section's reveal against the other Home sections. */
  revealDelay?: number;
}

export function HomeRecentProductsSection({
  scans,
  loading,
  onPressScan,
  onSeeAll,
  onScanPress,
  revealDelay = 0,
}: HomeRecentProductsSectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Recently scanned</Text>
        {scans.length > 0 ? (
          <TouchableOpacity onPress={onSeeAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.seeAll}>History</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <RecentScansSkeleton />
      ) : scans.length === 0 ? (
        <FadeIn visible={true} delay={revealDelay}>
          <View style={styles.empty}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="barcode-outline" size={rp(40)} color={Colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No products yet</Text>
            <Text style={styles.emptySubtitle}>
              Scan your first product to see what&apos;s inside
            </Text>
            <TouchableOpacity style={styles.emptyCtaWrap} onPress={onScanPress} activeOpacity={0.9}>
              <LinearGradient
                colors={[Colors.primaryLight, Colors.primary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.emptyCta}
              >
                <Text style={styles.emptyCtaText}>Scan a product</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </FadeIn>
      ) : (
        <FadeIn visible={true} delay={revealDelay}>
          <View style={styles.list}>
            {scans.map((scan, index) => (
              <RecentProductCard
                key={scan.id}
                scan={scan}
                onPress={() => onPressScan(scan.id)}
                delayMs={index * 50}
                last={index === scans.length - 1}
              />
            ))}
          </View>
        </FadeIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: rs(24),
  },
  // Same header as the other Home sections (Latest recalls, Swap these next time).
  headerRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: rp(12) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(18), color: Colors.text, letterSpacing: rp(-0.3) },
  seeAll: { fontFamily: Fonts.button, fontSize: rf(14), color: Colors.primary },
  list: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8EDEA",
    borderRadius: rp(20),
    paddingVertical: rp(4),
    paddingHorizontal: rp(14),
  },
  empty: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(20),
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    paddingVertical: rs(Spacing.xxxl),
    paddingHorizontal: rs(Spacing.xxl),
    ...Shadows.sm,
  },
  emptyIconWrap: {
    width: rs(80),
    height: rs(80),
    borderRadius: rs(40),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(Spacing.lg),
  },
  emptyTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
    color: "#1A1A1A",
    marginBottom: rs(Spacing.sm),
  },
  emptySubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: rf(20),
    marginBottom: rs(Spacing.xl),
  },
  emptyCtaWrap: {
    alignSelf: "stretch",
    borderRadius: rs(14),
    overflow: "hidden",
    ...Shadows.md,
  },
  emptyCta: {
    paddingVertical: rs(14),
    alignItems: "center",
    borderRadius: rs(14),
  },
  emptyCtaText: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
});
