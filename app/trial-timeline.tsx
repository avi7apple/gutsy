import { HowScoresLink } from "@/components/onboarding/HowScoresSheet";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { finalizePostAuth, syncOnboardingToAccount } from "@/lib/auth";
import { identify, track } from "@/lib/analytics";
import { markFunnelPurchased } from "@/lib/hooks/use-funnel-analytics";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useRestorePurchases } from "@/lib/hooks/use-restore-purchases";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { getNotificationPermissionStatus } from "@/lib/notification-permissions";
import {
  DEMO_SCAN_PHOTO,
  getDemoScores,
  getDemoSwap,
} from "@/lib/onboarding-demo-scan";
import {
  getFirstScanSummary,
  getOnboardingProfile,
  type FirstScanSummary,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import {
  buildPurchaseContext,
  savePendingPurchase,
} from "@/lib/pending-purchase-storage";
import {
  getRevenueCatEntitlementId,
  isRevenueCatPurchaseCancelled,
  isRevenueCatSupported,
  logInRevenueCatUser,
  purchaseRevenueCatPackage,
} from "@/lib/revenuecat";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import {
  linkRevenueCatSubscriptionForUser,
  recordPaywallFunnelStep,
} from "@/lib/subscription-access";
import {
  dateAfterDays,
  getFreeTrialDays,
  weeklyEquivalent,
  yearlySavingsPercent,
  zeroPrice,
} from "@/lib/subscription-offer";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = "#FAF8F3";
const PRIMARY = "#325C3A";

type PlanId = "weekly" | "yearly";

const BENEFITS = [
  "Scores checked against your allergies and sensitivities",
  "Flagged ingredients explained in plain language",
  "Better picks side by side, whenever we find one",
];

/** "November 8, 2026" → "Nov 8", for the narrow trial strip. */
function shortDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function PlanCard({
  selected,
  title,
  price,
  detail,
  badge,
  onPress,
}: {
  selected: boolean;
  title: string;
  price: string;
  detail: string;
  badge?: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.plan, selected && styles.planSelected]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <Ionicons name="checkmark" size={rf(14)} color="#FFFFFF" /> : null}
      </View>
      <View style={styles.planText}>
        <View style={styles.planTitleRow}>
          <Text style={styles.planTitle}>{title}</Text>
          {badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.planDetail}>{detail}</Text>
      </View>
      <Text style={styles.planPrice}>{price}</Text>
    </Pressable>
  );
}

/**
 * The paywall. It leads with what the user just saw for themselves, puts the
 * amount actually billed first, and takes every price and trial from the live
 * offer, so what's on screen is what the App Store charges.
 */
