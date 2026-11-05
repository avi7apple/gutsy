import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveAuthenticatedUser } from "@/lib/auth-session";
import type { Haul } from "@/lib/haul/types";

const KEY_PREFIX = "gutsy:hauls:v1:";
const MAX_HAULS = 52;

// Hauls are stored on-device only for now. Syncing to the server comes with
// the shareable "copy this cart" link, which needs a public table.
async function storageKey(): Promise<string> {
  try {
    const { user } = await resolveAuthenticatedUser();
    return `${KEY_PREFIX}${user?.id ?? "anon"}`;
  } catch {
    return `${KEY_PREFIX}anon`;
  }
}

/** Newest first. */
export async function listHauls(): Promise<Haul[]> {
  try {
    const raw = await AsyncStorage.getItem(await storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Haul[]) : [];
  } catch {
    return [];
  }
}

export async function saveHaul(haul: Haul): Promise<void> {
  const existing = await listHauls();
  const next = [haul, ...existing.filter((h) => h.id !== haul.id)].slice(0, MAX_HAULS);
  await AsyncStorage.setItem(await storageKey(), JSON.stringify(next));
}

export async function deleteHaul(id: string): Promise<void> {
  const existing = await listHauls();
  await AsyncStorage.setItem(await storageKey(), JSON.stringify(existing.filter((h) => h.id !== id)));
}
