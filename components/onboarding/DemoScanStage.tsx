import OnboardingCTA from "@/components/onboarding/OnboardingCTA";
import {
  RescoreVerdictReasons,
  RescoreVerdictText,
} from "@/components/onboarding/RescoreVerdict";
import { ScanResultSheet } from "@/components/scan-result/ScanResultSheet";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { allowOnboardingDetailPreview } from "@/lib/onboarding-preview";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import {
  DEMO_PRODUCT_SHORT_NAME,
  DEMO_SCAN_PHOTO,
  DEMO_SCAN_PHOTO_ASPECT,
  DEMO_SCAN_SCENE,
} from "@/lib/onboarding-demo-scan";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { UserAdjustment } from "@/lib/scoring-engine";
import type { ScanResult } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BG = ScanResultColors.background;
/** Room the sticky CTA takes over the sheet (button + caption + padding), before the safe-area inset. */
const CTA_BAR_HEIGHT = 112;
const SCAN_SWEEP_MS = 1100;

type Phase = "scanning" | "found" | "sheet";

interface DemoScanStageProps {
  result: ScanResult;
  profile: OnboardingProfile | null;
  /** Shown in the swap card (locked during onboarding, like the real result). */
  alternatives: AlternativeProduct[];
  eyebrow: string;
  title: string;
  /** Pill text while the scan line sweeps. */
  scanningLabel: string;
  /** Pill text once the product is locked on. */
  foundLabel: string;
  /** Card above the product card in the sheet (e.g. the rescore explanation). */
  topSlot?: React.ReactNode;
  /** Card right under the product card (e.g. "This score isn't about you yet"). */
  afterScoreSlot?: React.ReactNode;
  /** Show only the product card and slots (the first, not-yet-personal scan). */
  hideDetails?: boolean;
  /**
   * When set, the sheet-phase stage shows the personal verdict right over the
   * blurred scene instead of just shrinking the product under the title: the
   * photo settles small in the top-left with a score badge, "most people vs.
   * you" sits beside it, and the exact reasons that moved it sit below. The
   * sheet itself then opens straight on the normal, unaltered result — no
   * extra card above the product. Used only by the rescore reveal.
   */
  verdict?: {
    genericScore: number;
    personalScore: number;
    adjustments: UserAdjustment[];
    /** Real, non-personal concern-flag count — shown when `adjustments` is empty. */
    genericConcernCount?: number;
  };
  ctaTitle: string;
  ctaCaption?: string;
  /** Title once the result is on screen, when the scanning title would no longer be true. */
  titleAfterScan?: string;
  /** Quiet pill instead of the green success pill, for results that aren't good news. */
  foundPillNeutral?: boolean;
  /** Small action under the CTA (e.g. "How your score is made"). */
  ctaAccessory?: React.ReactNode;
  onContinue: () => void;
  onBack?: () => void;
}

/**
 * Onboarding's live-looking scan: a viewfinder over a real photo of the
 * product, the camera's scan sweep and lock-on, then the app's real result
 * sheet slides up from below — the same component a real scan shows.
 */
