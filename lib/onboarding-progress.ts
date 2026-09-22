import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  applyOnboardingProfileToLocal,
  getOnboardingProfile,
  mergeOnboardingProfiles,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import {
  getLocalPaywallFunnelStep,
  resolveAnonymousPostOnboardingRoute,
  routeForLocalPaywallFunnelStep,
} from "@/lib/paywall-funnel-storage";
import { evaluateSubscriptionAccess } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";

const LAST_ROUTE_KEY = "onboarding_last_route";
const QUESTIONNAIRE_COMPLETE_KEY = "onboarding_questionnaire_complete";

const PRE_GOAL_ROUTES = [
  "/onboarding/welcome",
  "/onboarding/problem-hook",
  "/onboarding/scan",
  "/onboarding/personalize-intro",
] as const;

const QUESTIONNAIRE_STEPS: {
  route: string;
  field: keyof Pick<
    OnboardingProfile,
    "goal" | "trigger" | "energyMood" | "bloating" | "digestion" | "processedFood"
  >;
}[] = [
  { route: "/onboarding/goal", field: "goal" },
  { route: "/onboarding/triggers", field: "trigger" },
  { route: "/onboarding/energy-mood", field: "energyMood" },
  { route: "/onboarding/bloating", field: "bloating" },
  { route: "/onboarding/digestion", field: "digestion" },
  { route: "/onboarding/processed-food", field: "processedFood" },
];

export function hasAllQuestionnaireFields(
  profile: Partial<OnboardingProfile> | null | undefined,
): boolean {
  if (!profile) return false;
  return Boolean(
    profile.goal &&
      profile.trigger &&
      profile.energyMood &&
      profile.bloating &&
      profile.digestion &&
      profile.processedFood,
  );
}

export function hasAnyQuestionnaireProgress(
  profile: Partial<OnboardingProfile> | null | undefined,
): boolean {
  if (!profile) return false;
  return Boolean(
    profile.goal ||
      profile.trigger ||
      profile.energyMood ||
      profile.bloating ||
      profile.digestion ||
      profile.processedFood,
  );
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

/** Clear onboarding-progress flags (last route, questionnaire-complete) — call on sign-out. */
export async function clearOnboardingProgress(): Promise<void> {
  await AsyncStorage.multiRemove([LAST_ROUTE_KEY, QUESTIONNAIRE_COMPLETE_KEY]);
}

async function fetchCloudOnboarding(
  userId: string,
): Promise<Partial<OnboardingProfile> | null> {
  try {
    const { data } = await supabase
      .from("user_profiles")
      .select("onboarding")
      .eq("id", userId)
      .single();
    const onboarding = data?.onboarding as Partial<OnboardingProfile> | null;
    return onboarding ?? null;
  } catch {
    return null;
  }
}

/** Pull cloud onboarding into local storage without overwriting existing answers. */
export async function hydrateOnboardingFromCloud(
  userId: string,
): Promise<OnboardingProfile> {
  const cloud = await fetchCloudOnboarding(userId);
  if (cloud) {
    await applyOnboardingProfileToLocal(cloud);
  }
  return getOnboardingProfile();
}

async function getMergedOnboardingProfile(
  userId?: string,
): Promise<OnboardingProfile> {
  const local = await getOnboardingProfile();
  if (!userId) return local;

  const cloud = await fetchCloudOnboarding(userId);
  return mergeOnboardingProfiles(local, cloud);
}

async function resolvePreGoalRoute(profile: OnboardingProfile): Promise<string> {
  const lastRoute = await getOnboardingLastRoute();
  if (
    lastRoute &&
    PRE_GOAL_ROUTES.includes(lastRoute as (typeof PRE_GOAL_ROUTES)[number])
  ) {
    return lastRoute;
  }
  if (hasAnyQuestionnaireProgress(profile)) {
    return "/onboarding/goal";
  }
  return "/onboarding/welcome";
}

function resolveQuestionnaireRoute(profile: OnboardingProfile): string {
  for (const step of QUESTIONNAIRE_STEPS) {
    if (!profile[step.field]) {
      return step.route;
    }
  }
  return "/onboarding/building-profile";
}

/**
 * Resume the scan-first onboarding funnel from saved answers and last route.
 */
export async function resolveOnboardingResumeRoute(
  userId?: string,
): Promise<string> {
  if (userId) {
    await hydrateOnboardingFromCloud(userId);
  }

  const profile = await getMergedOnboardingProfile(userId);

  if (!profile.goal) {
    return resolvePreGoalRoute(profile);
  }

  const questionnaireRoute = resolveQuestionnaireRoute(profile);
  if (questionnaireRoute !== "/onboarding/building-profile") {
    return questionnaireRoute;
  }

  const lastRoute = await getOnboardingLastRoute();
  if (
    lastRoute === "/onboarding/profile-ready" ||
    lastRoute === "/onboarding/gut-score" ||
    lastRoute === "/onboarding/social-proof"
  ) {
    return lastRoute;
  }

  return "/onboarding/building-profile";
}

/** User is still in the scan-first block before the 4-question profile. */
export function isInPreQuestionnaireOnboarding(
  profile: Partial<OnboardingProfile> | null | undefined,
): boolean {
  return !profile?.goal;
}

/**
 * True once the 4-question profile block is done and the user reached profile-ready.
 */
export async function userHasCompletedQuestionnaire(
  userId?: string,
): Promise<boolean> {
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
      lastRoute === "/onboarding/profile-ready" ||
      lastRoute === "/onboarding/building-profile"
    ) {
      return false;
    }
    // All questionnaire fields are answered and the user has moved past
    // profile-ready (e.g. resumed at gut-score/social-proof) without the
    // completion flag being set — a lost/corrupted flag, or the flag write
    // at profile-ready's Continue tap never landed. Self-heal instead of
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
 * Startup route for users who have not finished the onboarding questionnaire.
 */
export async function resolveIncompleteOnboardingRoute(
  userId?: string,
): Promise<string> {
  if (await userHasCompletedQuestionnaire(userId)) {
    if (userId) {
      return resolvePostQuestionnaireFunnelRoute(userId, {
        returningDevice: true,
      });
    }
    return resolveAnonymousPostOnboardingRoute();
  }
  return resolveOnboardingResumeRoute(userId);
}
