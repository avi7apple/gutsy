import { useCartBarSpace } from "@/components/trip/CartBar";
import { FadeIn, Shimmer, ShimmerCircle } from "@/components/SkeletonCard";
import { CartSummaryCard } from "@/components/home/CartSummaryCard";
import { RecallStoriesRow } from "@/components/home/RecallStoriesRow";
import { SwapNextTimeSection } from "@/components/home/SwapNextTimeSection";
import { HomeRecentProductsSection } from "@/components/home/HomeRecentProductsSection";
import { NotificationPreferencesPrompt } from "@/components/home/NotificationPreferencesPrompt";
import { getNotificationPrefsPrompted } from "@/lib/profile-settings";
import { Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { useAuthUserQuery } from "@/lib/hooks/use-auth-user-query";
import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import { useRecentScans } from "@/lib/hooks/use-recent-scans-query";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { listHauls, syncHauls } from "@/lib/haul/haul-store";
import type { Haul } from "@/lib/haul/types";
import { buildCartReceipt, pickSwapCandidates } from "@/lib/home-cart";
import { useRecallStories } from "@/lib/hooks/use-recall-stories";
import { warmDiscoverScores } from "@/lib/hooks/use-discover-shelves";
import { useSwapSuggestions } from "@/lib/hooks/use-swap-suggestions";
import { setOpenRecallStories } from "@/lib/recall-stories";
import { startTrip } from "@/lib/trip/trip-store";
import { openCartSheet } from "@/lib/trip/cart-sheet-state";
import { gotItems } from "@/lib/trip/trip-logic";
import { useActiveTrip } from "@/lib/trip/use-active-trip";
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
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const HOME_BG = "#FAF8F3";
const CARD_BG = "#FFFFFF";
const CARD_BORDER = "rgba(0,0,0,0.06)";
const SECTION_PADDING_H = rs(24);

/** No comma: the caller adds one when a name follows. */
function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function HomeScreen() {
  const cartBarSpace = useCartBarSpace();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile: authProfile, user, isLoading: isAuthLoading } = useAuthUserQuery();

  const {
    data: recentScans,
    refetch: refetchRecentScans,
    isLoading: isRecentScansLoading,
    isFetching: isRecentScansFetching,
  } = useRecentScans(5, user?.id);

  const { refresh: refreshPaidAccess } = usePaidAccess();
  const {
    stories: recallStories,
    isLoading: isRecallStoriesLoading,
    refetch: refetchRecallStories,
  } = useRecallStories(user?.id);
  const activeTrip = useActiveTrip();
  const [hauls, setHauls] = React.useState<Haul[]>([]);
  const [isHaulsLoading, setIsHaulsLoading] = React.useState(true);
  const reloadHauls = useCallback((force = false) => {
    void listHauls().then((result) => {
      setHauls(result);
      setIsHaulsLoading(false);
    });
    // Hauls saved on another phone (or before a reinstall) come from the account.
    void syncHauls({ force }).then((changed) => {
      if (changed) void listHauls().then(setHauls);
    });
  }, []);
  const receipt = useMemo(() => buildCartReceipt(hauls), [hauls]);
  const swapCandidates = useMemo(() => pickSwapCandidates(hauls), [hauls]);
  const { data: swapSuggestions, isLoading: isSwapsLoading } = useSwapSuggestions(swapCandidates);
  const goalSwap = swapSuggestions?.find((s) => s.candidate.inLatestTrip) ?? null;
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [showNotificationPrompt, setShowNotificationPrompt] = React.useState(false);

  // One-time prompt, right after signup, asking which reminders the user
  // wants — moved off the paywall funnel so that flow stays uninterrupted.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    getNotificationPrefsPrompted(user.id).then((prompted) => {
      if (!cancelled && !prompted) setShowNotificationPrompt(true);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const firstName = authProfile.firstName;
  const avatarUrl = authProfile.avatarUrl;
  const hasAuthUser = Boolean(user?.id);
  const scans = recentScans ?? [];

  const showRecentSkeleton =
    isRecentScansLoading || (isRecentScansFetching && scans.length === 0);

  // The user's own things (name, cart, recent scans) come in together. Recalls and
  // swaps depend on outside services that can take many seconds, so they keep their
  // own placeholders instead of holding the whole page back.
  const isHomeReady = !isAuthLoading && !showRecentSkeleton && !isHaulsLoading;

  // Once the screen has shown real content, later refreshes (pull-to-refresh,
  // refocus) use the sections' own empty/loaded states and the pull spinner
  // instead of bringing the full skeleton back — so re-opening the tab never
  // looks like a first load again.
  const [hasShownHome, setHasShownHome] = React.useState(false);
  useEffect(() => {
    if (isHomeReady) setHasShownHome(true);
  }, [isHomeReady]);
  const sectionLoading = !hasShownHome && !isHomeReady;

  useEffect(() => {
    if (!hasShownHome) return;
    const t = setTimeout(() => void warmDiscoverScores(), 800);
    return () => clearTimeout(t);
  }, [hasShownHome]);

  useFocusEffect(
    useCallback(() => {
      refetchRecentScans();
      reloadHauls();
      void refreshPaidAccess();
    }, [refetchRecentScans, reloadHauls, refreshPaidAccess]),
  );

  useEffect(() => {
    if (
      isRefreshing &&
      !isRecentScansLoading
    ) {
      setIsRefreshing(false);
    }
  }, [isRefreshing, isRecentScansLoading]);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    refetchRecentScans();
    void refetchRecallStories();
    reloadHauls(true);
    void refreshPaidAccess();
  }, [refetchRecentScans, refetchRecallStories, reloadHauls, refreshPaidAccess]);

  const headerOpacity = useSharedValue(0);
  const headerTranslateY = useSharedValue(16);

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.ease) });
    headerTranslateY.value = withTiming(0, { duration: 500, easing: Easing.out(Easing.ease) });
  }, [headerOpacity, headerTranslateY]);

  const headerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerTranslateY.value }],
  }));

  const goToScan = () => router.push("/(tabs)/scan");
  const goToProfile = () => router.push("/(tabs)/profile");
  const goToHistory = () => router.push("/(tabs)/history?segment=scans" as never);

  const openRecallStories = (index: number) => {
    setOpenRecallStories(recallStories);
    router.push({ pathname: "/recall-stories", params: { start: String(index) } });
  };

  const openHaul = () => {
    if (receipt) router.push({ pathname: "/haul", params: { id: receipt.haul.id } });
  };

  const handleTripPress = async () => {
    if (activeTrip) {
      openCartSheet("index", gotItems(activeTrip).length);
      return;
    }
    await startTrip("home");
    goToScan();
  };

  // Browsing a product from Home (cart, swaps) isn't a scan, so it must not land in Recent scans.
  const openProduct = (barcode: string) =>
    router.push(`/scan-result?barcode=${encodeURIComponent(barcode)}&viewOnly=1`);

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: HOME_BG }]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: rs(120) + cartBarSpace }]}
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
            {sectionLoading || firstName ? (
              <Text style={styles.greeting}>{getTimeGreeting()},</Text>
            ) : null}
            {sectionLoading ? (
              <Shimmer width={rs(120)} height={rf(28)} borderRadius={rs(8)} style={styles.nameShimmer} />
            ) : (
              <FadeIn visible={true}>
                <Text style={styles.nameTitle}>{firstName || getTimeGreeting()}</Text>
              </FadeIn>
            )}
          </View>
          <TouchableOpacity
            style={styles.avatarButton}
            onPress={goToProfile}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {sectionLoading ? (
              <ShimmerCircle size={rs(44)} />
            ) : avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarFallback}>
                {firstName ? (
                  <Text style={styles.avatarInitial}>{firstName.charAt(0).toUpperCase()}</Text>
                ) : (
                  <Ionicons name="person" size={rp(20)} color="#FFFFFF" />
                )}
              </View>
            )}
          </TouchableOpacity>
        </Animated.View>

        <RecallStoriesRow
          stories={recallStories}
          loading={sectionLoading || (isRecallStoriesLoading && recallStories.length === 0)}
          onOpen={openRecallStories}
          revealDelay={0}
        />

        <CartSummaryCard
          receipt={receipt}
          loading={sectionLoading}
          goalSwap={goalSwap}
          tripActive={Boolean(activeTrip)}
          onOpenTrip={openHaul}
          onShare={openHaul}
          onSeeTrips={() => router.push("/(tabs)/history?segment=shopping" as never)}
          onStartTrip={() => void handleTripPress()}
          onOpenSwap={openProduct}
          onOpenProduct={openProduct}
          revealDelay={60}
        />

        <SwapNextTimeSection
          suggestions={swapSuggestions ?? []}
          loading={sectionLoading || (isSwapsLoading && swapCandidates.length > 0)}
          onOpenProduct={openProduct}
          revealDelay={120}
        />

        <HomeRecentProductsSection
          scans={scans}
          loading={sectionLoading}
          onPressScan={(id) => router.push(`/scan-result?id=${id}`)}
          onSeeAll={goToHistory}
          onScanPress={goToScan}
          revealDelay={180}
        />
      </ScrollView>
      {user?.id ? (
        <NotificationPreferencesPrompt
          visible={showNotificationPrompt}
          userId={user.id}
          onDone={() => setShowNotificationPrompt(false)}
        />
      ) : null}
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
    letterSpacing: rp(-0.5),
  },
  nameShimmer: {
    marginTop: rs(4),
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
});
