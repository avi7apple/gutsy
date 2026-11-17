import { BorderRadius, Colors, Spacing } from "@/constants/theme";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
    Easing,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withTiming,
} from "react-native-reanimated";
import { rp } from "@/lib/hooks/use-responsive";

// ─── Animated shimmer pulse ───────────────────────────────────────────
function useShimmer() {
  const pulse = useSharedValue(0);

  React.useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, []);

  return useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 0.7]),
  }));
}

// ─── Fade-in wrapper ──────────────────────────────────────────────────
export function FadeIn({
  children,
  visible,
  duration = 350,
  /** Staggers several sections revealing together so they read as one deliberate reveal, not a scatter of pops. */
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  visible: boolean;
  duration?: number;
  delay?: number;
  style?: any;
}) {
  const opacity = useSharedValue(0);

  React.useEffect(() => {
    const timing = withTiming(visible ? 1 : 0, {
      duration,
      easing: Easing.out(Easing.ease),
    });
    opacity.value = visible && delay > 0 ? withDelay(delay, timing) : timing;
  }, [visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[animatedStyle, style]}>
      {children}
    </Animated.View>
  );
}

// ─── Skeleton primitives ──────────────────────────────────────────────
export function Shimmer({
  width = "100%" as number | string,
  height = 16,
  borderRadius = 6,
  style,
}: {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}) {
  const shimmerStyle = useShimmer();
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: "#E8E4DD",
        },
        shimmerStyle,
        style,
      ]}
    />
  );
}

export function ShimmerCircle({ size = 72, style }: { size?: number; style?: any }) {
  const shimmerStyle = useShimmer();
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: "#E8E4DD",
        },
        shimmerStyle,
        style,
      ]}
    />
  );
}

// ─── Pre-built skeleton screens ───────────────────────────────────────

/** Profile screen skeleton */
export function ProfileSkeleton() {
  return (
    <View style={{ gap: rp(16) }}>
      {/* Avatar + name */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: rp(16), paddingTop: rp(24), paddingBottom: rp(20) }}>
        <ShimmerCircle size={rp(72)} />
        <View style={{ flex: 1, gap: rp(8) }}>
          <Shimmer width={150} height={22} />
          <Shimmer width={100} height={14} />
        </View>
      </View>
      {/* Stats card */}
      <View style={skeletonStyles.card}>
        <Shimmer width={100} height={18} style={{ marginBottom: rp(16) }} />
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          {[1, 2, 3].map((i) => (
            <View key={i} style={{ alignItems: "center", gap: rp(6) }}>
              <Shimmer width={48} height={28} borderRadius={8} />
              <Shimmer width={56} height={12} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** History screen (Scans half) skeleton — mirrors ScanHistory's search/filter/card layout. */
export function HistorySkeleton() {
  return (
    <View style={{ gap: rp(10), paddingHorizontal: Spacing.xxl }}>
      {/* Search bar skeleton */}
      <Shimmer width="100%" height={44} borderRadius={BorderRadius.md} />
      {/* Filter chips */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: rp(6), marginBottom: rp(6) }}>
        {[46, 64, 56, 56, 56, 56].map((w, i) => (
          <Shimmer key={i} width={w} height={28} borderRadius={BorderRadius.sm} />
        ))}
      </View>
      {/* Scan item cards */}
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={skeletonStyles.scanCard}>
          <Shimmer width={52} height={52} borderRadius={12} />
          <View style={{ flex: 1, gap: rp(6) }}>
            <Shimmer width="70%" height={15} />
            <Shimmer width="40%" height={12} />
          </View>
          <Shimmer width={48} height={24} borderRadius={999} />
        </View>
      ))}
    </View>
  );
}

/** Shopping half of History skeleton — mirrors ShoppingHistory's hero + haul rows. */
export function ShoppingHistorySkeleton() {
  return (
    <View style={{ gap: rp(10) }}>
      <View style={skeletonStyles.shoppingHero}>
        <ShimmerCircle size={rp(56)} style={{ borderRadius: rp(16) }} />
        <Shimmer width="60%" height={22} style={{ marginTop: rp(14) }} />
        <Shimmer width="90%" height={14} style={{ marginTop: rp(10) }} />
        <Shimmer width="100%" height={52} borderRadius={16} style={{ marginTop: rp(18) }} />
      </View>
      <Shimmer width={90} height={13} style={{ marginTop: rp(28), marginBottom: rp(2) }} />
      {[1, 2].map((i) => (
        <View key={i} style={skeletonStyles.shoppingRow}>
          <View style={{ flex: 1, gap: rp(6) }}>
            <Shimmer width="50%" height={15} />
            <Shimmer width="35%" height={12} />
          </View>
          <Shimmer width={44} height={34} borderRadius={10} />
        </View>
      ))}
    </View>
  );
}

