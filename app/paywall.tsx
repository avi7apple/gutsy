import { Shimmer } from "@/components/SkeletonCard";
import {
  BorderRadius,
  Colors,
  Fonts,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { track } from "@/lib/analytics";
import { markFunnelPurchased } from "@/lib/hooks/use-funnel-analytics";
import { syncOnboardingToAccount } from "@/lib/auth";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { useRestorePurchases } from "@/lib/hooks/use-restore-purchases";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { getFreeTrialDays } from "@/lib/subscription-offer";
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
import { useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const REVENUECAT_UNAVAILABLE_MESSAGE =
  "In-app purchases require a development build. Run `npx expo run:ios` or `npx expo run:android`.";

const BENEFITS = [
  "Scores checked against your allergies and sensitivities",
  "Flagged ingredients explained in plain language",
  "Better picks side by side, whenever we find one",
];

export default function PaywallScreen() {
  const router = useRouter();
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

  const leadTrialDays = useMemo(
    () =>
      packages
        .map((pkg) => getFreeTrialDays(pkg, eligibility))
        .find((days) => days !== null) ?? null,
    [packages, eligibility],
  );

  const renderPackages = useMemo(() => {
    return packages.map((pkg) => {
      const trialDays = getFreeTrialDays(pkg, eligibility);
      const interval = getSubscriptionInterval(pkg);
      const priceLabel = `${pkg.product.priceString} / ${interval}`;
      const isProcessing = purchasingId === pkg.identifier;

      const subtitle = trialDays
        ? `${trialDays} days free, then billed ${priceLabel}`
        : `Billed ${priceLabel}`;
      const buttonLabel = trialDays ? "Start free trial" : "Subscribe";

      return (
        <View key={pkg.identifier} style={styles.packageCard}>
          <Text style={styles.packageName}>{pkg.product.title}</Text>
          <Text style={styles.packagePrice}>{priceLabel}</Text>
          <Text style={styles.packageTrial}>{subtitle}</Text>
          <TouchableOpacity
            style={[styles.ctaButton, isProcessing && styles.ctaButtonDisabled]}
            activeOpacity={0.9}
            disabled={isProcessing || restoring}
            onPress={() => {
              void handlePurchase(pkg);
            }}
          >
            {isProcessing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.ctaButtonText}>{buttonLabel}</Text>
            )}
          </TouchableOpacity>
        </View>
      );
    });
  }, [packages, eligibility, purchasingId, handlePurchase, restoring]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          scrollEnabled={false}
        >
          <Shimmer
            width={120}
            height={14}
            borderRadius={4}
            style={{ marginTop: Spacing.xxl }}
          />
          <Shimmer
            width="90%"
            height={28}
            borderRadius={6}
            style={{ marginTop: Spacing.sm }}
          />
          <Shimmer
            width="70%"
            height={28}
            borderRadius={6}
            style={{ marginTop: rp(6) }}
          />
          <Shimmer
            width="100%"
            height={16}
            borderRadius={4}
            style={{ marginTop: Spacing.md }}
          />
          <Shimmer
            width="80%"
            height={16}
            borderRadius={4}
            style={{ marginTop: rp(6) }}
          />

          <View style={styles.benefitsList}>
            {[1, 2, 3].map((i) => (
              <View key={i} style={styles.benefitRow}>
                <Shimmer width={rs(10)} height={rs(10)} borderRadius={rs(5)} />
                <Shimmer
                  width={i === 2 ? "70%" : "85%"}
                  height={15}
                  borderRadius={4}
                  style={{ flex: 1 }}
                />
              </View>
            ))}
          </View>

          <Shimmer
            width="100%"
            height={64}
            borderRadius={rs(12)}
            style={{ marginTop: Spacing.xl }}
          />

          <View style={styles.packageCard}>
            <Shimmer width="50%" height={20} borderRadius={4} />
            <Shimmer
              width="40%"
              height={16}
              borderRadius={4}
              style={{ marginTop: Spacing.xs }}
            />
            <Shimmer
              width="60%"
              height={14}
              borderRadius={4}
              style={{ marginTop: Spacing.sm }}
            />
            <Shimmer
              width="100%"
              height={rf(48)}
              borderRadius={BorderRadius.lg}
              style={{ marginTop: Spacing.lg }}
            />
          </View>

          <Shimmer
            width={140}
            height={14}
            borderRadius={4}
            style={{ marginTop: Spacing.xl, alignSelf: "center" }}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {leadTrialDays ? (
          <Text style={styles.kicker}>{leadTrialDays}-day free trial</Text>
        ) : null}
        <Text style={styles.title}>Every food you buy, checked against you.</Text>
        <Text style={styles.subtitle}>
          Scan what you buy and see how it scores with your answers.
        </Text>

        <View style={styles.benefitsList}>
          {BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefitRow}>
              <View style={styles.benefitDot} />
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </View>

        {renderPackages}

        {error ? (
          <>
            <Text style={styles.error}>{error}</Text>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => void loadOfferings()}
            >
              <Text style={styles.secondaryButtonText}>Refresh options</Text>
            </TouchableOpacity>
          </>
        ) : null}

        <TouchableOpacity
          style={styles.restoreButton}
          onPress={() => {
            void handleRestore();
          }}
          disabled={restoring}
        >
          {restoring ? (
            <ActivityIndicator size="small" color={Colors.text} />
          ) : (
            <Text style={styles.restoreText}>Restore purchases</Text>
          )}
        </TouchableOpacity>

        <Text style={styles.legalCopy}>
          Payment will be charged to your Apple ID account at confirmation of
          purchase. Subscription automatically renews unless cancelled at least
          24 hours before the end of the current period. Manage or cancel
          anytime in your Apple ID account settings.
        </Text>
        <View style={styles.legalLinks}>
          <TouchableOpacity onPress={() => router.push("/profile/terms-of-use" as Href)}>
            <Text style={styles.legalLink}>Terms</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push("/profile/privacy" as Href)}>
            <Text style={styles.legalLink}>Privacy</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function getSubscriptionInterval(pkg: RevenueCatPackage): string {
  const period = String(pkg.product.subscriptionPeriod ?? "").toUpperCase();
  if (period.endsWith("Y")) return "year";
  if (period.endsWith("M")) return "month";
  if (period.endsWith("W")) return "week";
  return String(pkg.packageType ?? "").toUpperCase() === "WEEKLY" ? "week" : "year";
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  kicker: {
    marginTop: Spacing.xxl,
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.primary,
    letterSpacing: rp(1),
    textTransform: "uppercase",
  },
  title: {
    marginTop: Spacing.sm,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(28),
    color: Colors.text,
    lineHeight: rf(34),
  },
  subtitle: {
    marginTop: Spacing.md,
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: Colors.textSecondary,
    lineHeight: rf(24),
  },
  benefitsList: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  benefitDot: {
    width: rs(10),
    height: rs(10),
    borderRadius: rs(5),
    backgroundColor: Colors.primary,
  },
  benefitText: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.text,
    flex: 1,
  },
  packageCard: {
    marginTop: Spacing.xl,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    backgroundColor: "#fff",
    ...Shadows.lg,
  },
  packageName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(20),
    color: Colors.text,
  },
  packagePrice: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: Colors.text,
  },
  packageTrial: {
    marginTop: Spacing.sm,
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
  },
  ctaButton: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.lg,
    alignItems: "center",
    ...Shadows.md,
  },
  ctaButtonDisabled: {
    opacity: 0.6,
  },
  ctaButtonText: {
    color: "#fff",
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
  },
  secondaryButton: {
    marginTop: Spacing.xl,
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  secondaryButtonText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: Colors.primary,
  },
  restoreButton: {
    marginTop: Spacing.md,
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  restoreText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.text,
  },
  legalCopy: {
    marginTop: Spacing.lg,
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: rf(18),
  },
  legalLinks: {
    marginTop: Spacing.md,
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.xl,
  },
  legalLink: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    textDecorationLine: "underline",
  },
  error: {
    marginTop: Spacing.lg,
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.error,
    textAlign: "center",
  },
});
