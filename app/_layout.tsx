import "@/lib/keep-animated-values";
import { AnimatedSplashScreen } from "@/components/AnimatedSplashScreen";
import { initAnalytics } from "@/lib/analytics";
import { useFunnelAnalytics } from "@/lib/hooks/use-funnel-analytics";
import { useScreenAnalytics } from "@/lib/hooks/use-screen-analytics";
import { useLaunchReady } from "@/lib/app-launch";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PhoneFrame } from "@/components/PhoneFrame";
import { IS_TABLET_FRAMED } from "@/lib/tablet-frame";
import { Colors } from "@/constants/theme";
import { SHOW_DEV_FLOATING_TOOLS_BUTTON } from "@/lib/dev-client-ui";
import { initAuthSessionRecovery } from "@/lib/auth-session";
import { isInvalidRefreshTokenError } from "@/lib/auth-errors";
import {
  isNetworkRequestFailure,
  isRevenueCatNetworkError,
  shouldRetryQuery,
} from "@/lib/network-errors";
import { persistQueryCache, restoreQueryCache } from "@/lib/query-persister";
import { configureRevenueCat, logInRevenueCatUser } from "@/lib/revenuecat";
import { initRevenueCatEntitlementSync } from "@/lib/subscription-access";
import { prefetchSubscriptionOffer } from "@/lib/hooks/use-subscription-offer";
import {
  prefetchAllCategoryImages,
  prefetchDiscoverLocalAssets,
} from "@/lib/prefetch-discover-assets";
import { initializeNotificationSystem } from "@/lib/notification-integration";
import { captureException, initSentry, Sentry } from "@/lib/sentry";
import { syncAuthUserWithSession } from "@/lib/hooks/use-auth-user-query";
import { supabase } from "@/lib/supabase";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { requireOptionalNativeModule } from "expo";
import * as SplashScreen from "expo-splash-screen";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import { Appearance, LogBox, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

// A full-screen modal covers the whole iPad window; "contained" presents it
// inside the app's phone-shaped column instead (see lib/tablet-frame.ts).
const FULL_SCREEN_MODAL = IS_TABLET_FRAMED ? "containedModal" : "fullScreenModal";

// The app is designed light-only. app.json sets this for new native builds,
// but a build made before that (or any native view that reads the system
// trait, like Liquid Glass in the tab bar) would still turn grey in dark mode.
// This overrides the trait on every window at runtime, so it holds via a JS
// update too.
Appearance.setColorScheme("light");

SplashScreen.preventAutoHideAsync();
initSentry();
initAnalytics();

// ── Suppress "Network request failed" from ever showing a red LogBox ──
LogBox.ignoreLogs(["Network request failed"]);

// ── Catch unhandled promise rejections caused by network errors ──
const originalHandler = (globalThis as any).ErrorUtils?.getGlobalHandler?.();
if ((globalThis as any).ErrorUtils) {
  (globalThis as any).ErrorUtils.setGlobalHandler(
    (error: any, isFatal?: boolean) => {
      if (isInvalidRefreshTokenError(error)) {
        return;
      }
      if (!isFatal && isNetworkRequestFailure(error)) {
        // Silently swallow non-fatal network errors
        return;
      }
      originalHandler?.(error, isFatal);
    },
  );
}

// ── Also intercept console.error so network errors never escalate ──
const _origConsoleError = console.error;
console.error = (...args: any[]) => {
  if (args.length > 0 && isRevenueCatNetworkError(args[0])) {
    // RevenueCat retries transient receipt-sync failures on its own; downgrade
    // to warn so it doesn't surface as a red error.
    console.warn("[revenuecat/network]", ...args);
    return;
  }
  if (
    args.length > 0 &&
    (isInvalidRefreshTokenError(args[0]) ||
      isNetworkRequestFailure(args[0]) ||
      (typeof args[0] === "string" && /network request failed/i.test(args[0])))
  ) {
    // Downgrade to warn so it doesn't trigger LogBox
    console.warn("[auth/network]", ...args);
    return;
  }
  _origConsoleError(...args);
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes — data stays "fresh" this long
      gcTime: 1000 * 60 * 30, // 30 minutes — keep in memory longer
      retry: shouldRetryQuery,
      refetchOnWindowFocus: false,
      refetchOnMount: "always", // silently refetch in background on mount
    },
  },
});