export default function DemoScanStage({
  result,
  profile,
  alternatives,
  eyebrow,
  title,
  scanningLabel,
  foundLabel,
  topSlot,
  afterScoreSlot,
  hideDetails,
  verdict,
  ctaTitle,
  ctaCaption,
  titleAfterScan,
  foundPillNeutral,
  ctaAccessory,
  onContinue,
  onBack,
}: DemoScanStageProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [phase, setPhase] = useState<Phase>("scanning");
  // Full-screen sheet covers the photo, so the status bar switches to dark text.
  const [sheetExpanded, setSheetExpanded] = useState(false);

  const footerOverlay = rs(CTA_BAR_HEIGHT) + insets.bottom;
  // Peek high enough that the score card clears the sticky CTA; the product stays visible above.
  const collapsedHeight = Math.round(height * 0.5) + insets.bottom;

  // The whole box, sharp, inside the viewfinder (the scene behind it is blurred).
  const frameTop = insets.top + rs(104);
  const productWidth = Math.min(width * 0.6, rs(250));
  const productHeight = productWidth / DEMO_SCAN_PHOTO_ASPECT;
  const framePad = rs(14);
  const frameWidth = productWidth + framePad * 2;
  const frameHeight = productHeight + framePad * 2;
  // When the sheet rises, the product shrinks to fit between the title and the sheet.
  const sheetTop = height - collapsedHeight;
  const fitScale = Math.min(
    1,
    Math.max(0.4, (sheetTop - frameTop - rs(12)) / frameHeight),
  );

  // With a verdict, the product instead settles small in the top-left, next to the
  // "most people vs. you" text, rather than filling most of the gap above the sheet.
  const finalFrameWidth = rs(104);
  const finalFrameHeight = finalFrameWidth / DEMO_SCAN_PHOTO_ASPECT;
  const finalFrameLeft = rs(16);
  const finalFrameTop = insets.top + rs(100);
  const scaleTarget = verdict ? finalFrameWidth / frameWidth : fitScale;
  const initialFrameLeft = (width - frameWidth) / 2;
  // Transforms apply around the view's own (unscaled) center, so the translate that
  // lands the scaled frame's top-left corner at the target point has to account for
  // the half-size that scaling trims off each edge.
  const targetTranslateY = verdict
    ? finalFrameTop - (frameTop + (frameHeight * (1 - scaleTarget)) / 2)
    : (-frameHeight * (1 - scaleTarget)) / 2;
  const targetTranslateX = verdict
    ? finalFrameLeft - (initialFrameLeft + (frameWidth * (1 - scaleTarget)) / 2)
    : 0;

  const sweep = useRef(new Animated.Value(0)).current;
  const lock = useRef(new Animated.Value(0)).current;
  const shrink = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(collapsedHeight + 40)).current;
  const sheetHeight = useRef(new Animated.Value(collapsedHeight)).current;
  const ctaOpacity = useRef(new Animated.Value(0)).current;

  // The reveal scan shows the full result, so its ingredient and additive pages open
  // before sign-up. The first sample scan (hideDetails) keeps its list hidden.
  useEffect(() => {
    if (!hideDetails) allowOnboardingDetailPreview();
  }, [hideDetails]);

  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let loop: Animated.CompositeAnimation | null = null;

    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (cancelled) return;
      const sweepMs = reduceMotion ? 0 : SCAN_SWEEP_MS;
      if (!reduceMotion) {
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(sweep, {
              toValue: 1,
              duration: sweepMs / 2,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(sweep, {
              toValue: 0,
              duration: sweepMs / 2,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        );
        loop.start();
      }

      timers.push(
        setTimeout(
          () => {
            if (cancelled) return;
            setPhase("found");
            if (process.env.EXPO_OS === "ios")
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            Animated.timing(lock, {
              toValue: 1,
              duration: 220,
              useNativeDriver: false,
            }).start();
          },
          reduceMotion ? 300 : sweepMs * 1.6,
        ),
      );
      timers.push(
        setTimeout(
          () => {
            if (cancelled) return;
            loop?.stop();
            setPhase("sheet");
            if (process.env.EXPO_OS === "ios")
              void Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            Animated.parallel([
              Animated.spring(sheetY, {
                toValue: 0,
                friction: 9,
                tension: 60,
                useNativeDriver: true,
              }),
              Animated.spring(shrink, {
                toValue: 1,
                friction: 9,
                tension: 60,
                useNativeDriver: true,
              }),
              Animated.timing(ctaOpacity, {
                toValue: 1,
                duration: 260,
                delay: 160,
                useNativeDriver: true,
              }),
            ]).start();
          },
          reduceMotion ? 700 : sweepMs * 1.6 + 750,
        ),
      );
    });

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      loop?.stop();
    };
  }, [ctaOpacity, lock, sheetY, shrink, sweep]);

  const cornerColor = lock.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(255,255,255,0.95)", Colors.success],
  });
  const lineY = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [0, frameHeight - 3],
  });
  const stageScale = shrink.interpolate({
    inputRange: [0, 1],
    outputRange: [1, scaleTarget],
  });
  const stageShiftY = shrink.interpolate({
    inputRange: [0, 1],
    outputRange: [0, targetTranslateY],
  });
  const stageShiftX = shrink.interpolate({
    inputRange: [0, 1],
    outputRange: [0, targetTranslateX],
  });
  // The verdict text, reasons and score badge fade in with the sheet and CTA.
  const titleOpacity = verdict
    ? ctaOpacity.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
    : 1;

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle={sheetExpanded ? "dark-content" : "light-content"}
        animated
      />
      <Image
        source={DEMO_SCAN_SCENE}
        style={[styles.photo, { width, height }]}
        resizeMode="cover"
        blurRadius={24}
      />
      <LinearGradient
        colors={["rgba(8,12,9,0.78)", "rgba(8,12,9,0.5)", "rgba(8,12,9,0.62)"]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={[styles.header, { paddingTop: insets.top + rs(8) }]}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={styles.backButton}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={rf(20)} color="#FFFFFF" />
          </Pressable>
        ) : (
          // Keeps the title centred; no back here, so nothing to draw.
          <View style={styles.backButtonSpacer} />
        )}
        <View style={styles.headerCenter}>
          <Animated.View style={[styles.headerText, { opacity: titleOpacity }]}>
            <Text style={styles.eyebrow}>{eyebrow}</Text>
            <Text style={styles.title}>{phase === "sheet" && titleAfterScan ? titleAfterScan : title}</Text>
          </Animated.View>
          {verdict ? (
            <Animated.View style={[styles.verdictPillRow, { opacity: ctaOpacity }]} pointerEvents="none">
              <View style={styles.verdictPill}>
                <Ionicons name="person-circle" size={rf(14)} color="#C0DD97" />
                <Text style={styles.verdictPillText} numberOfLines={1}>
                  Re-scored with your answers
                </Text>
              </View>
            </Animated.View>
          ) : null}
        </View>
        <View style={styles.backButtonSpacer} />
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.frame,
          {
            top: frameTop,
            width: frameWidth,
            height: frameHeight,
            left: (width - frameWidth) / 2,
            transform: [
              { translateX: stageShiftX },
              { translateY: stageShiftY },
              { scale: stageScale },
            ],
          },
        ]}
      >
        <Image
          source={DEMO_SCAN_PHOTO}
          style={[
            styles.product,
            {
              top: framePad,
              left: framePad,
              width: productWidth,
              height: productHeight,
            },
          ]}
          resizeMode="cover"
          accessibilityLabel={`${DEMO_PRODUCT_SHORT_NAME} box`}
        />
        {phase !== "sheet" ? (
          <Animated.View
            style={[
              styles.scanLine,
              phase === "found" && styles.scanLineLocked,
              { transform: [{ translateY: lineY }] },
            ]}
          />
        ) : null}
        <Animated.View
          style={[styles.corner, styles.topLeft, { borderColor: cornerColor }]}
        />
        <Animated.View
          style={[styles.corner, styles.topRight, { borderColor: cornerColor }]}
        />
        <Animated.View
          style={[
            styles.corner,
            styles.bottomLeft,
            { borderColor: cornerColor },
          ]}
        />
        <Animated.View
          style={[
            styles.corner,
            styles.bottomRight,
            { borderColor: cornerColor },
          ]}
        />
      </Animated.View>

      {phase !== "sheet" ? (
        <View
          pointerEvents="none"
          style={[styles.pillRow, { top: frameTop + frameHeight + rs(16) }]}
        >
          <View style={[styles.pill, phase === "found" && !foundPillNeutral && styles.pillFound]}>
            {phase === "found" ? (
              <Ionicons name="checkmark-circle" size={rf(16)} color="#FFFFFF" />
            ) : (
              <View style={styles.liveDot} />
            )}
            <Text style={styles.pillText} numberOfLines={1}>
              {phase === "found" ? foundLabel : scanningLabel}
            </Text>
          </View>
        </View>
      ) : null}

      {verdict ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.verdictBadge,
              {
                top: finalFrameTop + finalFrameHeight - rs(16),
                left: finalFrameLeft + finalFrameWidth - rs(16),
                opacity: ctaOpacity,
                borderColor: getScoreTier(verdict.personalScore).accent,
                backgroundColor: getScoreTier(verdict.personalScore).bg,
              },
            ]}
          >
            <Text
              style={[
                styles.verdictBadgeText,
                { color: getScoreTier(verdict.personalScore).color },
              ]}
            >
              {verdict.personalScore}
            </Text>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.verdictTextWrap,
              {
                top: finalFrameTop,
                left: finalFrameLeft + finalFrameWidth + rs(14),
                right: rs(16),
                height: finalFrameHeight,
                opacity: ctaOpacity,
              },
            ]}
          >
            <RescoreVerdictText
              genericScore={verdict.genericScore}
              personalScore={verdict.personalScore}
              adjustmentCount={verdict.adjustments.length}
              ingredientCount={
                new Set(verdict.adjustments.map((a) => (a.matched ?? a.id).toLowerCase())).size
              }
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.verdictReasonsWrap,
              {
                top: finalFrameTop + finalFrameHeight + rs(20),
                opacity: ctaOpacity,
              },
            ]}
          >
            <RescoreVerdictReasons
              adjustments={verdict.adjustments}
              score={verdict.personalScore}
              hasSwap={alternatives.length > 0}
              genericConcernCount={verdict.genericConcernCount}
            />
          </Animated.View>
        </>
      ) : null}

      {/* The real result sheet, as a real scan shows it. */}
      {/* Entry slide (native driver) and drag height (JS driver) live on separate views, like the real scan screen. */}
      <Animated.View
        pointerEvents={phase === "sheet" ? "box-none" : "none"}
        style={[styles.sheetSlide, { transform: [{ translateY: sheetY }] }]}
      >
        <Animated.View style={[styles.sheetWrap, { height: sheetHeight }]}>
          <ScanResultSheet
            variant="sheet"
            result={result}
            profile={profile}
            onDismiss={() => undefined}
            onContinue={onContinue}
            savedScanId={null}
            onScanAgain={() => undefined}
            fromOnboarding
            demo
            topSlot={topSlot}
            afterScoreSlot={afterScoreSlot}
            hideDetails={hideDetails}
            savedAlternatives={alternatives}
            alternativesLoading={false}
            footerOverlayHeight={footerOverlay}
            peekHeight={collapsedHeight}
            sheetHeightAnim={sheetHeight}
            onSheetStateChange={setSheetExpanded}
          />
        </Animated.View>
      </Animated.View>

      <Animated.View
        pointerEvents={phase === "sheet" ? "box-none" : "none"}
        style={[styles.ctaBar, { opacity: ctaOpacity }]}
      >
        <LinearGradient
          colors={["rgba(248,249,246,0)", BG]}
          locations={[0, 0.3]}
          style={[
            styles.ctaGradient,
            { paddingBottom: rs(16) + insets.bottom },
          ]}
          pointerEvents="box-none"
        >
          <OnboardingCTA
            title={ctaTitle}
            caption={ctaCaption}
            onPress={onContinue}
          />
          {ctaAccessory ? <View style={styles.ctaAccessory}>{ctaAccessory}</View> : null}
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const CORNER = 26;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0B0F0C",
    overflow: "hidden",
  },
  photo: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: rs(16),
    gap: rs(10),
  },
  backButton: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  backButtonSpacer: {
    width: rs(40),
  },
  headerCenter: {
    flex: 1,
  },
  headerText: {
    alignItems: "center",
    paddingTop: rs(2),
  },
  // Spans the header's centre slot at the back button's height, so the pill
  // sits centred on screen and level with the back button.
  verdictPillRow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: rs(40),
    alignItems: "center",
    justifyContent: "center",
  },
  verdictPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
    height: rs(28),
    paddingHorizontal: rs(12),
    borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  verdictPillText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(12),
    fontWeight: "800",
    color: "#FFFFFF",
  },
  verdictBadge: {
    // borderColor/backgroundColor are set inline from the real score's tier.
    position: "absolute",
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.3,
    shadowRadius: rp(6),
    shadowOffset: { width: 0, height: rp(3) },
    elevation: 4,
  },
  verdictBadgeText: {
    // color is set inline from the real score's tier.
    fontFamily: Fonts.pageTitle,
    fontSize: rf(16),
  },
  verdictTextWrap: {
    position: "absolute",
  },
  verdictReasonsWrap: {
    position: "absolute",
    left: rs(16),
    right: rs(16),
  },
  eyebrow: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(1.2),
    textTransform: "uppercase",
    color: "rgba(255,255,255,0.8)",
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(22),
    lineHeight: rf(28),
    color: "#FFFFFF",
    textAlign: "center",
    marginTop: rs(4),
    letterSpacing: rp(-0.3),
  },
  frame: {
    position: "absolute",
  },
  product: {
    position: "absolute",
    borderRadius: rs(10),
  },
  scanLine: {
    position: "absolute",
    left: "4%",
    right: "4%",
    height: rp(3),
    borderRadius: rp(2),
    backgroundColor: "rgba(255,255,255,0.95)",
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.9,
    shadowRadius: rp(10),
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  scanLineLocked: {
    backgroundColor: Colors.success,
    shadowColor: Colors.success,
  },
  corner: {
    position: "absolute",
    width: rs(CORNER),
    height: rs(CORNER),
    borderWidth: 4,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: rp(14),
  },
  topRight: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: rp(14),
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: rp(14),
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: rp(14),
  },
  pillRow: {
    position: "absolute",
    left: rs(20),
    right: rs(20),
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    maxWidth: "100%",
    minHeight: rs(40),
    paddingHorizontal: rs(16),
    borderRadius: rs(20),
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  ctaAccessory: { marginTop: rs(12) },
  pillFound: {
    backgroundColor: ScanResultColors.riskGreenDark,
  },
  liveDot: {
    width: rs(8),
    height: rs(8),
    borderRadius: rs(4),
    backgroundColor: Colors.success,
  },
  pillText: {
    flexShrink: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#FFFFFF",
  },
  sheetSlide: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetWrap: {
    borderTopLeftRadius: rs(28),
    borderTopRightRadius: rs(28),
    overflow: "hidden",
    backgroundColor: BG,
  },
  ctaBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  ctaGradient: {
    paddingHorizontal: rs(20),
    paddingTop: rs(28),
  },
});
