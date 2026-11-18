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
  if (__DEV__) console.log("[Analytics]", event, properties ?? "");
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

/** Updates traits on the current person without an event, e.g. plan status. */
export function setPersonProperties(properties: AnalyticsProperties): void {
  if (!isAnalyticsEnabled()) return;
  client?.setPersonProperties(properties);
}

/**
 * Records a screen view as PostHog's `$screen` event, so the built-in
 * screen and path reports work. Route params are left out on purpose; pass
 * any that matter (a category id, say) as properties.
 */
export function trackScreen(name: string, properties?: AnalyticsProperties): void {
  if (__DEV__) console.log("[Analytics] $screen", name, properties ?? "");
  if (!isAnalyticsEnabled()) return;
  void client?.screen(name, properties);
}

/**
 * Forgets the signed-in person on this device, so whoever uses it next starts
 * as a new anonymous user instead of being merged into the last account.
 */
export function resetAnalytics(): void {
  if (!isAnalyticsEnabled()) return;
  client?.reset();
}

export async function flushAnalytics(): Promise<void> {
  if (!isAnalyticsEnabled()) return;
  await client?.flush();
}
