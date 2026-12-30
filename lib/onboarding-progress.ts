import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  applyOnboardingProfileToLocal,
  getOnboardingProfile,
  mergeOnboardingProfiles,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import {
  clearLocalPaywallFunnelStep,
  clearReachedPaywallSection,
  getLocalPaywallFunnelStep,
  hasReachedPaywallSection,
  resolveAnonymousPostOnboardingRoute,
  routeForLocalPaywallFunnelStep,
} from "@/lib/paywall-funnel-storage";
import { getPendingPurchase } from "@/lib/pending-purchase-storage";
import { evaluateSubscriptionAccess } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";

const LAST_ROUTE_KEY = "onboarding_last_route";
const QUESTIONNAIRE_COMPLETE_KEY = "onboarding_questionnaire_complete";

/** Welcome, with the "No account found" message open. */
export const NO_ACCOUNT_ROUTE = "/onboarding/welcome?noAccount=1";

const PRE_GOAL_ROUTES = [
  "/onboarding/welcome",
  "/onboarding/problem-hook",
] as const;

/** Screens after the questions, before the paywall. They need every answer. */
const POST_QUESTIONNAIRE_ROUTES = [
  "/onboarding/building-profile",
  "/onboarding/gut-score",
  "/onboarding/your-swap",
  "/onboarding/scan",
] as const;

/** The current profile questions, in order. */
const QUESTIONNAIRE_STEPS: {
  route: string;
  field: keyof Pick<OnboardingProfile, "goal" | "bloating" | "allergies" | "sensitivities" | "country" | "diet">;
  /**
   * Resumable, but never required: people who finished onboarding before the
   * question existed have no answer and must not be sent back to it.
   */
  optional?: boolean;
}[] = [
  { route: "/onboarding/goal", field: "goal" },
  { route: "/onboarding/bloating", field: "bloating" },
  { route: "/onboarding/allergies", field: "allergies" },
  { route: "/onboarding/triggers", field: "sensitivities" },
  { route: "/onboarding/country", field: "country", optional: true },
  { route: "/onboarding/diet", field: "diet" },
];

const REQUIRED_STEPS = QUESTIONNAIRE_STEPS.filter((step) => !step.optional);

function fieldIsAnswered(
  profile: Partial<OnboardingProfile>,
  field: (typeof QUESTIONNAIRE_STEPS)[number]["field"],
): boolean {
  const value = profile[field];
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

export function hasAllQuestionnaireFields(profile: Partial<OnboardingProfile> | null | undefined): boolean {
  if (!profile) return false;
  return REQUIRED_STEPS.every((step) => fieldIsAnswered(profile, step.field));
}

export function hasAnyQuestionnaireProgress(profile: Partial<OnboardingProfile> | null | undefined): boolean {
  if (!profile) return false;
  return REQUIRED_STEPS.some((step) => fieldIsAnswered(profile, step.field));
}

export async function saveOnboardingLastRoute(route: string): Promise<void> {
  await AsyncStorage.setItem(LAST_ROUTE_KEY, route);
}

export async function getOnboardingLastRoute(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_ROUTE_KEY);
}

export async function markOnboardingQuestionnaireComplete(): Promise<void> {
  await AsyncStorage.setItem(QUESTIONNAIRE_COMPLETE_KEY, "1");
}

export async function isOnboardingQuestionnaireComplete(): Promise<boolean> {
  const flag = await AsyncStorage.getItem(QUESTIONNAIRE_COMPLETE_KEY);
  return flag === "1";
}

/** Clear onboarding-progress flags (last route, questionnaire-complete, reached paywall) — call on sign-out. */
export async function clearOnboardingProgress(): Promise<void> {
  await AsyncStorage.multiRemove([LAST_ROUTE_KEY, QUESTIONNAIRE_COMPLETE_KEY]);
  await clearReachedPaywallSection();
}

/**
 * "Get started" begins a new run: drop completion and paywall markers left by an
 * earlier run on this device, so quitting mid-run resumes this run's screen.
 * Answers are kept (the screens prefill them).
 */
export async function startNewOnboardingRun(): Promise<void> {
  await AsyncStorage.removeItem(QUESTIONNAIRE_COMPLETE_KEY);
  await clearLocalPaywallFunnelStep();
}

