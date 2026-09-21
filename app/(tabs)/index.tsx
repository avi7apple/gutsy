import { ShimmerCircle } from "@/components/SkeletonCard";
import { HomeBrandReportsSection } from "@/components/home/HomeBrandReportsSection";
import { HomeScanHeroCard } from "@/components/home/HomeScanHeroCard";
import { HomeRecentProductsSection } from "@/components/home/HomeRecentProductsSection";
import { IngredientSpotlightRow } from "@/components/home/IngredientSpotlightRow";
import { Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { useAuthUserQuery } from "@/lib/hooks/use-auth-user-query";
import { useBrandReportsQuery } from "@/lib/hooks/use-brand-reports-query";
import { getHomeIngredientSpotlights } from "@/lib/home-ingredient-spotlights";
import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import { useRecentScans } from "@/lib/hooks/use-recent-scans-query";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useUserStats } from "@/lib/hooks/use-user-stats-query";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import type { BrandReport } from "@/lib/product-recalls";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo } from "react";
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const HOME_BG = "#FAF8F3";
const CARD_BG = "#FFFFFF";
const CARD_BORDER = "rgba(0,0,0,0.06)";
const SECTION_PADDING_H = rs(24);

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning,";
  if (h < 17) return "Good afternoon,";
  return "Good evening,";
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile: authProfile, user, isLoading: isAuthLoading } = useAuthUserQuery();

  const {
    data: recentScans,
    refetch: refetchRecentScans,
    isLoading: isRecentScansLoading,
    isFetching: isRecentScansFetching,
  } = useRecentScans(5, user?.id);

  const { data: stats, refetch: refetchStats, isLoading: isStatsLoading } = useUserStats();
  const {
    data: brandReports,
    refetch: refetchBrandReports,
    isLoading: isBrandReportsLoading,
    isFetching: isBrandReportsFetching,
  } = useBrandReportsQuery();
  const {
    hasPaidAccess,
    isLoading: isPaidAccessResolving,
    refresh: refreshPaidAccess,
  } = usePaidAccess();
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const spotlights = useMemo(() => getHomeIngredientSpotlights(), []);
  const firstName = authProfile.firstName;
  const avatarUrl = authProfile.avatarUrl;
  const hasAuthUser = Boolean(user?.id);
  const totalScans = stats?.totalScans ?? 0;
  const scans = recentScans ?? [];
  const reports = brandReports ?? [];

  const showBrandReportsSkeleton = isBrandReportsLoading && reports.length === 0;

  const showRecentSkeleton =
    isRecentScansLoading || (isRecentScansFetching && scans.length === 0);

  useFocusEffect(
    useCallback(() => {
      refetchRecentScans();
      refetchStats();
      refetchBrandReports();
      void refreshPaidAccess();
    }, [refetchRecentScans, refetchStats, refetchBrandReports, refreshPaidAccess]),
  );

  useEffect(() => {
    if (
      isRefreshing &&
      !isRecentScansLoading &&
      !isStatsLoading &&
      !isBrandReportsFetching
    ) {
      setIsRefreshing(false);
    }
  }, [isRefreshing, isRecentScansLoading, isStatsLoading, isBrandReportsFetching]);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    refetchRecentScans();
    refetchStats();
    refetchBrandReports();
    void refreshPaidAccess();
  }, [refetchRecentScans, refetchStats, refetchBrandReports, refreshPaidAccess]);

  const headerOpacity = useSharedValue(0);
  const headerTranslateY = useSharedValue(16);
  const brandReportsOpacity = useSharedValue(1);
  const brandReportsTranslateY = useSharedValue(0);
  const heroOpacity = useSharedValue(0);
  const heroTranslateY = useSharedValue(20);

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.ease) });
    headerTranslateY.value = withTiming(0, { duration: 500, easing: Easing.out(Easing.ease) });
    heroOpacity.value = withDelay(
      180,
      withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }),
    );
    heroTranslateY.value = withDelay(
      180,
      withTiming(0, { duration: 520, easing: Easing.out(Easing.cubic) }),
    );
  }, [headerOpacity, headerTranslateY, heroOpacity, heroTranslateY]);

  const headerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerTranslateY.value }],
  }));

  const brandReportsAnimatedStyle = useAnimatedStyle(() => ({
    opacity: brandReportsOpacity.value,
    transform: [{ translateY: brandReportsTranslateY.value }],
  }));

  const heroAnimatedStyle = useAnimatedStyle(() => ({
    opacity: heroOpacity.value,
    transform: [{ translateY: heroTranslateY.value }],
  }));

  const goToScan = () => router.push("/(tabs)/scan");
  const goToProfile = () => router.push("/(tabs)/profile");
  const goToHistory = () => router.push("/(tabs)/history");

  const handleSpotlightPress = (name: string) => {
    router.push({ pathname: "/additive-detail", params: { name, category: "" } });
  };

  const handleBrandReportPress = (report: BrandReport) => {
    router.push({
      pathname: "/recall-detail",
      params: buildRecallDetailRouteParams(report),
    });
  };

  const statCopy =
    totalScans > 0
      ? `${totalScans} product${totalScans === 1 ? "" : "s"} scanned`
      : "Scan a product to start your library";

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: HOME_BG }]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        <Animated.View style={[styles.headerRow, headerAnimatedStyle]}>
          <View style={styles.headerLeft}>
            <Text style={styles.greeting}>{getTimeGreeting()}</Text>
            {firstName ? <Text style={styles.nameTitle}>{firstName}</Text> : null}
          </View>
          <TouchableOpacity
            style={styles.avatarButton}
            onPress={goToProfile}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {isAuthLoading && hasAuthUser ? (
              <ShimmerCircle size={44} />
            ) : avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarInitial}>
                  {firstName ? firstName.charAt(0).toUpperCase() : "?"}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </Animated.View>

        <HomeBrandReportsSection
          reports={reports}
          isLoading={showBrandReportsSkeleton}
          // Don't flash the lock while access is still resolving with no
          // cached entitlement (first launch); verification corrects shortly.
          hasPaidAccess={hasPaidAccess || isPaidAccessResolving}
          onReportPress={handleBrandReportPress}
          onUnlockPress={() => router.push("/paywall")}
          animatedStyle={brandReportsAnimatedStyle}
        />

        <HomeScanHeroCard onScanPress={goToScan} animatedStyle={heroAnimatedStyle} />

        <Text style={styles.statLine}>{statCopy}</Text>

        <IngredientSpotlightRow spotlights={spotlights} onPress={handleSpotlightPress} />

        <HomeRecentProductsSection
          scans={scans}
          loading={showRecentSkeleton}
          onPressScan={(id) => router.push(`/scan-result?id=${id}`)}
          onSeeAll={goToHistory}
          onScanPress={goToScan}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HOME_BG,
  },
  scroll: {
    flex: 1,
    backgroundColor: HOME_BG,
  },
  scrollContent: {
    paddingHorizontal: SECTION_PADDING_H,
    paddingTop: rs(Spacing.xl),
    paddingBottom: rs(120),
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: rs(Spacing.xl),
  },
  headerLeft: {
    flex: 1,
    paddingRight: rs(Spacing.md),
  },
  greeting: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    marginBottom: rs(2),
  },
  nameTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: "#1A1A1A",
    letterSpacing: -0.5,
  },
  avatarButton: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    ...Shadows.sm,
  },
  avatarImage: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
  },
  avatarFallback: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitial: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(18),
    color: "#FFFFFF",
  },
  statLine: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: rs(-4),
    marginBottom: rs(Spacing.xxl),
  },
});
