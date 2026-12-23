/** Where product photos load from (lib/photo-copies.ts), and that lists don't score a product twice. */
import { getAllAisleProducts } from "@/lib/discover-shelves";
import { getCachedCanonicalProduct, scoreCanonicalProduct } from "@/lib/canonical-product";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { fastPhotoUrl, noteUpload, onUploadNoted, uncroppedUpload } from "@/lib/photo-uploads";
import { createPhotoCopies, parseOffPhoto, shouldReplace, type OffPhoto, type PhotoCopy } from "@/lib/photo-copies";

let failed = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failed++;
}
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const url = (folder: string, name: string) => `https://images.openfoodfacts.org/images/products/${folder}/${name}.jpg`;
const photo = (n: number, name = "front_en.4.400") =>
  parseOffPhoto(url(`009/948/246/${String(1000 + n)}`, name)) as OffPhoto;
const copyOf = (p: OffPhoto): PhotoCopy => ({ key: p.key, url: `copy:${p.source}`, source: p.source });

function setup(options: { stored?: PhotoCopy[]; canMake?: boolean; readFails?: boolean } = {}) {
  const server = new Map((options.stored ?? []).map((c) => [c.key, c]));
  const log = { reads: [] as number[], made: [] as string[][], saved: 0 };
  let time = 0;
  const copies = createPhotoCopies({
    now: () => time,
    async read(photos) {
      log.reads.push(photos.length);
      if (options.readFails) return null;
      return photos.flatMap((p) => server.get(p.key) ?? []);
    },
    async make(photos) {
      log.made.push(photos.map((p) => p.code));
      if (options.canMake === false) return false;
      for (const p of photos) server.set(p.key, copyOf(p));
      return true;
    },
    save: () => void log.saved++,
  });
  return { copies, log, pass: (ms: number) => (time += ms) };
}

