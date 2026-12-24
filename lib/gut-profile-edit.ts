/** Turning saved answers into what Your gut profile shows, and back. No UI or storage here. */
import type { EditableAnswers, OnboardingProfile } from "@/lib/onboarding-storage";

export const NO_DIET = "No preference";

/** Goal names from before onboarding was rebuilt. */
const OLD_GOALS: Record<string, string> = {
  "Reduce bloating": "Less bloating",
  "Clear skin": "Clearer skin",
  "More energy": "Steadier energy",
  "Eat cleaner / fewer additives": "Fewer additives",
};

/**
 * The old single "food you watch" answer still lowers scores. These three mean exactly
 * the same as a current sensitivity, so they become one; the others keep their own row.
 */
const OLD_TRIGGERS: Record<string, string> = {
  "Dairy products": "lactose",
  "Gluten / wheat": "gluten",
  "Artificial sweeteners": "sweeteners",
};

export type GutProfileDraft = {
  goal: string | null;
  allergies: string[];
  sensitivities: string[];
  diet: string;
  /** An old answer with no current equivalent ("Spicy food"), offered so it can be turned off. */
  oldTrigger: string | null;
  keepOldTrigger: boolean;
};

export function toDraft(profile: OnboardingProfile): GutProfileDraft {
  const trigger = profile.trigger && profile.trigger !== "Not sure yet" ? profile.trigger : null;
  const moved = trigger ? OLD_TRIGGERS[trigger] : undefined;
  const sensitivities =
    moved && !profile.sensitivities.includes(moved)
      ? [...profile.sensitivities.filter((s) => s !== "unsure"), moved]
      : profile.sensitivities;
  const oldTrigger = moved ? null : trigger;
  return {
    goal: profile.goal ? (OLD_GOALS[profile.goal] ?? profile.goal) : null,
    allergies: profile.allergies,
    sensitivities,
    diet: profile.diet ?? NO_DIET,
    oldTrigger,
    keepOldTrigger: oldTrigger !== null,
  };
}

/** Nothing picked is saved as "none": an empty answer would be refilled from the account's old copy. */
export function fromDraft(draft: GutProfileDraft): EditableAnswers {
  return {
    goal: draft.goal,
    allergies: draft.allergies.length > 0 ? draft.allergies : ["none"],
    sensitivities: draft.sensitivities.length > 0 ? draft.sensitivities : ["unsure"],
    diet: draft.diet,
    trigger: draft.keepOldTrigger ? draft.oldTrigger : "",
  };
}

/** Same answers, whatever order they were tapped in. */
export function sameDraft(a: GutProfileDraft, b: GutProfileDraft): boolean {
  const key = (d: GutProfileDraft) => {
    const saved = fromDraft(d);
    return JSON.stringify({ ...saved, allergies: [...saved.allergies].sort(), sensitivities: [...saved.sensitivities].sort() });
  };
  return key(a) === key(b);
}
