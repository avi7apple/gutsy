/**
 * Writes lib/photo-uploads.json: for the product photos the app ships with, the upload
 * each one is an uncropped copy of (see lib/photo-uploads.ts), so they load fast for
 * the first person to see them too. Run after changing Discover's or the swaps' products:
 *
 *   npx tsx scripts/bake-photo-uploads.ts
 *
 * Asks Open Food Facts' search engine for 40 products at a time.
 *
 * Some search records don't say which upload the photo is. photo-uploads-reviewed.json
 * holds the ones worked out from matching sizes and then looked at by eye: about 1 in 20
 * was a nutrition label instead, so never add one without looking at the picture.
 */
import fs from "node:fs";
import path from "node:path";
import reviewed from "./photo-uploads-reviewed.json";
import { uncroppedUpload } from "../lib/photo-uploads";

const LIB = path.join(__dirname, "..", "lib");
const URL_RE = /images\/products\/([0-9/]+)\/front_([a-z]{2,3})\.(\d+)\.(?:200|400)\.jpg/g;

function* sources(dir: string): Generator<string> {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) yield* sources(p);
    else if (/\.(ts|json)$/.test(f.name) && f.name !== "photo-uploads.json") yield p;
  }
}

async function main() {
  const wanted = new Map<string, { folder: string; lang: string; rev: string }>();
  for (const file of sources(LIB)) {
    for (const [, folder, lang, rev] of fs.readFileSync(file, "utf8").matchAll(URL_RE)) {
      wanted.set(`${folder}/${lang}.${rev}`, { folder, lang, rev });
    }
  }
  const codes = [...new Set([...wanted.values()].map((w) => w.folder.replace(/\//g, "")))];
  const images = new Map<string, unknown>();
  for (let i = 0; i < codes.length; i += 40) {
    const q = codes.slice(i, i + 40).map((c) => `code:"${c}"`).join(" OR ");
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=50&fields=code,images`,
      { headers: { "User-Agent": "Gutsy/1.0" } },
    );
    if (!res.ok) throw new Error(`Search answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const { hits } = (await res.json()) as { hits: { code: string; images: unknown }[] };
    for (const h of hits) images.set(h.code, h.images);
  }
  const out: Record<string, string> = {};
  for (const [key, w] of [...wanted].sort(([a], [b]) => a.localeCompare(b))) {
    const id = uncroppedUpload(images.get(w.folder.replace(/\//g, "")), w.lang, w.rev) ?? (reviewed as Record<string, string>)[key];
    if (id) out[key] = id;
  }
  fs.writeFileSync(path.join(LIB, "photo-uploads.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`${wanted.size} photos in the app, ${images.size} products found, ${Object.keys(out).length} with a fast address`);
}
void main();
