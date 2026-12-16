import { LiquidGlassTabBar } from "@/components/LiquidGlassTabBar";
import { CartSheet } from "@/components/trip/CartSheet";
import { Colors, Fonts } from "@/constants/theme";
import { resolveAuthenticatedUser } from "@/lib/auth-session";
import { useHomeAtBottom } from "@/lib/hooks/use-home-at-bottom";
import { rf } from "@/lib/hooks/use-responsive";
import {
  resolveOnboardingResumeRoute,
  userHasCompletedQuestionnaire,
} from "@/lib/onboarding-progress";
import { resolveAnonymousPostOnboardingRoute } from "@/lib/paywall-funnel-storage";
import {
  evaluateSubscriptionAccess,
  revalidateSubscriptionAccess,
  touchLastActive,
} from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, View, type AppStateStatus } from "react-native";

// Don't hit RevenueCat on every single background→foreground; users tab
// between apps constantly. Once every ~10 minutes is plenty to catch
// expirations/cancellations without false-positive demotes from transient
// network/cache issues.
const SUBSCRIPTION_RECHECK_MIN_INTERVAL_MS = 10 * 60 * 1000;

export default function TabsLayout() {
  const router = useRouter();
  useHomeAtBottom();
  const lastAppState = useRef<AppStateStatus>(AppState.currentState);
  const lastRevalidatedAtRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;

    // CRITICAL: Block any render until access is verified.
    // Without this, users see tabs for 500ms-2s before redirect, enabling bypass attacks.
    checkAccessAndRedirect();

    return () => {
      cancelled = true;
    };

    async function checkAccessAndRedirect() {
      try {
        const { user } = await resolveAuthenticatedUser();
        const questionnaireDone = await userHasCompletedQuestionnaire(user?.id);

        if (!questionnaireDone) {
          if (!cancelled) {
            router.replace(
              (await resolveOnboardingResumeRoute(user?.id)) as never,
            );
          }
          return;
        }

        if (!user) {
          if (!cancelled) {
            router.replace(
              (await resolveAnonymousPostOnboardingRoute()) as never,
            );
          }
          return;
        }

        const access = await evaluateSubscriptionAccess(user.id, {
          allowDemotion: false,
        });
        if (!access.hasPaidAccess && !cancelled) {
          const hasSeenPaywall = Boolean(access.profile?.has_seen_paywall);
          router.replace((hasSeenPaywall ? "/paywall" : "/try-free") as never);
          return; // Exit early — don't proceed with tabs setup
        }

        // Only set up foreground listener if user is actually verified as paid
        if (cancelled) return;
        setupForegroundListener();
      } catch (err) {
        console.warn("Tabs mount access guard failed:", err);
        if (!cancelled) {
          router.replace("/paywall" as any); // Fail closed on error
        }
      }
    }

    function setupForegroundListener() {

      // Stamp last_active_at on cold start too
      void (async () => {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) void touchLastActive(user.id);
      })();

      const subscription = AppState.addEventListener("change", (nextState) => {
        const prevState = lastAppState.current;
        lastAppState.current = nextState;

        const cameToForeground =
          (prevState === "background" || prevState === "inactive") &&
          nextState === "active";
        if (!cameToForeground) return;

        void revalidateSubscription();
      });

      return () => {
        subscription.remove();
      };

      async function revalidateSubscription() {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return;

          void touchLastActive(user.id);

          const now = Date.now();
          const sinceLast = now - lastRevalidatedAtRef.current;
          if (sinceLast < SUBSCRIPTION_RECHECK_MIN_INTERVAL_MS) {
            return;
          }
          lastRevalidatedAtRef.current = now;

          const access = await revalidateSubscriptionAccess(user.id);
          if (!access.hasPaidAccess) {
            router.replace("/paywall" as any);
          }
        } catch (err) {
          console.warn("Foreground subscription re-check failed:", err);
        }
      }
    }
  }, [router]);

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <LiquidGlassTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: Colors.primary,
          tabBarInactiveTintColor: Colors.textMuted,
          tabBarLabelStyle: {
            fontFamily: Fonts.tabBarLabel,
            fontSize: rf(12),
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="home" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="discover"
          options={{
            title: "Discover",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="compass-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="scan"
          options={{
            title: "Scan",
            tabBarStyle: { display: "none" },
            sceneStyle: { backgroundColor: "#000000" },
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="camera" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: "History",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="time-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="person" size={size} color={color} />
            ),
          }}
        />
      </Tabs>
      <CartSheet />
    </View>
  );
}
