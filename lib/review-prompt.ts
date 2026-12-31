import AsyncStorage from "@react-native-async-storage/async-storage";

const REVIEW_PROMPTED_KEY = "gutsy_review_prompted_v1";

/** Scans before we ask: enough to have an opinion of the app. */
export const REVIEW_MIN_SCANS = 5;

type StoreReviewModule = Pick<typeof import("expo-store-review"), "isAvailableAsync" | "requestReview">;

/**
 * Asks for an App Store rating with Apple's own prompt, once per install.
 *
 * App Review Guideline 5.6.1 disallows custom review prompts, so there must be no
 * question of ours in front of it ("Are you enjoying Gutsy?") and nothing that sends
 * only happy users to it. The product's score doesn't matter for the same reason.
 *
 * Apple decides whether the prompt really appears, and never shows it in TestFlight;
 * there we don't use up the one ask.
 */
export async function requestReviewOnce(
  totalScans: number,
  loadStoreReview: () => Promise<StoreReviewModule> = () => import("expo-store-review"),
): Promise<boolean> {
  if (totalScans < REVIEW_MIN_SCANS) return false;
  try {
    if ((await AsyncStorage.getItem(REVIEW_PROMPTED_KEY)) === "true") return false;
    const StoreReview = await loadStoreReview();
    if (!(await StoreReview.isAvailableAsync())) return false;
    // Saved first: if this fails we would rather not ask than ask again and again.
    await AsyncStorage.setItem(REVIEW_PROMPTED_KEY, "true");
    await StoreReview.requestReview();
    return true;
  } catch (e) {
    console.warn("[review] Could not ask for a review:", e);
    return false;
  }
}
