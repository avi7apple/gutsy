import { flushAnalytics, track } from "@/lib/analytics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

const STARTED_KEY = "gutsy:funnel_started";
const COMPLETED_KEY = "gutsy:funnel_completed";

/** Funnel order: `step` is the position here, so drop-off reads straight off a PostHog funnel. */
const FUNNEL_ROUTES = [
  "/onboarding/welcome",
  "/onboarding/problem-hook",
  "/onboarding/goal",
  "/onboarding/bloating",
  "/onboarding/allergies",
  "/onboarding/triggers",
  "/onboarding/diet",
  "/onboarding/building-profile",
  "/onboarding/gut-score",
  "/onboarding/social-proof",
  "/try-free",
  "/reminder-promise",
  "/trial-timeline",
  "/paywall",
  "/create-account",
];

/** Reaching either means the questions and reveal are done, including via a resume. */
const POST_ONBOARDING_ROUTES = [
  "/try-free",
  "/reminder-promise",
  "/trial-timeline",
];

const PAYWALL_ROUTES: Record<string, string> = {
  "/trial-timeline": "onboarding",
  "/paywall": "returning_user",
};

let purchased = false;

/** After a purchase, leaving the app is no longer abandonment. */
export function markFunnelPurchased(): void {
  purchased = true;
}

function screenName(route: string): string {
  return route.replace("/onboarding/", "").replace("/", "");
}

/**
 * The one place funnel screen views are tracked. Keyed on real route changes,
 * so re-renders and re-focus can't double-count a view.
 */
export function useFunnelAnalytics(): void {
  const pathname = usePathname();
  const currentRoute = useRef<string | null>(null);
  const abandonedRoute = useRef<string | null>(null);

  useEffect(() => {
    const step = FUNNEL_ROUTES.indexOf(pathname);
    if (step < 0) {
      currentRoute.current = null;
      return;
    }
    if (currentRoute.current === pathname) return;
    currentRoute.current = pathname;

    void (async () => {
      // Only the welcome screen counts as a start, so sign-ins and resumes don't.
      if (step === 0 && !(await AsyncStorage.getItem(STARTED_KEY))) {
        void AsyncStorage.setItem(STARTED_KEY, "1");
        track("onboarding_started");
      }
      if (
        POST_ONBOARDING_ROUTES.includes(pathname) &&
        !(await AsyncStorage.getItem(COMPLETED_KEY))
      ) {
        void AsyncStorage.setItem(COMPLETED_KEY, "1");
        track("onboarding_completed");
      }
      track("onboarding_screen_viewed", {
        screen: screenName(pathname),
        step: step + 1,
      });
      const paywall = PAYWALL_ROUTES[pathname];
      if (paywall) track("paywall_viewed", { paywall });
    })();
  }, [pathname]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      const route = currentRoute.current;
      if (route && !purchased && abandonedRoute.current !== route) {
        abandonedRoute.current = route;
        track("onboarding_abandoned", {
          screen: screenName(route),
          step: FUNNEL_ROUTES.indexOf(route) + 1,
        });
      }
      // The OS may kill the app from here, so don't leave events queued.
      void flushAnalytics();
    });
    return () => subscription.remove();
  }, []);
}
