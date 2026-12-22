/**
 * Product photos, loaded from our own storage (Supabase CDN) wherever they're shown.
 *
 * The product-thumbs Edge Function copies a product's front photo from Open Food Facts
 * the first time anyone sees it; after that every phone gets the copy. Until there is
 * one, the original shows. Photo components (CachedImage, ProductPhoto) do this
 * themselves, so callers just pass the product's photo URL.
 */
import { Image } from "expo-image";
import { getGtinLookupVariants } from "@/lib/barcode-normalize";
import { createPhotoCopies, parseOffPhoto, type OffPhoto, type PhotoCopy } from "@/lib/photo-copies";
import { supabase } from "@/lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useReducer } from "react";
import type { ImageSourcePropType } from "react-native";

const BUCKET = "product-thumbs";
const READ_TIMEOUT_MS = 2_500;
/** How long a photo waits to hear about a copy before the original starts loading too. */
const HEAD_START_MS = 350;
/** Copies this phone has seen, remembered between launches. */
const STORE_KEY = "gutsy:photo-copies:v1";
const OLD_STORE_KEY = "gutsy:search-thumbs:v1";
const STORE_MAX = 2_000;

const saved = new Map<string, { path: string; source: string }>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const publicUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

const copies = createPhotoCopies({
  async read(photos) {
    const byCode = new Map(photos.flatMap((p) => getGtinLookupVariants(p.code).map((code) => [code, p.key] as const)));
    const query = supabase.from("product_thumbs").select("code, path, source_url").in("code", [...byCode.keys()]);
    const res = await Promise.race([
      query,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
    ]);
    // Slow isn't broken: ask again for the next photos.
    if (!res) return [];
    if (res.error) return null;
    const rows = (res.data ?? []) as { code: string; path: string; source_url: string }[];
    return rows
      .filter((row) => row.code.replace(/^0+/, "") === byCode.get(row.code))
      .map((row) => ({ key: byCode.get(row.code)!, url: publicUrl(row.path), source: row.source_url }));
  },
  async make(photos) {
    const { error } = await supabase.functions.invoke("product-thumbs", {
      body: { items: photos.map((p) => ({ code: p.code, url: p.source })) },
      method: "POST",
    });
    return !error;
  },
  save(copy) {
    saved.delete(copy.key);
    saved.set(copy.key, { path: copy.url.split(`/${BUCKET}/`)[1] ?? "", source: copy.source });
    while (saved.size > STORE_MAX) saved.delete(saved.keys().next().value as string);
    saveTimer ??= setTimeout(() => {
      saveTimer = null;
      void AsyncStorage.setItem(STORE_KEY, JSON.stringify([...saved])).catch(() => undefined);
    }, 2_000);
  },
});

const restored: Promise<void> = AsyncStorage.getItem(STORE_KEY)
  .then((raw) => {
    const entries = raw ? (JSON.parse(raw) as [string, { path: string; source: string }][]) : [];
    const list: PhotoCopy[] = [];
    for (const [key, entry] of entries) {
      if (!entry?.path || !entry.source) continue;
      if (!saved.has(key)) saved.set(key, entry);
      list.push({ key, url: publicUrl(entry.path), source: entry.source });
    }
    copies.restore(list);
    void AsyncStorage.removeItem(OLD_STORE_KEY).catch(() => undefined);
  })
  .catch(() => undefined);

/** Originals already on this phone's screen: they stay, instead of loading the same photo twice. */
const originalsLoaded = new Set<string>();

type PhotoToShow = {
  /** Null while we're still finding out where to load it from. */
  source: ImageSourcePropType | null;
  onLoad: () => void;
  /** True when the failure was handled here (the original loads instead of our copy). */
  onError: () => boolean;
};

/** Where to load a photo from. Anything that isn't an Open Food Facts product photo passes through. */
export function useProductPhoto(source: ImageSourcePropType): PhotoToShow {
  const uri = source && typeof source === "object" && !Array.isArray(source) ? source.uri : undefined;
  const photo = parseOffPhoto(uri);
  const key = photo?.source;
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  // Which photo has waited long enough for news of a copy.
  const [waited, setWaited] = useReducer((_: string | undefined, next: string | undefined) => next, undefined);

  useEffect(() => {
    const wanted = parseOffPhoto(uri);
    if (!wanted || originalsLoaded.has(wanted.source)) return;
    const stop = copies.subscribe(wanted, refresh);
    void restored.then(() => copies.ensure(wanted));
    const timer = setTimeout(() => setWaited(wanted.source), HEAD_START_MS);
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [key, uri]);

  if (!photo) return { source, onLoad: () => undefined, onError: () => false };
  const copy = originalsLoaded.has(photo.source) ? null : copies.get(photo);
  const original = originalsLoaded.has(photo.source) || copies.isChecked(photo) || waited === photo.source;
  return {
    source: copy ? { uri: copy } : original ? source : null,
    onLoad: () => {
      if (!copy) originalsLoaded.add(photo.source);
    },
    onError: () => {
      if (!copy) return false;
      copies.markBroken(photo);
      return true;
    },
  };
}

const prefetched = new Set<string>();

function prefetchUrl(url: string): void {
  if (prefetched.has(url)) return;
  prefetched.add(url);
  void Image.prefetch(url, "memory-disk")
    .then((ok) => {
      if (!ok) prefetched.delete(url);
    })
    .catch(() => prefetched.delete(url));
}

/**
 * Load a photo before it's needed. Only ever our copy: the original's server is slow
 * and handles one phone's photos one after another, so loading ahead from it would
 * hold up the photos on screen.
 */
export function prefetchProductPhoto(url: string): void {
  const photo: OffPhoto | null = parseOffPhoto(url);
  if (!photo) {
    prefetchUrl(url);
    return;
  }
  if (originalsLoaded.has(photo.source)) return;
  void restored
    .then(() => copies.ensure(photo))
    .then((copy) => {
      if (copy) prefetchUrl(copy);
    });
}