export default function TrialTimelineScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const checkingAccess = usePaywallFunnelAccessGuard();
  const { restoring, handleRestore } = useRestorePurchases(router);
  const { loading, weekly, yearly, eligibility, reload } = useSubscriptionOffer();
  useBlockBack();

  const [chosenPlan, setChosenPlan] = useState<PlanId>("yearly");
  const [purchasing, setPurchasing] = useState(false);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [remindersOn, setRemindersOn] = useState(false);
  const [firstScan, setFirstScan] = useState<FirstScanSummary | null>(null);
  // State updates land a render late; a second tap in that gap must not reach StoreKit.
  const purchaseLock = useRef(false);

  useEffect(() => {
    void saveLocalPaywallFunnelStep("trial_timeline");
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) await recordPaywallFunnelStep(user.id, "trial_timeline");
    })();
    getOnboardingProfile().then(setProfile);
    getFirstScanSummary().then(setFirstScan);
    getNotificationPermissionStatus().then((status) => setRemindersOn(status === "granted"));
  }, []);

  // Never show a plan the store didn't return, and never buy a different one than is selected.
  const plan: PlanId =
    chosenPlan === "yearly" ? (yearly || !weekly ? "yearly" : "weekly") : weekly || !yearly ? "weekly" : "yearly";
  const selectedPackage = plan === "yearly" ? yearly : weekly;
  const trialDays = getFreeTrialDays(selectedPackage, eligibility);
  const yearlyTrialDays = getFreeTrialDays(yearly, eligibility);
  const savings = yearlySavingsPercent(weekly, yearly);
  const offerFailed = !loading && isRevenueCatSupported() && !yearly && !weekly;

  useEffect(() => {
    if (offerFailed) track("paywall_offer_failed");
  }, [offerFailed]);

  const scores = useMemo(() => getDemoScores(profile), [profile]);
  const swap = useMemo(() => (profile ? getDemoSwap(profile) : null), [profile]);
  const swapScore = swap ? Math.round(swap.scores.gut_score) : null;

  const handleSelect = (next: PlanId) => {
    if (next === plan) return;
    if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
    track("subscription_option_selected", { plan: next });
    setChosenPlan(next);
  };

  const handleBack = () => {
    if (!purchasing && router.canGoBack()) router.back();
  };

  const handleStartTrial = useCallback(async () => {
    if (purchaseLock.current) return;

    if (!isRevenueCatSupported()) {
      Alert.alert(
        "Purchases unavailable",
        "In-app purchases require a development build. Continuing to account setup.",
        [{ text: "OK", onPress: () => router.push("/create-account") }],
      );
      return;
    }

    if (!selectedPackage) return;

    purchaseLock.current = true;
    setPurchasing(true);
    const selectedPlan = plan;
    track("purchase_started", {
      plan: selectedPlan,
      package_id: selectedPackage.identifier,
      price: selectedPackage.product.price,
      currency: selectedPackage.product.currencyCode,
      trial_days: trialDays,
    });
    try {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      // Link RC to Supabase before purchase so the transaction isn't stranded
      // on an anonymous App User ID.
      if (authUser && isRevenueCatSupported()) {
        await logInRevenueCatUser(authUser.id);
        identify(authUser.id);
      }

      const purchaseInfo = await purchaseRevenueCatPackage(selectedPackage);
      if (!purchaseInfo) {
        throw new Error("We couldn't complete the purchase. Please try again.");
      }

      markFunnelPurchased();
      track("purchase_completed", {
        plan: selectedPlan,
        package_id: selectedPackage.identifier,
        price: selectedPackage.product.price,
        currency: selectedPackage.product.currencyCode,
      });

      const purchaseContext = buildPurchaseContext(
        selectedPackage,
        purchaseInfo,
      );

      await savePendingPurchase(purchaseInfo, purchaseContext);

      const entitlementId = getRevenueCatEntitlementId() ?? "pro";
      const diagEnt = purchaseInfo?.entitlements?.active?.[entitlementId];
      console.log("[RC-DIAG] post-purchase entitlement", {
        entitlementId,
        packageId: selectedPackage.identifier,
        productId: selectedPackage.product.identifier,
        productPrice: selectedPackage.product.price,
        productCurrency: selectedPackage.product.currencyCode,
        hasIntroPrice: Boolean(selectedPackage.product.introPrice),
        introPrice: selectedPackage.product.introPrice,
        entActive: Boolean(diagEnt),
        entIdentifier: diagEnt?.identifier ?? null,
        periodType: diagEnt?.periodType ?? null,
        willRenew: diagEnt?.willRenew ?? null,
        originalPurchaseDate: diagEnt?.originalPurchaseDate ?? null,
        latestPurchaseDate: diagEnt?.latestPurchaseDate ?? null,
        expirationDate: diagEnt?.expirationDate ?? null,
        store: diagEnt?.store ?? null,
        productIdOnEnt: diagEnt?.productIdentifier ?? null,
        originalAppUserId: purchaseInfo?.originalAppUserId ?? null,
      });

      if (!authUser) {
        await saveLocalPaywallFunnelStep("create_account");
        router.push("/create-account");
        return;
      }

      await syncOnboardingToAccount();

      const unlocked = await linkRevenueCatSubscriptionForUser(authUser.id, {
        allowDemotion: false,
      });
      if (unlocked) {
        await recordPaywallFunnelStep(authUser.id, "purchase_completed");
        router.replace("/(tabs)" as any);
        return;
      }

      await finalizePostAuth(router);
    } catch (err) {
      if (isRevenueCatPurchaseCancelled(err)) {
        track("purchase_cancelled", { plan: selectedPlan });
        return;
      }
      track("purchase_failed", {
        plan: selectedPlan,
        reason: err instanceof Error ? err.message : String(err),
      });
      Alert.alert(
        "Purchase failed",
        err instanceof Error ? err.message : "Please try again in a moment.",
      );
    } finally {
      purchaseLock.current = false;
      setPurchasing(false);
    }
  }, [plan, selectedPackage, trialDays, router]);

  if (checkingAccess) {
    return <View style={styles.container} />;
  }

  const price = selectedPackage?.product.priceString ?? "";
  const period = plan === "yearly" ? "year" : "week";
  const ctaTitle = trialDays
    ? `Start My ${trialDays}-Day Free Trial`
    : plan === "yearly"
      ? "Start Yearly Plan"
      : "Start Weekly Plan";
  const ctaCaption = !selectedPackage
    ? ""
    : trialDays
      ? `${zeroPrice(selectedPackage)} today, then ${price} a ${period} from ${shortDate(trialDays)}`
      : `${price} today, then every ${period} until you cancel`;
  const legal = !selectedPackage
    ? ""
    : trialDays
      ? `Your free trial ends on ${dateAfterDays(trialDays)}. ${price} is then charged to your Apple ID unless you cancel at least 24 hours before. It renews every ${period} at ${price} unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings.`
      : `${price} is charged to your Apple ID when you confirm. It renews every ${period} at ${price} unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings.`;

  const enter = (delay: number) =>
    FadeInDown.delay(delay).duration(400).reduceMotion(ReduceMotion.System);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + rs(6) }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.nav}>
          {router.canGoBack() ? (
            <Pressable
              onPress={handleBack}
              disabled={purchasing}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={rf(24)} color="#2E2E2E" />
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            onPress={() => void handleRestore()}
            disabled={restoring || purchasing}
            hitSlop={12}
            accessibilityRole="button"
          >
            {restoring ? (
              <ActivityIndicator size="small" color={PRIMARY} />
            ) : (
              <Text style={styles.restore}>Restore</Text>
            )}
          </Pressable>
        </View>

        <Animated.View entering={enter(0)}>
          <Text style={styles.title}>Every food you buy, checked against you.</Text>
        </Animated.View>

        {firstScan ? (
          <Animated.View entering={enter(80)} style={styles.proof}>
            {firstScan.imageUrl ? (
              <Image source={{ uri: firstScan.imageUrl }} style={styles.proofPhoto} resizeMode="cover" />
            ) : null}
            <View style={styles.proofText}>
              <Text style={styles.proofTitle}>Your first scan</Text>
              <Text style={styles.proofBody} numberOfLines={1}>
                {firstScan.name}
              </Text>
            </View>
            <Text style={[styles.proofScore, { color: getScoreTier(firstScan.score).text }]}>
              {firstScan.score}
            </Text>
          </Animated.View>
        ) : swapScore !== null ? (
          <Animated.View entering={enter(80)} style={styles.proof}>
            <Image source={DEMO_SCAN_PHOTO} style={styles.proofPhoto} resizeMode="cover" />
            <View style={styles.proofText}>
              <Text style={styles.proofTitle}>Your protein bar</Text>
              <Text style={styles.proofBody} numberOfLines={1}>
                Your swap: {swap?.product.name}
              </Text>
            </View>
            <View style={styles.proofScores}>
              <Text style={[styles.proofScore, { color: getScoreTier(scores.personal).text }]}>
                {scores.personal}
              </Text>
              <Ionicons name="arrow-forward" size={rf(14)} color={ScanResultColors.textSecondary} />
              <Text style={[styles.proofScore, { color: getScoreTier(swapScore).text }]}>
                {swapScore}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(160)} style={styles.benefits}>
          {BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefit}>
              <Ionicons name="checkmark-circle" size={rf(19)} color={PRIMARY} />
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={enter(240)} style={styles.plans}>
          {loading ? (
            <View style={styles.planState}>
              <ActivityIndicator color={PRIMARY} />
            </View>
          ) : offerFailed ? (
            <View style={styles.planState}>
              <Text style={styles.planStateTitle}>We couldn&apos;t load the plans</Text>
              <Text style={styles.planStateBody}>Check your connection and try again.</Text>
              <Pressable
                onPress={() => {
                  track("paywall_offer_retry");
                  reload();
                }}
                hitSlop={8}
                style={styles.retry}
                accessibilityRole="button"
              >
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {yearly ? (
                <PlanCard
                  selected={plan === "yearly"}
                  title="Yearly"
                  price={`${yearly.product.priceString}/year`}
                  detail={`${weeklyEquivalent(yearly)}/week${savings ? ` · Save ${savings}%` : ""}`}
                  badge={yearlyTrialDays ? `${yearlyTrialDays} days free` : null}
                  onPress={() => handleSelect("yearly")}
                />
              ) : null}
              {weekly ? (
                <PlanCard
                  selected={plan === "weekly"}
                  title="Weekly"
                  price={`${weekly.product.priceString}/week`}
                  detail={getFreeTrialDays(weekly, eligibility) ? "Billed weekly after your trial" : "Billed weekly, no free trial"}
                  onPress={() => handleSelect("weekly")}
                />
              ) : null}
            </>
          )}
        </Animated.View>

        {trialDays && selectedPackage ? (
          <Animated.View entering={enter(320)} style={styles.strip}>
            <View style={styles.stripItem}>
              <Text style={styles.stripValue}>{zeroPrice(selectedPackage)}</Text>
              <Text style={styles.stripLabel}>Today</Text>
            </View>
            {remindersOn ? (
              <View style={styles.stripItem}>
                <Ionicons name="notifications-outline" size={rf(17)} color={PRIMARY} />
                <Text style={styles.stripLabel}>Reminder {shortDate(trialDays - 1)}</Text>
              </View>
            ) : null}
            <View style={styles.stripItem}>
              <Text style={styles.stripValue}>{price}</Text>
              <Text style={styles.stripLabel}>{shortDate(trialDays)}</Text>
            </View>
          </Animated.View>
        ) : null}

        <Text style={styles.legal}>{legal}</Text>
        <View style={styles.links}>
          <HowScoresLink source="paywall" />
          <Pressable onPress={() => router.push("/profile/terms-of-use" as Href)} hitSlop={8}>
            <Text style={styles.link}>Terms</Text>
          </Pressable>
          <Pressable onPress={() => router.push("/profile/privacy" as Href)} hitSlop={8}>
            <Text style={styles.link}>Privacy</Text>
          </Pressable>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: rs(10) + insets.bottom }]}>
        <Pressable
          onPress={() => void handleStartTrial()}
          disabled={purchasing || restoring || loading || offerFailed}
          style={({ pressed }) => [
            styles.cta,
            (loading || offerFailed) && styles.ctaDisabled,
            pressed && styles.ctaPressed,
          ]}
          accessibilityRole="button"
        >
          {purchasing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText}>{ctaTitle}</Text>
          )}
        </Pressable>
        {ctaCaption ? <Text style={styles.ctaCaption}>{ctaCaption}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  content: { paddingHorizontal: rs(20), paddingBottom: rs(16), gap: rs(14) },
  nav: {
    minHeight: rs(32),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  restore: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: PRIMARY },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(31),
    lineHeight: rf(37),
    letterSpacing: -0.8,
    color: "#2E2E2E",
  },
  proof: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    padding: rs(10),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  proofPhoto: { width: rs(40), height: rs(50), borderRadius: rs(8) },
  proofText: { flex: 1, minWidth: 0, gap: rs(1) },
  proofTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(14.5), color: "#2E2E2E" },
  proofBody: { fontFamily: Fonts.body, fontSize: rf(12.5), color: ScanResultColors.textSecondary },
  proofScores: { flexDirection: "row", alignItems: "center", gap: rs(5) },
  proofScore: { fontFamily: Fonts.pageTitle, fontSize: rf(21) },
  benefits: { gap: rs(8) },
  benefit: { flexDirection: "row", alignItems: "flex-start", gap: rs(9) },
  benefitText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(20),
    color: "#2E2E2E",
  },
  plans: { gap: rs(10) },
  plan: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingVertical: rs(13),
    paddingHorizontal: rs(13),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: ScanResultColors.border,
  },
  planSelected: { borderColor: PRIMARY, backgroundColor: "#F4F6EC" },
  radio: {
    width: rs(22),
    height: rs(22),
    borderRadius: rs(11),
    borderWidth: 2,
    borderColor: "#CBD2C6",
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: PRIMARY, backgroundColor: PRIMARY },
  planText: { flex: 1, minWidth: 0, gap: rs(2) },
  planTitleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: rs(6) },
  planTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: "#2E2E2E" },
  badge: {
    paddingHorizontal: rs(7),
    paddingVertical: rs(2),
    borderRadius: rs(8),
    backgroundColor: PRIMARY,
  },
  badgeText: { fontFamily: Fonts.cardTitle, fontSize: rf(11), color: "#FFFFFF" },
  planDetail: { fontFamily: Fonts.body, fontSize: rf(12.5), color: ScanResultColors.textSecondary },
  planPrice: { fontFamily: Fonts.cardTitle, fontSize: rf(16.5), color: "#2E2E2E" },
  planState: {
    minHeight: rs(120),
    alignItems: "center",
    justifyContent: "center",
    gap: rs(4),
    padding: rs(16),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  planStateTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: "#2E2E2E" },
  planStateBody: { fontFamily: Fonts.body, fontSize: rf(14), color: ScanResultColors.textSecondary },
  retry: { marginTop: rs(8) },
  retryText: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: PRIMARY },
  strip: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: rs(8) },
  stripItem: { flex: 1, alignItems: "center", gap: rs(2) },
  stripValue: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: "#2E2E2E" },
  stripLabel: { fontFamily: Fonts.body, fontSize: rf(12.5), color: ScanResultColors.textSecondary },
  legal: {
    fontFamily: Fonts.body,
    fontSize: rf(11.5),
    lineHeight: rf(16),
    textAlign: "center",
    color: ScanResultColors.textSecondary,
  },
  links: { flexDirection: "row", justifyContent: "center", gap: rs(18) },
  link: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    color: ScanResultColors.textSecondary,
    textDecorationLine: "underline",
  },
  footer: {
    paddingHorizontal: rs(20),
    paddingTop: rs(10),
    backgroundColor: BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ScanResultColors.border,
  },
  cta: {
    height: rs(54),
    borderRadius: rs(27),
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaDisabled: { backgroundColor: "#A8B8AD" },
  ctaPressed: { opacity: 0.85 },
  ctaText: { fontFamily: Fonts.cardTitle, fontSize: rf(17), color: "#FFFFFF" },
  ctaCaption: {
    marginTop: rs(8),
    textAlign: "center",
    fontFamily: Fonts.body,
    fontSize: rf(12.5),
    color: ScanResultColors.textSecondary,
  },
});