async function fetchCloudOnboarding(userId: string): Promise<Partial<OnboardingProfile> | null> {
  try {
    const { data } = await supabase.from("user_profiles").select("onboarding").eq("id", userId).single();
    const onboarding = data?.onboarding as Partial<OnboardingProfile> | null;
    return onboarding ?? null;
  } catch {
    return null;
  }
}

/** Pull cloud onboarding into local storage without overwriting existing answers. */
export async function hydrateOnboardingFromCloud(userId: string): Promise<OnboardingProfile> {
  const cloud = await fetchCloudOnboarding(userId);
  if (cloud) {
    await applyOnboardingProfileToLocal(cloud);
  }
  return getOnboardingProfile();
}

/**
 * At sign-in: the account's answers plus any on this phone, copied to the phone.
 * Throws when the account can't be read. "No answers" must never be a guess: it is
 * how an account made by accident (the wrong sign-in button) is told from a customer's.
 * `inAccount` is about the account alone: answers left on this phone don't make one real.
 */
export async function loadAccountAnswers(
  userId: string,
): Promise<{ answers: OnboardingProfile; inAccount: boolean }> {
  const { data, error } = await supabase.from("user_profiles").select("onboarding").eq("id", userId).maybeSingle();
  if (error) {
    console.warn("[onboarding] Reading the account's answers failed:", error.message);
    throw new Error("We couldn't load your account. Check your connection and try again.");
  }
  const cloud = data?.onboarding as Partial<OnboardingProfile> | null | undefined;
  if (cloud) await applyOnboardingProfileToLocal(cloud);
  return { answers: await getOnboardingProfile(), inAccount: hasAnyQuestionnaireProgress(cloud) };
}

/**
 * Where a paying customer goes after signing in: the app, or the first question they
 * never answered. Home sends anyone with missing answers away, so check them first.
 */
export async function resolvePaidRoute(profile: OnboardingProfile): Promise<string> {
  const firstUnanswered = resolveQuestionnaireRoute(profile);
  if (firstUnanswered) return firstUnanswered;
  await markOnboardingQuestionnaireComplete();
  return "/(tabs)";
}

async function getMergedOnboardingProfile(userId?: string): Promise<OnboardingProfile> {
  const local = await getOnboardingProfile();
  if (!userId) return local;

  const cloud = await fetchCloudOnboarding(userId);
  return mergeOnboardingProfiles(local, cloud);
}

function resolveQuestionnaireRoute(profile: OnboardingProfile): string | null {
  for (const step of REQUIRED_STEPS) {
    if (!fieldIsAnswered(profile, step.field)) {
      return step.route;
    }
  }
  return null;
}

/**
 * The screen to reopen for someone who quit onboarding before the paywall: the
 * exact screen they left, unless it needs answers they haven't given (then the
 * first unanswered question).
 */
export async function resolveOnboardingResumeRoute(userId?: string): Promise<string> {
  const route = await resolveResumeScreen(userId);
  if (!userId || route !== "/onboarding/welcome") return route;

  // Signed in, yet back at the start: an empty account, usually from the wrong sign-in
  // button. Say so instead of showing a Welcome that looks signed out. Only when the
  // account was really read: offline, a customer's account looks empty too.
  try {
    return (await loadAccountAnswers(userId)).inAccount ? route : NO_ACCOUNT_ROUTE;
  } catch {
    return route;
  }
}

async function resolveResumeScreen(userId?: string): Promise<string> {
  if (userId) {
    await hydrateOnboardingFromCloud(userId);
  }

  const profile = await getMergedOnboardingProfile(userId);
  const firstUnanswered = resolveQuestionnaireRoute(profile);
  const lastRoute = await getOnboardingLastRoute();

  // Signing in happens on Welcome, so for an account with answers it isn't where they stopped.
  const signedInWithAnswers = Boolean(userId) && hasAnyQuestionnaireProgress(profile);
  if (
    lastRoute &&
    !signedInWithAnswers &&
    PRE_GOAL_ROUTES.includes(lastRoute as (typeof PRE_GOAL_ROUTES)[number])
  ) {
    return lastRoute;
  }

  const questionIndex = QUESTIONNAIRE_STEPS.findIndex((step) => step.route === lastRoute);
  if (lastRoute && questionIndex >= 0) {
    const earlierAnswered = QUESTIONNAIRE_STEPS.slice(0, questionIndex).every(
      (step) => step.optional || fieldIsAnswered(profile, step.field),
    );
    return earlierAnswered ? lastRoute : (firstUnanswered ?? lastRoute);
  }

  if (lastRoute && POST_QUESTIONNAIRE_ROUTES.includes(lastRoute as (typeof POST_QUESTIONNAIRE_ROUTES)[number])) {
    return firstUnanswered ?? lastRoute;
  }

  // No saved screen (new device, or an older build): go by the answers.
  if (!hasAnyQuestionnaireProgress(profile)) return "/onboarding/welcome";
  return firstUnanswered ?? "/onboarding/building-profile";
}

