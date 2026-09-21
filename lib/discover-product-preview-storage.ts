import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "discover_product_previews_v1";
const MAX_ENTRIES = 400;

export type PersistedDiscoverPreview = {
  name: string;
  brand?: string;
  imageUrl?: string;
  updatedAt: number;
};

const memory = new Map<string, PersistedDiscoverPreview>();
let hydrated = false;
let hydratePromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function previewKey(barcode: string): string {
  return canonicalBarcodeKey(barcode);
}

function isPlaceholderName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (
    normalized === "store brand product" ||
    normalized === "store brand item" ||
    normalized === "store product" ||
    normalized === "tap to scan"
  );
}

function isBrandOnlyName(name: string, brand?: string): boolean {
  if (!brand?.trim()) return false;
  return name.trim().toLowerCase() === brand.trim().toLowerCase();
}

function hasUsableImage(imageUrl?: string): boolean {
  return Boolean(imageUrl?.trim());
}

function isRicherPreview(
  candidate: PersistedDiscoverPreview,
  current?: PersistedDiscoverPreview,
): boolean {
  if (!current) return true;

  const candidateHasImage = hasUsableImage(candidate.imageUrl);
  const currentHasImage = hasUsableImage(current.imageUrl);
  if (candidateHasImage && !currentHasImage) return true;
  if (!candidateHasImage && currentHasImage) return false;

  const candidatePlaceholder = isPlaceholderName(candidate.name);
  const currentPlaceholder = isPlaceholderName(current.name);
  if (!candidatePlaceholder && currentPlaceholder) return true;
  if (candidatePlaceholder && !currentPlaceholder) return false;

  return candidate.updatedAt > current.updatedAt;
}

async function loadFromStorage(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      hydrated = true;
      return;
    }

    const parsed = JSON.parse(raw) as Record<string, PersistedDiscoverPreview>;
    for (const [key, entry] of Object.entries(parsed)) {
      if (!entry?.name?.trim()) continue;
      memory.set(key, entry);
    }
  } catch (error) {
    console.warn("[discover-preview-storage] Failed to hydrate cache", error);
  } finally {
    hydrated = true;
  }
}

function schedulePersist(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushToStorage();
  }, 400);
}

async function flushToStorage(): Promise<void> {
  try {
    const entries = [...memory.entries()]
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, MAX_ENTRIES);
    const payload = Object.fromEntries(entries);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn("[discover-preview-storage] Failed to persist cache", error);
  }
}

export async function ensureDiscoverPreviewStorageHydrated(): Promise<void> {
  if (hydrated) return;
  if (!hydratePromise) hydratePromise = loadFromStorage();
  await hydratePromise;
}

export function isDiscoverPreviewStorageHydrated(): boolean {
  return hydrated;
}

export function getPersistedDiscoverPreview(
  barcode: string,
): PersistedDiscoverPreview | undefined {
  const key = previewKey(barcode);
  if (!key) return undefined;
  return memory.get(key);
}

export function applyPersistedDiscoverPreview(
  preview: DiscoverProductPreview,
): DiscoverProductPreview {
  const persisted = getPersistedDiscoverPreview(preview.barcode);
  if (!persisted) return preview;

  const previewPlaceholder =
    isPlaceholderName(preview.name) || isBrandOnlyName(preview.name, preview.brand);
  const persistedPlaceholder =
    isPlaceholderName(persisted.name) ||
    isBrandOnlyName(persisted.name, persisted.brand);

  return {
    ...preview,
    name:
      !persistedPlaceholder && (previewPlaceholder || !preview.name.trim())
        ? persisted.name
        : preview.name,
    brand: preview.brand ?? persisted.brand,
    imageUrl: preview.imageUrl ?? persisted.imageUrl,
    lookupFailed: false,
  };
}

export async function persistDiscoverPreview(
  preview: Pick<DiscoverProductPreview, "barcode" | "name" | "brand" | "imageUrl">,
): Promise<void> {
  const key = previewKey(preview.barcode);
  if (!key) return;

  const hasRealName =
    Boolean(preview.name?.trim()) &&
    !isPlaceholderName(preview.name) &&
    !isBrandOnlyName(preview.name, preview.brand);
  const hasImage = hasUsableImage(preview.imageUrl);
  if (!hasRealName && !hasImage) return;

  await ensureDiscoverPreviewStorageHydrated();

  const next: PersistedDiscoverPreview = {
    name: hasRealName
      ? preview.name.trim()
      : preview.brand?.trim() || preview.name.trim(),
    brand: preview.brand?.trim() || undefined,
    imageUrl: preview.imageUrl?.trim() || undefined,
    updatedAt: Date.now(),
  };

  const current = memory.get(key);
  if (!isRicherPreview(next, current)) return;

  memory.set(key, next);
  schedulePersist();
}

export async function persistDiscoverPreviews(
  previews: Array<
    Pick<DiscoverProductPreview, "barcode" | "name" | "brand" | "imageUrl">
  >,
): Promise<void> {
  await ensureDiscoverPreviewStorageHydrated();

  let changed = false;
  for (const preview of previews) {
    const key = previewKey(preview.barcode);
    if (!key) continue;

    const hasRealName =
      Boolean(preview.name?.trim()) &&
      !isPlaceholderName(preview.name) &&
      !isBrandOnlyName(preview.name, preview.brand);
    const hasImage = hasUsableImage(preview.imageUrl);
    if (!hasRealName && !hasImage) continue;

    const next: PersistedDiscoverPreview = {
      name: hasRealName
        ? preview.name.trim()
        : preview.brand?.trim() || preview.name.trim(),
      brand: preview.brand?.trim() || undefined,
      imageUrl: preview.imageUrl?.trim() || undefined,
      updatedAt: Date.now(),
    };

    const current = memory.get(key);
    if (!isRicherPreview(next, current)) continue;

    memory.set(key, next);
    changed = true;
  }

  if (changed) schedulePersist();
}
