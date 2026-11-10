import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { markExitOfferSeen } from "@/lib/exit-offer-storage";
import { purchaseFromFunnel } from "@/lib/funnel-purchase";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { noteExitOfferSeen, useExitOffer } from "@/lib/hooks/use-exit-offer";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { useSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import { getNotificationPermissionStatus } from "@/lib/notification-permissions";
import {
  dateAfterDays,
  getFreeTrialDays,
  offerDiscountPercent,
  weeklyEquivalent,
  zeroPrice,
} from "@/lib/subscription-offer";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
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
import Animated, { FadeInDown, ReduceMotion, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = "#FAF8F3";
const PRIMARY = "#325C3A";
const PRIMARY_DARK = "#22422A";
const MINT = "#CFE3C9";

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: "shield-checkmark-outline", text: "Every scan checked against your allergies" },
  { icon: "flask-outline", text: "Flagged ingredients explained plainly" },
  { icon: "swap-horizontal-outline", text: "Better picks side by side" },
];

/** "Nov 13", for the narrow timeline. */
function shortDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The perforated edge of the coupon: a notch either side and a dashed line between. */
function Perforation() {
  return (
    <View style={styles.perforation}>
      <View style={[styles.notch, styles.notchLeft]} />
      <View style={styles.dashes}>
        {Array.from({ length: 18 }, (_, i) => (
          <View key={i} style={styles.dash} />
        ))}
      </View>
      <View style={[styles.notch, styles.notchRight]} />
    </View>
  );
}

function TimelineStep({
  icon,
  title,
  label,
  active,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  label: string;
  active?: boolean;
}) {
  return (
    <View style={styles.step}>
      <View style={[styles.stepDot, active && styles.stepDotActive]}>
        <Ionicons name={icon} size={rf(15)} color={active ? "#FFFFFF" : PRIMARY} />
      </View>
      <Text style={styles.stepTitle}>{title}</Text>
      <Text style={styles.stepLabel}>{label}</Text>
    </View>
  );
}

/**
 * The one-time offer shown when a first-time user closes the paywall. Every
 * price, saving and trial comes from the store, it is never shown twice, and
 * closing it returns to the (now locked) paywall.
 */
