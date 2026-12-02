import { Shimmer } from "@/components/SkeletonCard";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { markFunnelPurchased } from "@/lib/hooks/use-funnel-analytics";
import { syncOnboardingToAccount } from "@/lib/auth";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { useRestorePurchases } from "@/lib/hooks/use-restore-purchases";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import {
  dateAfterDays,
  getFreeTrialDays,
  weeklyEquivalent,
  zeroPrice,
} from "@/lib/subscription-offer";
import {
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
import {
  evaluateSubscriptionAccess,
  getSubscriptionProfile,
  hasPaidAccess,
  linkRevenueCatSubscriptionForUser,
  markPaywallSeen,
  recordPaywallFunnelStep,
} from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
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

const REVENUECAT_UNAVAILABLE_MESSAGE =
  "In-app purchases require a development build. Run `npx expo run:ios` or `npx expo run:android`.";

// Same look as the onboarding paywall (app/trial-timeline.tsx).
const BG = "#FAF8F3";
const PRIMARY = "#325C3A";
const INK = "#2E2E2E";
const LOGO = require("@/assets/images/logo1.png");

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }[] = [
  {
    icon: "shield-checkmark-outline",
    title: "Checked against you",
    body: "Scores that weigh your allergies and sensitivities",
  },
  {
    icon: "reader-outline",
    title: "Ingredients explained",
    body: "Flagged ingredients in plain language",
  },
  {
    icon: "swap-horizontal-outline",
    title: "Better picks",
    body: "Side by side, whenever we find one",
  },
];

