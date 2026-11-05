/**
 * Pure-logic checks for picking the best Open Food Facts record: English text
 * first, sharp English photo first, best record among duplicates.
 * Fixtures are trimmed copies of real Open Food Facts records.
 * Run: npx tsx test-off-record-quality.ts
 */
import { languageOf } from "@/lib/english-text";
import { pickNameSearchHit } from "@/lib/recall-photo-match";
import { isFdaAnnouncementPhoto, recallPhotoCredit, recallPhotoKind, recallPhotoShortNote } from "@/lib/recall-photo-credit";
import { pickBestFrontImage, pickOffImageUrl } from "@/lib/off-image-utils";
import { extractOffIngredientsWithLanguage } from "@/lib/off-ingredients";
import {
  chooseBestImage,
  chooseIngredients,
  pickBestHit,
  pickEnglishName,
  pickPrimaryIndex,
  productTextLanguage,
  scoreOffRecord,
  type SourcedProduct,
} from "@/lib/off-record-quality";

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail !== undefined ? `  → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}

const IMG = "https://images.openfoodfacts.org/images/products";
const display = (code: string, langs: Record<string, number>) => ({
  front: { display: Object.fromEntries(Object.entries(langs).map(([l, rev]) => [l, `${IMG}/${code}/front_${l}.${rev}.400.jpg`])) },
});
const sizes = (w: number, h: number) => ({ sizes: { full: { w, h } } });

// ── Real records ────────────────────────────────────────────────────────

// Harry's sandwich bread: French name, English photo AND French photo, English ingredients exist.
const harrys: Record<string, unknown> = {
  code: "3228857000852", lang: "fr", brands: "Harrys",
  product_name: "Pain de mie 100% mie nature", product_name_en: "Harys",
  ingredients_text: "Farine de BLÉ 63%, eau, sucre, huile de colza, levure, sel, conservateur: propionate de calcium",
  ingredients_text_en: "wheat flour 63%, water, sugar, rapeseed oil, yeast, salt, preservative: calcium propionate",
  selected_images: display("322/885/700/0852", { en: 160, fr: 249 }),
  images: { front_en: sizes(416, 1200), front_fr: sizes(512, 1472) },
};

// Nutella Biscuits: French list, and the "_en" field actually holds Italian.
const nutellaBready: Record<string, unknown> = {
  code: "8000500310427", lang: "fr", brands: "Nutella",
  product_name: "Biscuits NUTELLA B-ready", product_name_en: "Nutella B-ready",
  ingredients_text: "Pâte à tartiner aux NOISETTES et au cacao, farine de blé, sucre, huile de palme, lait écrémé en poudre",
  ingredients_text_en: "Crema alle nocciole e al cacao, farina di frumento, zucchero, olio di palma, latte scremato in polvere",
};

// Cookies: French list is LONGER than the (machine-translated) English one.
const cookies: Record<string, unknown> = {
  code: "3560070048786", lang: "fr", brands: "Carrefour",
  product_name: "Cookies Tout Chocolat",
  ingredients_text:
    "Farine de blé 36,8%, pépites de chocolat noir 22% (pâte de cacao, sucre, beurre de cacao, émulsifiant: lécithine de soja), sucre, huile de palme, beurre concentré, œufs, sel, poudre à lever: carbonates de sodium",
  ingredients_text_en: "wheat flour 36,8%, chocolate chips, sugar, palm oil, eggs, salt",
  selected_images: display("356/007/004/8786", { es: 100, fr: 162 }),
  images: { front_es: sizes(595, 1410), front_fr: sizes(1758, 3264) },
};

// Oreo (US): everything English.
const oreo: Record<string, unknown> = {
  code: "0044000032029", lang: "en", brands: "Oreo",
  product_name: "oreo cookies shelf", product_name_en: "oreo cookies shelf",
  ingredients_text: "unbleached enriched flour (wheat flour, niacin, reduced iron, thiamin mononitrate, riboflavin, folic acid), sugar, palm and/or canola oil, cocoa",
  ingredients_text_en: "unbleached enriched flour (wheat flour, niacin, reduced iron, thiamin mononitrate, riboflavin, folic acid), sugar, palm and/or canola oil, cocoa",
  selected_images: display("004/400/003/2029", { en: 7 }),
  images: { front_en: sizes(1000, 1300) },
  completeness: 0.79, countries_tags: ["en:united-states"],
};

// Record with only the flat URLs (a search hit): 200px, 400px and a heuristic URL.
const flatOnly: Record<string, unknown> = {
  image_front_small_url: `${IMG}/001/111/222/3334/front_en.4.200.jpg`,
  image_front_url: `${IMG}/001/111/222/3334/front_en.4.400.jpg`,
};

// ── Language ────────────────────────────────────────────────────────────

check("language: English ingredient list", languageOf(oreo.ingredients_text as string) === "en");
check("language: French list", languageOf(harrys.ingredients_text as string) === "other");
check("language: Italian filed under _en is NOT English", languageOf(nutellaBready.ingredients_text_en as string) === "other");
check("language: brand-only name is unknown, not foreign", languageOf("Nutella") === "unknown");

// ── Names ───────────────────────────────────────────────────────────────

check("name: English record uses its English name", pickEnglishName(oreo).name === "oreo cookies shelf");
const hn = pickEnglishName(harrys);
check("name: a misspelt brand isn't taken as the product name", hn.name === "Pain de mie 100% mie nature", hn);
check("name: Nutella B-ready keeps its useful English-ish name", pickEnglishName(nutellaBready).name === "Nutella B-ready");

// ── Ingredients ─────────────────────────────────────────────────────────

const hi = extractOffIngredientsWithLanguage(harrys);
check("ingredients: English list chosen over French", hi?.language === "en" && hi.text.startsWith("wheat flour"), hi);
const ci = extractOffIngredientsWithLanguage(cookies);
check("ingredients: English list wins even when the French one is longer", ci?.language === "en" && ci.text.startsWith("wheat flour"), ci);
const ni = extractOffIngredientsWithLanguage(nutellaBready);
check("ingredients: nothing English exists → not labelled English", ni?.language === "other", ni);

// ── Photos ──────────────────────────────────────────────────────────────

const hp = pickBestFrontImage(harrys);
check("photo: English photo chosen when sharp enough (416×1200)", hp?.lang === "en" && hp.url.includes("front_en.160.400"), hp);
const cp = pickBestFrontImage(cookies);
check("photo: no English photo → the biggest original", cp?.lang === "fr" && cp.width === 1758, cp);
check("photo: always the 400px version", pickOffImageUrl(oreo)?.endsWith(".400.jpg") === true);
check("photo: flat records use 400px, not the 200px", pickOffImageUrl(flatOnly)?.endsWith("front_en.4.400.jpg") === true, pickOffImageUrl(flatOnly));
check("photo: 200px-only 'heuristic' URL is never used", pickOffImageUrl({ image_front_small_url: `${IMG}/1/2/3/4/front_en.200.jpg` }) === undefined);

const twix = {
  lang: "fr",
  selected_images: display("x", { da: 1, de: 2, fr: 3 }),
  images: { front_da: sizes(3000, 1851), front_de: sizes(2872, 1754), front_fr: sizes(956, 708) },
};
check("photo: no English one → the product's own-language photo, not just the biggest", pickBestFrontImage(twix)?.lang === "fr");

const softEnglish = {
  selected_images: display("x", { en: 1, fr: 2 }),
  images: { front_en: sizes(300, 900), front_fr: sizes(2000, 2000) },
};
check("photo: a soft English photo loses to a much bigger foreign one", pickBestFrontImage(softEnglish)?.lang === "fr");
const sharpEnglish = {
  selected_images: display("x", { en: 1, fr: 2 }),
  images: { front_en: sizes(450, 1200), front_fr: sizes(3000, 3000) },
};
check("photo: a sharp English photo wins even against a huge foreign one", pickBestFrontImage(sharpEnglish)?.lang === "en");

// ── Photo credit ────────────────────────────────────────────────────────

check("credit: an FDA announcement photo is credited to the company, via FDA",
  recallPhotoCredit("https://www.fda.gov/files/styles/recall_image_small/public/image_1_246.png?itok=x") === "Photo: company recall announcement, via FDA");
check("credit: other sources get no FDA credit",
  recallPhotoCredit("https://images.openfoodfacts.org/images/products/1/front_en.3.400.jpg") === null && recallPhotoCredit(null) === null);
check("credit: a lookalike host isn't mistaken for the FDA", !isFdaAnnouncementPhoto("https://www.fda.gov.evil.example/files/x.png"));

const fdaUrl = "https://www.fda.gov/files/styles/recall_image_small/public/a.png";
check("kind: FDA photo", recallPhotoKind(fdaUrl, true) === "fda" && recallPhotoShortNote("fda") === null);
check("kind: other photo needs no note", recallPhotoKind("https://images.openfoodfacts.org/x.jpg", false) === "photo" && recallPhotoShortNote("photo") === null);
check("kind: logo needs no note", recallPhotoKind(undefined, true) === "logo" && recallPhotoShortNote("logo") === null);
check("kind: generic photo is flagged", recallPhotoKind(null, false) === "representative" && recallPhotoShortNote("representative") === "Generic photo");

// ── Matching a recall to a search hit ───────────────────────────────────

const gatoradeRecall = "28 oz. Gatorade Lemon Lime, Gatorade Lemon Lime Zero, Gatorade Orange, and Gatorade Orange Zero.";
const gatoradeHits = [
  { product_name: "Lemon-Lime Gatorade Zero Powder", brands: ["Gatorade"], image_front_url: "powder.400.jpg" },
  { product_name: "bubble up", brands: ["lemon lime"], image_front_url: "bubble.400.jpg" },
  { product_name: "Zero lemon lime Gatorade", brands: ["Gatorade"], image_front_url: "bottle.400.jpg", image_front_small_url: "bottle.200.jpg" },
  { product_name: "Gatorade orange", brands: ["Gatorade"], image_front_url: "orange.400.jpg" },
];
check("match: the matching Gatorade bottle, not the powder or another brand's lemon-lime",
  pickNameSearchHit("Gatorade", gatoradeRecall, gatoradeHits) === "bottle.400.jpg", pickNameSearchHit("Gatorade", gatoradeRecall, gatoradeHits));
check("match: uses the 400px photo, never the 200px", pickNameSearchHit("Gatorade", gatoradeRecall, gatoradeHits) !== "bottle.200.jpg");
check("match: the hit sharing the most flavour words wins over an earlier weaker one",
  pickNameSearchHit("Gatorade", gatoradeRecall, [
    { product_name: "Gatorade Orange", brands: ["Gatorade"], image_front_url: "weak.jpg" },
    { product_name: "Gatorade Lemon Lime Zero", brands: ["Gatorade"], image_front_url: "strong.jpg" },
  ]) === "strong.jpg");

const cheeseRecall = "SIERRA NEVADA CHEESE GRAZIERS RAW MILK SHARP CHEDDAR NET WT. 40 LBS Item 6516";
check("match: Sierra Nevada beer never stands in for Sierra Nevada cheese",
  pickNameSearchHit("Sierra Nevada Cheese", cheeseRecall, [
    { product_name: "Hazy Little Thing IPA", brands: ["Sierra Nevada"], image_front_url: "beer.jpg" },
    { product_name: "Pale Ale cheddar sharp raw", brands: ["Sierra Nevada"], image_front_url: "beer2.jpg" },
  ]) === null);
check("match: one shared word is not enough", pickNameSearchHit("Gatorade", gatoradeRecall, [{ product_name: "Gatorade Fruit Punch", brands: ["Gatorade"], image_front_url: "x.jpg" }]) === null);
check("match: a brand word in another brand's product name doesn't count",
  pickNameSearchHit("Gatorade", gatoradeRecall, [{ product_name: "Gatorade lemon lime", brands: ["Saxo"], image_front_url: "saxo.jpg" }]) === null);
check("match: a record with no brand listed may carry it in its name",
  pickNameSearchHit("Gatorade", gatoradeRecall, [{ product_name: "Gatorade lemon lime zero", brands: [], image_front_url: "ok.jpg" }]) === "ok.jpg");
check("match: too-vague recalls match nothing", pickNameSearchHit("Acme", "Acme snacks", [{ product_name: "Acme snacks", brands: ["Acme"], image_front_url: "a.jpg" }]) === null);

// ── Choosing among records of one product ───────────────────────────────

const noPhotoEnglish = { ...oreo, selected_images: undefined, images: undefined, image_front_url: undefined, completeness: 0.5 };
const bigPhotoFrench = { ...harrys, selected_images: display("x", { fr: 1 }), images: { front_fr: sexpand(3000, 3000) } };
function sexpand(w: number, h: number) { return sizes(w, h); }
const goodEnglish = { ...oreo, images: { front_en: sizes(800, 800) } };

const qNoPhoto = scoreOffRecord(noPhotoEnglish);
const qFrench = scoreOffRecord(bigPhotoFrench);
const qGood = scoreOffRecord(goodEnglish);
check("record: a sharp English photo beats having no photo", qGood > qNoPhoto, { qGood, qNoPhoto });
check("record: an English record without a photo still beats a foreign record with a photo", qNoPhoto > qFrench, { qNoPhoto, qFrench });

const hits = [
  { id: "no-photo", name: 1, raw: noPhotoEnglish },
  { id: "french", name: 1, raw: bigPhotoFrench },
  { id: "good", name: 1, raw: goodEnglish },
  { id: "other-product", name: 0.4, raw: goodEnglish },
];
const picked = pickBestHit(hits, (h) => h.name, (h) => scoreOffRecord(h.raw));
check("hits: best record of the same product is chosen", picked?.id === "good", picked?.id);
const onlyDifferent = pickBestHit(
  [{ id: "A", name: 0.9, q: 10 }, { id: "B", name: 0.5, q: 99 }],
  (h) => h.name,
  (h) => h.q,
);
check("hits: a better-looking record of a different product never wins", onlyDifferent?.id === "A");

// ── Merging databases ───────────────────────────────────────────────────

const off = (over: Partial<SourcedProduct>): SourcedProduct => ({ name: "x", source: "openfoodfacts", ...over });
const usda = (over: Partial<SourcedProduct>): SourcedProduct => ({ name: "x", source: "usda", ...over });

check("merge: foreign OFF record is passed over for an English USDA one",
  pickPrimaryIndex([off({ name: "Pain de mie 100% mie nature", ingredients: "Farine de blé, eau, sucre" }), usda({ name: "SANDWICH BREAD", ingredients: "WHEAT FLOUR, WATER, SUGAR" })]) === 1);
check("merge: Open Food Facts stays first when it's readable",
  pickPrimaryIndex([off({ name: "Classic Potato Chips" }), usda({ name: "LAY'S CLASSIC POTATO CHIPS" })]) === 0);
check("merge: nothing English anywhere → still use the first", pickPrimaryIndex([off({ name: "Twix glacé" })]) === 0);
check("merge: record language reflects a foreign name", productTextLanguage({ name: "Twix glacé" }) === "other");

const mergeFn = (a?: string, b?: string) => `${a}+${b}`;
check("ingredients: English + French lists are NOT mixed", chooseIngredients("Farine de blé, eau, sucre", "wheat flour, water, sugar", mergeFn) === "wheat flour, water, sugar");
check("ingredients: two English lists still merge", chooseIngredients("wheat flour, water", "sugar, salt", mergeFn) === "wheat flour, water+sugar, salt");

check("image: sharp OFF photo beats a retailer photo",
  chooseBestImage([off({ imageUrl: "https://off/a.jpg", imageMinSide: 800 }), { name: "x", source: "upcitemdb", imageUrl: "https://shop/b.jpg" }])?.url === "https://off/a.jpg");
check("image: a soft OFF photo yields to a retailer photo",
  chooseBestImage([off({ imageUrl: "https://off/a.jpg", imageMinSide: 250 }), { name: "x", source: "upcitemdb", imageUrl: "https://shop/b.jpg" }])?.url === "https://shop/b.jpg");
check("image: with no OFF photo the other database's is used",
  chooseBestImage([off({}), usda({}), { name: "x", source: "upcitemdb", imageUrl: "https://shop/b.jpg" }])?.url === "https://shop/b.jpg");
check("image: an English OFF photo beats an equally sharp foreign one",
  chooseBestImage([off({ imageUrl: "https://off/fr.jpg", imageMinSide: 900, imageLang: "fr" }), off({ imageUrl: "https://off/en.jpg", imageMinSide: 900, imageLang: "en" })])?.url === "https://off/en.jpg");
check("image: nobody has one → undefined", chooseBestImage([off({}), usda({})]) === undefined);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
