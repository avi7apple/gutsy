import { getPendingPurchase } from "@/lib/pending-purchase-storage";
import AsyncStorage from "@react-native-async-storage/async-storage";

const FUNNEL_STEP_KEY = "gutsy:paywall_funnel_step";
const HAS_SIGNED_IN_KEY = "gutsy:has_signed_in_before";
/** Set once the user reaches the paywall section; from then on every launch returns there. */
const REACHED_PAYWALL_KEY = "gutsy:reached_paywall_section";

export type LocalPaywallFunnelStep =
  | "try_free"
  | "reminder_promise"
  | "trial_timeline"
  | "create_account";

const STEP_ROUTES: Record<LocalPaywallFunnelStep, string> = {
  try_free: "/try-free",
  // Merged into the trial screen; a step saved by an older build resumes there.
  reminder_promise: "/try-free",
  trial_timeline: "/trial-timeline",
  create_account: "/create-account",
};

export async function saveLocalPaywallFunnelStep(
  step: LocalPaywallFunnelStep,
): Promise<void> {
  await AsyncStorage.multiSet([
    [FUNNEL_STEP_KEY, step],
    [REACHED_PAYWALL_KEY, "1"],
  ]);
}

/**
 * True once this onboarding run reached the paywall section (try-free onward).
 * Onboarding answers are all collected by then, so launches go back to the
 * paywall instead of the screen the user left.
 */
export async function hasReachedPaywallSection(): Promise<boolean> {
  const [[, reached], [, step]] = await AsyncStorage.multiGet([REACHED_PAYWALL_KEY, FUNNEL_STEP_KEY]);
  if (reached === "1") return true;
  // Saved by a build before this marker existed: a funnel step plus finished questions.
  if (!step) return false;
  return (await AsyncStorage.getItem("onboarding_questionnaire_complete")) === "1";
}

export async function clearReachedPaywallSection(): Promise<void> {
  await AsyncStorage.removeItem(REACHED_PAYWALL_KEY);
}

export async function getLocalPaywallFunnelStep(): Promise<LocalPaywallFunnelStep | null> {
  const raw = await AsyncStorage.getItem(FUNNEL_STEP_KEY);
  if (
    raw === "try_free" ||
    raw === "reminder_promise" ||
    raw === "trial_timeline" ||
    raw === "create_account"
  ) {
    return raw;
  }
  return null;
}

export function routeForLocalPaywallFunnelStep(
  step: LocalPaywallFunnelStep | null,
): string {
  if (step) return STEP_ROUTES[step];
  return "/try-free";
}

/**
 * Where to send a user who finished onboarding locally but has no auth session.
 * Returning users (signed in before) go straight to sign-in; new users resume the funnel.
 */
export async function resolveAnonymousPostOnboardingRoute(): Promise<string> {
  const pending = await getPendingPurchase();
  if (pending) return "/create-account";

  if (await hasDeviceSignedInBefore()) {
    return "/create-account";
  }

  const step = await getLocalPaywallFunnelStep();
  return routeForLocalPaywallFunnelStep(step);
}

export async function clearLocalPaywallFunnelStep(): Promise<void> {
  await AsyncStorage.multiRemove([FUNNEL_STEP_KEY, REACHED_PAYWALL_KEY]);
}

/** Set after any successful sign-in so logged-out reopen routes to sign-in, not the trial funnel. */
export async function markDeviceHasSignedIn(): Promise<void> {
  await AsyncStorage.setItem(HAS_SIGNED_IN_KEY, "1");
}

export async function hasDeviceSignedInBefore(): Promise<boolean> {
  const value = await AsyncStorage.getItem(HAS_SIGNED_IN_KEY);
  return value === "1";
}

/** Clear when the account is deleted — this device should behave like a fresh install. */
export async function clearDeviceSignedInFlag(): Promise<void> {
  await AsyncStorage.removeItem(HAS_SIGNED_IN_KEY);
}
