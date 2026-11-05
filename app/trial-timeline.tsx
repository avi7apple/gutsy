import { BorderRadius, Colors, Fonts, Shadows } from "@/constants/theme";
import { finalizePostAuth, syncOnboardingToAccount } from "@/lib/auth";
import { identify, track } from "@/lib/analytics";
import { markFunnelPurchased } from "@/lib/hooks/use-funnel-analytics";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { useRestorePurchases } from "@/lib/hooks/use-restore-purchases";
import {
  getRevenueCatEntitlementId,
  getRevenueCatOfferings,
  isRevenueCatPurchaseCancelled,
  isRevenueCatSupported,
  logInRevenueCatUser,
  purchaseRevenueCatPackage,
  type RevenueCatPackage,
} from "@/lib/revenuecat";
import {
  buildPurchaseContext,
  savePendingPurchase,
} from "@/lib/pending-purchase-storage";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import {
  linkRevenueCatSubscriptionForUser,
  recordPaywallFunnelStep,
} from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

// ─── Scaling system ────────────────────────────────────────────────────────────
// Design baseline: iPhone 14 Pro Max (430pt width).
// All values scale linearly with screen width so the layout looks identical
// on every device — just proportionally smaller on narrower screens.
const { width: SCREEN_W } = Dimensions.get("window");
const BASE_W = 430;
const SCALE = Math.min(SCREEN_W / BASE_W, 1);

/** Scale a spacing/size value */
const s = (v: number) => Math.round(v * SCALE);
/** Scale a font size */
const f = (v: number) => Math.round(v * SCALE);

// ─── Design tokens (at 430px baseline) ────────────────────────────────────────
const NODE_ROW_HEIGHT = s(100);
const NODE_CIRCLE_SIZE = s(50);
const TRACK_HEIGHT = NODE_ROW_HEIGHT * 2;
const FILL_DURATION = 400;
const FILL_PAUSE = 400;

const TIMELINE_NODES = [
  {
    icon: "lock-open-outline",
    label: "Today",
    description:
      "Scan your first product. Discover what's really in the foods you eat every day.",
    isAccentWhenActive: true,
  },
  {
    icon: "notifications-outline",
    label: "In 2 Days — Reminder",
    description:
      "We'll remind you before your trial ends. Most users find 2–3 ingredients to cut by now.",
    isAccentWhenActive: true,
  },
  {
    icon: "star-outline",
    label: "In 3 Days — Billing Starts",
    description: "", // filled with dynamic date below
    isAccentWhenActive: false,
  },
] as const;

function getBillingDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

type PlanId = "weekly" | "yearly";

/** Fallback trial length shown only before RevenueCat's real offering has loaded — never what's charged. */
const DEFAULT_TRIAL_DAYS = 3;

function formatMoney(amount: number, currencyCode?: string | null): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currencyCode || "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

/** Weekly-equivalent of an annual package's real price — math on the real number, never a hardcoded figure. */
function weeklyEquivalentLabel(pkg: RevenueCatPackage | null): string | null {
  if (!pkg) return null;
  return formatMoney(pkg.product.price / 52, pkg.product.currencyCode);
}

/** Trial length in days, only when RevenueCat's own intro offer is actually in whole days. */
function introOfferDays(pkg: RevenueCatPackage | null): number | null {
  const intro = pkg?.product.introPrice;
  if (!intro || intro.periodUnit?.toUpperCase() !== "DAY") return null;
  return intro.periodNumberOfUnits * intro.cycles;
}

/** Whether the package's intro offer is free (vs. a discounted paid intro price). */
function isFreeTrialOffer(pkg: RevenueCatPackage | null): boolean {
  return Boolean(pkg?.product.introPrice && pkg.product.introPrice.price === 0);
}

const WEEKLY_FEATURES = [
  {
    title: "Unlimited product scans",
    description:
      "Get instant ingredient analysis on any packaged food, drink, or snack.",
  },
  {
    title: "Personalized health scores",
    description:
      "Tuned to your gut profile so you know exactly what to eat and avoid.",
  },
  {
    title: "Better alternatives, instantly",
    description:
      "Every scan shows you a healthier swap that works for your goals.",
  },
] as const;

