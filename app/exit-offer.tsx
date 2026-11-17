import { Fonts, ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import { markExitOfferSeen } from "@/lib/exit-offer-storage";
import { purchaseFromFunnel } from "@/lib/funnel-purchase";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { noteExitOfferSeen, useExitOffer } from "@/lib/hooks/use-exit-offer";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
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

const BG = "#F6F4EF";
const PAPER = "#FBEFD5";
const PAPER_INK = "#2B2116";
const PAPER_INK_SOFT = "#7A6648";
const PAPER_RULE = "#CDB27E";
const STAMP = "#B8452E";
const CARD = "#FFFFFF";
const INK = "#1F1F1F";
const INK_SOFT = "#6B6B6B";
const RULE = "#D9D5CC";
const PRIMARY = "#325C3A";
const MONO = "Menlo";

const BENEFITS = [
  "Every scan checked against your allergies",
  "Flagged ingredients explained plainly",
  "Better picks side by side",
];

/** "Nov 13", for the schedule. */
function shortDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** A column of small cut-outs down one side of the voucher, like a torn-off coupon edge. */
function Scallops({ side }: { side: "left" | "right" }) {
  return (
    <View style={[styles.scallops, side === "left" ? styles.scallopsLeft : styles.scallopsRight]}>
      {Array.from({ length: 9 }, (_, i) => (
        <View key={i} style={styles.scallop} />
      ))}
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
        <Ionicons name={icon} size={rf(15)} color={active ? "#FFFFFF" : INK} />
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
        <ActivityIndicator color={INK} />
      </View>
    );
  }

  const price = offer.product.priceString;
  const ctaTitle = trialDays ? "Start My Free Trial" : `Get ${discount}% Off`;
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
            <Ionicons name="close" size={rf(22)} color={INK} />
          </Pressable>
        </View>

        <Animated.View entering={enter(0)} style={styles.header}>
          <Text style={styles.title}>{`Before you go,\nhere’s ${discount}% off.`}</Text>
          <Text style={styles.subtitle}>
            It&apos;s only on this screen. Close it and the price goes back to{" "}
            {yearly.product.priceString}.
          </Text>
        </Animated.View>

        <Animated.View entering={enter(100)}>
          <View style={styles.voucher}>
            <View style={styles.voucherFrame} pointerEvents="none" />
            <Scallops side="left" />
            <Scallops side="right" />

            <View style={styles.voucherMain}>
              <Text style={styles.mono}>GUTSY PRO · YEARLY</Text>
              <View style={styles.bigRow}>
                <Text style={styles.bigPercent}>{discount}%</Text>
                <View>
                  <Text style={styles.bigOff}>OFF</Text>
                  <Text style={styles.bigOffSub}>every year</Text>
                </View>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.newPrice}>{price}</Text>
                <Text style={styles.per}>/yr</Text>
                <Text style={styles.oldPrice}>{yearly.product.priceString}</Text>
              </View>
            </View>

            <View style={styles.perforation}>
              <View style={[styles.punch, styles.punchTop]} />
              <View style={styles.perforationLine} />
              <View style={[styles.punch, styles.punchBottom]} />
            </View>

            <View style={styles.stub}>
              <View style={styles.stubText}>
                <Text style={styles.stubBig}>{trialDays ? `${trialDays} DAYS FREE` : "ONE TIME"}</Text>
                <Text style={styles.stubSmall}>{trialDays ? "ONE TIME ONLY" : "THIS SCREEN ONLY"}</Text>
              </View>
            </View>
          </View>
          <Text style={styles.voucherNote}>
            About {weeklyEquivalent(offer)} a week. Renews at {price}, not {yearly.product.priceString}.
          </Text>
        </Animated.View>

        {trialDays ? (
          <Animated.View entering={enter(200)} style={styles.timeline}>
            <View style={styles.timelineLine} />
            <TimelineStep icon="lock-open-outline" title="Today" label={`${zeroPrice(offer)} · full access`} active />
            {remindersOn ? (
              <TimelineStep icon="notifications-outline" title={shortDate(trialDays - 1)} label="Reminder" />
            ) : null}
            <TimelineStep icon="card-outline" title={shortDate(trialDays)} label={`${price}/year`} />
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(280)} style={styles.section}>
          <Text style={styles.sectionLabel}>What you get</Text>
          {BENEFITS.map((text) => (
            <View key={text} style={styles.benefit}>
              <View style={styles.check}>
                <Ionicons name="checkmark" size={rf(12)} color="#FFFFFF" />
              </View>
              <Text style={styles.benefitText}>{text}</Text>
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

const SCALLOP = rs(12);
const PUNCH = rs(24);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  center: { alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: rs(20), paddingBottom: rs(16), gap: rs(22) },
  nav: { minHeight: rs(32), flexDirection: "row", alignItems: "center" },
  close: { width: rs(32), height: rs(32), alignItems: "flex-start", justifyContent: "center" },
  header: { gap: rs(8) },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(30),
    lineHeight: rf(36),
    letterSpacing: rp(-0.8),
    color: INK,
  },
  subtitle: { fontFamily: Fonts.body, fontSize: rf(15), lineHeight: rf(21), color: INK_SOFT },
  voucher: {
    flexDirection: "row",
    minHeight: rs(168),
    backgroundColor: PAPER,
    borderRadius: rs(6),
    overflow: "hidden",
    shadowColor: "#5A4524",
    shadowOpacity: 0.12,
    shadowRadius: rp(10),
    shadowOffset: { width: 0, height: rp(4) },
  },
  voucherFrame: {
    position: "absolute",
    top: rs(9),
    bottom: rs(9),
    left: rs(16),
    right: rs(16),
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: PAPER_RULE,
    borderRadius: rs(3),
  },
  scallops: {
    position: "absolute",
    top: 0,
    bottom: 0,
    justifyContent: "space-evenly",
  },
  scallopsLeft: { left: -SCALLOP / 2 },
  scallopsRight: { right: -SCALLOP / 2 },
  scallop: { width: SCALLOP, height: SCALLOP, borderRadius: SCALLOP / 2, backgroundColor: BG },
  voucherMain: {
    flex: 1,
    paddingLeft: rs(30),
    paddingRight: rs(12),
    paddingVertical: rs(22),
    justifyContent: "center",
  },
  mono: { fontFamily: MONO, fontSize: rf(11), letterSpacing: rp(1.2), color: PAPER_INK_SOFT },
  bigRow: { flexDirection: "row", alignItems: "center", gap: rs(6), marginTop: rs(2) },
  bigPercent: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(64),
    lineHeight: rf(72),
    letterSpacing: rp(-2.5),
    color: PAPER_INK,
  },
  bigOff: { fontFamily: Fonts.pageTitle, fontSize: rf(24), lineHeight: rf(26), color: PAPER_INK },
  bigOffSub: { fontFamily: MONO, fontSize: rf(10), letterSpacing: rp(0.6), color: PAPER_INK_SOFT },
  priceRow: { flexDirection: "row", alignItems: "baseline" },
  newPrice: { fontFamily: Fonts.pageTitle, fontSize: rf(19), color: PAPER_INK },
  per: { fontFamily: Fonts.body, fontSize: rf(13), color: PAPER_INK_SOFT, marginLeft: rs(1) },
  oldPrice: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: PAPER_INK_SOFT,
    textDecorationLine: "line-through",
    marginLeft: rs(8),
  },
  perforation: { width: PUNCH, alignItems: "center" },
  perforationLine: {
    flex: 1,
    marginVertical: PUNCH / 2 + rs(4),
    borderLeftWidth: 2,
    borderStyle: "dotted",
    borderColor: PAPER_RULE,
  },
  punch: {
    position: "absolute",
    width: PUNCH,
    height: PUNCH,
    borderRadius: PUNCH / 2,
    backgroundColor: BG,
  },
  punchTop: { top: -PUNCH / 2 },
  punchBottom: { bottom: -PUNCH / 2 },
  stub: { width: rs(78), alignItems: "center", justifyContent: "center", paddingRight: rs(10) },
  stubText: {
    width: rs(150),
    alignItems: "center",
    transform: [{ rotate: "-90deg" }],
  },
  stubBig: { fontFamily: Fonts.pageTitle, fontSize: rf(17), letterSpacing: rp(1), color: STAMP },
  stubSmall: { fontFamily: MONO, fontSize: rf(9.5), letterSpacing: rp(1), color: PAPER_INK_SOFT, marginTop: rs(2) },
  voucherNote: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: INK_SOFT,
    textAlign: "center",
    marginTop: rs(10),
  },
  section: { gap: rs(10) },
  sectionLabel: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: INK },
  timeline: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: rs(16),
    paddingHorizontal: rs(8),
    borderRadius: rs(18),
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  timelineLine: {
    position: "absolute",
    top: rs(16) + rs(17),
    left: rs(52),
    right: rs(52),
    height: rp(1.5),
    backgroundColor: "#E4E4E4",
  },
  step: { flex: 1, alignItems: "center", gap: rs(3) },
  stepDot: {
    width: rs(34),
    height: rs(34),
    borderRadius: rs(17),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F1F1",
    marginBottom: rs(4),
  },
  stepDotActive: { backgroundColor: INK },
  stepTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(13.5), color: INK },
  stepLabel: { fontFamily: Fonts.body, fontSize: rf(12), color: INK_SOFT },
  check: {
    width: rs(20),
    height: rs(20),
    borderRadius: rs(10),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
  },
  benefit: { flexDirection: "row", alignItems: "center", gap: rs(10) },
  benefitText: { flex: 1, fontFamily: Fonts.body, fontSize: rf(14.5), lineHeight: rf(20), color: INK },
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
    borderTopColor: RULE,
  },
  cta: {
    height: rs(54),
    borderRadius: rs(27),
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaPressed: { opacity: 0.85 },
  ctaText: { fontFamily: Fonts.button, fontSize: rf(17), color: "#FFFFFF" },
  ctaCaption: {
    marginTop: rs(8),
    textAlign: "center",
    fontFamily: Fonts.body,
    fontSize: rf(12.5),
    color: INK_SOFT,
  },
});
