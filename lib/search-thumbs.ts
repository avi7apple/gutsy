/**
 * Product photos for search rows, served from our own storage (Supabase CDN).
 *
 * Open Food Facts' photo server takes ~1.5 s before each photo starts arriving. The
 * product-thumbs Edge Function copies a product's front photo into the public
 * "product-thumbs" bucket the first time anyone sees it; after that every phone gets
 * it from the CDN. Until a copy exists, rows show the OFF photo.
 *
 * Speed: the phone remembers which products have a copy (so repeat searches don't
 * wait on the lookup), and the OFF photos start downloading while the lookup runs
 * instead of after it.
 */
import { supabase } from "@/lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";

const BUCKET = "product-thumbs";
const CODE_RE = /^\d{8,14}$/;
const READ_TIMEOUT_MS = 1_200;
const COPY_CHUNK = 20;
// When the table or function isn't reachable (not deployed, offline), stop asking for a while.
const OFF_DURATION_MS = 10 * 60_000;
/** Products with a copy, remembered between launches: code → storage path. */
const STORE_KEY = "gutsy:search-thumbs:v1";
const STORE_MAX = 3_000;
/** OFF photos started early while the lookup runs (the first screenful or so). */
const EARLY_DOWNLOADS = 12;

/** code → CDN url, or null when we looked and there's no copy yet. */
const known = new Map<string, string | null>();
const copyRequested = new Set<string>();
const listeners = new Set<() => void>();
let readsOffUntil = 0;
let copiesOffUntil = 0;

function notify(): void {
  for (const l of listeners) l();
}

/** Products whose OFF photo arrived before the lookup answered: they keep showing it
 * this session (swapping to the copy would load the photo a second time). */
const offArrived = new Set<string>();

/** code → path for every copy we've seen, in the order found (oldest first). */
const savedPaths = new Map<string, string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const stored: Promise<void> = AsyncStorage.getItem(STORE_KEY)
  .then((raw) => {
    const entries = raw ? (JSON.parse(raw) as [string, string][]) : [];
    if (!Array.isArray(entries)) return;
    for (const [code, path] of entries) {
      if (typeof code !== "string" || typeof path !== "string" || !CODE_RE.test(code)) continue;
      savedPaths.set(code, path);
      if (!known.get(code)) known.set(code, publicUrl(path));
    }
    if (entries.length > 0) notify();
  })
  .catch(() => undefined);

function remember(code: string, path: string): void {
  if (savedPaths.get(code) === path) return;
  savedPaths.delete(code);
  savedPaths.set(code, path);
  while (savedPaths.size > STORE_MAX) savedPaths.delete(savedPaths.keys().next().value as string);
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void AsyncStorage.setItem(STORE_KEY, JSON.stringify([...savedPaths])).catch(() => undefined);
  }, 1_000);
}

function publicUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

async function lookUp(codes: string[]): Promise<void> {
  const todo = codes.filter((c) => !known.has(c));
  if (todo.length === 0) return;
  if (Date.now() < readsOffUntil) {
    for (const c of todo) known.set(c, null);
    notify();
    return;
  }
  try {
    const query = supabase.from("product_thumbs").select("code, path").in("code", todo);
    const res = await Promise.race([
      query,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
    ]);
    if (res && res.error) readsOffUntil = Date.now() + OFF_DURATION_MS;
    const rows = (res && !res.error ? res.data : []) as { code: string; path: string }[];
    for (const row of rows) {
      known.set(row.code, publicUrl(row.path));
      remember(row.code, row.path);
    }
  } catch {
    readsOffUntil = Date.now() + OFF_DURATION_MS;
  }
  for (const c of todo) if (!known.has(c)) known.set(c, null);
  notify();
}

/** Ask the server to copy these photos for everyone. Fire-and-forget; each product once per session. */
function requestCopies(items: { code: string; url: string }[]): void {
  if (Date.now() < copiesOffUntil) return;
  const todo = items.filter((i) => !copyRequested.has(i.code));
  if (todo.length === 0) return;
  for (const i of todo) copyRequested.add(i.code);
  for (let n = 0; n < todo.length; n += COPY_CHUNK) {
    void supabase.functions
      .invoke("product-thumbs", { body: { items: todo.slice(n, n + COPY_CHUNK) }, method: "POST" })
      .then(({ error }) => {
        if (error) copiesOffUntil = Date.now() + OFF_DURATION_MS;
      })
      .catch(() => {
        copiesOffUntil = Date.now() + OFF_DURATION_MS;
      });
  }
}

export type SearchPhoto = { url: string | undefined; ready: boolean };

/**
 * The photo to show for each product: our CDN copy when there is one, else the OFF
 * photo. `ready` is false for the brief moment we're still checking for a copy, so a
 * row doesn't start downloading the slow OFF photo only to swap it a moment later.
 */
export function useSearchPhotos(items: { barcode: string; imageUrl?: string }[]): (barcode: string) => SearchPhoto {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const key = items.map((i) => i.barcode).join(",");
  const byCode = useMemo(() => new Map(items.map((i) => [i.barcode, i.imageUrl])), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const codes = [...byCode.keys()].filter((c) => CODE_RE.test(c));
    if (codes.length === 0) return;
    void stored
      .then(() => {
        // Start the OFF photos now; if a copy turns up they cost a little data, if not
        // they are already on the way when the row is told to show them.
        for (const code of codes.filter((c) => !known.has(c)).slice(0, EARLY_DOWNLOADS)) {
          const url = byCode.get(code);
          if (!url) continue;
          void Image.prefetch(url, "memory-disk")
            .then((ok) => {
              if (!ok || known.has(code)) return;
              offArrived.add(code);
              notify();
            })
            .catch(() => undefined);
        }
        return lookUp(codes);
      })
      .then(() => {
        const missing = codes
          .filter((c) => known.get(c) === null)
          .map((c) => ({ code: c, url: byCode.get(c) ?? "" }))
          .filter((i) => i.url);
        requestCopies(missing);
      });
  }, [byCode]);

  return (barcode: string) => {
    const offUrl = byCode.get(barcode);
    if (!CODE_RE.test(barcode)) return { url: offUrl, ready: true };
    if (offArrived.has(barcode) && offUrl) return { url: offUrl, ready: true };
    const copy = known.get(barcode);
    if (copy) return { url: copy, ready: true };
    return { url: offUrl, ready: copy === null };
  };
}

/** Our CDN copy of a product's photo, if one is already known on this phone. */
export function knownSearchPhoto(barcode: string): string | undefined {
  return known.get(barcode) ?? undefined;
}

/** True when this is our CDN copy of this very product's photo (safe to show on its page). */
export function isOwnThumbFor(url: string | undefined, barcode: string | null | undefined): boolean {
  if (!url || !barcode || !CODE_RE.test(barcode)) return false;
  return url.includes(`/storage/v1/object/public/${BUCKET}/${barcode}/`);
}
