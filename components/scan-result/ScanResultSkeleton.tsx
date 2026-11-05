import { Shimmer } from "@/components/SkeletonCard";
import { ScanResultColors } from "@/constants/theme";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H_PAD, SECTION_GAP, cardStyles } from "./scan-result-styles";

function SectionLabelSkeleton() {
  return <Shimmer width={92} height={12} borderRadius={4} style={styles.sectionLabel} />;
}

function ProductInfoCardSkeleton() {
  return (
    <View style={cardStyles.card}>
      <View style={styles.productTopRow}>
        <Shimmer width={104} height={104} borderRadius={18} />
        <View style={styles.productMeta}>
          <Shimmer width="92%" height={17} borderRadius={4} />
          <Shimmer width="58%" height={13} borderRadius={4} style={{ marginTop: 6 }} />
          <View style={styles.scoreRow}>
            <Shimmer width={48} height={32} borderRadius={6} />
            <View style={{ gap: 4 }}>
              <Shimmer width={56} height={22} borderRadius={20} />
              <Shimmer width={64} height={10} borderRadius={4} />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.meterBar}>
        <Shimmer width="100%" height={8} borderRadius={4} />
        <View style={styles.meterLabels}>
          {[1, 2, 3, 4].map((i) => (
            <Shimmer key={i} width={32} height={9} borderRadius={4} />
          ))}
        </View>
      </View>

      <View style={styles.recallRowSkeleton}>
        <Shimmer width={16} height={16} borderRadius={8} />
        <Shimmer width="60%" height={13} borderRadius={4} />
      </View>

      <Shimmer width="100%" height={13} borderRadius={4} style={{ marginTop: 4 }} />
      <Shimmer width="78%" height={13} borderRadius={4} style={{ marginTop: 4 }} />

      <Shimmer width={70} height={10} borderRadius={4} style={{ marginTop: 12 }} />
      <View style={styles.impactRow}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={styles.impactChip}>
            <Shimmer width="70%" height={11} borderRadius={4} />
            <View style={styles.impactPill}>
              <Shimmer width={6} height={6} borderRadius={3} />
              <Shimmer width={28} height={10} borderRadius={4} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function AtAGlanceRowSkeleton({ isLast }: { isLast?: boolean }) {
  return (
    <View style={[styles.atAGlanceRow, isLast && styles.atAGlanceRowLast]}>
      <View style={styles.atAGlanceIcon}>
        <Shimmer width={16} height={16} borderRadius={4} />
      </View>
      <View style={styles.atAGlanceLabel}>
        <Shimmer width="72%" height={14} borderRadius={4} />
      </View>
      <Shimmer width={52} height={14} borderRadius={4} style={styles.atAGlanceValue} />
      <Shimmer width={8} height={8} borderRadius={4} />
      <View style={styles.atAGlanceChevron} />
    </View>
  );
}

function AtAGlanceCardSkeleton() {
  return (
    <View style={cardStyles.card}>
      <SectionLabelSkeleton />
      {[1, 2, 3, 4, 5, 6, 7].map((i) => (
        <AtAGlanceRowSkeleton key={i} isLast={i === 7} />
      ))}
    </View>
  );
}

function IngredientAnalysisCardSkeleton() {
  return (
    <View style={cardStyles.card}>
      <SectionLabelSkeleton />
      <Shimmer width="72%" height={13} borderRadius={4} />
      <View style={styles.filterRow}>
        {[1, 2, 3, 4].map((i) => (
          <Shimmer key={i} width={i === 1 ? 52 : 78} height={32} borderRadius={20} />
        ))}
      </View>
      <View style={styles.ingredientList}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={styles.ingredientRow}>
            <Shimmer width={10} height={10} borderRadius={5} />
            <View style={styles.ingredientMeta}>
              <Shimmer width="68%" height={14} borderRadius={4} />
              <Shimmer width="42%" height={11} borderRadius={4} style={{ marginTop: 4 }} />
            </View>
            <Shimmer width={52} height={22} borderRadius={20} />
          </View>
        ))}
      </View>
    </View>
  );
}

