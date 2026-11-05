import { Shimmer } from "@/components/SkeletonCard";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, View } from "react-native";

function ProductRowSkeleton() {
  return (
    <View style={styles.productRow}>
      <Shimmer width={rs(52)} height={rs(52)} borderRadius={rs(10)} />
      <View style={styles.productText}>
        <Shimmer width="72%" height={rs(15)} borderRadius={rs(4)} />
        <Shimmer width="40%" height={rs(12)} borderRadius={rs(4)} />
      </View>
    </View>
  );
}

function RecallRowSkeleton() {
  return (
    <View style={styles.recallRow}>
      <Shimmer width={rs(52)} height={rs(52)} borderRadius={rs(10)} />
      <View style={styles.recallBody}>
        <View style={styles.recallTop}>
          <Shimmer width={rs(72)} height={rs(20)} borderRadius={rs(6)} />
          <Shimmer width={rs(64)} height={rs(12)} borderRadius={rs(4)} />
        </View>
        <Shimmer width="90%" height={rs(14)} borderRadius={rs(4)} />
        <Shimmer width="55%" height={rs(12)} borderRadius={rs(4)} />
      </View>
      <Shimmer width={rs(18)} height={rs(18)} borderRadius={rs(9)} />
    </View>
  );
}

interface DiscoverProfileContentSkeletonProps {
  variant?: "products" | "safety";
  rows?: number;
}

export function DiscoverProfileContentSkeleton({
  variant = "products",
  rows = 5,
}: DiscoverProfileContentSkeletonProps) {
  return (
    <View style={styles.contentWrap}>
      {variant === "products" ? (
        <Shimmer width="85%" height={rs(13)} borderRadius={rs(4)} style={styles.hint} />
      ) : null}
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i}>
          {variant === "products" ? <ProductRowSkeleton /> : <RecallRowSkeleton />}
          {i < rows - 1 ? (
            <View style={variant === "safety" ? styles.dividerInset : styles.divider} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function DiscoverProfileMetricsSkeleton() {
  return (
    <View style={styles.metricsRow}>
      {[1, 2, 3].map((i) => (
        <View key={i} style={styles.metric}>
          <Shimmer width={rs(28)} height={rs(22)} borderRadius={rs(6)} />
          <Shimmer width={rs(52)} height={rs(10)} borderRadius={rs(4)} style={{ marginTop: rs(6) }} />
        </View>
      ))}
    </View>
  );
}

function TabBarSkeleton({ tabCount }: { tabCount: number }) {
  return (
    <View style={styles.tabBar}>
      {Array.from({ length: tabCount }).map((_, i) => (
        <View key={i} style={styles.tabSlot}>
          <Shimmer width={rs(56)} height={rs(14)} borderRadius={rs(4)} />
        </View>
      ))}
    </View>
  );
}

interface DiscoverProfilePageSkeletonProps {
  tabCount?: number;
}

export function DiscoverProfilePageSkeleton({ tabCount = 2 }: DiscoverProfilePageSkeletonProps) {
  return (
    <View style={styles.page}>
      <View style={styles.hero}>
        <View style={styles.identityRow}>
          <Shimmer width={rs(60)} height={rs(60)} borderRadius={rs(14)} />
          <View style={styles.identityText}>
            <Shimmer width="75%" height={rs(22)} borderRadius={rs(6)} />
            <Shimmer width="55%" height={rs(14)} borderRadius={rs(4)} style={{ marginTop: rs(8) }} />
            <Shimmer width="40%" height={rs(11)} borderRadius={rs(4)} style={{ marginTop: rs(8) }} />
          </View>
        </View>
        <Shimmer width="100%" height={rs(14)} borderRadius={rs(4)} style={{ marginTop: rs(14) }} />
        <Shimmer width="88%" height={rs(14)} borderRadius={rs(4)} style={{ marginTop: rs(6) }} />
        <DiscoverProfileMetricsSkeleton />
      </View>

      <TabBarSkeleton tabCount={tabCount} />

      <View style={styles.pageContent}>
        <Shimmer width={rs(88)} height={rs(12)} borderRadius={rs(4)} style={{ marginBottom: rs(12) }} />
        <View style={styles.listCard}>
          <DiscoverProfileContentSkeleton variant="safety" rows={3} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  hero: {
    paddingHorizontal: rs(20),
    paddingTop: rs(4),
    paddingBottom: rs(12),
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
  },
  identityText: {
    flex: 1,
  },
  tabBar: {
    flexDirection: "row",
    paddingHorizontal: rs(20),
    paddingVertical: rs(12),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E8E4DD",
    gap: rs(24),
  },
  tabSlot: {
    alignItems: "center",
  },
  pageContent: {
    paddingHorizontal: rs(20),
    paddingTop: rs(12),
  },
  listCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E8E4DD",
    paddingHorizontal: rs(14),
    overflow: "hidden",
  },
  contentWrap: {
    paddingTop: rs(4),
  },
  hint: {
    marginBottom: rs(16),
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
    paddingVertical: rs(12),
  },
  productText: {
    flex: 1,
    gap: rs(8),
  },
  recallRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(12),
    minHeight: rs(68),
  },
  recallBody: {
    flex: 1,
    gap: rs(8),
  },
  recallTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#E8E4DD",
  },
  dividerInset: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#E8E4DD",
    marginLeft: rs(14) + rs(52) + rs(12),
  },
  metricsRow: {
    flexDirection: "row",
    marginTop: rs(16),
    paddingTop: rs(16),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E8E4DD",
  },
  metric: {
    flex: 1,
    alignItems: "center",
  },
});
