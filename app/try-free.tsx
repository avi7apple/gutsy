import {
  BorderRadius,
  Colors,
  Fonts,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { track, useTrackScreen } from "@/lib/analytics";
import { useBlockBack } from "@/lib/hooks/use-block-back";
import { usePaywallFunnelAccessGuard } from "@/lib/hooks/use-paywall-funnel-access-guard";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import { recordPaywallFunnelStep } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

const PHONE_HEIGHT_RATIO = 0.4;
const SCAN_LINE_HEIGHT = 3;
const NOTCH_WIDTH = 100;
const NOTCH_HEIGHT = 28;
// Space consumed inside the phone frame by everything except the viewfinder:
// paddingTop(notch+16) + viewfinder gap + toolbarPill + shutterBtn + paddingBottom
const PHONE_INNER_RESERVED = NOTCH_HEIGHT + 16 + 12 + 28 + 8 + 40 + 16;

export default function TryFreeScreen() {
  const router = useRouter();
  const { height: winHeight, width: winWidth } = useWindowDimensions();
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const isCompactScreen = breakpoint === "small" || breakpoint === "medium";
  const checkingAccess = usePaywallFunnelAccessGuard();
  const [goal, setGoal] = useState<string | null>(null);
  useBlockBack();
  useTrackScreen("try_free");

  useEffect(() => {
    getOnboardingProfile().then((p) => {
      if (p?.goal) setGoal(p.goal);
    });
  }, []);

  // Compute sizes first — used in animated styles below
  const phoneHeight = winHeight * PHONE_HEIGHT_RATIO;
  const phoneWidth = Math.min(phoneHeight * 0.52, winWidth * 0.7);
  const viewfinderSize = Math.min(
    130,
    Math.max(72, phoneHeight - PHONE_INNER_RESERVED),
  );
  const cornerSize = Math.max(12, viewfinderSize * 0.16);

  useEffect(() => {
    void saveLocalPaywallFunnelStep("try_free");
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await recordPaywallFunnelStep(user.id, "try_free");
      }
    })();
  }, []);

  const phoneFloat = useSharedValue(0);
  const phoneRotate = useSharedValue(0);
  const scanLineY = useSharedValue(0);

  useEffect(() => {
    phoneFloat.value = withRepeat(
      withTiming(1, { duration: 3000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    phoneRotate.value = withRepeat(
      withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    scanLineY.value = withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, []);

  const phoneAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(phoneFloat.value, [0, 1], [0, 8]) },
      { rotate: `${interpolate(phoneRotate.value, [0, 1], [-0.8, 0.8])}deg` },
    ],
  }));

  // viewfinderSize is defined above, before this hook — captured correctly
  const scanLineAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          scanLineY.value,
          [0, 1],
          [0, viewfinderSize - SCAN_LINE_HEIGHT],
        ),
      },
    ],
  }));

  const handleTryFree = () => {
    track("try_free_continue");
    router.push("/reminder-promise");
  };

  if (checkingAccess) {
    return <View style={styles.accessCheck} />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={[styles.topBar, isCompactScreen && styles.topBarCompact]}>
        <TouchableOpacity
          style={styles.signInBtn}
          onPress={() => {
            track("try_free_sign_in_clicked");
            router.push("/create-account");
          }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Text style={styles.signInText}>
            Already have an account? Sign in
          </Text>
        </TouchableOpacity>
      </View>

      {/* Headline */}
      <View
        style={[
          styles.headlineBlock,
          isCompactScreen && styles.headlineBlockCompact,
        ]}
      >
        <Text
          style={[
            styles.headlineLine1,
            isSmallScreen && styles.headlineLineTight,
          ]}
        >
          We want you to
        </Text>
        <Text
          style={[
            styles.headlineLine2,
            isSmallScreen && styles.headlineLineTight,
          ]}
        >
          try Gutsy for free.
        </Text>
      </View>

      {/* Phone mockup */}
      <View style={[styles.phoneWrap, { height: phoneHeight }]}>
        <Animated.View
          style={[
            styles.phoneFrame,
            {
              width: phoneWidth,
              height: phoneHeight,
              borderRadius: phoneWidth * 0.12,
            },
            phoneAnimatedStyle,
          ]}
        >
          {/* Dynamic island notch */}
          <View
            style={[
              styles.notch,
              {
                width: NOTCH_WIDTH,
                height: NOTCH_HEIGHT,
                borderRadius: NOTCH_HEIGHT / 2,
              },
            ]}
          />

          {/* Screen content — all inside the phone, no overflow */}
          <View style={[styles.phoneScreen, { paddingTop: NOTCH_HEIGHT + 12 }]}>
            {/* Viewfinder box */}
            <View style={{ width: viewfinderSize, height: viewfinderSize }}>
              {/* L-shaped corner brackets */}
              <View
                style={[
                  styles.corner,
                  styles.cornerTL,
                  { width: cornerSize, height: cornerSize },
                ]}
              />
              <View
                style={[
                  styles.corner,
                  styles.cornerTR,
                  { width: cornerSize, height: cornerSize },
                ]}
              />
              <View
                style={[
                  styles.corner,
                  styles.cornerBL,
                  { width: cornerSize, height: cornerSize },
                ]}
              />
              <View
                style={[
                  styles.corner,
                  styles.cornerBR,
                  { width: cornerSize, height: cornerSize },
                ]}
              />
              {/* Product silhouette */}
              <Ionicons
                name="cube-outline"
                size={viewfinderSize * 0.35}
                color="rgba(255,255,255,0.75)"
                style={[
                  styles.emoji,
                  { marginTop: -(viewfinderSize * 0.35) / 2 },
                ]}
              />
              {/* Scan line — absolutely positioned inside viewfinder */}
              <Animated.View
                style={[
                  styles.scanLineWrap,
                  { width: viewfinderSize },
                  scanLineAnimatedStyle,
                ]}
              >
                <LinearGradient
                  colors={["transparent", Colors.accent, "transparent"]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={{ height: SCAN_LINE_HEIGHT, width: "100%" }}
                />
              </Animated.View>
            </View>

            {/* Toolbar pill */}
            <View style={styles.toolbarPill}>
              <Text style={styles.toolbarLabel}>Scan</Text>
              <View style={styles.toolbarIcons}>
                <View style={styles.toolbarIcon} />
                <View style={styles.toolbarIcon} />
                <View style={styles.toolbarIcon} />
              </View>
            </View>

            {/* Shutter button */}
            <View style={styles.shutterBtn} />
          </View>
        </Animated.View>
      </View>

      {/* Bottom action zone */}
      <View
        style={[styles.bottomZone, isCompactScreen && styles.bottomZoneCompact]}
      >
        <Text
          style={[styles.noPayment, isSmallScreen && styles.noPaymentTight]}
        >
          No Payment Due Now.
        </Text>
        {goal ? (
          <View style={styles.goalChip}>
            <Text style={styles.goalChipText}>Built for your goal: {goal}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handleTryFree}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>Try for $0.00</Text>
        </TouchableOpacity>
        <Text style={[styles.pricing, isSmallScreen && styles.pricingTight]}>
          {/* The real, final price shows on the next screen before you're ever charged — never hardcoded here. */}
          You&apos;ll see the exact price before you&apos;re charged. Cancel
          anytime.
        </Text>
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
  signInBtn: {
    alignSelf: "flex-end",
  },
  signInText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.primary,
    fontWeight: "600",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    paddingTop: Spacing.xs,
    minHeight: rs(44),
  },
  topBarCompact: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    minHeight: rs(36),
  },
  headlineBlock: {
    paddingHorizontal: Spacing.xxl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    alignItems: "center",
  },
  headlineBlockCompact: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  headlineLine1: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(32),
    color: Colors.text,
    lineHeight: rf(40),
    letterSpacing: -0.5,
    textAlign: "center",
  },
  headlineLine2: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(32),
    color: Colors.primary,
    lineHeight: rf(40),
    letterSpacing: -0.5,
    fontStyle: "italic",
    marginTop: rs(2),
    textAlign: "center",
  },
  headlineLineTight: {
    fontSize: rf(28),
    lineHeight: rf(34),
  },
  goalChip: {
    backgroundColor: `${Colors.primary}12`,
    borderRadius: rs(20),
    borderWidth: 1,
    borderColor: `${Colors.primary}30`,
    paddingHorizontal: rs(12),
    paddingVertical: rs(5),
  },
  goalChipText: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: Colors.primary,
    fontWeight: "600",
  },
  phoneWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  phoneFrame: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.3)",
    overflow: "hidden",
    ...Shadows.lg,
  },
  notch: {
    position: "absolute",
    top: 8,
    left: "50%",
    marginLeft: -NOTCH_WIDTH / 2,
    backgroundColor: "#0d0d0d",
    zIndex: 2,
  },
  phoneScreen: {
    flex: 1,
    backgroundColor: "#0d0d0d",
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 12,
  },
  corner: {
    position: "absolute",
    borderColor: Colors.accent,
    borderWidth: 2,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  emoji: {
    position: "absolute",
    alignSelf: "center",
    top: "50%",
  },
  scanLineWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    height: SCAN_LINE_HEIGHT,
  },
  toolbarPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginTop: 10,
    width: "60%",
  },
  toolbarLabel: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: "rgba(255,255,255,0.6)",
  },
  toolbarIcons: {
    flexDirection: "row",
    gap: 4,
  },
  toolbarIcon: {
    width: 16,
    height: 16,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  shutterBtn: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
    backgroundColor: "transparent",
    marginTop: 8,
  },
  bottomZone: {
    paddingHorizontal: Spacing.xxl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxxl + 8,
    alignItems: "center",
    gap: rs(12),
  },
  bottomZoneCompact: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: rs(10),
  },
  noPayment: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.textMuted,
  },
  noPaymentTight: {
    fontSize: rf(13),
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.xxxl,
    borderRadius: BorderRadius.lg,
    width: "100%",
    alignItems: "center",
    ...Shadows.md,
  },
  primaryBtnText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
    color: "#FFFFFF",
  },
  pricing: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: Colors.textMuted,
    marginTop: Spacing.lg,
  },
  pricingTight: {
    marginTop: Spacing.sm,
    fontSize: rf(11),
  },
});
