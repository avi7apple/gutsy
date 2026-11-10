import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { markExitOfferSeen } from "@/lib/exit-offer-storage";
import { purchaseFromFunnel } from "@/lib/funnel-purchase";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { noteExitOfferSeen, useExitOffer } from "@/lib/hooks/use-exit-offer";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import {
  dateAfterDays,
  getFreeTrialDays,
  offerDiscountPercent,
  weeklyEquivalent,
  zeroPrice,
} from "@/lib/subscription-offer";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

const BENEFITS = [
  "Scores checked against your allergies and sensitivities",
  "Flagged ingredients explained in plain language",
  "Better picks side by side, whenever we find one",
];

/**
 * The one-time offer shown when a first-time user closes the paywall. Every
 * price, saving and trial comes from the store, it is never shown twice, and
 * closing it simply returns to the paywall.
 */
export default function ExitOfferScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { yearly } = useSubscriptionOffer();
  const { loading, offer, eligibility } = useExitOffer();
  const [purchasing, setPurchasing] = useState(false);
  const purchaseLock = useRef(false);
  const shownTracked = useRef(false);
  useBlockBack();

  const discount = offerDiscountPercent(yearly, offer);
  const trialDays = getFreeTrialDays(offer, eligibility);

  useEffect(() => {
    if (loading) return;
    if (!offer || discount === null) {
      // Nothing honest to show: go straight back to the paywall.
      if (router.canGoBack()) router.back();
      return;
    }
    if (shownTracked.current) return;
    shownTracked.current = true;
    void markExitOfferSeen();
    noteExitOfferSeen();
    track("exit_offer_shown", {
      package_id: offer.identifier,
      price: offer.product.price,
      discount_percent: discount,
      trial_days: trialDays,
    });
  }, [loading, offer, discount, trialDays, router]);

  const handleClose = () => {
    if (purchasing) return;
    track("exit_offer_declined", { package_id: offer?.identifier ?? null });
    if (router.canGoBack()) router.back();
    else router.replace("/trial-timeline" as Href);
  };

  const handleClaim = useCallback(async () => {
    if (purchaseLock.current || !offer) return;
    purchaseLock.current = true;
    setPurchasing(true);
    try {
      await purchaseFromFunnel({
        pkg: offer,
        plan: "yearly_offer",
        trialDays,
        paywall: "exit_offer",
        router,
      });
    } catch (err) {
      Alert.alert(
        "Purchase failed",
        err instanceof Error ? err.message : "Please try again in a moment.",
      );
    } finally {
      purchaseLock.current = false;
      setPurchasing(false);
    }
  }, [offer, trialDays, router]);

  const enter = (delay: number) =>
    FadeInDown.delay(delay).duration(400).reduceMotion(ReduceMotion.System);

  if (loading || !offer || !yearly || discount === null) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={PRIMARY} />
      </View>
    );
  }

  const price = offer.product.priceString;
  const ctaTitle = trialDays ? `Start My ${trialDays}-Day Free Trial` : `Claim ${discount}% Off`;
  const ctaCaption = trialDays
    ? `${zeroPrice(offer)} today, then ${price} a year`
    : `${price} today, then every year until you cancel`;
  const legal = trialDays
    ? `Your free trial ends on ${dateAfterDays(trialDays)}. ${price} is then charged to your Apple ID unless you cancel at least 24 hours before. It renews every year at ${price} unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings.`
    : `${price} is charged to your Apple ID when you confirm. It renews every year at ${price} unless cancelled at least 24 hours before the period ends. Manage or cancel in your Apple ID settings.`;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + rs(6) }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.nav}>
          <Pressable
            onPress={handleClose}
            disabled={purchasing}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close offer"
          >
            <Ionicons name="close" size={rf(26)} color="#2E2E2E" />
          </Pressable>
        </View>

        <Animated.View entering={enter(0)} style={styles.header}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>One-time offer</Text>
          </View>
          <Text style={styles.title}>{discount}% off Gutsy, every year.</Text>
          <Text style={styles.subtitle}>
            A first-time price, just for you. We won&apos;t show this offer again.
          </Text>
        </Animated.View>

        <Animated.View entering={enter(80)} style={styles.priceCard}>
          <View style={styles.discountBadge}>
            <Text style={styles.discountBadgeText}>Save {discount}%</Text>
          </View>
          <Text style={styles.planTitle}>Yearly</Text>
          <View style={styles.priceRow}>
            <Text style={styles.oldPrice}>{yearly.product.priceString}</Text>
            <Text style={styles.newPrice}>{price}</Text>
            <Text style={styles.per}>/year</Text>
          </View>
          <Text style={styles.planDetail}>
            {`${weeklyEquivalent(offer)}/week`}
            {trialDays ? ` · ${trialDays} days free` : ""}
          </Text>
          <Text style={styles.planDetail}>Renews at {price} a year, not the regular price.</Text>
        </Animated.View>

        <Animated.View entering={enter(160)} style={styles.benefits}>
          {BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefit}>
              <Ionicons name="checkmark-circle" size={rf(19)} color={PRIMARY} />
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </Animated.View>

        <Text style={styles.legal}>{legal}</Text>
        <View style={styles.links}>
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
          onPress={() => void handleClaim()}
          disabled={purchasing}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          accessibilityRole="button"
        >
          {purchasing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText}>{ctaTitle}</Text>
          )}
        </Pressable>
        <Text style={styles.ctaCaption}>{ctaCaption}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  center: { alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: rs(20), paddingBottom: rs(16), gap: rs(18) },
  nav: { minHeight: rs(32), flexDirection: "row", alignItems: "center" },
  header: { gap: rs(8) },
  tag: {
    alignSelf: "flex-start",
    paddingHorizontal: rs(10),
    paddingVertical: rs(4),
    borderRadius: rs(10),
    backgroundColor: "#F4F6EC",
    borderWidth: 1,
    borderColor: PRIMARY,
  },
  tagText: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: PRIMARY },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(31),
    lineHeight: rf(37),
    letterSpacing: -0.8,
    color: "#2E2E2E",
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(21),
    color: ScanResultColors.textSecondary,
  },
  priceCard: {
    gap: rs(4),
    padding: rs(16),
    borderRadius: rs(18),
    backgroundColor: "#F4F6EC",
    borderWidth: 1.5,
    borderColor: PRIMARY,
  },
  discountBadge: {
    position: "absolute",
    top: rs(-11),
    right: rs(14),
    paddingHorizontal: rs(9),
    paddingVertical: rs(3),
    borderRadius: rs(9),
    backgroundColor: PRIMARY,
  },
  discountBadgeText: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: "#FFFFFF" },
  planTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(16), color: "#2E2E2E" },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: rs(8) },
  oldPrice: {
    fontFamily: Fonts.body,
    fontSize: rf(17),
    color: ScanResultColors.textSecondary,
    textDecorationLine: "line-through",
  },
  newPrice: { fontFamily: Fonts.pageTitle, fontSize: rf(30), color: "#2E2E2E" },
  per: { fontFamily: Fonts.body, fontSize: rf(15), color: ScanResultColors.textSecondary, marginLeft: rs(-6) },
  planDetail: { fontFamily: Fonts.body, fontSize: rf(13), color: ScanResultColors.textSecondary },
  benefits: { gap: rs(8) },
  benefit: { flexDirection: "row", alignItems: "flex-start", gap: rs(9) },
  benefitText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(20),
    color: "#2E2E2E",
  },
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
