import LegalLinks from "@/components/paywall/LegalLinks";
import { BorderRadius, Colors, Fonts, Shadows } from "@/constants/theme";
import { identify, track } from "@/lib/analytics";
import { finalizePostAuth, syncOnboardingToAccount } from "@/lib/auth";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { markFunnelPurchased } from "@/lib/hooks/use-funnel-analytics";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useRestorePurchases } from "@/lib/hooks/use-restore-purchases";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import {
  DEMO_SCAN_PHOTO,
  getDemoAdjustments,
  getDemoScores,
} from "@/lib/onboarding-demo-scan";
import {
  getOnboardingProfile,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import {
  buildPurchaseContext,
  savePendingPurchase,
} from "@/lib/pending-purchase-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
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
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

type PlanId = "weekly" | "yearly";

const BENEFITS = [
  {
    icon: "scan-outline",
    title: "Scan anything you buy",
    detail: "Barcode or label, scored in seconds",
  },
  {
    icon: "shield-checkmark-outline",
    title: "Your allergies, checked first",
    detail: "Every label against your own list",
  },
  {
    icon: "swap-horizontal-outline",
    title: "A better swap when it scores low",
    detail: "Real products, not generic advice",
  },
  {
    icon: "cart-outline",
    title: "Your grocery trips, scored",
    detail: "Plus FDA recall checks on what you scan",
  },
] as const;

function PlanCard({
  title,
  price,
  detail,
  badge,
  selected,
  onPress,
}: {
  title: string;
  price: string;
  detail?: string;
  badge?: string | null;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.planCard, selected && styles.planCardSelected]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? (
          <Ionicons name="checkmark" size={rf(14)} color="#FFF" />
        ) : null}
      </View>
      <View style={styles.planText}>
        <View style={styles.planTitleRow}>
          <Text style={styles.planName}>{title}</Text>
          {badge ? (
            <View style={styles.planBadge}>
              <Text style={styles.planBadgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {detail ? <Text style={styles.planDetail}>{detail}</Text> : null}
      </View>
      <Text style={styles.planPrice}>{price}</Text>
    </TouchableOpacity>
  );
}

export default function TrialTimelineScreen() {
  const router = useRouter();
  const checkingAccess = usePaywallFunnelAccessGuard();
  const { restoring, handleRestore } = useRestorePurchases(router);
  useBlockBack();

  const offer = useSubscriptionOffer();
  const { weekly, yearly, eligibility, loading: packagesLoading } = offer;
  const [chosenPlan, setChosenPlan] = useState<PlanId>("yearly");
  const [purchasing, setPurchasing] = useState(false);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);

  useEffect(() => {
    void getOnboardingProfile().then(setProfile);
    void saveLocalPaywallFunnelStep("trial_timeline");
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await recordPaywallFunnelStep(user.id, "trial_timeline");
      }
    })();
  }, []);

  // A plan that isn't in the offering can't be selected, so what's on screen is always what's bought.
  const selectedPlan: PlanId =
    chosenPlan === "yearly" ? (yearly ? "yearly" : "weekly") : weekly ? "weekly" : "yearly";
  const selectedPackage = selectedPlan === "yearly" ? yearly : weekly;
  const trialDays = getFreeTrialDays(selectedPackage, eligibility);
  const planUnit = selectedPlan === "yearly" ? "year" : "week";
  const savings = yearlySavingsPercent(weekly, yearly);

  const scores = useMemo(() => getDemoScores(profile), [profile]);
  const hitCount = useMemo(
    () => getDemoAdjustments(profile).length,
    [profile],
  );
  const scoreChanged = scores.personal !== scores.generic;
  const personalTier = getScoreTier(scores.personal);

  const handleSelectPlan = (plan: PlanId) => {
    void Haptics.selectionAsync();
    track("subscription_option_selected", { plan });
    setChosenPlan(plan);
  };

  const handleStartTrial = useCallback(async () => {
    if (purchasing) return;

    track("purchase_started", {
      plan: selectedPlan,
      package_id: selectedPackage?.identifier ?? null,
      price: selectedPackage?.product.price ?? null,
      currency: selectedPackage?.product.currencyCode ?? null,
      trial_days: trialDays,
    });

    if (!isRevenueCatSupported()) {
      Alert.alert(
        "Purchases unavailable",
        "In-app purchases require a development build. Continuing to account setup.",
        [{ text: "OK", onPress: () => router.push("/create-account") }],
      );
      return;
    }

    if (!selectedPackage) {
      Alert.alert(
        "Plan unavailable",
        packagesLoading
          ? "Still loading plans. Please try again in a moment."
          : "We couldn't find an active plan. Check your RevenueCat offering setup.",
      );
      return;
    }

    setPurchasing(true);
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
        trial_days: trialDays,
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
      setPurchasing(false);
    }
  }, [
    purchasing,
    packagesLoading,
    selectedPackage,
    selectedPlan,
    trialDays,
    router,
  ]);

  if (checkingAccess) {
    return <View style={styles.accessCheck} />;
  }

  const plansMissing = !packagesLoading && !selectedPackage;
  const canRetry = plansMissing && isRevenueCatSupported();
  const price = selectedPackage?.product.priceString;

  const ctaLabel = canRetry
    ? "Try again"
    : trialDays
      ? `Start my ${trialDays}-day free trial`
      : price
        ? `Subscribe for ${price}/${planUnit}`
        : "Continue";

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.nav}>
        {router.canGoBack() ? (
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.navBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={rf(22)} color={Colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={styles.navBtn} />
        )}
        <TouchableOpacity
          onPress={() => void handleRestore()}
          disabled={restoring || purchasing}
          style={styles.navBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          {restoring ? (
            <ActivityIndicator size="small" color={Colors.textMuted} />
          ) : (
            <Text style={styles.restoreText}>Restore</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(320)}>
          <Text style={styles.headline}>
            That was one bar.{"\n"}
            <Text style={styles.headlineAccent}>
              Now scan the rest of your kitchen.
            </Text>
          </Text>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(70).duration(320)}
          style={styles.resultCard}
        >
          <Image
            source={DEMO_SCAN_PHOTO}
            style={styles.resultPhoto}
            contentFit="cover"
          />
          <View style={styles.resultText}>
            <Text style={styles.resultLabel}>Your first scan</Text>
            <Text style={styles.resultDetail}>
              {scoreChanged
                ? `${hitCount} ${hitCount === 1 ? "thing" : "things"} on the label hit your list`
                : "Nothing on the label hit your list"}
            </Text>
          </View>
          {scoreChanged ? (
            <Text style={styles.resultGeneric}>{scores.generic}</Text>
          ) : null}
          <View
            style={[
              styles.resultScore,
              {
                backgroundColor: personalTier.bg,
                borderColor: personalTier.accent,
              },
            ]}
          >
            <Text
              style={[styles.resultScoreText, { color: personalTier.color }]}
            >
              {scores.personal}
            </Text>
          </View>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(140).duration(320)}
          style={styles.benefits}
        >
          {BENEFITS.map((benefit) => (
            <View key={benefit.title} style={styles.benefitRow}>
              <View style={styles.benefitIcon}>
                <Ionicons
                  name={benefit.icon}
                  size={rf(18)}
                  color={Colors.primary}
                />
              </View>
              <View style={styles.benefitText}>
                <Text style={styles.benefitTitle}>{benefit.title}</Text>
                <Text style={styles.benefitDetail}>{benefit.detail}</Text>
              </View>
            </View>
          ))}
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(210).duration(320)}
          style={styles.plans}
          accessibilityRole="radiogroup"
        >
          {packagesLoading ? (
            <View style={styles.plansStatus}>
              <ActivityIndicator color={Colors.primary} />
            </View>
          ) : null}
          {yearly ? (
            <PlanCard
              title="Yearly"
              price={`${yearly.product.priceString}/year`}
              detail={`${weeklyEquivalent(yearly)}/week`}
              badge={savings ? `Save ${savings}%` : null}
              selected={selectedPlan === "yearly"}
              onPress={() => handleSelectPlan("yearly")}
            />
          ) : null}
          {weekly ? (
            <PlanCard
              title="Weekly"
              price={`${weekly.product.priceString}/week`}
              selected={selectedPlan === "weekly"}
              onPress={() => handleSelectPlan("weekly")}
            />
          ) : null}
          {plansMissing ? (
            <View style={styles.plansStatus}>
              <Text style={styles.plansStatusText}>
                We couldn&apos;t load your plans. Check your connection and try
                again.
              </Text>
            </View>
          ) : null}
        </Animated.View>

        {trialDays && price ? (
          <View style={styles.timeline}>
            <Text style={styles.timelineTitle}>How your trial works</Text>
            {[
              {
                icon: "lock-open-outline" as const,
                label: "Today",
                detail: "Full access starts. Nothing to pay.",
              },
              {
                icon: "notifications-outline" as const,
                label: "Before it ends",
                detail: "We'll remind you, if notifications are on.",
              },
              {
                icon: "card-outline" as const,
                label: dateAfterDays(trialDays),
                detail: `You're billed ${price}, unless you cancel first.`,
              },
            ].map((step) => (
              <View key={step.icon} style={styles.timelineRow}>
                <Ionicons
                  name={step.icon}
                  size={rf(18)}
                  color={Colors.primary}
                />
                <View style={styles.benefitText}>
                  <Text style={styles.benefitTitle}>{step.label}</Text>
                  <Text style={styles.benefitDetail}>{step.detail}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.legalDisclosure}>
          Payment is charged to your Apple ID at confirmation
          {trialDays ? ", or when the free trial ends" : ""}. Your subscription
          renews automatically unless cancelled at least 24 hours before the end
          of the current period. Manage or cancel anytime in your Apple ID
          account settings.
        </Text>
        <LegalLinks />
        <TouchableOpacity
          style={styles.signIn}
          onPress={() => {
            track("paywall_sign_in_clicked");
            router.push("/create-account");
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.signInText}>
            Already have an account? Sign in
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <View style={styles.bottomZone}>
        {selectedPackage ? (
          <Text style={styles.dueToday}>
            Due today:{" "}
            <Text style={styles.dueTodayAmount}>
              {trialDays ? zeroPrice(selectedPackage) : price}
            </Text>
          </Text>
        ) : null}
        <TouchableOpacity
          style={[
            styles.primaryBtn,
            (purchasing || packagesLoading) && styles.primaryBtnDisabled,
          ]}
          onPress={() => {
            if (canRetry) {
              offer.reload();
              return;
            }
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            void handleStartTrial();
          }}
          disabled={purchasing || packagesLoading}
          activeOpacity={0.85}
        >
          {purchasing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>{ctaLabel}</Text>
          )}
        </TouchableOpacity>
        {price ? (
          <Text style={styles.pricing}>
            {trialDays
              ? `${trialDays} days free, then ${price}/${planUnit}. Cancel anytime.`
              : `Renews at ${price}/${planUnit}. Cancel anytime.`}
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  accessCheck: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: rs(16),
    paddingTop: rs(4),
  },
  navBtn: {
    padding: rs(8),
    minWidth: rs(40),
    alignItems: "center",
  },
  restoreText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(24),
    paddingTop: rs(4),
    paddingBottom: rs(20),
  },
  headline: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(27),
    lineHeight: rf(33),
    letterSpacing: -0.6,
    color: Colors.text,
  },
  headlineAccent: {
    color: Colors.primary,
  },
  resultCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    marginTop: rs(16),
    padding: rs(12),
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.backgroundWhite,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  resultPhoto: {
    width: rs(44),
    height: rs(56),
    borderRadius: rs(8),
  },
  resultText: {
    flex: 1,
    minWidth: 0,
  },
  resultLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: Colors.text,
  },
  resultDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: Colors.textSecondary,
    marginTop: rs(2),
  },
  resultGeneric: {
    fontFamily: Fonts.scoreNumber,
    fontSize: rf(16),
    color: Colors.textMuted,
    textDecorationLine: "line-through",
  },
  resultScore: {
    width: rs(46),
    height: rs(46),
    borderRadius: rs(23),
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  resultScoreText: {
    fontFamily: Fonts.scoreNumber,
    fontSize: rf(18),
  },
  benefits: {
    marginTop: rs(18),
    gap: rs(12),
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
  },
  benefitIcon: {
    width: rs(34),
    height: rs(34),
    borderRadius: rs(10),
    backgroundColor: `${Colors.primary}12`,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: {
    flex: 1,
    minWidth: 0,
  },
  benefitTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: Colors.text,
  },
  benefitDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: Colors.textSecondary,
  },
  plans: {
    marginTop: rs(20),
    gap: rs(10),
  },
  plansStatus: {
    minHeight: rs(64),
    alignItems: "center",
    justifyContent: "center",
  },
  plansStatusText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: Colors.textSecondary,
    textAlign: "center",
  },
  planCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    minHeight: rs(64),
    paddingVertical: rs(12),
    paddingHorizontal: rs(14),
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.backgroundWhite,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  planCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}0A`,
  },
  radio: {
    width: rs(22),
    height: rs(22),
    borderRadius: rs(11),
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  planText: {
    flex: 1,
    minWidth: 0,
  },
  planTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
  },
  planName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: Colors.text,
  },
  planBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: rs(7),
    paddingVertical: rs(2),
    borderRadius: rs(6),
  },
  planBadgeText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(11),
    color: "#FFFFFF",
  },
  planDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    marginTop: rs(1),
  },
  planPrice: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: Colors.text,
  },
  timeline: {
    marginTop: rs(24),
    gap: rs(12),
  },
  timelineTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: Colors.text,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
  },
  legalDisclosure: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    lineHeight: rf(17),
    color: Colors.textMuted,
    textAlign: "center",
    marginTop: rs(24),
    marginBottom: rs(12),
  },
  signIn: {
    alignSelf: "center",
    marginTop: rs(14),
  },
  signInText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
  },
  bottomZone: {
    paddingHorizontal: rs(24),
    paddingTop: rs(10),
    paddingBottom: rs(10),
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  dueToday: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    marginBottom: rs(8),
  },
  dueTodayAmount: {
    fontFamily: Fonts.cardTitle,
    color: Colors.text,
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    minHeight: rs(54),
    paddingHorizontal: rs(20),
    borderRadius: BorderRadius.lg,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.md,
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(17),
    color: "#FFFFFF",
  },
  pricing: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    marginTop: rs(8),
    textAlign: "center",
  },
});
