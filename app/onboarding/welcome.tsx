import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { identify, track, useTrackScreen } from "@/lib/analytics";
import {
  DEMO_SCAN_PHOTO,
  DEMO_SCAN_SCENE,
  prefetchDemoScanInsights,
} from "@/lib/onboarding-demo-scan";
import {
  WelcomeCarousel,
  type WelcomeCarouselHandle,
} from "@/components/onboarding/welcome/WelcomeCarousel";
import { WELCOME_SLIDES } from "@/components/onboarding/welcome/welcome-slides";
import {
  BorderRadius,
  Colors,
  Fonts,
  OnboardingButtonBar,
  Shadows,
  Spacing,
} from "@/constants/theme";
import {
  finalizePostAuth,
  signInWithProvider,
  syncOnboardingToAccount,
} from "@/lib/auth";
import {
  hasAnyQuestionnaireProgress,
  hydrateOnboardingFromCloud,
  userHasCompletedQuestionnaire,
} from "@/lib/onboarding-progress";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { consumePendingScanDeeplink } from "@/lib/pending-deeplink";
import {
  evaluateSubscriptionAccess,
  linkRevenueCatSubscriptionForUser,
} from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Asset } from "expo-asset";
import { useRouter, type Href } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SHEET_HEIGHT = rs(220);
const NEW_ACCOUNT_SHEET_HEIGHT = rs(360);
const LAST_SLIDE_INDEX = WELCOME_SLIDES.length - 1;

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const carouselRef = useRef<WelcomeCarouselHandle>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showSignInSheet, setShowSignInSheet] = useState(false);
  const [sheetClosing, setSheetClosing] = useState(false);
  const [loading, setLoading] = useState<"apple" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNewAccountSheet, setShowNewAccountSheet] = useState(false);
  const [newAccountSheetClosing, setNewAccountSheetClosing] = useState(false);

  const sheetTranslateY = useSharedValue(SHEET_HEIGHT);
  const newAccountTranslateY = useSharedValue(NEW_ACCOUNT_SHEET_HEIGHT);
  const ctaOpacity = useSharedValue(0);
  const ctaTranslateY = useSharedValue(16);

  const isLastSlide = activeIndex >= LAST_SLIDE_INDEX;

  useTrackScreen("onboarding_welcome");

  // Warm the next screen's demo scan (the live AI insight) once a new user is about to start —
  // not on mount, so people only signing in don't trigger it.
  useEffect(() => {
    if (isLastSlide) prefetchDemoScanInsights();
  }, [isLastSlide]);

  useEffect(() => {
    void Asset.loadAsync([DEMO_SCAN_PHOTO, DEMO_SCAN_SCENE]);
    const assetIds = WELCOME_SLIDES.map((s) => s.phoneImage).filter(
      (src) => typeof src === "number",
    ) as number[];
    if (assetIds.length > 0) {
      void Asset.loadAsync(assetIds);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const pending = await consumePendingScanDeeplink();
      if (active && pending?.barcode) {
        router.replace({
          pathname: "/onboarding/scan",
          params: {
            barcode: pending.barcode,
            ...(pending.hookIngredient
              ? { hookIngredient: pending.hookIngredient }
              : {}),
          },
        });
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    ctaOpacity.value = withTiming(1, {
      duration: 550,
      easing: Easing.out(Easing.ease),
    });
    ctaTranslateY.value = withTiming(0, {
      duration: 550,
      easing: Easing.out(Easing.ease),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (showSignInSheet) {
      setError(null);
      setSheetClosing(false);
      sheetTranslateY.value = withTiming(0, {
        duration: 280,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [showSignInSheet, sheetTranslateY]);

  useEffect(() => {
    if (showNewAccountSheet) {
      setNewAccountSheetClosing(false);
      newAccountTranslateY.value = withTiming(0, {
        duration: 320,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [newAccountTranslateY, showNewAccountSheet]);

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value }],
  }));

  const newAccountSheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: newAccountTranslateY.value }],
  }));

  const ctaAnimatedStyle = useAnimatedStyle(() => ({
    opacity: ctaOpacity.value,
    transform: [{ translateY: ctaTranslateY.value }],
  }));

  const handleGetStarted = () => {
    track("onboarding_get_started_clicked");
    router.push("/onboarding/problem-hook" as Href);
  };

  const handlePrimaryPress = () => {
    if (isLastSlide) {
      handleGetStarted();
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    carouselRef.current?.goToNext();
  };

  const handleBackPress = () => {
    if (activeIndex <= 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    carouselRef.current?.goToPrevious();
  };

  const openSignInSheet = () => {
    track("onboarding_sign_in_opened");
    setShowSignInSheet(true);
  };

  const closeSignInSheet = () => {
    if (loading) return;
    setSheetClosing(true);
    sheetTranslateY.value = withTiming(
      SHEET_HEIGHT,
      { duration: 220 },
      (finished) => {
        if (finished) {
          runOnJS(setShowSignInSheet)(false);
          runOnJS(setSheetClosing)(false);
        }
      },
    );
  };

  const closeNewAccountSheet = (onClosed?: () => void) => {
    setNewAccountSheetClosing(true);
    newAccountTranslateY.value = withTiming(
      NEW_ACCOUNT_SHEET_HEIGHT,
      { duration: 240 },
      (finished) => {
        if (finished) {
          runOnJS(setShowNewAccountSheet)(false);
          runOnJS(setNewAccountSheetClosing)(false);
          if (onClosed) runOnJS(onClosed)();
        }
      },
    );
  };

  const handleStartOnboarding = () => {
    closeNewAccountSheet(() => {
      router.push("/onboarding/problem-hook" as Href);
    });
  };

  const handleSignInWithProvider = async (provider: "apple" | "google") => {
    setError(null);
    setLoading(provider);
    track("onboarding_sign_in_attempted", { provider });
    try {
      const { error: err } = await signInWithProvider(provider);
      if (err) {
        track("onboarding_sign_in_failed", { provider, reason: err.message });
        setError(err.message);
        setLoading(null);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      let shouldFinalize = false;

      if (user) {
        // Merge this device's anonymous pre-signup events onto the real user.
        identify(user.id);
        track("onboarding_sign_in_succeeded", { provider });
        await hydrateOnboardingFromCloud(user.id);

        try {
          await linkRevenueCatSubscriptionForUser(user.id, {
            allowDemotion: false,
          });
        } catch (linkErr) {
          console.warn("RevenueCat link on sign-in failed:", linkErr);
        }

        try {
          const access = await evaluateSubscriptionAccess(user.id, {
            allowDemotion: false,
          });
          if (access.hasPaidAccess) {
            shouldFinalize = true;
          }
        } catch (accessErr) {
          console.warn("Subscription check on sign-in failed:", accessErr);
        }

        if (!shouldFinalize) {
          const hasCompleted = await userHasCompletedQuestionnaire(user.id);
          if (hasCompleted) {
            shouldFinalize = true;
          } else {
            const profile = await getOnboardingProfile();
            if (hasAnyQuestionnaireProgress(profile)) {
              shouldFinalize = true;
            }
          }
        }
      }

      await syncOnboardingToAccount();

      setLoading(null);

      if (shouldFinalize) {
        setShowSignInSheet(false);
        await finalizePostAuth(router);
      } else {
        setShowSignInSheet(false);
        setShowNewAccountSheet(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
      setLoading(null);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.main}>
          {activeIndex > 0 ? (
            <TouchableOpacity
              onPress={handleBackPress}
              style={styles.backButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Previous slide"
            >
              <Ionicons name="chevron-back" size={20} color="#2E2E2E" />
            </TouchableOpacity>
          ) : null}

          <WelcomeCarousel
            ref={carouselRef}
            activeIndex={activeIndex}
            onIndexChange={setActiveIndex}
          />
        </View>

        <Animated.View style={[styles.bottomSection, ctaAnimatedStyle]}>
          <OnboardingButton
            title={isLastSlide ? "Get Started" : "Continue"}
            onPress={handlePrimaryPress}
            style={styles.getStartedButton}
          />
          <OnboardingButton
            title="Already have an account? Sign in"
            onPress={openSignInSheet}
            variant="text"
            style={styles.signInButton}
            textStyle={styles.signInText}
          />
        </Animated.View>
      </SafeAreaView>

      <Modal
        visible={showSignInSheet || sheetClosing}
        transparent
        animationType="none"
        onRequestClose={closeSignInSheet}
      >
        <TouchableWithoutFeedback onPress={closeSignInSheet}>
          <View style={styles.sheetOverlay}>
            <TouchableWithoutFeedback>
              <Animated.View
                style={[
                  styles.sheetContainer,
                  { paddingBottom: Math.max(insets.bottom, Spacing.lg) },
                  sheetAnimatedStyle,
                ]}
              >
                <TouchableOpacity
                  onPress={closeSignInSheet}
                  style={styles.sheetHandleTouchArea}
                  activeOpacity={1}
                  disabled={!!loading}
                >
                  <View style={styles.sheetHandle} />
                </TouchableOpacity>
                <View style={styles.sheetBody}>
                  {error ? (
                    <View style={styles.sheetError}>
                      <Ionicons
                        name="alert-circle"
                        size={18}
                        color={Colors.error}
                      />
                      <Text style={styles.sheetErrorText}>{error}</Text>
                    </View>
                  ) : null}
                  <View style={styles.sheetButtons}>
                    <TouchableOpacity
                      style={[styles.providerBtn, styles.appleBtn]}
                      onPress={() => handleSignInWithProvider("apple")}
                      disabled={!!loading}
                      activeOpacity={0.8}
                    >
                      {loading === "apple" ? (
                        <ActivityIndicator
                          size="small"
                          color={Colors.primary}
                        />
                      ) : (
                        <>
                          <Ionicons name="logo-apple" size={24} color="#FFF" />
                          <Text
                            style={[
                              styles.providerBtnText,
                              styles.appleBtnText,
                            ]}
                          >
                            Sign in with Apple
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.providerBtn, styles.googleBtn]}
                      onPress={() => handleSignInWithProvider("google")}
                      disabled={!!loading}
                      activeOpacity={0.8}
                    >
                      {loading === "google" ? (
                        <ActivityIndicator
                          size="small"
                          color={Colors.primary}
                        />
                      ) : (
                        <>
                          <Ionicons
                            name="logo-google"
                            size={24}
                            color="#374151"
                          />
                          <Text
                            style={[
                              styles.providerBtnText,
                              styles.googleBtnText,
                            ]}
                          >
                            Sign in with Google
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </Animated.View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal
        visible={showNewAccountSheet || newAccountSheetClosing}
        transparent
        animationType="none"
        onRequestClose={() => closeNewAccountSheet()}
      >
        <View style={styles.sheetBackdrop} />
        <Animated.View
          style={[
            styles.newAccountSheetContainer,
            { paddingBottom: Math.max(insets.bottom, Spacing.lg) },
            newAccountSheetAnimatedStyle,
          ]}
          pointerEvents="box-none"
        >
          <View style={styles.newAccountSheetContent}>
            <View style={styles.sheetHandle} />
            <View style={styles.newAccountIconWrap}>
              <Ionicons name="sparkles" size={28} color={Colors.primary} />
            </View>
            <Text style={styles.newAccountHeading}>Welcome to Gutsy!</Text>
            <Text style={styles.newAccountBody}>
              Looks like you don&apos;t have an account yet. Let&apos;s set you
              up with personalized health insights — it only takes a couple of
              minutes.
            </Text>
            <TouchableOpacity
              style={styles.newAccountPrimaryBtn}
              onPress={handleStartOnboarding}
              activeOpacity={0.85}
            >
              <Text style={styles.newAccountPrimaryBtnText}>Get Started</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF8F3",
  },
  safeArea: {
    flex: 1,
  },
  main: {
    flex: 1,
  },
  backButton: {
    position: "absolute",
    top: rs(40),
    left: rs(Spacing.lg),
    zIndex: 10,
    width: rs(32),
    height: rs(32),
    alignItems: "center",
    justifyContent: "center",
  },
  bottomSection: {
    width: "100%",
    paddingTop: rs(OnboardingButtonBar.paddingTop),
    paddingBottom: rs(OnboardingButtonBar.paddingBottom),
    paddingHorizontal: rs(OnboardingButtonBar.paddingHorizontal),
    gap: rs(Spacing.lg),
  },
  getStartedButton: {
    backgroundColor: "#325C3A",
    ...Shadows.md,
  },
  signInButton: {
    alignSelf: "center",
  },
  signInText: {
    color: "#2E2E2E",
    fontSize: rf(15),
    fontWeight: "500",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheetContainer: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    backgroundColor: Colors.background,
    ...Shadows.lg,
  },
  sheetHandleTouchArea: {
    paddingTop: rs(Spacing.md),
    paddingBottom: rs(Spacing.lg),
    alignItems: "center",
  },
  sheetBody: {
    paddingHorizontal: rs(Spacing.xxl),
  },
  sheetHandle: {
    width: rs(36),
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  sheetError: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  sheetErrorText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.error,
    flex: 1,
  },
  sheetButtons: {
    gap: rs(Spacing.lg),
    paddingBottom: rs(Spacing.lg),
  },
  providerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: rs(Spacing.xl),
    paddingHorizontal: rs(Spacing.xxl),
    borderRadius: rs(BorderRadius.lg),
    gap: rs(Spacing.md),
    ...Shadows.md,
  },
  appleBtn: {
    backgroundColor: Colors.primary,
  },
  googleBtn: {
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  providerBtnText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(17),
  },
  appleBtnText: {
    color: "#FFF",
  },
  googleBtnText: {
    color: "#374151",
  },
  sheetBackdrop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  newAccountSheetContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    backgroundColor: Colors.background,
    ...Shadows.lg,
  },
  newAccountSheetContent: {
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(Spacing.md),
    paddingBottom: rs(Spacing.lg),
    alignItems: "center",
  },
  newAccountIconWrap: {
    width: rs(56),
    height: rs(56),
    borderRadius: rs(28),
    backgroundColor: `${Colors.primary}1A`,
    alignItems: "center",
    justifyContent: "center",
    marginTop: rs(Spacing.md),
    marginBottom: rs(Spacing.lg),
  },
  newAccountHeading: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(22),
    color: Colors.text,
    textAlign: "center",
    marginBottom: rs(Spacing.sm),
  },
  newAccountBody: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(22),
    color: Colors.textSecondary,
    textAlign: "center",
    paddingHorizontal: rs(Spacing.sm),
    marginBottom: rs(Spacing.xl),
  },
  newAccountPrimaryBtn: {
    width: "100%",
    paddingVertical: rs(Spacing.lg),
    borderRadius: rs(BorderRadius.lg),
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.md,
  },
  newAccountPrimaryBtnText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(17),
    color: "#FFF",
  },
});