function RootLayout() {
  useFunnelAnalytics();
  useScreenAnalytics();
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const launchReady = useLaunchReady();
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => syncAuthUserWithSession(queryClient), []);

  // Restore cached query data on cold start for instant UI
  const restored = useRef(false);
  useEffect(() => {
    if (!restored.current) {
      restored.current = true;
      restoreQueryCache(queryClient);
    }
  }, []);

  // Hide Expo Dev Client floating tools button when disabled (EAS development builds).
  useEffect(() => {
    const DevMenuPreferences = requireOptionalNativeModule<{
      setPreferencesAsync: (prefs: {
        showFloatingActionButton?: boolean;
      }) => Promise<void>;
    }>("DevMenuPreferences");
    void DevMenuPreferences?.setPreferencesAsync({
      showFloatingActionButton: SHOW_DEV_FLOATING_TOOLS_BUTTON,
    });
  }, []);

  // Initialize RevenueCat early so paywall + entitlement checks are ready,
  // identify the signed-in user so entitlements map to the right customer, and
  // keep Supabase in sync with live entitlement changes.
  useEffect(() => {
    let cleanupListener: (() => void) | undefined;

    void (async () => {
      await configureRevenueCat();
      // Start loading the paywall's plans now so they're ready well before the
      // user reaches it, instead of waiting for the gut-score screen late in
      // onboarding.
      prefetchSubscriptionOffer();

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          await logInRevenueCatUser(session.user.id);
        }
      } catch (error) {
        console.warn("[RC] Startup identity sync failed:", error);
      }

      cleanupListener = initRevenueCatEntitlementSync();
    })();

    return () => cleanupListener?.();
  }, []);

  // Clear ghost sessions when refresh tokens are invalid server-side.
  useEffect(() => {
    return initAuthSessionRecovery();
  }, []);

  useEffect(() => {
    prefetchDiscoverLocalAssets();
    prefetchAllCategoryImages();
  }, []);

  useEffect(() => {
    void initializeNotificationSystem();
  }, []);

  // Persist cache periodically when queries update
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
      persistTimer.current = setTimeout(() => {
        persistQueryCache(queryClient);
      }, 2000); // debounce 2s
    });
    return () => {
      unsubscribe();
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, []);

  // The overlay continues the native splash exactly, so the native one hides
  // underneath it with no blink; the app mounts behind it straight away.
  const splash = splashDone ? null : (
    <AnimatedSplashScreen
      ready={fontsReady && launchReady}
      onShown={() => void SplashScreen.hideAsync()}
      onFinish={() => setSplashDone(true)}
    />
  );

  // One stable tree: the app slot fills in when fonts load, and the splash stays
  // in the same position so it never remounts (a remount re-decodes the logo
  // and blinks).
  return (
    <PhoneFrame>
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      {fontsReady ? (
        <ErrorBoundary
          onError={(error, info) =>
            captureException(error, { componentStack: info.componentStack })
          }
        >
          <QueryClientProvider client={queryClient}>
            <GestureHandlerRootView style={{ flex: 1 }}>
              <StatusBar style="dark" />
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.background },
                  // The launch redirect happens under the splash; a push slide there
                  // shows through the fade-out, so first screens appear in place.
                  ...(splashDone ? null : { animation: "none" as const }),
                }}
              >
                <Stack.Screen name="index" />
                {/* Home is the bottom of the app: never swipe back from it (see useHomeAtBottom). */}
                <Stack.Screen name="(tabs)" options={{ headerShown: false, gestureEnabled: false }} />
                <Stack.Screen
                  name="paywall"
                  options={{ gestureEnabled: false }}
                />
                <Stack.Screen name="scan-result" />
                <Stack.Screen
                  name="haul"
                  options={{ headerShown: false, gestureEnabled: false }}
                />
                <Stack.Screen name="recall-detail" />
                <Stack.Screen
                  name="recall-stories"
                  options={{
                    presentation: FULL_SCREEN_MODAL,
                    animation: "fade",
                  }}
                />
                <Stack.Screen name="case-detail" />
                <Stack.Screen name="additive-detail" />
                <Stack.Screen
                  name="discover"
                  options={{ headerShown: false }}
                />
                <Stack.Screen name="ingredient-detail" />
                <Stack.Screen name="create-account" />
                <Stack.Screen
                  name="try-free"
                  options={{ gestureEnabled: false }}
                />
                <Stack.Screen
                  name="trial-timeline"
                  options={{ gestureEnabled: false }}
                />
                <Stack.Screen
                  name="exit-offer"
                  options={{ presentation: FULL_SCREEN_MODAL, gestureEnabled: false }}
                />
                <Stack.Screen name="onboarding" />
                <Stack.Screen name="profile/edit-profile" />
                <Stack.Screen name="profile/gut-profile" />
                <Stack.Screen name="profile/notifications" />
                <Stack.Screen name="profile/privacy" />
                <Stack.Screen name="profile/terms-of-use" />
              </Stack>
            </GestureHandlerRootView>
          </QueryClientProvider>
        </ErrorBoundary>
      ) : null}
      {splash}
    </View>
    </PhoneFrame>
  );
}

export default Sentry.wrap(RootLayout);
