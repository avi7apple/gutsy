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
} as const;

export type OnboardingProfile = {
  goal: string | null;
  skinConcern: string | null;
  skinType: string | null;
  water: string | null;
  trigger: string | null;
  skinFeel: string | null;
  bloating: string | null;
  digestion: string | null;
  energyMood: string | null;
  processedFood: string | null;
};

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

export async function saveOnboardingProcessedFood(
  label: string,
): Promise<void> {
  await AsyncStorage.setItem(KEYS.processedFood, label);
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
  };
}

/** Fill empty local AsyncStorage slots from a partial profile (never overwrites). */
export async function applyOnboardingProfileToLocal(
  profile: Partial<OnboardingProfile>,
): Promise<void> {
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
  if (!current.trigger && profile.trigger) {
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

  await Promise.all(writes);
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
  };
}
