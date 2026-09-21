import AsyncStorage from "@react-native-async-storage/async-storage";

const PENDING_SCAN_KEY = "gutsy:pending_scan_deeplink";

export interface PendingScanDeeplink {
  barcode?: string;
  hookIngredient?: string;
}

/**
 * Marketing/ad deep links that should land the user on a scan for a specific
 * product, e.g. `gutsy://onboarding/scan?barcode=028400090000&hookIngredient=Red%2040`.
 * We support both `gutsy://onboarding/scan` and the shorthand `gutsy://scan`.
 */
export function parseScanDeeplink(url: string | null | undefined): PendingScanDeeplink | null {
  if (!url) return null;
  let pathAndQuery = url;

  // Strip the scheme (gutsy://) or https://host so we can match the path.
  const schemeMatch = url.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/(.*)$/);
  if (schemeMatch) {
    pathAndQuery = schemeMatch[1];
  }

  const [rawPath, rawQuery = ""] = pathAndQuery.split("?");
  const normalizedPath = rawPath.replace(/^\/+/, "").replace(/\/+$/, "").toLowerCase();

  const isScanPath =
    normalizedPath === "scan" ||
    normalizedPath === "onboarding/scan" ||
    normalizedPath.endsWith("/scan");
  if (!isScanPath) return null;

  const params = new Map<string, string>();
  for (const pair of rawQuery.split("&")) {
    if (!pair) continue;
    const [key, value = ""] = pair.split("=");
    if (!key) continue;
    try {
      params.set(decodeURIComponent(key), decodeURIComponent(value.replace(/\+/g, " ")));
    } catch {
      params.set(key, value);
    }
  }

  const barcode = params.get("barcode")?.trim();
  const hookIngredient = params.get("hookIngredient")?.trim() || params.get("hook")?.trim();

  if (!barcode && !hookIngredient) return null;
  return {
    barcode: barcode || undefined,
    hookIngredient: hookIngredient || undefined,
  };
}

export async function savePendingScanDeeplink(data: PendingScanDeeplink): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_SCAN_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn("Failed to save pending scan deeplink:", err);
  }
}

export async function getPendingScanDeeplink(): Promise<PendingScanDeeplink | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_SCAN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingScanDeeplink;
    if (!parsed || (!parsed.barcode && !parsed.hookIngredient)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Read and clear in one step so the deep link is only consumed once. */
export async function consumePendingScanDeeplink(): Promise<PendingScanDeeplink | null> {
  const pending = await getPendingScanDeeplink();
  if (pending) {
    await clearPendingScanDeeplink();
  }
  return pending;
}

export async function clearPendingScanDeeplink(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_SCAN_KEY);
  } catch {
    // Best-effort clear.
  }
}
