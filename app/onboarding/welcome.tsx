import { FinishingSignIn } from "@/components/FinishingSignIn";
import OnboardingButton from "@/components/onboarding/OnboardingButton";
import { identify, track } from "@/lib/analytics";
import {
  DEMO_SCAN_PHOTO,
  DEMO_SCAN_SCENE,
} from "@/lib/onboarding-demo-scan";
import WelcomeHero from "@/components/onboarding/WelcomeHero";
import {
  BorderRadius,
  Colors,
  Fonts,
  OnboardingButtonBar,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { signInWithProvider } from "@/lib/auth";
import { useFinishSignIn } from "@/lib/hooks/use-finish-sign-in";
import {
  loadAccountAnswers,
  startNewOnboardingRun,
} from "@/lib/onboarding-progress";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { consumePendingScanDeeplink } from "@/lib/pending-deeplink";
import { linkRevenueCatSubscriptionForUser } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Asset } from "expo-asset";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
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
const NEW_ACCOUNT_SHEET_HEIGHT = rs(440);

export default function WelcomeScreen() {
  const router = useRouter();
  // Set when a sign-in on another screen found no Gutsy account.
  const { noAccount } = useLocalSearchParams<{ noAccount?: string }>();
  const insets = useSafeAreaInsets();
  const { finishing, needsRetry, finish, reset } = useFinishSignIn();
  // Set in the same tick as the tap; `loading` only updates on the next render.
  const signingIn = useRef(false);
  const [showSignInSheet, setShowSignInSheet] = useState(false);
  const [sheetClosing, setSheetClosing] = useState(false);
  const [loading, setLoading] = useState<"apple" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNewAccountSheet, setShowNewAccountSheet] = useState(false);
  const [newAccountSheetClosing, setNewAccountSheetClosing] = useState(false);
  /** The Google address with no account; null for Apple, whose addresses are often made up. */
  const [triedEmail, setTriedEmail] = useState<string | null>(null);

  const sheetTranslateY = useSharedValue(SHEET_HEIGHT);
  const newAccountTranslateY = useSharedValue(NEW_ACCOUNT_SHEET_HEIGHT);
  const ctaOpacity = useSharedValue(0);
  const ctaTranslateY = useSharedValue(16);



  useEffect(() => {
    void Asset.loadAsync([DEMO_SCAN_PHOTO, DEMO_SCAN_SCENE]);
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

  const showNoAccountFound = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    setTriedEmail(user?.app_metadata?.provider === "google" ? (user.email ?? null) : null);
    track("sign_in_no_account_found", { provider: user?.app_metadata?.provider ?? null });
    setShowNewAccountSheet(true);
  };

  useEffect(() => {
    if (noAccount) void showNoAccountFound();
  }, [noAccount]);

  const handleGetStarted = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    track("onboarding_get_started_clicked");
    void startNewOnboardingRun();
    router.push("/onboarding/problem-hook" as Href);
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

  /** At once, with no slide: something else is taking its place. */
  const hideSignInSheet = () => {
    setShowSignInSheet(false);
    sheetTranslateY.value = SHEET_HEIGHT;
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
    // They chose this account, so a subscription on this phone can now move to it.
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) await linkRevenueCatSubscriptionForUser(session.user.id, { allowDemotion: false });
    })().catch((err) => console.warn("RevenueCat link for the new account failed:", err));
    void startNewOnboardingRun();
    closeNewAccountSheet(() => {
      router.push("/onboarding/problem-hook" as Href);
    });
  };

  const handleTryAnotherSignIn = () => {
    closeNewAccountSheet(() => {
      void supabase.auth.signOut({ scope: "local" }).finally(() => setShowSignInSheet(true));
    });
  };

  const finishSignIn = async () => {
    // The next step can be this same screen, so uncover it once the move is done.
    if (await finish()) setTimeout(reset, 1000);
  };

  const handleSignInWithProvider = async (provider: "apple" | "google") => {
    if (signingIn.current) return;
    signingIn.current = true;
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
      if (!user) throw new Error("Sign in failed. Please try again.");

      // Merge this device's anonymous pre-signup events onto the real user.
      identify(user.id);
      track("onboarding_sign_in_succeeded", { provider });

      // The wrong button makes a new, empty account. Say so before anything else: opening
      // the app would bounce back here, and linking would take their subscription along.
      if (!(await loadAccountAnswers(user.id)).inAccount) {
        setLoading(null);
        hideSignInSheet();
        await showNoAccountFound();
        return;
      }

      // Covers this screen until the next one opens.
      const finished = finishSignIn();
      setLoading(null);
      hideSignInSheet();
      await finished;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
      setLoading(null);
    } finally {
      signingIn.current = false;
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.main}>
          <WelcomeHero />
        </View>

        <Animated.View style={[styles.bottomSection, ctaAnimatedStyle]}>
          <OnboardingButton
            title="See how it works"
            onPress={handleGetStarted}
            style={styles.getStartedButton}
          />
          <OnboardingButton
            title="I already have an account"
            onPress={openSignInSheet}
            variant="text"
            style={styles.signInButton}
            textStyle={styles.signInText}
          />
        </Animated.View>
      </SafeAreaView>

      {/* Both sheets are drawn in this screen, never in a Modal. Google's sign-in window is
          still sliding away when they swap, and iOS then drops the change, leaving an
          invisible Modal over the screen that swallows every tap. */}
      {showSignInSheet || sheetClosing ? (
        <View style={styles.sheetLayer} accessibilityViewIsModal>
          <TouchableWithoutFeedback onPress={closeSignInSheet} accessible={false}>
            <View style={styles.sheetOverlay}>
              <TouchableWithoutFeedback accessible={false}>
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
                          size={rp(18)}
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
                            <Ionicons name="logo-apple" size={rp(24)} color="#FFF" />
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
                              size={rp(24)}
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
        </View>
      ) : null}

      {showNewAccountSheet || newAccountSheetClosing ? (
        <View style={styles.sheetLayer} accessibilityViewIsModal>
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
                <Ionicons name="person-outline" size={rp(28)} color={Colors.primary} />
              </View>
              <Text style={styles.newAccountHeading}>No account found</Text>
              <Text style={styles.newAccountBody}>
                {triedEmail
                  ? `There's no Gutsy account for ${triedEmail} yet. If you signed up with Apple or another Google account, use that instead.`
                  : "There's no Gutsy account for this Apple sign-in yet. If you signed up with Google, use that instead."}
              </Text>
              <TouchableOpacity
                style={styles.newAccountPrimaryBtn}
                onPress={handleTryAnotherSignIn}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Text style={styles.newAccountPrimaryBtnText}>Try another sign-in</Text>
              </TouchableOpacity>
              <OnboardingButton
                title="Set up a new account"
                onPress={handleStartOnboarding}
                variant="text"
                style={styles.newAccountSecondaryBtn}
                textStyle={styles.signInText}
              />
            </View>
          </Animated.View>
        </View>
      ) : null}

      {finishing ? (
        <FinishingSignIn
          title="Signing you in"
          needsRetry={needsRetry}
          onRetry={() => void finishSignIn()}
        />
      ) : null}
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
    height: rs(54),
    borderRadius: rs(27),
    ...Shadows.md,
  },
  signInButton: {
    alignSelf: "center",
  },
  signInText: {
    color: "#6B7A6D",
    fontSize: rf(14),
    fontWeight: "500",
  },
  sheetLayer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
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
    height: rp(4),
    borderRadius: rp(2),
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
    backgroundColor: "#000000",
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
  newAccountSecondaryBtn: {
    alignSelf: "center",
    marginTop: rs(Spacing.md),
  },
  newAccountPrimaryBtnText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(17),
    color: "#FFF",
  },
});
