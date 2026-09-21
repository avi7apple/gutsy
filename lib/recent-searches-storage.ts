import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "gutsy_recent_searches_v1";
const MAX_ENTRIES = 8;

export async function getRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function addRecentSearch(term: string): Promise<void> {
  const trimmed = term.trim();
  if (!trimmed) return;
  try {
    const current = await getRecentSearches();
    const deduped = [trimmed, ...current.filter((t) => t.toLowerCase() !== trimmed.toLowerCase())];
    await AsyncStorage.setItem(KEY, JSON.stringify(deduped.slice(0, MAX_ENTRIES)));
  } catch {
    // best-effort
  }
}

export async function removeRecentSearch(term: string): Promise<void> {
  try {
    const current = await getRecentSearches();
    const filtered = current.filter((t) => t !== term);
    await AsyncStorage.setItem(KEY, JSON.stringify(filtered));
  } catch {
    // best-effort
  }
}

export async function clearRecentSearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // best-effort
  }
}
