/**
 * The last Better Alternatives list for each product, kept on the phone.
 * Opening a product again shows its saved swaps at once while a fresh list loads
 * (same pattern as lib/search-cache-storage.ts).
 *
 * Keyed by barcode + the answers that change which swaps fit (allergies,
 * sensitivities, diet, goal), so a changed profile never shows stale picks.
 * Reads are synchronous after primeStoredSwaps().
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { StoredAlternative } from "@/lib/product-alternatives";

const STORAGE_KEY = "gutsy.swaps.v1";
const MAX_ENTRIES = 80;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const WRITE_DELAY_MS = 1_500;

type Entry = { alts: StoredAlternative[]; at: number };

const memory = new Map<string, Entry>();
let primed: Promise<void> | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

/** Load saved lists into memory (once). Never throws. */
export function primeStoredSwaps(): Promise<void> {
  if (!primed) {
    primed = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as [string, Entry][];
        const now = Date.now();
        for (const [key, entry] of saved) {
          if (now - entry.at < MAX_AGE_MS && !memory.has(key)) memory.set(key, entry);
        }
      })
      .catch(() => undefined);
  }
  return primed;
}

/** The profile answers that change which swaps fit, as a short stable string. */
export function swapProfileKey(profile: OnboardingProfile | null): string {
  if (!profile) return "none";
  const sorted = (xs: string[] | undefined) => [...(xs ?? [])].sort().join("+");
  return [sorted(profile.allergies), sorted(profile.sensitivities), profile.trigger ?? "", profile.diet ?? "", profile.goal ?? ""].join("|");
}

export function swapCacheKey(barcode: string, profile: OnboardingProfile | null): string {
  return `${barcode.replace(/\D/g, "")}#${swapProfileKey(profile)}`;
}

export function getStoredSwaps(key: string): StoredAlternative[] | null {
  const entry = memory.get(key);
  if (!entry || Date.now() - entry.at > MAX_AGE_MS) return null;
  return entry.alts;
}

export function storeSwaps(key: string, alts: StoredAlternative[]): void {
  if (alts.length === 0) return;
  memory.delete(key);
  memory.set(key, { alts, at: Date.now() });
  while (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value as string);
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...memory])).catch(() => undefined);
  }, WRITE_DELAY_MS);
}