async function main() {
  // Which URLs count.
  const p = parseOffPhoto(url("009/948/246/5568", "front_fr.4.200"));
  check("a front photo is recognised, at 400px, with its barcode", p?.code === "0099482465568" && p.source.endsWith("front_fr.4.400.jpg"));
  check("a barcode with and without its zeros is one product", p?.key === "99482465568");
  check("other pictures are left alone", [
    "https://example.com/a.jpg",
    url("009/948/246/5568", "ingredients_en.4.400"),
    url("009/948/246/5568", "front_en.200"),
    url("12", "front_en.4.400"),
    "",
    undefined,
  ].every((u) => parseOffPhoto(u) === null));

  // Which photo a product's copy is made from.
  const has = (name: string) => copyOf(photo(1, name));
  check("the same photo isn't copied again", !shouldReplace(has("front_en.4.400"), photo(1, "front_en.4.200")));
  check("English replaces another language", shouldReplace(has("front_fr.9.400"), photo(1, "front_en.4.400")));
  check("another language never replaces English", !shouldReplace(has("front_en.4.400"), photo(1, "front_fr.9.400")));
  check("a newer version replaces an older one, not the other way", shouldReplace(has("front_en.4.400"), photo(1, "front_en.7.400")) && !shouldReplace(has("front_en.7.400"), photo(1)));

  // One question for a page of cards.
  {
    const cards = Array.from({ length: 12 }, (_, i) => photo(i));
    const { copies, log } = setup({ stored: cards.slice(0, 5).map(copyOf) });
    const got = await Promise.all(cards.map((c) => copies.ensure(c)));
    check("12 cards ask once (then once per group made)", log.reads[0] === 12 && log.reads.length === 5);
    check("only the 7 without a copy are made, in small groups", log.made.flat().length === 7 && log.made.every((g) => g.length <= 2));
    check("every card ends up with a copy", got.every(Boolean));
    await Promise.all(cards.map((c) => copies.ensure(c)));
    check("asking again costs nothing", log.reads.length === 5 && log.made.length === 4);
  }

  // The original shows as soon as we know there's no copy; the card hears when one is made.
  {
    const { copies } = setup();
    const c = photo(1);
    const seen: (string | null)[] = [];
    copies.subscribe(c, () => seen.push(copies.get(c)));
    check("nothing is known at first", !copies.isChecked(c) && copies.get(c) === null);
    await copies.ensure(c);
    check("told there's no copy, then told there is", seen[0] === null && seen.at(-1) === `copy:${c.source}` && copies.isChecked(c));
  }

  // Remembered copies need no question.
  {
    const { copies, log } = setup();
    copies.restore([copyOf(photo(1))]);
    check("a remembered copy shows at once", copies.get(photo(1)) !== null && copies.isChecked(photo(1)));
    await copies.ensure(photo(1));
    check("and isn't asked about", log.reads.length === 0 && log.saved === 0);
  }

  // Trouble.
  {
    const { copies, log } = setup({ stored: [copyOf(photo(1))] });
    await copies.ensure(photo(1));
    copies.markBroken(photo(1));
    check("a copy that won't load falls back to the original", copies.get(photo(1)) === null);
    check("and isn't made over and over", (await copies.ensure(photo(1))) === null && log.made.length === 0);
  }
  {
    const { copies, log, pass } = setup({ readFails: true, canMake: false });
    check("no server: the original is used", (await copies.ensure(photo(1))) === null && copies.isChecked(photo(1)));
    await copies.ensure(photo(2));
    check("a server that's down is left alone for a while", log.reads.length === 1 && log.made.length === 1);
    pass(11 * 60_000);
    await copies.ensure(photo(3));
    check("then tried again", log.reads.length === 2 && log.made.length === 2);
  }

  // The same photo, from the faster place.
  {
    const full = (w: number, h: number) => ({ sizes: { full: { w, h } } });
    const api = { front_en: { imgid: "4", rev: "8", ...full(900, 1200) }, "4": full(900, 1200), "5": full(900, 1200) };
    const search = { selected: { front: { en: { imgid: 4, rev: 8, ...full(900, 1200) } } }, uploaded: { "4": full(900, 1200) } };
    check("a whole upload is found, in both record shapes", uncroppedUpload(api, "en", "8") === "4" && uncroppedUpload(search, "en", "8") === "4");
    check("not for an older photo, another language or no record", [uncroppedUpload(api, "en", "7"), uncroppedUpload(api, "fr", "8"), uncroppedUpload(undefined, "en", "8")].every((v) => v === null));
    const differs = (front: object) => uncroppedUpload({ ...api, front_en: { ...api.front_en, ...front } }, "en", "8") === null;
    check("not when it was cropped or turned", differs(full(800, 1200)) && differs(full(1200, 900)) && differs({ angle: 180 }));
    check("not when the record doesn't say which upload", differs({ imgid: undefined }));
    const shown = url("009/948/246/7777", "front_en.8.400");
    check("no fast address until a record gives one", fastPhotoUrl(shown) === null);
    let told = 0;
    const stop = onUploadNoted(shown, () => told++);
    noteUpload(shown, api);
    noteUpload(shown, api);
    stop();
    check("a photo already on screen is told, once", told === 1);
    check("then the same product's upload, at 400px", fastPhotoUrl(shown)?.endsWith("/data/009/948/246/7777/4.400.jpg") === true);
    check("other pictures have none", fastPhotoUrl("https://example.com/a.jpg") === null && fastPhotoUrl(url("009/948/246/7777", "front_en.9.400")) === null);
  }

  // Scoring.
  const product = getCachedCanonicalProduct(getAllAisleProducts()[0].barcode)!;
  const a = { goal: "bloating", allergies: [] } as unknown as OnboardingProfile;
  const b = { goal: "energy", allergies: ["dairy"] } as unknown as OnboardingProfile;
  const first = scoreCanonicalProduct(product, a);
  check("the same product and answers aren't scored twice", scoreCanonicalProduct(product, { ...a }) === first);
  const other = scoreCanonicalProduct(product, b);
  check("changed answers are scored again", other !== first);
  check("a remembered score is the one a fresh record gets", JSON.stringify(other) === JSON.stringify(scoreCanonicalProduct({ ...product }, b)));

  await wait();
  console.log(failed ? `\n${failed} FAILED` : "\nAll photo checks passed.");
  process.exit(failed ? 1 : 0);
}
void main();
