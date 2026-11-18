import { identify } from "@/lib/analytics";
import { getOnboardingProfile } from "@/lib/onboarding-storage";

const NONE_ANSWERS = new Set(["none", "unsure"]);

/**
 * Identifies the signed-in user and attaches the onboarding answers as person
 * properties, so any PostHog chart can be split by goal, diet or allergies.
 * Called on every sign-in and on each cold start with a restored session.
 */
export async function syncAnalyticsIdentity(userId: string): Promise<void> {
  try {
    const profile = await getOnboardingProfile();
    const allergies = profile.allergies.filter((a) => !NONE_ANSWERS.has(a));
    const sensitivities = profile.sensitivities.filter((s) => !NONE_ANSWERS.has(s));
    identify(userId, {
      goal: profile.goal,
      diet: profile.diet,
      bloating: profile.bloating,
      allergies,
      allergy_count: allergies.length,
      sensitivities,
      sensitivity_count: sensitivities.length,
    });
  } catch {
    identify(userId);
  }
}
