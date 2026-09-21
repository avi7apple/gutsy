import { AnimatedSplashScreen } from "@/components/AnimatedSplashScreen";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Colors } from "@/constants/theme";
import { SHOW_DEV_FLOATING_TOOLS_BUTTON } from "@/lib/dev-client-ui";
import { initAuthSessionRecovery } from "@/lib/auth-session";
import { isInvalidRefreshTokenError } from "@/lib/auth-errors";
import { isNetworkRequestFailure, isRevenueCatNetworkError, shouldRetryQuery } from "@/lib/network-errors";
import { persistQueryCache, restoreQueryCache } from "@/lib/query-persister";
import { configureRevenueCat, logInRevenueCatUser } from "@/lib/revenuecat";
import { initRevenueCatEntitlementSync } from "@/lib/subscription-access";
import { prefetchAllCategoryImages, prefetchDiscoverLocalAssets } from "@/lib/prefetch-discover-assets";
import { initializeNotificationSystem } from "@/lib/notification-integration";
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
import { LogBox, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

SplashScreen.preventAutoHideAsync();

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
      (typeof args[0] === "string" &&
        /network request failed/i.test(args[0])))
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

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const [splashDone, setSplashDone] = useState(false);

  // Hide native splash as soon as fonts are ready so our animated splash takes over
  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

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
      setPreferencesAsync: (prefs: { showFloatingActionButton?: boolean }) => Promise<void>;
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

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: Colors.background }} />;
  }

  if (!splashDone) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AnimatedSplashScreen onFinish={() => setSplashDone(true)} />
      </GestureHandlerRootView>
    );
  }

  return (
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="paywall" options={{ gestureEnabled: false }} />
          <Stack.Screen name="scan-result" />
          <Stack.Screen name="recall-detail" />
          <Stack.Screen name="case-detail" />
          <Stack.Screen name="additive-detail" />
          <Stack.Screen name="discover" options={{ headerShown: false }} />
          <Stack.Screen name="ingredient-detail" />
          <Stack.Screen name="create-account" />
          <Stack.Screen name="try-free" options={{ gestureEnabled: false }} />
          <Stack.Screen name="reminder-promise" options={{ gestureEnabled: false }} />
          <Stack.Screen name="notification-preferences" options={{ gestureEnabled: false }} />
          <Stack.Screen name="trial-timeline" options={{ gestureEnabled: false }} />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="profile/edit-profile" />
          <Stack.Screen name="profile/notifications" />
          <Stack.Screen name="profile/privacy" />
          <Stack.Screen name="profile/terms-of-use" />
        </Stack>
      </GestureHandlerRootView>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}
