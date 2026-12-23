/**
 * Product photos, loaded from our own storage (Supabase CDN) wherever they're shown.
 *
 * The product-thumbs Edge Function copies a product's front photo from Open Food Facts
 * the first time anyone sees it; after that every phone gets the copy. Until there is
 * one, the same picture loads from Open Food Facts' bucket on Amazon when we know it's
 * there (lib/photo-uploads.ts), and otherwise from their slow photo server. Photo
 * components (CachedImage, ProductPhoto) do this themselves, so callers just pass the
 * product's photo URL.
 */
import { Image } from "expo-image";
import { getGtinLookupVariants } from "@/lib/barcode-normalize";
import { createPhotoCopies, parseOffPhoto, type OffPhoto, type PhotoCopy } from "@/lib/photo-copies";
import { fastPhotoUrl, onUploadNoted } from "@/lib/photo-uploads";
import { supabase } from "@/lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useReducer } from "react";
import type { ImageSourcePropType } from "react-native";

const BUCKET = "product-thumbs";
const READ_TIMEOUT_MS = 2_500;
/**
 * How long a photo waits before loading from Open Food Facts' slow server. The phone
 * downloads only a few photos at once, so starting these last lets the fast ones through,
 * and by then the product's record has often named a fast address for this one too.
 */
const HEAD_START_MS = 500;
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

/** What's already loaded for a photo we have no copy of yet: it stays, instead of loading the same photo twice. */
const loaded = new Map<string, string>();
/** Photos that didn't load from Amazon: use Open Food Facts' own server. */
const notOnAmazon = new Set<string>();
/** Photos on their way from Amazon: a copy that turns up meanwhile would only start the load again. */
const comingFromAmazon = new Set<string>();

/** Where to load a photo from while there's no copy of it. */
function originalUrl(photo: OffPhoto, given: string): string {
  return (notOnAmazon.has(photo.source) ? null : fastPhotoUrl(photo.source)) ?? given;
}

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
    if (!wanted || loaded.has(wanted.source)) return;
    const stop = copies.subscribe(wanted, refresh);
    // The card's full record often names the upload when its search result didn't.
    const stopNoted = onUploadNoted(wanted.source, refresh);
    void restored.then(() => copies.ensure(wanted));
    const timer = setTimeout(() => setWaited(wanted.source), HEAD_START_MS);
    return () => {
      stop();
      stopNoted();
      clearTimeout(timer);
    };
  }, [key, uri]);

  if (!photo || !uri) return { source, onLoad: () => undefined, onError: () => false };
  const kept = loaded.get(photo.source);
  const copy = kept || comingFromAmazon.has(photo.source) ? null : copies.get(photo);
  const original = originalUrl(photo, uri);
  const ready = waited === photo.source || (original !== uri && copies.isChecked(photo));
  const url = kept ?? copy ?? (ready ? original : null);
  if (url && !kept && !copy && url !== uri) comingFromAmazon.add(photo.source);
  return {
    // The caller's own object when it's the caller's address: a new one would reload it.
    source: url === uri ? source : url ? { uri: url } : null,
    onLoad: () => {
      if (url && !copy) loaded.set(photo.source, url);
    },
    onError: () => {
      if (copy) {
        copies.markBroken(photo);
        return true;
      }
      if (!url || url === uri) return false;
      loaded.delete(photo.source);
      comingFromAmazon.delete(photo.source);
      notOnAmazon.add(photo.source);
      refresh();
      return true;
    },
  };
}

const prefetched = new Set<string>();

function prefetchUrl(url: string, onLoaded?: () => void): void {
  if (prefetched.has(url)) return;
  prefetched.add(url);
  void Image.prefetch(url, "memory-disk")
    .then((ok) => {
      if (ok) onLoaded?.();
      else prefetched.delete(url);
    })
    .catch(() => prefetched.delete(url));
}

/**
 * Load a photo before it's needed: our copy, or the same picture on Amazon while one is
 * being made. Never from Open Food Facts' photo server: it's slow and handles one
 * phone's photos one after another, so loading ahead from it would hold up the photos
 * on screen.
 */
export function prefetchProductPhoto(url: string): void {
  const photo: OffPhoto | null = parseOffPhoto(url);
  if (!photo) {
    prefetchUrl(url);
    return;
  }
  if (loaded.has(photo.source)) return;
  void (async () => {
    await restored;
    await copies.check(photo);
    const fast = copies.get(photo) || notOnAmazon.has(photo.source) ? null : fastPhotoUrl(photo.source);
    if (fast) comingFromAmazon.add(photo.source);
    if (fast) prefetchUrl(fast, () => loaded.set(photo.source, fast));
    const copy = await copies.ensure(photo);
    if (copy && !fast) prefetchUrl(copy);
  })();
}