/** User is still in the scan-first block before the 5-question profile. */
export function isInPreQuestionnaireOnboarding(profile: Partial<OnboardingProfile> | null | undefined): boolean {
  return !profile?.goal;
}

/**
 * True once the 5-question profile block is done and the user reached building-profile.
 */
export async function userHasCompletedQuestionnaire(userId?: string): Promise<boolean> {
  // Known on this phone already: the account can only add answers, so don't wait for it.
  if ((await isOnboardingQuestionnaireComplete()) && !isInPreQuestionnaireOnboarding(await getOnboardingProfile())) {
    return true;
  }

  const profile = await getMergedOnboardingProfile(userId);

  // Scan-first users without a goal are never past the questionnaire — ignore
  // stale completion flags or funnel steps left from a previous session.
  if (isInPreQuestionnaireOnboarding(profile)) {
    return false;
  }

  if (await isOnboardingQuestionnaireComplete()) {
    return true;
  }

  if (hasAllQuestionnaireFields(profile)) {
    const lastRoute = await getOnboardingLastRoute();
    if (
      lastRoute === "/onboarding/country" ||
      lastRoute === "/onboarding/diet" ||
      lastRoute === "/onboarding/building-profile"
    ) {
      return false;
    }
    // All questionnaire fields are answered and the user has moved past
    // diet (e.g. resumed at gut-score/your-swap) without the
    // completion flag being set — a lost/corrupted flag, or the flag write
    // at diet's Continue tap never landed. Self-heal instead of
    // replaying the questionnaire resume loop forever.
    await markOnboardingQuestionnaireComplete();
    return true;
  }

  if (userId) {
    const cloud = await fetchCloudOnboarding(userId);
    if (hasAllQuestionnaireFields(cloud)) {
      await markOnboardingQuestionnaireComplete();
      return true;
    }
  }

  return false;
}

/**
 * Continue the trial funnel for users who finished the questionnaire but have
 * no subscription yet. Preserves in-progress funnel steps when possible.
 */
export async function resolvePostQuestionnaireFunnelRoute(
  userId: string,
  options?: { returningDevice?: boolean },
): Promise<string> {
  if (options?.returningDevice) {
    try {
      const access = await evaluateSubscriptionAccess(userId, {
        allowDemotion: false,
      });
      const hasSeenPaywall = Boolean(access.profile?.has_seen_paywall);
      return hasSeenPaywall ? "/paywall" : "/try-free";
    } catch {
      return "/paywall";
    }
  }

  const step = await getLocalPaywallFunnelStep();
  if (step && step !== "create_account") {
    return routeForLocalPaywallFunnelStep(step);
  }

  // The local step was "create_account" (or unset because this call reached
  // us via the create-account screen) but the live paid-access check above
  // this call still failed to confirm payment — most likely a transient
  // RevenueCat sync hiccup right after a fresh signup. Route to /paywall,
  // not /try-free: the user already completed the whole funnel including a
  // purchase, and /paywall (unlike /try-free) has a "Restore Purchases"
  // button so they can self-recover instead of being shown the pitch again.
  if (step === "create_account") {
    return "/paywall";
  }

  return "/try-free";
}

/**
 * Startup route for users without a subscription. Signed out (still in the
 * funnel): the screen they left, until they reach the paywall section; after
 * that, always the paywall (or account creation once they've paid).
 */
export async function resolveIncompleteOnboardingRoute(userId?: string): Promise<string> {
  if (userId) {
    if (await userHasCompletedQuestionnaire(userId)) {
      return resolvePostQuestionnaireFunnelRoute(userId, {
        returningDevice: true,
      });
    }
    return resolveOnboardingResumeRoute(userId);
  }
  if ((await getPendingPurchase()) || (await hasReachedPaywallSection())) {
    return resolveAnonymousPostOnboardingRoute();
  }
  return resolveOnboardingResumeRoute();
}
