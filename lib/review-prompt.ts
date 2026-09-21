import AsyncStorage from "@react-native-async-storage/async-storage";

const REVIEW_PROMPTED_KEY = "gutsy_review_prompted_v1";

export async function hasBeenPromptedForReview(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(REVIEW_PROMPTED_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function markReviewPrompted(): Promise<void> {
  try {
    await AsyncStorage.setItem(REVIEW_PROMPTED_KEY, "true");
  } catch {
    // non-fatal
  }
}

export function shouldShowReview(totalScans: number, gutScore?: number): boolean {
  // TODO: revert to >= 5 before shipping — lowered to 1 for testing
  return totalScans >= 1 || (gutScore !== undefined && gutScore >= 70);
}

/**
 * After a scan saves, call this to gate and trigger the review pre-prompt.
 * Fires onShow after a 2.5s delay at an emotional peak moment.
 * Only ever shows once per device install (guarded by AsyncStorage flag).
 */
/**
 * After a scan saves, call this to gate and trigger the review pre-prompt.
 * Call AFTER any existing delays (e.g. the 1.5s streak-settle wait) so the
 * modal appears promptly rather than stacking delays.
 * Only ever shows once per device install (guarded by AsyncStorage flag).
 */
export async function checkAndTriggerReview(
  totalScans: number,
  gutScore: number | undefined,
  onShow: () => void,
): Promise<void> {
  try {
    console.log("[review] Checking review prompt", { totalScans, gutScore });
    if (!shouldShowReview(totalScans, gutScore)) {
      console.log("[review] shouldShowReview returned false");
      return;
    }
    const prompted = await hasBeenPromptedForReview();
    console.log("[review] hasBeenPromptedForReview:", prompted);
    if (prompted) return;
    console.log("[review] Triggering modal");
    onShow();
  } catch (e) {
    console.error("[review] Error in checkAndTriggerReview:", e);
  }
}

export async function resetReviewPromptFlag(): Promise<void> {
  try {
    await AsyncStorage.removeItem(REVIEW_PROMPTED_KEY);
  } catch {
    // ignore
  }
}