function HealthFlagsCardSkeleton() {
  return (
    <View style={cardStyles.card}>
      <SectionLabelSkeleton />
      {[1, 2, 3].map((i) => (
        <View key={i} style={[styles.flagRow, i < 3 && styles.flagRowBorder]}>
          <Shimmer width={8} height={8} borderRadius={4} />
          <Shimmer width="48%" height={14} borderRadius={4} style={{ flex: 1 }} />
          <Shimmer width={56} height={22} borderRadius={20} />
          <Shimmer width={14} height={14} borderRadius={4} />
        </View>
      ))}
    </View>
  );
}

function BetterAlternativesCardSkeleton() {
  return (
    <View style={cardStyles.card}>
      <SectionLabelSkeleton />
      <View style={styles.altList}>
        {[1, 2].map((i) => (
          <View key={i} style={styles.altRow}>
            <Shimmer width={60} height={60} borderRadius={14} />
            <View style={styles.altMeta}>
              <Shimmer width="80%" height={14} borderRadius={4} />
              <Shimmer width="50%" height={12} borderRadius={4} style={{ marginTop: 4 }} />
            </View>
            <Shimmer width={38} height={38} borderRadius={19} />
          </View>
        ))}
      </View>
    </View>
  );
}

function ScanResultCTAsSkeleton() {
  return (
    <View style={styles.ctaWrap}>
      <Shimmer width="100%" height={54} borderRadius={27} />
    </View>
  );
}

export function ScanResultSkeleton() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingTop: insets.top || 8 }]}>
      <View style={styles.header}>
        <Shimmer width={40} height={40} borderRadius={20} />
        <Text style={styles.headerTitle}>Scan Result</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 44 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={false}
      >
        <ProductInfoCardSkeleton />
        <View style={styles.gap} />
        <AtAGlanceCardSkeleton />
        <View style={styles.gap} />
        <IngredientAnalysisCardSkeleton />
        <View style={styles.gap} />
        <HealthFlagsCardSkeleton />
        <View style={styles.gap} />
        <BetterAlternativesCardSkeleton />
        <View style={styles.gap} />
        <ScanResultCTAsSkeleton />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ScanResultColors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: H_PAD,
    paddingBottom: 8,
    minHeight: 44,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    color: ScanResultColors.textPrimary,
  },
  headerSpacer: { width: 40 },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: H_PAD,
    paddingTop: 8,
  },
  gap: { height: SECTION_GAP },
  sectionLabel: { marginBottom: 14 },
  productTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  productMeta: {
    flex: 1,
    minWidth: 0,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  meterBar: {
    marginTop: 14,
  },
  meterLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  recallRowSkeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  impactRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  impactChip: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    backgroundColor: ScanResultColors.card,
  },
  impactPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  atAGlanceRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: ScanResultColors.divider,
  },
  atAGlanceRowLast: {
    borderBottomWidth: 0,
  },
  atAGlanceIcon: {
    width: 22,
    marginRight: 8,
  },
  atAGlanceLabel: {
    flex: 1,
  },
  atAGlanceValue: {
    marginRight: 8,
  },
  atAGlanceChevron: {
    width: 16,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
    marginBottom: 12,
  },
  ingredientList: {
    gap: 8,
  },
  ingredientRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    backgroundColor: ScanResultColors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  ingredientMeta: {
    flex: 1,
  },
  flagRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    gap: 8,
  },
  flagRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ScanResultColors.divider,
  },
  altList: {
    gap: 8,
  },
  altRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScanResultColors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: 12,
    gap: 10,
    minHeight: 44,
  },
  altMeta: {
    flex: 1,
    minWidth: 0,
  },
  ctaWrap: {
    gap: 10,
  },
});
