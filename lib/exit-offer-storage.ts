import AsyncStorage from "@react-native-async-storage/async-storage";

const SEEN_KEY = "gutsy:exit_offer_seen";

/** The offer is one-time: once it has been on screen, it never comes back on this device. */
export async function hasSeenExitOffer(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SEEN_KEY)) === "1";
  } catch {
    // If we can't tell, don't risk showing a "one-time" offer twice.
    return true;
  }
}

export async function markExitOfferSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(SEEN_KEY, "1");
  } catch (err) {
    console.warn("Failed to save exit offer seen flag:", err);
  }
}