export default function PaywallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [packages, setPackages] = useState<RevenueCatPackage[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { restoring, handleRestore } = useRestorePurchases(router);
  // Who can still redeem a trial: a returning user often can't, so never assume it.
  const { eligibility } = useSubscriptionOffer();
  const purchaseLock = useRef(false);

  useBlockBack();

  const loadOfferings = useCallback(async () => {
    if (!isRevenueCatSupported()) {
      setError(REVENUECAT_UNAVAILABLE_MESSAGE);
      setPackages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/create-account");
        return;
      }

      // Defensive: if the user already has an active entitlement (e.g. they
      // landed here right after a successful purchase that finalizePostAuth
      // couldn't immediately verify), skip the paywall entirely.
      // Trust Supabase first — RC sync must not demote on this screen.
      const cachedProfile = await getSubscriptionProfile(user.id);
      if (hasPaidAccess(cachedProfile)) {
        router.replace("/(tabs)");
        return;
      }

      try {
        const access = await evaluateSubscriptionAccess(user.id, {
          allowDemotion: false,
        });
        if (access.hasPaidAccess) {
          router.replace("/(tabs)");
          return;
        }
      } catch (err) {
        console.warn("paywall pre-flight access check failed:", err);
      }

      setUserId(user.id);
      await markPaywallSeen(user.id);

      const offerings = await getRevenueCatOfferings();
      const availablePackages = offerings?.current?.availablePackages ?? [];

      if (availablePackages.length === 0) {
        throw new Error(
          "No active products found. Configure an offering in RevenueCat.",
        );
      }

      const yearlyPackages = availablePackages.filter((pkg) => {
        if ((pkg.packageType as string) === "$rc_annual") return true;
        const period = pkg.product.subscriptionPeriod;
        if (typeof period === "string") return /P\d+Y/i.test(period);
        const unit = (
          period as unknown as { unit?: string | null }
        )?.unit?.toLowerCase();
        return unit === "year" || unit === "annual";
      });

      setPackages(
        yearlyPackages.length > 0 ? yearlyPackages : availablePackages,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load products right now. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadOfferings();
  }, [loadOfferings]);

  const handlePurchase = useCallback(
    async (selectedPackage: RevenueCatPackage) => {
      if (!userId) {
        router.replace("/create-account");
        return;
      }
      if (purchaseLock.current) return;
      purchaseLock.current = true;
      setPurchasingId(selectedPackage.identifier);
      track("purchase_started", {
        package_id: selectedPackage.identifier,
        price: selectedPackage.product.price,
        currency: selectedPackage.product.currencyCode,
        paywall: "returning_user",
      });
      try {
        await syncOnboardingToAccount();

        if (isRevenueCatSupported()) {
          await logInRevenueCatUser(userId);
        }

        const purchaseInfo = await purchaseRevenueCatPackage(selectedPackage);
        if (!purchaseInfo) {
          throw new Error(
            "We couldn't complete the purchase. Please try again.",
          );
        }

        const purchaseContext = buildPurchaseContext(
          selectedPackage,
          purchaseInfo,
        );

        await savePendingPurchase(purchaseInfo, purchaseContext);

        const unlocked = await linkRevenueCatSubscriptionForUser(userId, {
          allowDemotion: false,
        });
        if (!unlocked) {
          throw new Error(
            "We couldn't verify your subscription yet. Please try again or contact support.",
          );
        }
        markFunnelPurchased();
        track("purchase_completed", {
          package_id: selectedPackage.identifier,
          price: selectedPackage.product.price,
          currency: selectedPackage.product.currencyCode,
          paywall: "returning_user",
        });
        await recordPaywallFunnelStep(userId, "purchase_completed");
        router.replace("/(tabs)");
      } catch (err) {
        if (isRevenueCatPurchaseCancelled(err)) {
          track("purchase_cancelled", { paywall: "returning_user" });
          return;
        }
        track("purchase_failed", {
          paywall: "returning_user",
          reason: err instanceof Error ? err.message : String(err),
        });
        Alert.alert(
          "Purchase failed",
          err instanceof Error ? err.message : "Please try again in a moment.",
        );
      } finally {
        purchaseLock.current = false;
        setPurchasingId(null);
      }
    },
    [router, userId],
  );

  const selected = useMemo(
    () => packages.find((pkg) => pkg.identifier === selectedId) ?? packages[0] ?? null,
    [packages, selectedId],
  );
  const trialDays = selected ? getFreeTrialDays(selected, eligibility) : null;
  const interval = selected ? getSubscriptionInterval(selected) : "year";
  const price = selected?.product.priceString ?? "";
  const purchasing = purchasingId !== null;

  const ctaTitle = trialDays ? `Start my ${trialDays}-day free trial` : "Continue";
  const ctaCaption = !selected
    ? null
    : trialDays
      ? `${zeroPrice(selected)} today, then ${price} a ${interval}. Cancel anytime.`
      : `${price} a ${interval}. Cancel anytime.`;
  const legal = !selected
    ? "Payment is charged to your Apple ID at confirmation. Subscriptions renew automatically unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings."
    : trialDays
      ? `Your free trial ends on ${dateAfterDays(trialDays)}. ${price} is then charged to your Apple ID unless you cancel at least 24 hours before. It renews every ${interval} at ${price} unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings.`
      : `${price} is charged to your Apple ID when you confirm. It renews every ${interval} at ${price} unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings.`;

  const enter = (delay: number) =>
    FadeInDown.delay(delay).duration(400).reduceMotion(ReduceMotion.System);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.nav, { paddingTop: insets.top + rs(6) }]}>
        <View />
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

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.main}>
          <Animated.View entering={enter(0)} style={styles.hero}>
            <View style={styles.logoWrap}>
              <Image source={LOGO} style={styles.logo} resizeMode="contain" />
            </View>
            <Text style={styles.kicker}>Gutsy Pro</Text>
            <Text style={styles.title}>Every food you buy, checked against you.</Text>
            <Text style={styles.subtitle}>
              Scan what you buy and see how it scores with your answers.
            </Text>
          </Animated.View>

          <Animated.View entering={enter(80)} style={styles.benefits}>
            {BENEFITS.map((benefit, i) => (
              <View
                key={benefit.title}
                style={[styles.benefit, i < BENEFITS.length - 1 && styles.benefitDivider]}
              >
                <View style={styles.benefitIcon}>
                  <Ionicons name={benefit.icon} size={rf(19)} color={PRIMARY} />
                </View>
                <View style={styles.benefitText}>
                  <Text style={styles.benefitTitle}>{benefit.title}</Text>
                  <Text style={styles.benefitBody}>{benefit.body}</Text>
                </View>
              </View>
            ))}
          </Animated.View>

          <Animated.View entering={enter(160)} style={styles.plans}>
            {loading ? (
              <View style={styles.planState}>
                <Shimmer width="55%" height={rs(16)} borderRadius={4} />
                <Shimmer width="35%" height={rs(13)} borderRadius={4} style={{ marginTop: rs(8) }} />
              </View>
            ) : error || packages.length === 0 ? (
              <View style={styles.planState}>
                <Text style={styles.planStateTitle}>We couldn&apos;t load the plans</Text>
                <Text style={styles.planStateBody}>{error ?? "Check your connection and try again."}</Text>
                <Pressable
                  onPress={() => void loadOfferings()}
                  hitSlop={8}
                  style={styles.retry}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryText}>Try again</Text>
                </Pressable>
              </View>
            ) : (
              packages.map((pkg) => {
                const days = getFreeTrialDays(pkg, eligibility);
                const unit = getSubscriptionInterval(pkg);
                const isSelected = pkg.identifier === selected?.identifier;
                return (
                  <Pressable
                    key={pkg.identifier}
                    onPress={() => setSelectedId(pkg.identifier)}
                    disabled={purchasing}
                    style={[styles.plan, isSelected && styles.planSelected]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <View style={[styles.radio, isSelected && styles.radioSelected]}>
                      {isSelected ? <Ionicons name="checkmark" size={rf(14)} color="#FFFFFF" /> : null}
                    </View>
                    <View style={styles.planText}>
                      <View style={styles.planTitleRow}>
                        <Text style={styles.planTitle}>{unit === "year" ? "Yearly" : capitalize(`${unit}ly`)}</Text>
                        {days ? (
                          <View style={styles.badge}>
                            <Text style={styles.badgeText}>{days} days free</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.planDetail}>
                        {unit === "year" ? `${weeklyEquivalent(pkg)}/week, billed yearly` : `Billed every ${unit}`}
                      </Text>
                    </View>
                    <Text style={styles.planPrice}>
                      {pkg.product.priceString}/{unit === "year" ? "yr" : unit === "month" ? "mo" : "wk"}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </Animated.View>

          {trialDays && selected ? (
            <Animated.View entering={enter(240)} style={styles.strip}>
              <View style={styles.stripItem}>
                <Text style={styles.stripValue}>{zeroPrice(selected)}</Text>
                <Text style={styles.stripLabel}>Today</Text>
              </View>
              <View style={styles.stripLine} />
              <View style={styles.stripItem}>
                <Text style={styles.stripValue}>{price}</Text>
                <Text style={styles.stripLabel}>{shortDate(trialDays)}</Text>
              </View>
            </Animated.View>
          ) : null}
        </View>

        <View style={styles.fineprint}>
          <Text style={styles.legal}>{legal}</Text>
          <View style={styles.links}>
            <Pressable onPress={() => router.push("/profile/terms-of-use" as Href)} hitSlop={8}>
              <Text style={styles.link}>Terms</Text>
            </Pressable>
            <Pressable onPress={() => router.push("/profile/privacy" as Href)} hitSlop={8}>
              <Text style={styles.link}>Privacy</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: rs(10) + insets.bottom }]}>
        <Pressable
          onPress={() => {
            if (selected) void handlePurchase(selected);
          }}
          disabled={!selected || purchasing || restoring || loading}
          style={({ pressed }) => [
            styles.cta,
            (!selected || loading) && styles.ctaDisabled,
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

function getSubscriptionInterval(pkg: RevenueCatPackage): string {
  const period = String(pkg.product.subscriptionPeriod ?? "").toUpperCase();
  if (period.endsWith("Y")) return "year";
  if (period.endsWith("M")) return "month";
  if (period.endsWith("W")) return "week";
  return String(pkg.packageType ?? "").toUpperCase() === "WEEKLY" ? "week" : "year";
}

function capitalize(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "Dec 5", for the narrow trial strip. */
function shortDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  nav: {
    minHeight: rs(32),
    paddingHorizontal: rs(20),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  restore: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: PRIMARY },
  scroll: { flex: 1 },
  // flexGrow + space-between: the offer sits in the middle of the screen and the
  // fine print at the bottom, instead of everything bunched under the status bar.
  content: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: rs(20),
    paddingTop: rs(8),
    paddingBottom: rs(16),
    gap: rs(20),
  },
  main: { flexGrow: 1, justifyContent: "center", gap: rs(18) },
  hero: { alignItems: "center" },
  logoWrap: {
    width: rs(68),
    height: rs(68),
    borderRadius: rs(20),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(14),
  },
  logo: { width: rs(46), height: rs(36) },
  kicker: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12.5),
    letterSpacing: rp(1.2),
    textTransform: "uppercase",
    color: PRIMARY,
    marginBottom: rs(6),
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(29),
    lineHeight: rf(35),
    letterSpacing: rp(-0.7),
    color: INK,
    textAlign: "center",
  },
  subtitle: {
    marginTop: rs(8),
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(21),
    color: ScanResultColors.textSecondary,
    textAlign: "center",
    paddingHorizontal: rs(8),
  },
  benefits: {
    borderRadius: rs(18),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingHorizontal: rs(14),
  },
  benefit: { flexDirection: "row", alignItems: "center", gap: rs(12), paddingVertical: rs(12) },
  benefitDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ScanResultColors.border },
  benefitIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(11),
    backgroundColor: "#EEF2E6",
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: { flex: 1, minWidth: 0, gap: rs(1) },
  benefitTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: INK },
  benefitBody: { fontFamily: Fonts.body, fontSize: rf(13), lineHeight: rf(17), color: ScanResultColors.textSecondary },
  plans: { gap: rs(10) },
  plan: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingVertical: rs(14),
    paddingHorizontal: rs(14),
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
  planTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: INK },
  badge: { paddingHorizontal: rs(7), paddingVertical: rs(2), borderRadius: rs(8), backgroundColor: PRIMARY },
  badgeText: { fontFamily: Fonts.cardTitle, fontSize: rf(11), color: "#FFFFFF" },
  planDetail: { fontFamily: Fonts.body, fontSize: rf(12.5), color: ScanResultColors.textSecondary },
  planPrice: { fontFamily: Fonts.cardTitle, fontSize: rf(16.5), color: INK },
  planState: {
    minHeight: rs(76),
    alignItems: "center",
    justifyContent: "center",
    gap: rs(4),
    padding: rs(16),
    borderRadius: rs(16),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  planStateTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: INK },
  planStateBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textSecondary,
    textAlign: "center",
  },
  retry: { marginTop: rs(8) },
  retryText: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: PRIMARY },
  strip: { flexDirection: "row", alignItems: "center", paddingHorizontal: rs(8) },
  stripItem: { alignItems: "center", gap: rs(2), minWidth: rs(80) },
  stripLine: { flex: 1, height: 2, borderRadius: 1, backgroundColor: "#DCE3D3", marginHorizontal: rs(8) },
  stripValue: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: INK },
  stripLabel: { fontFamily: Fonts.body, fontSize: rf(12.5), color: ScanResultColors.textSecondary },
  fineprint: { gap: rs(10) },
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
