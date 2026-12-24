import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  goal: "onboarding_goal",
  skinConcern: "onboarding_skin_concern",
  skinType: "onboarding_skin_type",
  water: "onboarding_water",
  trigger: "onboarding_trigger",
  skinFeel: "onboarding_skin_feel",
  bloating: "onboarding_bloating",
  digestion: "onboarding_digestion",
  energyMood: "onboarding_energy_mood",
  processedFood: "onboarding_processed_food",
  // New (current) 6-question flow.
  allergies: "onboarding_allergies",
  sensitivities: "onboarding_sensitivities",
  diet: "onboarding_diet",
  household: "onboarding_household",
  country: "onboarding_country",
} as const;

export type OnboardingProfile = {
  goal: string | null;
  // Deprecated fields from the old 10-question flow. No longer written by the
  // current onboarding screens, but kept so old cloud profiles / in-progress
  // devices still merge cleanly instead of losing data.
  skinConcern: string | null;
  skinType: string | null;
  water: string | null;
  /**
   * @deprecated superseded by `sensitivities` (multi-select). Kept for old profiles.
   * "" = moved to `sensitivities` or removed in Your gut profile; unlike null, it isn't
   * filled in again from the account's older copy.
   */
  trigger: string | null;
  skinFeel: string | null;
  digestion: string | null;
  energyMood: string | null;
  processedFood: string | null;
  // Current flow.
  /** Bloating frequency baseline ("A few times a week", …). */
  bloating: string | null;
  /** Food allergy ids, e.g. ["peanuts", "treenuts"], or ["none"]. Empty = not answered yet. */
  allergies: string[];
  /** Non-allergy sensitivity ids, e.g. ["gluten", "gums"], or ["unsure"]. Empty = not answered yet. */
  sensitivities: string[];
  diet: string | null;
  household: string | null;
  /** Where the user shops, as an ISO 3166 code ("US", "GB", …) or "OTHER". See lib/onboarding-country.ts. */
  country: string | null;
};

function parseStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((v) => typeof v === "string");
    return [];
  } catch {
    return [];
  }
}

export async function saveOnboardingGoal(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.goal, label);
}

export async function saveOnboardingSkinConcern(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.skinConcern, label);
}

export async function saveOnboardingSkinType(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.skinType, label);
}

export async function saveOnboardingWater(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.water, label);
}

/** @deprecated use saveOnboardingSensitivities */
export async function saveOnboardingTrigger(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.trigger, label);
}

export async function saveOnboardingSkinFeel(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.skinFeel, label);
}

export async function saveOnboardingBloating(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.bloating, label);
}

export async function saveOnboardingDigestion(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.digestion, label);
}

export async function saveOnboardingEnergyMood(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.energyMood, label);
}

export async function saveOnboardingProcessedFood(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.processedFood, label);
}

export async function saveOnboardingAllergies(ids: string[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.allergies, JSON.stringify(ids));
}

export async function saveOnboardingSensitivities(ids: string[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.sensitivities, JSON.stringify(ids));
}

export async function saveOnboardingDiet(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.diet, label);
}

export async function saveOnboardingHousehold(label: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.household, label);
}

export async function saveOnboardingCountry(code: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.country, code);
}

export function mergeOnboardingProfiles(
  local: OnboardingProfile,
  cloud: Partial<OnboardingProfile> | null | undefined,
): OnboardingProfile {
  if (!cloud) return local;
  return {
    goal: local.goal ?? cloud.goal ?? null,
    skinConcern: local.skinConcern ?? cloud.skinConcern ?? null,
    skinType: local.skinType ?? cloud.skinType ?? null,
    water: local.water ?? cloud.water ?? null,
    trigger: local.trigger ?? cloud.trigger ?? null,
    skinFeel: local.skinFeel ?? cloud.skinFeel ?? null,
    bloating: local.bloating ?? cloud.bloating ?? null,
    digestion: local.digestion ?? cloud.digestion ?? null,
    energyMood: local.energyMood ?? cloud.energyMood ?? null,
    processedFood: local.processedFood ?? cloud.processedFood ?? null,
    allergies: local.allergies.length > 0 ? local.allergies : (cloud.allergies ?? []),
    sensitivities: local.sensitivities.length > 0 ? local.sensitivities : (cloud.sensitivities ?? []),
    diet: local.diet ?? cloud.diet ?? null,
    household: local.household ?? cloud.household ?? null,
    country: local.country ?? cloud.country ?? null,
  };
}

