import { Shimmer } from "@/components/SkeletonCard";
import { rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, View } from "react-native";

const CARD_WIDTH = rs(200);

export function HomeBrandReportCardSkeleton() {
  return (
    <View style={styles.card}>
      <View style={styles.logoRow}>
        <Shimmer width={rs(36)} height={rs(36)} borderRadius={rs(18)} />
        <Shimmer width={rs(72)} height={rs(20)} borderRadius={rs(8)} />
      </View>
      <Shimmer width="75%" height={rs(14)} style={styles.gap} />
      <Shimmer width="100%" height={rs(12)} style={styles.gap} />
      <Shimmer width="90%" height={rs(12)} style={styles.gap} />
      <Shimmer width="40%" height={rs(10)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    minHeight: rs(132),
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(14),
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: rs(14),
  },
  gap: {
    marginBottom: rs(8),
  },
});
