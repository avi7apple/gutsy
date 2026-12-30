import { resolveAuthenticatedUser } from "@/lib/auth-session";
import { retryPendingOnboardingSyncIfNeeded } from "@/lib/auth";
import { Colors } from "@/constants/theme";
import { isNetworkRequestFailure } from "@/lib/network-errors";
import {
  resolveIncompleteOnboardingRoute,
  resolveOnboardingResumeRoute,
  userHasCompletedQuestionnaire,
} from "@/lib/onboarding-progress";
import { markLaunchReady } from "@/lib/app-launch";
import { prefetchAuthUser } from "@/lib/hooks/use-auth-user-query";
import { useQueryClient } from "@tanstack/react-query";
import { markDeviceHasSignedIn } from "@/lib/paywall-funnel-storage";
import { parseScanDeeplink, savePendingScanDeeplink } from "@/lib/pending-deeplink";
import {
  evaluateSubscriptionAccess,
  getSubscriptionProfile,
  getSubscriptionProfileInTime,
  hasPaidAccess,
  isKnownPaidOffline,
  linkRevenueCatSubscriptionForUser,
} from "@/lib/subscription-access";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Linking, StyleSheet, View } from "react-native";

/** Capture marketing scan deep links so onboarding can land directly on the product. */
async function captureInitialScanDeeplink(): Promise<void> {
  try {
    const url = await Linking.getInitialURL();
    const parsed = parseScanDeeplink(url);
    if (parsed) {
      await savePendingScanDeeplink(parsed);
    }
  } catch (err) {
    console.warn("Failed to capture initial deep link:", err);
  }
}

async function userHasCompletedOnboarding(userId: string): Promise<boolean> {
  return userHasCompletedQuestionnaire(userId);
}

export default function Index() {
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(true);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);

  useEffect(() => {
    const sub = Linking.addEventListener("url", ({ url }) => {
      const parsed = parseScanDeeplink(url);
      if (parsed) void savePendingScanDeeplink(parsed);
    });
    checkAuthAndOnboarding();
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function checkAuthAndOnboarding() {
    void prefetchAuthUser(queryClient);
    await captureInitialScanDeeplink();
    try {
      const { user } = await resolveAuthenticatedUser();

      if (user) {
        void markDeviceHasSignedIn();
        // No-op unless a prior syncOnboardingToAccount() call failed and left
        // answers/notification prefs stuck locally — retries in the background.
        void retryPendingOnboardingSyncIfNeeded();

        // Independent reads — run together so cold start waits on one round trip, not two.
        const [cachedProfile, hasOnboarding] = await Promise.all([
          getSubscriptionProfileInTime(user.id).catch((error) => {
            console.warn("Subscription check couldn't reach the server:", error);
            return "unreachable" as const;
          }),
          userHasCompletedOnboarding(user.id),
        ]);

        // No connection: they are still signed in, so go by what this phone knows.
        if (cachedProfile === "unreachable") {
          if (!hasOnboarding) setRedirectTo(await resolveOnboardingResumeRoute(user.id));
          else setRedirectTo((await isKnownPaidOffline(user.id)) ? "/(tabs)" : "/paywall");
          return;
        }
        const alreadyPaid = hasPaidAccess(cachedProfile);

        // Fast path: paying users who finished onboarding go straight to the app.
        // Reconcile with RevenueCat in the background (non-destructive) so a
        // slow/failing RC network call can never delay a known-good subscriber.
        if (alreadyPaid && hasOnboarding) {
          void linkRevenueCatSubscriptionForUser(user.id, {
            allowDemotion: false,
          }).catch((error) => {
            console.warn("Background RevenueCat reconcile failed:", error);
          });
          setRedirectTo("/(tabs)");
          return;
        }

        if (hasOnboarding) {
          // Not yet paid per Supabase — block on RC so a fresh/anonymous purchase
          // is picked up before we decide routing. Not without answers: this may be an
          // empty account from the wrong sign-in, and linking moves the subscription to it.
          try {
            await linkRevenueCatSubscriptionForUser(user.id, { allowDemotion: false });
          } catch (error) {
            console.warn("Startup RevenueCat link failed:", error);
          }

          try {
            const access = await evaluateSubscriptionAccess(user.id, {
              allowDemotion: false,
            });
            if (access.hasPaidAccess) {
              setRedirectTo("/(tabs)");
            } else {
              const hasSeenPaywall = Boolean(access.profile?.has_seen_paywall);
              setRedirectTo(hasSeenPaywall ? "/paywall" : "/try-free");
            }
          } catch (error) {
            console.error("Error evaluating subscription access:", error);
            try {
              const cachedProfile = await getSubscriptionProfile(user.id);
              if (hasPaidAccess(cachedProfile)) {
                setRedirectTo("/(tabs)");
                return;
              }
            } catch {
              // Ignore secondary read failure.
            }
            setRedirectTo("/paywall");
          }
        } else {
          setRedirectTo(await resolveOnboardingResumeRoute(user.id));
        }
      } else {
        // Not authenticated - resume onboarding or continue paywall funnel
        setRedirectTo(await resolveIncompleteOnboardingRoute());
      }
    } catch (error) {
      if (isNetworkRequestFailure(error)) {
        console.warn("Auth check skipped due to network issue; using local onboarding fallback.");
      } else {
        console.error("Error checking auth/onboarding:", error);
      }
      try {
        setRedirectTo(await resolveIncompleteOnboardingRoute());
      } catch {
        setRedirectTo("/onboarding/welcome");
      }
    } finally {
      setIsLoading(false);
      markLaunchReady();
    }
  }

  if (isLoading) {
    return (
      <View style={styles.launchContainer}>
        <Image
          source={require("@/assets/images/logo1.png")}
          style={styles.launchLogo}
          resizeMode="contain"
          accessibilityLabel="Gutsy logo"
        />
      </View>
    );
  }

  if (!redirectTo) {
    return <Redirect href="/onboarding/welcome" />;
  }

  return <Redirect href={redirectTo as any} />;
}

const styles = StyleSheet.create({
  launchContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  launchLogo: {
    width: 160,
    height: 160,
  },
});