export default function ExitOfferScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { yearly } = useSubscriptionOffer();
  const { loading, offer, eligibility } = useExitOffer();
  const [purchasing, setPurchasing] = useState(false);
  const [remindersOn, setRemindersOn] = useState(false);
  const purchaseLock = useRef(false);
  const shownTracked = useRef(false);
  useBlockBack();

  const discount = offerDiscountPercent(yearly, offer);
  const trialDays = getFreeTrialDays(offer, eligibility);

  useEffect(() => {
    getNotificationPermissionStatus().then((status) => setRemindersOn(status === "granted"));
  }, []);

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
    FadeInDown.delay(delay).duration(420).reduceMotion(ReduceMotion.System);

  if (loading || !offer || !yearly || discount === null) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={PRIMARY} />
      </View>
    );
  }

  const price = offer.product.priceString;
  const ctaTitle = trialDays ? `Claim ${discount}% Off · Try Free` : `Claim ${discount}% Off`;
  const ctaCaption = trialDays
    ? `${zeroPrice(offer)} today, then ${price} a year from ${shortDate(trialDays)}`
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
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel="Close offer"
          >
            <Ionicons name="close" size={rf(20)} color="#2E2E2E" />
          </Pressable>
        </View>

        <Animated.View entering={enter(0)} style={styles.header}>
          <View style={styles.giftCircle}>
            <Ionicons name="gift" size={rf(26)} color={PRIMARY} />
          </View>
          <Text style={styles.eyebrow}>A ONE-TIME WELCOME GIFT</Text>
          <Text style={styles.title}>Before you go, take {discount}% off.</Text>
          <Text style={styles.subtitle}>Only on this screen. Close it and it&apos;s gone for good.</Text>
        </Animated.View>

        <Animated.View
          entering={ZoomIn.delay(120).springify().damping(14).reduceMotion(ReduceMotion.System)}
          style={styles.ticketShadow}
        >
          <LinearGradient
            colors={[PRIMARY, PRIMARY_DARK]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ticket}
          >
            <View style={styles.ticketTop}>
              {trialDays ? (
                <View style={styles.trialChip}>
                  <Text style={styles.trialChipText}>{trialDays} DAYS FREE</Text>
                </View>
              ) : null}
              <View style={styles.bigRow}>
                <Text style={styles.bigPercent}>{discount}%</Text>
                <Text style={styles.bigOff}>OFF</Text>
              </View>
              <Text style={styles.ticketPlan}>Gutsy Pro · Yearly</Text>
            </View>

            <Perforation />

            <View style={styles.ticketBottom}>
              <View style={styles.priceRow}>
                <Text style={styles.oldPrice}>{yearly.product.priceString}</Text>
                <Ionicons name="arrow-forward" size={rf(16)} color={MINT} />
                <Text style={styles.newPrice}>{price}</Text>
                <Text style={styles.per}>/year</Text>
              </View>
              <Text style={styles.ticketNote}>
                Just {weeklyEquivalent(offer)}/week · renews at {price}, not {yearly.product.priceString}
              </Text>
            </View>
          </LinearGradient>
        </Animated.View>

        {trialDays ? (
          <Animated.View entering={enter(260)} style={styles.timeline}>
            <View style={styles.timelineLine} />
            <TimelineStep icon="lock-open" title="Today" label={`${zeroPrice(offer)} · full access`} active />
            {remindersOn ? (
              <TimelineStep icon="notifications" title={shortDate(trialDays - 1)} label="Reminder" />
            ) : null}
            <TimelineStep icon="card" title={shortDate(trialDays)} label={`${price}/year`} />
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(340)} style={styles.benefits}>
          {BENEFITS.map((benefit) => (
            <View key={benefit.text} style={styles.benefit}>
              <View style={styles.benefitIcon}>
                <Ionicons name={benefit.icon} size={rf(16)} color={PRIMARY} />
              </View>
              <Text style={styles.benefitText}>{benefit.text}</Text>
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
  close: {
    width: rs(32),
    height: rs(32),
    borderRadius: rs(16),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFEBE2",
  },
  header: { alignItems: "center", gap: rs(6) },
  giftCircle: {
    width: rs(56),
    height: rs(56),
    borderRadius: rs(28),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E6EFDF",
    marginBottom: rs(4),
  },
  eyebrow: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12),
    letterSpacing: 1.2,
    color: PRIMARY,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    lineHeight: rf(34),
    letterSpacing: -0.7,
    color: "#2E2E2E",
    textAlign: "center",
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14.5),
    lineHeight: rf(20),
    color: ScanResultColors.textSecondary,
    textAlign: "center",
  },
  ticket: { borderRadius: rs(22), overflow: "hidden" },
  ticketShadow: {
    borderRadius: rs(22),
    shadowColor: PRIMARY_DARK,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  trialChip: {
    paddingHorizontal: rs(10),
    paddingVertical: rs(4),
    borderRadius: rs(9),
    backgroundColor: MINT,
    marginBottom: rs(4),
  },
  trialChipText: { fontFamily: Fonts.cardTitle, fontSize: rf(11), letterSpacing: 0.6, color: PRIMARY_DARK },
  ticketTop: { alignItems: "center", paddingTop: rs(20), paddingBottom: rs(16) },
  bigRow: { flexDirection: "row", alignItems: "flex-end", gap: rs(6) },
  bigPercent: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(76),
    lineHeight: rf(80),
    letterSpacing: -2,
    color: "#FFFFFF",
  },
  bigOff: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    lineHeight: rf(40),
    color: MINT,
  },
  ticketPlan: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: MINT, marginTop: rs(2) },
  perforation: { height: rs(22), flexDirection: "row", alignItems: "center" },
  notch: { width: rs(22), height: rs(22), borderRadius: rs(11), backgroundColor: BG },
  notchLeft: { marginLeft: rs(-11) },
  notchRight: { marginRight: rs(-11) },
  dashes: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: rs(8),
  },
  dash: { width: rs(7), height: 2, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.28)" },
  ticketBottom: { alignItems: "center", paddingTop: rs(14), paddingBottom: rs(22), gap: rs(6) },
  priceRow: { flexDirection: "row", alignItems: "center", gap: rs(8) },
  oldPrice: {
    fontFamily: Fonts.body,
    fontSize: rf(17),
    color: "rgba(255,255,255,0.6)",
    textDecorationLine: "line-through",
  },
  newPrice: { fontFamily: Fonts.pageTitle, fontSize: rf(28), color: "#FFFFFF" },
  per: { fontFamily: Fonts.body, fontSize: rf(15), color: MINT, marginLeft: rs(-6) },
  ticketNote: {
    fontFamily: Fonts.body,
    fontSize: rf(12.5),
    color: "rgba(255,255,255,0.75)",
    textAlign: "center",
    paddingHorizontal: rs(16),
  },
  timeline: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: rs(14),
    paddingHorizontal: rs(8),
    borderRadius: rs(18),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  timelineLine: {
    position: "absolute",
    top: rs(14) + rs(16),
    left: rs(48),
    right: rs(48),
    height: 2,
    backgroundColor: "#E3E8DE",
  },
  step: { flex: 1, alignItems: "center", gap: rs(3) },
  stepDot: {
    width: rs(32),
    height: rs(32),
    borderRadius: rs(16),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E6EFDF",
    marginBottom: rs(3),
  },
  stepDotActive: { backgroundColor: PRIMARY },
  stepTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(13.5), color: "#2E2E2E" },
  stepLabel: { fontFamily: Fonts.body, fontSize: rf(12), color: ScanResultColors.textSecondary },
  benefits: { gap: rs(10) },
  benefit: { flexDirection: "row", alignItems: "center", gap: rs(10) },
  benefitIcon: {
    width: rs(30),
    height: rs(30),
    borderRadius: rs(10),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E6EFDF",
  },
  benefitText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(14.5),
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