export function RecentScansSkeleton() {
  return (
    <View style={{ gap: rp(10) }}>
      {[1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            skeletonStyles.card,
            {
              flexDirection: "row",
              alignItems: "center",
              gap: rp(12),
              padding: Spacing.md,
            },
          ]}
        >
          <Shimmer width={56} height={56} borderRadius={BorderRadius.sm} />
          <View style={{ flex: 1, gap: rp(7) }}>
            <Shimmer width="64%" height={15} />
            <Shimmer width="34%" height={11} />
          </View>
          <Shimmer width={34} height={26} borderRadius={BorderRadius.sm} />
        </View>
      ))}
    </View>
  );
}

/** Home "Your last cart" card skeleton — mirrors CartSummaryCard's layout. */
export function CartSummaryCardSkeleton() {
  return (
    <View style={skeletonStyles.cartCard}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Shimmer width="55%" height={12} />
        <ShimmerCircle size={rp(34)} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: rp(2) }}>
        <Shimmer width={90} height={44} borderRadius={10} />
        <Shimmer width={70} height={26} borderRadius={999} />
      </View>
      <View style={{ gap: rp(9) }}>
        {[1, 2].map((i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: rp(10) }}>
            <Shimmer width="60%" height={14} />
            <Shimmer width={40} height={24} borderRadius={999} style={{ marginLeft: "auto" }} />
          </View>
        ))}
      </View>
      <View style={skeletonStyles.cartGoal}>
        <Shimmer width="70%" height={14} />
        <Shimmer width="100%" height={8} borderRadius={4} style={{ marginTop: rp(4) }} />
      </View>
    </View>
  );
}

/** Discover category/chain/retailer list rows — mirrors DiscoverProductListScreen's bordered card rows. */
export function DiscoverProductRowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <View style={{ gap: rp(12) }}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={skeletonStyles.discoverRow}>
          <ShimmerCircle size={rp(52)} style={{ borderRadius: rp(12) }} />
          <View style={{ flex: 1, gap: rp(7) }}>
            <Shimmer width="70%" height={15} />
            <Shimmer width="40%" height={12} />
          </View>
          <Shimmer width={24} height={24} borderRadius={12} />
        </View>
      ))}
    </View>
  );
}

export function HomeHeaderSkeleton() {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <View style={{ flex: 1, gap: rp(8), paddingRight: rp(12) }}>
        <Shimmer width={110} height={14} borderRadius={6} />
        <Shimmer width={170} height={28} borderRadius={8} />
      </View>
      <ShimmerCircle size={rp(44)} />
    </View>
  );
}

const skeletonStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xxl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cartCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: rp(22),
    borderWidth: 1,
    borderColor: Colors.border,
    padding: rp(16),
    gap: rp(14),
  },
  cartGoal: {
    backgroundColor: "#F4F7F4",
    borderRadius: rp(16),
    padding: rp(12),
    gap: rp(6),
  },
  scanCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    backgroundColor: "#FFFFFF",
    borderRadius: rp(20),
    paddingVertical: rp(10),
    paddingHorizontal: rp(14),
    borderWidth: 1,
    borderColor: "#E8EDEA",
  },
  shoppingHero: {
    marginTop: rp(20),
    backgroundColor: Colors.surface,
    borderRadius: rp(20),
    borderWidth: 1,
    borderColor: Colors.border,
    padding: rp(20),
    alignItems: "center",
  },
  shoppingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    backgroundColor: Colors.surface,
    borderRadius: rp(16),
    borderWidth: 1,
    borderColor: Colors.border,
    padding: rp(14),
  },
  discoverRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rp(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rp(14),
    minHeight: rp(72),
    gap: rp(14),
  },
});

// ─── SkeletonCard component replaced with Shimmer component ────────────
export function SkeletonCard({ width = "100%", height = 120, style }: { width?: number | string; height?: number; style?: any }) {
  return (
    <Shimmer width={width} height={height} borderRadius={BorderRadius.lg} style={style} />
  );
}

export function SkeletonText({ width = "100%", height = 16, style }: { width?: number | string; height?: number; style?: any }) {
  return (
    <Shimmer width={width} height={height} borderRadius={4} style={style} />
  );
}

export function SkeletonAvatar({ size = 72, style }: { size?: number; style?: any }) {
  return (
    <ShimmerCircle size={size} style={style} />
  );
}

export function SkeletonStatsGrid() {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-around", paddingVertical: Spacing.md }}>
      {[1, 2, 3].map((index) => (
        <View key={index} style={{ alignItems: "center", gap: Spacing.xs }}>
          <SkeletonCard width={60} height={24} style={{ marginBottom: Spacing.xs }} />
          <SkeletonText width={60} height={12} />
        </View>
      ))}
    </View>
  );
}