/** Fill empty local AsyncStorage slots from a partial profile (never overwrites). */
export async function applyOnboardingProfileToLocal(profile: Partial<OnboardingProfile>): Promise<void> {
  const current = await getOnboardingProfile();
  const writes: Promise<void>[] = [];

  if (!current.goal && profile.goal) {
    writes.push(saveOnboardingGoal(profile.goal));
  }
  if (!current.skinConcern && profile.skinConcern) {
    writes.push(saveOnboardingSkinConcern(profile.skinConcern));
  }
  if (!current.skinType && profile.skinType) {
    writes.push(saveOnboardingSkinType(profile.skinType));
  }
  if (!current.water && profile.water) {
    writes.push(saveOnboardingWater(profile.water));
  }
  if (current.trigger === null && profile.trigger) {
    writes.push(saveOnboardingTrigger(profile.trigger));
  }
  if (!current.skinFeel && profile.skinFeel) {
    writes.push(saveOnboardingSkinFeel(profile.skinFeel));
  }
  if (!current.bloating && profile.bloating) {
    writes.push(saveOnboardingBloating(profile.bloating));
  }
  if (!current.digestion && profile.digestion) {
    writes.push(saveOnboardingDigestion(profile.digestion));
  }
  if (!current.energyMood && profile.energyMood) {
    writes.push(saveOnboardingEnergyMood(profile.energyMood));
  }
  if (!current.processedFood && profile.processedFood) {
    writes.push(saveOnboardingProcessedFood(profile.processedFood));
  }
  if (current.allergies.length === 0 && profile.allergies && profile.allergies.length > 0) {
    writes.push(saveOnboardingAllergies(profile.allergies));
  }
  if (current.sensitivities.length === 0 && profile.sensitivities && profile.sensitivities.length > 0) {
    writes.push(saveOnboardingSensitivities(profile.sensitivities));
  }
  if (!current.diet && profile.diet) {
    writes.push(saveOnboardingDiet(profile.diet));
  }
  if (!current.household && profile.household) {
    writes.push(saveOnboardingHousehold(profile.household));
  }
  if (!current.country && profile.country) {
    writes.push(saveOnboardingCountry(profile.country));
  }

  await Promise.all(writes);
}

const answerListeners = new Set<() => void>();

/** Called when the answers are edited after onboarding, so open tabs can re-score. */
export function subscribeOnboardingAnswers(listener: () => void): () => void {
  answerListeners.add(listener);
  return () => {
    answerListeners.delete(listener);
  };
}

export type EditableAnswers = Pick<OnboardingProfile, "goal" | "allergies" | "sensitivities" | "diet" | "trigger">;

/** Replace the answers that can be edited in Your gut profile, then tell open screens. */
export async function saveEditedAnswers(answers: EditableAnswers): Promise<void> {
  await AsyncStorage.multiSet([
    ...(answers.goal ? [[KEYS.goal, answers.goal] as [string, string]] : []),
    [KEYS.allergies, JSON.stringify(answers.allergies)],
    [KEYS.sensitivities, JSON.stringify(answers.sensitivities)],
    [KEYS.diet, answers.diet ?? "No preference"],
    [KEYS.trigger, answers.trigger ?? ""],
  ]);
  answerListeners.forEach((listener) => listener());
}

/** Wipe all locally-stored onboarding answers, e.g. on sign-out so the next
 * user on this device doesn't inherit the previous user's answers/name. */
export async function clearOnboardingProfile(): Promise<void> {
  await AsyncStorage.multiRemove(Object.values(KEYS));
}

export async function getOnboardingProfile(): Promise<OnboardingProfile> {
  const [
    goal,
    skinConcern,
    skinType,
    water,
    trigger,
    skinFeel,
    bloating,
    digestion,
    energyMood,
    processedFood,
    allergiesRaw,
    sensitivitiesRaw,
    diet,
    household,
    country,
  ] = await Promise.all([
    AsyncStorage.getItem(KEYS.goal),
    AsyncStorage.getItem(KEYS.skinConcern),
    AsyncStorage.getItem(KEYS.skinType),
    AsyncStorage.getItem(KEYS.water),
    AsyncStorage.getItem(KEYS.trigger),
    AsyncStorage.getItem(KEYS.skinFeel),
    AsyncStorage.getItem(KEYS.bloating),
    AsyncStorage.getItem(KEYS.digestion),
    AsyncStorage.getItem(KEYS.energyMood),
    AsyncStorage.getItem(KEYS.processedFood),
    AsyncStorage.getItem(KEYS.allergies),
    AsyncStorage.getItem(KEYS.sensitivities),
    AsyncStorage.getItem(KEYS.diet),
    AsyncStorage.getItem(KEYS.household),
    AsyncStorage.getItem(KEYS.country),
  ]);
  return {
    goal,
    skinConcern,
    skinType,
    water,
    trigger,
    skinFeel,
    bloating,
    digestion,
    energyMood,
    processedFood,
    allergies: parseStringArray(allergiesRaw),
    sensitivities: parseStringArray(sensitivitiesRaw),
    diet,
    household,
    country,
  };
}

const FIRST_SCAN_KEY = "gutsy_onboarding_first_scan";
const TRIAL_REMINDER_DECLINED_KEY = "gutsy_trial_reminder_declined";

export type FirstScanSummary = { name: string; score: number; imageUrl: string | null };

/** The user's own first scan, so the paywall can show their food rather than the sample bar. */
export async function saveFirstScanSummary(summary: FirstScanSummary): Promise<void> {
  await AsyncStorage.setItem(FIRST_SCAN_KEY, JSON.stringify(summary));
}

export async function getFirstScanSummary(): Promise<FirstScanSummary | null> {
  try {
    const raw = await AsyncStorage.getItem(FIRST_SCAN_KEY);
    return raw ? (JSON.parse(raw) as FirstScanSummary) : null;
  } catch {
    return null;
  }
}

/** Someone who said no to a reminder shouldn't get the permission prompt after buying anyway. */
export async function saveTrialReminderDeclined(declined: boolean): Promise<void> {
  await AsyncStorage.setItem(TRIAL_REMINDER_DECLINED_KEY, declined ? "1" : "0");
}

export async function wasTrialReminderDeclined(): Promise<boolean> {
  return (await AsyncStorage.getItem(TRIAL_REMINDER_DECLINED_KEY)) === "1";
}