export default function TrialTimelineScreen() {
  const router = useRouter();
  const [selectedPlan, setSelectedPlan] = useState<PlanId>("yearly");
  const checkingAccess = usePaywallFunnelAccessGuard();
  const { restoring, handleRestore } = useRestorePurchases(router);
  useBlockBack();

  const [packages, setPackages] = useState<RevenueCatPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);

  const fillProgress = useSharedValue(0);

  useEffect(() => {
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

  useEffect(() => {
    fillProgress.value = withSequence(
      withTiming(1 / 3, { duration: FILL_DURATION }),
      withDelay(FILL_PAUSE, withTiming(2 / 3, { duration: FILL_DURATION })),
      withDelay(FILL_PAUSE, withTiming(1, { duration: FILL_DURATION })),
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!isRevenueCatSupported()) {
        if (!cancelled) setPackagesLoading(false);
        return;
      }
      try {
        const offerings = await getRevenueCatOfferings();
        const available = offerings?.current?.availablePackages ?? [];
        if (!cancelled) setPackages(available);
      } catch (err) {
        console.warn("Failed to load RevenueCat offerings:", err);
      } finally {
        if (!cancelled) setPackagesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedPackage = useMemo<RevenueCatPackage | null>(() => {
    if (packages.length === 0) return null;
    const wantsAnnual = selectedPlan === "yearly";
    const match = packages.find((pkg) => {
      const type = String(pkg.packageType ?? "").toUpperCase();
      return wantsAnnual ? type === "ANNUAL" : type === "WEEKLY";
    });
    return match ?? packages[0];
  }, [packages, selectedPlan]);

  // Both plan cards show their real price regardless of which is selected,
  // so each is looked up directly rather than reused from `selectedPackage`.
  const weeklyPackage = useMemo(
    () =>
      packages.find(
        (pkg) => String(pkg.packageType ?? "").toUpperCase() === "WEEKLY",
      ) ?? null,
    [packages],
  );
  const yearlyPackage = useMemo(
    () =>
      packages.find(
        (pkg) => String(pkg.packageType ?? "").toUpperCase() === "ANNUAL",
      ) ?? null,
    [packages],
  );

  // Every trial-length and price figure below is derived from these — once
  // packages load, the UI always matches exactly what the user will be
  // charged, instead of a hardcoded figure that can drift from the real
  // RevenueCat offering.
  const yearlyHasFreeTrial = isFreeTrialOffer(yearlyPackage);
  const trialDays =
    introOfferDays(yearlyPackage) ??
    (packagesLoading ? DEFAULT_TRIAL_DAYS : null);
  const billingDateStr = useMemo(
    () => getBillingDate(trialDays ?? DEFAULT_TRIAL_DAYS),
    [trialDays],
  );

  const fillHeightStyle = useAnimatedStyle(() => ({
    height: interpolate(fillProgress.value, [0, 1], [0, TRACK_HEIGHT]),
  }));

  const node1Style = useAnimatedStyle(() => ({
    opacity: interpolate(fillProgress.value, [0, 0.2], [0.5, 1], "clamp"),
    transform: [
      {
        translateX: interpolate(fillProgress.value, [0, 0.2], [-6, 0], "clamp"),
      },
    ],
  }));
  const node2Style = useAnimatedStyle(() => ({
    opacity: interpolate(fillProgress.value, [0.3, 0.55], [0.5, 1], "clamp"),
    transform: [
      {
        translateX: interpolate(
          fillProgress.value,
          [0.3, 0.55],
          [-6, 0],
          "clamp",
        ),
      },
    ],
  }));
  const node3Style = useAnimatedStyle(() => ({
    opacity: interpolate(fillProgress.value, [0.65, 0.9], [0.5, 1], "clamp"),
    transform: [
      {
        translateX: interpolate(
          fillProgress.value,
          [0.65, 0.9],
          [-6, 0],
          "clamp",
        ),
      },
    ],
  }));

  const handleBack = () => {
    if (router.canGoBack()) router.back();
  };

  const handleStartTrial = useCallback(async () => {
    if (purchasing) return;

    track("purchase_started", {
      plan: selectedPlan,
      package_id: selectedPackage?.identifier ?? null,
      price: selectedPackage?.product.price ?? null,
      currency: selectedPackage?.product.currencyCode ?? null,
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
  }, [purchasing, packagesLoading, selectedPackage, selectedPlan, router]);

  const selectedCaption = useMemo(() => {
    if (selectedPlan === "weekly") {
      return weeklyPackage ? `Then ${weeklyPackage.product.priceString}.` : "";
    }
    if (!yearlyPackage) return "";
    const weekly = weeklyEquivalentLabel(yearlyPackage);
    const perYear = `${yearlyPackage.product.priceString} per year${weekly ? ` (${weekly}/week)` : ""}`;
    if (yearlyHasFreeTrial && trialDays) {
      return `${trialDays} day${trialDays === 1 ? "" : "s"} free, then ${perYear}`;
    }
    return perYear;
  }, [
    selectedPlan,
    weeklyPackage,
    yearlyPackage,
    yearlyHasFreeTrial,
    trialDays,
  ]);

  if (checkingAccess) {
    return <View style={styles.accessCheck} />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.content}>
        {/* Nav */}
        <View style={styles.nav}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.navBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="arrow-back" size={s(24)} color={Colors.text} />
          </TouchableOpacity>
          <View style={styles.navSpacer} />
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

        {/* Headline (shown only when Yearly is selected) */}
        {selectedPlan === "yearly" && (
          <View style={styles.headlineWrap}>
            {packagesLoading || (yearlyHasFreeTrial && trialDays) ? (
              <Text style={styles.headline}>
                {"You're"} starting a {trialDays ?? DEFAULT_TRIAL_DAYS}-day{" "}
                <Text style={styles.headlineAccent}>FREE</Text>
                {"\n"}
                trial to continue.
              </Text>
            ) : (
              <Text style={styles.headline}>
                {"You're"} subscribing to the{"\n"}yearly plan to continue.
              </Text>
            )}
          </View>
        )}

        {/* Timeline (shown only when Yearly is selected) */}
        {selectedPlan === "yearly" && (
          <View style={styles.timelineSection}>
            <View style={styles.nodesColumn}>
              <View
                style={[
                  styles.timelineTrackBg,
                  {
                    left: NODE_CIRCLE_SIZE / 2 - s(2),
                    top: NODE_ROW_HEIGHT / 2,
                    height: TRACK_HEIGHT,
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.timelineFillWrap,
                  {
                    left: NODE_CIRCLE_SIZE / 2 - s(2),
                    top: NODE_ROW_HEIGHT / 2,
                    height: TRACK_HEIGHT,
                  },
                  fillHeightStyle,
                ]}
              >
                <LinearGradient
                  colors={[
                    Colors.primary,
                    `${Colors.primary}40`,
                    `${Colors.primary}15`,
                  ]}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
              {[0, 1, 2].map((i) => (
                <View key={i} style={styles.nodeRow}>
                  <Animated.View
                    style={[
                      styles.nodeCircleWrap,
                      i === 0 && node1Style,
                      i === 1 && node2Style,
                      i === 2 && node3Style,
                    ]}
                  >
                    <View
                      style={[
                        styles.nodeCircle,
                        TIMELINE_NODES[i].isAccentWhenActive
                          ? styles.nodeCircleAccent
                          : styles.nodeCircleNeutral,
                      ]}
                    >
                      <Ionicons
                        name={TIMELINE_NODES[i].icon}
                        size={f(22)}
                        color={
                          TIMELINE_NODES[i].isAccentWhenActive
                            ? Colors.primary
                            : Colors.textSecondary
                        }
                      />
                    </View>
                  </Animated.View>
                  <View style={styles.nodeTextBlock}>
                    <Text style={styles.nodeLabel}>
                      {TIMELINE_NODES[i].label}
                    </Text>
                    <Text style={styles.nodeDescription}>
                      {i === 2
                        ? `You'll be billed${yearlyPackage ? ` ${yearlyPackage.product.priceString}` : ""} on ${billingDateStr} unless you cancel first.`
                        : TIMELINE_NODES[i].description}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Feature list (shown when Weekly is selected) */}
        {selectedPlan === "weekly" && (
          <View style={styles.featureListSection}>
            <Text style={styles.featureListHeading}>
              Start scanning today. Upgrade anytime.
            </Text>
            <View style={styles.featureItemsContainer}>
              {WEEKLY_FEATURES.map((feature, index) => (
                <View key={index} style={styles.featureItem}>
                  <Ionicons
                    name="checkmark"
                    size={f(16)}
                    color={Colors.primary}
                    style={styles.featureCheck}
                  />
                  <View style={styles.featureTextBlock}>
                    <Text style={styles.featureTitle}>{feature.title}</Text>
                    <Text style={styles.featureDescription}>
                      {feature.description}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Plan selector */}
        <View style={styles.planRow}>
          <View style={styles.planCardContainer}>
            <TouchableOpacity
              style={[
                styles.planCard,
                selectedPlan === "weekly" && styles.planCardSelected,
              ]}
              onPress={() => {
                track("subscription_option_selected", { plan: "weekly" });
                setSelectedPlan("weekly");
              }}
              activeOpacity={0.8}
            >
              <View style={styles.planCardContent}>
                <Text style={styles.planName}>Weekly</Text>
                <Text style={styles.planPrice}>
                  {weeklyPackage
                    ? `${weeklyPackage.product.priceString}/week`
                    : packagesLoading
                      ? "…"
                      : "—"}
                </Text>
              </View>
              <View
                style={[
                  styles.radio,
                  selectedPlan === "weekly" && styles.radioSelected,
                ]}
              >
                {selectedPlan === "weekly" && (
                  <Ionicons name="checkmark" size={s(14)} color="#FFF" />
                )}
              </View>
            </TouchableOpacity>
          </View>

          <View style={styles.planCardContainer}>
            {packagesLoading || (yearlyHasFreeTrial && trialDays) ? (
              <View style={styles.yearlyBadge}>
                <Text style={styles.yearlyBadgeText}>
                  {trialDays ?? DEFAULT_TRIAL_DAYS} DAY
                  {(trialDays ?? DEFAULT_TRIAL_DAYS) === 1 ? "" : "S"} FREE
                </Text>
              </View>
            ) : null}
            <TouchableOpacity
              style={[
                styles.planCard,
                selectedPlan === "yearly" && styles.planCardSelected,
              ]}
              onPress={() => {
                track("subscription_option_selected", { plan: "yearly" });
                setSelectedPlan("yearly");
              }}
              activeOpacity={0.8}
            >
              <View style={styles.planCardContent}>
                <Text style={styles.planName}>Yearly</Text>
                <Text style={styles.planPrice}>
                  {yearlyPackage
                    ? `${weeklyEquivalentLabel(yearlyPackage)}/week`
                    : packagesLoading
                      ? "…"
                      : "—"}
                </Text>
              </View>
              <View
                style={[
                  styles.radio,
                  selectedPlan === "yearly" && styles.radioSelected,
                ]}
              >
                {selectedPlan === "yearly" && (
                  <Ionicons name="checkmark" size={s(14)} color="#FFF" />
                )}
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Product stat */}
      <View style={styles.testimonialWrap}>
        <Text style={styles.testimonialText}>
          {
            'Most "healthy" packaged foods contain 4–8 additives your body may not recognize. Gutsy decodes all of them.'
          }
        </Text>
      </View>

      {/* Bottom button bar */}
      <View style={styles.bottomZone}>
        <Text style={styles.noPayment}>
          {selectedPlan === "yearly"
            ? packagesLoading || (yearlyHasFreeTrial && trialDays)
              ? "No Payment Due Now."
              : yearlyPackage
                ? `Charged today: ${yearlyPackage.product.priceString}`
                : ""
            : weeklyPackage
              ? `Charged today: ${weeklyPackage.product.priceString}`
              : packagesLoading
                ? "Charged today: …"
                : ""}
        </Text>
        <TouchableOpacity
          style={[styles.primaryBtn, purchasing && styles.primaryBtnDisabled]}
          onPress={() => {
            void handleStartTrial();
          }}
          disabled={purchasing || packagesLoading}
          activeOpacity={0.85}
        >
          {purchasing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {selectedPlan === "yearly"
                ? packagesLoading || (yearlyHasFreeTrial && trialDays)
                  ? `Start My ${trialDays ?? DEFAULT_TRIAL_DAYS}-Day Free Trial`
                  : "Start My Yearly Plan"
                : "Start My Journey"}
            </Text>
          )}
        </TouchableOpacity>
        <Text style={styles.pricing}>{selectedCaption}</Text>
        <Text style={styles.legalDisclosure}>
          Payment charged to your Apple ID at confirmation. Subscription renews
          automatically unless cancelled at least 24 hours before the end of the
          current period. Manage or cancel anytime in your Apple ID account
          settings.
        </Text>
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────────
// Every value uses s() or f() so it scales proportionally with screen width.
// No breakpoints, no conditional styles — identical visual at every size.
const styles = StyleSheet.create({
  accessCheck: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: s(24),
    paddingTop: s(8),
  },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: s(16),
  },
  navSpacer: {
    flex: 1,
  },
  navBtn: {
    padding: s(8),
  },
  restoreText: {
    fontFamily: Fonts.body,
    fontSize: f(14),
    color: Colors.textMuted,
  },
  headlineWrap: {
    alignItems: "center",
    marginBottom: s(20),
  },
  headline: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(22),
    lineHeight: f(30),
    color: Colors.text,
    textAlign: "center",
  },
  headlineAccent: {
    color: Colors.primary,
    fontStyle: "italic",
  },
  timelineSection: {
    position: "relative",
    flex: 1,
    justifyContent: "center",
    marginBottom: s(16),
  },
  featureListSection: {
    flex: 1,
    marginBottom: s(16),
  },
  featureListHeading: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(22),
    lineHeight: f(30),
    color: Colors.text,
    marginBottom: s(24),
    textAlign: "center",
  },
  featureItemsContainer: {
    marginTop: 0,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: s(18),
  },
  featureCheck: {
    marginRight: s(12),
    marginTop: s(4),
  },
  featureTextBlock: {
    flex: 1,
  },
  featureTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(16),
    color: Colors.text,
    marginBottom: s(2),
  },
  featureDescription: {
    fontFamily: Fonts.body,
    fontSize: f(14),
    color: Colors.textSecondary,
    lineHeight: f(20),
  },
  timelineTrackBg: {
    position: "absolute",
    width: s(4),
    borderRadius: s(2),
    backgroundColor: `${Colors.text}12`,
  },
  timelineFillWrap: {
    position: "absolute",
    width: s(4),
    borderRadius: s(2),
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  nodesColumn: {
    marginTop: 0,
  },
  nodeRow: {
    flexDirection: "row",
    alignItems: "center",
    height: NODE_ROW_HEIGHT,
  },
  nodeCircleWrap: {
    width: NODE_CIRCLE_SIZE,
    height: NODE_CIRCLE_SIZE,
    borderRadius: NODE_CIRCLE_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeCircle: {
    width: NODE_CIRCLE_SIZE,
    height: NODE_CIRCLE_SIZE,
    borderRadius: NODE_CIRCLE_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeCircleAccent: {
    backgroundColor: `${Colors.primary}30`,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  nodeCircleNeutral: {
    backgroundColor: `${Colors.text}18`,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  nodeTextBlock: {
    flex: 1,
    marginLeft: s(14),
    justifyContent: "center",
  },
  nodeLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(16),
    color: Colors.text,
    marginBottom: s(2),
  },
  nodeDescription: {
    fontFamily: Fonts.body,
    fontSize: f(13),
    color: Colors.textMuted,
    lineHeight: f(18),
  },
  planRow: {
    flexDirection: "row",
    gap: s(12),
    marginTop: "auto",
    paddingTop: s(12),
    alignItems: "flex-start",
  },
  planCardContainer: {
    flex: 1,
    position: "relative",
    minWidth: 0,
  },
  yearlyBadge: {
    position: "absolute",
    top: s(-10),
    alignSelf: "center",
    left: "50%",
    marginLeft: s(-46),
    backgroundColor: Colors.primary,
    paddingHorizontal: s(8),
    paddingVertical: s(3),
    borderRadius: BorderRadius.sm,
    zIndex: 1,
  },
  yearlyBadgeText: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(9),
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  planCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: s(14),
    paddingHorizontal: s(14),
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.backgroundWhite,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  planCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}08`,
  },
  planCardContent: {},
  planName: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(14),
    color: Colors.text,
    marginBottom: s(2),
  },
  planPrice: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(15),
    color: Colors.text,
  },
  radio: {
    width: s(20),
    height: s(20),
    borderRadius: s(10),
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  testimonialWrap: {
    paddingHorizontal: s(24),
    paddingVertical: s(10),
    alignItems: "center",
  },
  testimonialText: {
    fontFamily: Fonts.body,
    fontSize: f(13),
    color: Colors.textMuted,
    textAlign: "center",
    fontStyle: "italic",
    lineHeight: f(18),
  },
  bottomZone: {
    paddingHorizontal: s(24),
    paddingBottom: s(24),
    alignItems: "center",
  },
  noPayment: {
    fontFamily: Fonts.body,
    fontSize: f(15),
    color: Colors.textMuted,
    marginTop: s(12),
    marginBottom: s(12),
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: s(16),
    paddingHorizontal: s(32),
    borderRadius: BorderRadius.lg,
    width: "100%",
    alignItems: "center",
    ...Shadows.md,
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    fontFamily: Fonts.cardTitle,
    fontSize: f(18),
    color: "#FFFFFF",
  },
  pricing: {
    fontFamily: Fonts.body,
    fontSize: f(12),
    color: Colors.textMuted,
    marginTop: s(12),
  },
  legalDisclosure: {
    fontFamily: Fonts.body,
    fontSize: f(10),
    color: Colors.textMuted,
    opacity: 0.7,
    textAlign: "center",
    marginTop: s(8),
    lineHeight: f(14),
    paddingHorizontal: s(8),
  },
});
