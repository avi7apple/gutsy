/**
 * Every seed oil a label names, including the ones written as a blend
 * ("soybean and palm oil") or inside brackets ("vegetable oil (corn, canola)").
 *
 * For display only. The score uses detectSeedOil in health-signals.ts.
 */

const SEED_OILS: { name: string; word: string }[] = [
  { name: "Soybean oil", word: "soy(?:a)?\\s?beans?|soya" },
  { name: "Canola oil", word: "canola|rapeseed" },
  { name: "Corn oil", word: "corn|maize" },
  { name: "Sunflower oil", word: "sunflower(?:\\s?seed)?" },
  { name: "Safflower oil", word: "safflower" },
  { name: "Cottonseed oil", word: "cotton\\s?seed" },
  { name: "Grapeseed oil", word: "grape\\s?seed" },
];
const SEED_WORDS = SEED_OILS.map((o) => o.word).join("|");
const OTHER_WORDS = "palm(?:\\s+(?:kernel|fruit))?|coconut|olive|peanut|sesame|avocado|rice bran";
const ANY = `(?:${SEED_WORDS}|${OTHER_WORDS})`;
const JOIN = "\\s*(?:,\\s*(?:and\\s*\\/\\s*or|and|or)\\b|and\\s*\\/\\s*or\\b|\\band\\b|\\bor\\b|&|\\/)\\s*";

/** "soybean and palm oil", "canola and/or sunflower oil", "corn, canola, and sunflower oils". */
const BLEND_RE = new RegExp(`\\b${ANY}(?:\\s*,\\s*${ANY})*(?:${JOIN}${ANY})+\\s+oils?\\b`, "gi");
/** "vegetable oil (…)", "shortening [soybean, cottonseed]". */
const OIL_GROUP_RE = /\b(?:oils?|shortening|vegetable fats?|margarine)\b[^,;()[\]]*[([]([^()[\]]*(?:[([][^()[\]]*[)\]][^()[\]]*)*)[)\]]/gi;
const GENERIC_RE = /\bvegetable\s+(oils?|fats?|shortening)\b/i;

/** Names of the seed oils on a label, in a fixed order, each once. */
export function detectSeedOils(text: string | null | undefined): string[] {
  if (!text?.trim()) return [];
  const label = text.replace(/\s+/g, " ");
  const blends = (label.match(BLEND_RE) ?? []).map((blend) => {
    // A comma before the blend may belong to the label, not the blend: "Corn, Sunflower
    // and Canola Oil" starts with corn the grain. Corn counts only after the first comma.
    return /^\s*(?:corn|maize)\s*,/i.test(blend) ? blend.slice(blend.indexOf(",") + 1) : blend;
  });
  const groups = [...label.matchAll(OIL_GROUP_RE)].map((m) => m[1]);

  const found = SEED_OILS.filter(({ word }) => {
    if (new RegExp(`\\b(?:${word})\\s+oils?\\b`, "i").test(label)) return true;
    if (blends.some((b) => new RegExp(`\\b(?:${word})\\b`, "i").test(b))) return true;
    // Inside an oil's brackets a bare name is an oil: "(corn, canola)", but not "(corn starch)".
    const bare = new RegExp(`\\b(?:${word})\\b(?=\\s*(?:$|[,;/&([.]|and\\b|or\\b|oils?\\b))`, "i");
    return groups.some((g) => bare.test(g));
  }).map((o) => o.name);

  if (found.length > 0) return found;
  const generic = label.match(GENERIC_RE);
  if (!generic) return [];
  return [/^oil/i.test(generic[1]) ? "Vegetable oil" : "Vegetable fat"];
}

/**
 * "soybean and palm oil (with TBHQ)" is two ingredients on one line; anything else
 * comes back unchanged. "Canola or sunflower oil" is one ingredient, so it stays whole.
 */
export function splitOilBlend(line: string): string[] {
  const m = line.match(new RegExp(`^(.*?)\\b(${ANY})\\s*(?:\\band\\b(?!\\s*\\/)|&)\\s*(${ANY})\\s+oils?\\b(.*)$`, "i"));
  if (!m) return [line];
  const [, before, first, second, after] = m;
  // Brackets mean a longer description; leave those alone.
  if (/[,;()[\]]/.test(before)) return [line];
  return [`${before}${first} oil`, `${before}${second} oil${after}`];
}
