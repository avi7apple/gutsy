import { ShelfColors } from "@/components/discover/v2/ShelfParts";
import { Shimmer, ShimmerCircle } from "@/components/SkeletonCard";
import { rp, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, View } from "react-native";

/** Same footprint as RankRow: rank number, 60pt photo box, name/brand, score pill. */
export function RankRowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.row, i === rows - 1 && styles.rowLast]}>
          <Shimmer width={rs(14)} height={rs(16)} borderRadius={rs(4)} style={styles.num} />
          <Shimmer width={rs(60)} height={rs(60)} borderRadius={rs(14)} />
          <View style={styles.rowText}>
            <Shimmer width="75%" height={rs(14)} />
            <Shimmer width="40%" height={rs(12)} style={styles.lineSm} />
          </View>
          <Shimmer width={rs(44)} height={rs(24)} borderRadius={999} />
        </View>
      ))}
    </View>
  );
}

/** Same footprint as the For you row + aisle section, so nothing jumps when scores arrive. */
export function DiscoverHomeSkeleton() {
  return (
    <View accessibilityLabel="Loading picks" style={styles.wrap}>
      <View style={styles.section}>
        <Shimmer width={rs(200)} height={rs(20)} />
        <Shimmer width={rs(170)} height={rs(13)} style={styles.sub} />
        <View style={[styles.bleed, styles.tiles]}>
          {[0, 1, 2].map((i) => (
            <View key={i}>
              <Shimmer width={rs(140)} height={rs(156)} borderRadius={rs(20)} />
              <Shimmer width={rs(110)} height={rs(13)} style={styles.line} />
              <Shimmer width={rs(80)} height={rs(12)} style={styles.lineSm} />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Shimmer width={rs(170)} height={rs(20)} />
        <Shimmer width={rs(150)} height={rs(13)} style={styles.sub} />
        <View style={[styles.bleed, styles.chips]}>
          {[96, 88, 112, 96].map((w, i) => (
            <View key={i} style={styles.chip}>
              <ShimmerCircle size={rs(32)} />
              <Shimmer width={rs(w - 46)} height={rs(13)} />
            </View>
          ))}
        </View>

        {/* Pick of the week: tinted photo stage, title + ring, why, compare strip, buttons. */}
        <View style={styles.card}>
          <View style={styles.stage}>
            <Shimmer width={rs(110)} height={rs(28)} borderRadius={999} style={styles.badge} />
            <View style={styles.photo} />
          </View>
          <View style={styles.body}>
            <View style={styles.titleRow}>
              <View style={styles.rowText}>
                <Shimmer width="35%" height={rs(12)} />
                <Shimmer width="80%" height={rs(20)} style={styles.lineSm} />
              </View>
              <ShimmerCircle size={rs(58)} />
            </View>
            <View>
              <Shimmer width="100%" height={rs(13)} />
              <Shimmer width="70%" height={rs(13)} style={styles.lineSm} />
            </View>
            <Shimmer width="100%" height={rs(42)} borderRadius={rs(16)} />
          </View>
          <View style={styles.actions}>
            <Shimmer height={rs(50)} borderRadius={rs(25)} style={styles.flex} />
            <ShimmerCircle size={rs(50)} />
          </View>
        </View>

        <View style={styles.topRated}>
          <Shimmer width={rs(150)} height={rs(18)} />
          <Shimmer width={rs(230)} height={rs(13)} style={styles.sub} />
          <RankRowsSkeleton rows={3} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: rs(32) },
  section: {},
  flex: { flex: 1 },
  sub: { marginTop: rs(6) },
  bleed: { marginHorizontal: -rs(24), paddingHorizontal: rs(24), overflow: "hidden" },
  tiles: { flexDirection: "row", gap: rs(12), marginTop: rs(16) },
  line: { marginTop: rs(10) },
  lineSm: { marginTop: rs(6) },
  chips: { flexDirection: "row", gap: rs(8), marginTop: rs(16) },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    height: rs(44),
    paddingLeft: rs(6),
    paddingRight: rs(14),
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
  },
  card: {
    marginTop: rs(16),
    borderRadius: rs(28),
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ShelfColors.border,
  },
  stage: { height: rs(210), backgroundColor: "#F1F4EE", alignItems: "center", justifyContent: "flex-end" },
  badge: { position: "absolute", left: rs(16), top: rs(16) },
  photo: {
    width: rs(150),
    height: rs(160),
    borderTopLeftRadius: rs(18),
    borderTopRightRadius: rs(18),
    backgroundColor: "#FFFFFF",
  },
  body: { paddingHorizontal: rs(18), paddingTop: rs(18), gap: rs(14) },
  titleRow: { flexDirection: "row", alignItems: "center", gap: rs(12) },
  actions: { flexDirection: "row", gap: rs(10), padding: rs(18), paddingTop: rs(14) },
  topRated: { marginTop: rs(24) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    paddingVertical: rs(12),
    borderBottomWidth: 1,
    borderBottomColor: ShelfColors.divider,
  },
  rowLast: { borderBottomWidth: 0 },
  num: { marginHorizontal: rs(4) },
  rowText: { flex: 1, minWidth: 0 },
});
