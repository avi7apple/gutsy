import { useEffect } from "react";
import PostHog from "posthog-react-native";

const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? "";
const POSTHOG_HOST =
  process.env.EXPO_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

let client: PostHog | null = null;

// Analytics properties are plain JSON, not arbitrary TS values — looser than
// `unknown` on purpose so call sites can pass `string | null`, arrays, etc.
export type AnalyticsProperties = Record<string, any>;

/**
 * Product analytics (onboarding funnel, paywall funnel, feature usage).
 * No-ops if EXPO_PUBLIC_POSTHOG_API_KEY isn't set (e.g. a fresh clone, or
 * intentionally disabled), so every call in this file is always safe to make.
 * Get a free project key from https://posthog.com -> Project Settings -> API keys.
 */
export function initAnalytics(): void {
  if (!POSTHOG_API_KEY) {
    if (__DEV__) {
      console.log(
        "[Analytics] EXPO_PUBLIC_POSTHOG_API_KEY not set — analytics disabled.",
      );
    }
    return;
  }
  if (client) return;

  client = new PostHog(POSTHOG_API_KEY, {
    host: POSTHOG_HOST,
    // Every unauthenticated screen view before sign-up/purchase still matters
    // for the funnel, so track anonymous users from first launch.
    captureAppLifecycleEvents: true,
    enableSessionReplay: false,
  });
}

export function isAnalyticsEnabled(): boolean {
  return Boolean(POSTHOG_API_KEY);
}

/** Fire-and-forget event capture. Safe to call even if init hasn't run yet. */
export function track(event: string, properties?: AnalyticsProperties): void {
  if (!isAnalyticsEnabled()) return;
  client?.capture(event, properties);
}

/**
 * Merge the anonymous pre-signup event history into the real user once they
 * create an account or sign in, so the whole onboarding→purchase funnel
 * reads as one person instead of two.
 */
export function identify(
  userId: string,
  properties?: AnalyticsProperties,
): void {
  if (!isAnalyticsEnabled()) return;
  client?.identify(userId, properties);
}

/** Call once per screen mount (name should match the route, e.g. "onboarding_goal"). */
export function trackScreen(
  name: string,
  properties?: AnalyticsProperties,
): void {
  track("$screen", { $screen_name: name, ...properties });
}

export async function flushAnalytics(): Promise<void> {
  if (!isAnalyticsEnabled()) return;
  await client?.flush();
}

/**
 * Fires a $screen event once per mount — the one-line way to instrument an
 * onboarding/paywall screen. `properties` is captured once, at mount time
 * (changing it later does not re-fire the event).
 */
export function useTrackScreen(
  name: string,
  properties?: Record<string, unknown>,
): void {
  useEffect(() => {
    trackScreen(name, properties);
    // Intentionally fire-once-per-mount: `properties` is read at mount time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
}
