/**
 * A faster place to load an Open Food Facts photo from.
 *
 * Their photo server takes 2–20 s for a photo it hasn't served lately. The pictures
 * people uploaded are also in Open Food Facts' public bucket on Amazon
 * (https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/aws-images-dataset/),
 * usually in under a second. The bucket holds uploads, not the front photo cut from
 * one, so it's used only when the front photo is the whole upload: same width and height.
 *
 * No app imports, so it can be tested in Node.
 */
import baked from "@/lib/photo-uploads.json";

const BUCKET = "https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/data";
const FRONT = /\/images\/products\/([0-9/]+)\/front_([a-z]{2,3})\.(\d+)\.(?:100|200|400|full)\.jpg$/i;
const REMEMBER_MAX = 3_000;

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});

/** Upload numbers by photo: "<folder>/<language>.<version>" → "12". */
const known = new Map<string, string>();
/** Photos the app ships with (Discover, swaps), from scripts/bake-photo-uploads.ts. */
const shipped = baked as Record<string, string>;

/** Photos on screen waiting to hear of a fast address. */
const listeners = new Map<string, Set<() => void>>();

/** Told when a record that arrives later says where this photo can be loaded faster. */
export function onUploadNoted(photoUrl: string, fn: () => void): () => void {
  const key = photoKey(photoUrl)?.key;
  if (!key) return () => undefined;
  const set = listeners.get(key) ?? new Set();
  set.add(fn);
  listeners.set(key, set);
  return () => {
    set.delete(fn);
    if (set.size === 0) listeners.delete(key);
  };
}

function photoKey(photoUrl: string): { key: string; folder: string } | null {
  const m = FRONT.exec(photoUrl);
  return m ? { key: `${m[1]}/${m[2].toLowerCase()}.${m[3]}`, folder: m[1] } : null;
}

const fullSize = (entry: unknown) => record(record(record(entry).sizes).full);

/**
 * The number of the upload a front photo is an uncropped copy of, or null.
 * `images` is the product's own, in either shape: the product API's
 * ({ front_en, "4" }) or the search engine's ({ selected: { front }, uploaded }).
 */
export function uncroppedUpload(images: unknown, lang: string, rev: string): string | null {
  const all = record(images);
  const front = record(all[`front_${lang}`] ?? record(record(all.selected).front)[lang]);
  const id = String(front.imgid ?? "");
  if (!/^\d+$/.test(id) || String(front.rev) !== rev) return null;
  // Turned or cut: the upload would look different.
  if (Number(front.angle ?? 0) !== 0) return null;
  const shown = fullSize(front);
  const upload = fullSize(all[id] ?? record(all.uploaded)[id]);
  return typeof shown.w === "number" && shown.w === upload.w && shown.h === upload.h ? id : null;
}

/** Note where a photo we just picked from a product's record can be loaded faster. */
export function noteUpload(photoUrl: string, images: unknown): void {
  const photo = photoKey(photoUrl);
  if (!photo || known.has(photo.key)) return;
  const [lang, rev] = photo.key.slice(photo.folder.length + 1).split(".");
  const id = uncroppedUpload(images, lang, rev);
  if (!id) return;
  if (known.size >= REMEMBER_MAX) known.delete(known.keys().next().value as string);
  known.set(photo.key, id);
  listeners.get(photo.key)?.forEach((fn) => fn());
}

/** The fast address for this photo, when there is one. */
export function fastPhotoUrl(photoUrl: string): string | null {
  const photo = photoKey(photoUrl);
  const id = photo && (known.get(photo.key) ?? shipped[photo.key]);
  return photo && id ? `${BUCKET}/${photo.folder}/${id}.400.jpg` : null;
}
