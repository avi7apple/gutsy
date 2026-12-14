export type QuizQuestion = "goal" | "bloating" | "allergies" | "triggers" | "country" | "diet";

/** Stored for goals that skip the bloating question, so resume logic still sees it as answered. */
export const BLOATING_NOT_ASKED = "Not asked";

const GUT_GOALS = ["Less bloating", "Better digestion"];

/** Bloating is only relevant to gut goals. Until a goal exists, assume the longest path. */
export function asksBloating(goal: string | null | undefined): boolean {
  return !goal || GUT_GOALS.includes(goal);
}

/** Where a question sits for this user's path, so the progress bar never overstates what's left. */
export function quizPosition(
  question: QuizQuestion,
  goal: string | null | undefined,
): { step: number; total: number } {
  const order: QuizQuestion[] = asksBloating(goal)
    ? ["goal", "bloating", "allergies", "triggers", "country", "diet"]
    : ["goal", "allergies", "triggers", "country", "diet"];
  return { step: Math.max(order.indexOf(question), 0) + 1, total: order.length };
}
