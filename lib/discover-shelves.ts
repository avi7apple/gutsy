/**
 * Discover shelves — aisles, the weekly "Pick of the week", per-aisle top rated
 * lists and the personal "Top picks for your gut" row.
 *
 * Only products with a baked, audited record (lib/alternative-seeds/baked-products.json)
 * are shelved: those records are what getCachedCanonicalProduct serves, so every
 * score shown here is the same one the product's scan page shows. Scores are never
 * computed in this module — callers pass in canonical scores (useCanonicalScores).
 *
 * Pure apart from the bundled catalog — safe for Node tests.
 */
import { GENERIC_ARCHETYPE_SEEDS } from "@/lib/alternative-seeds";
import { getBakedSeedProduct } from "@/lib/alternative-seeds/baked";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { clearOfWatchList } from "@/lib/profile-fit";
import type { ProductInfo } from "@/lib/product-lookup";

export type AisleId = "snacks" | "drinks" | "breakfast" | "pantry" | "dairy-free";

export type DiscoverAisle = {
  id: AisleId;
  label: string;
  /** Ionicons name. */
  icon: string;
  /** Soft background behind product photos from this aisle. */
  tint: string;
  leaves: string[];
  /** Keep only products whose ingredient list has no dairy. */
  dairyFreeOnly?: boolean;
};

export const DISCOVER_AISLES: DiscoverAisle[] = [
  {
    id: "snacks",
    label: "Snacks",
    icon: "fast-food-outline",
    tint: "#EAF3DE",
    leaves: ["chips", "crackers", "popcorn", "nuts", "driedFruit", "proteinBars", "pretzels", "granolaBars"],
  },
  {
    id: "drinks",
    label: "Drinks",
    icon: "cafe-outline",
    tint: "#E2EEF3",
    leaves: ["kombucha", "juice", "tea", "water", "sportsDrinks", "coffee", "energyDrinks", "soda"],
  },
  {
    id: "breakfast",
    label: "Breakfast",
    icon: "sunny-outline",
    tint: "#FAEEDA",
    leaves: ["cereals", "oatmeal", "muffins", "eggs", "bread", "pancakeMix"],
  },
  {
    id: "pantry",
    label: "Pantry",
    icon: "basket-outline",
    tint: "#F2EADF",
    leaves: ["peanutButter", "pastaSauce", "pasta", "rice", "quinoa", "cannedBeans", "cannedSoup", "salsa"],
  },
  {
    id: "dairy-free",
    label: "Dairy-free",
    icon: "leaf-outline",
    tint: "#ECEEF6",
    leaves: ["milk", "cheese", "butter", "yogurt", "iceCream", "meltDrinks", "proteinPowder", "hummus", "tofu"],
    dairyFreeOnly: true,
  },
];

export function getAisle(id: string | null | undefined): DiscoverAisle | undefined {
  return DISCOVER_AISLES.find((a) => a.id === id);
}

export type ShelfTier = "better" | "everyday";

export type ShelfProduct = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
  leaf: string;
  tier: ShelfTier;
  record: ProductInfo;
};

/** Legacy archetype tiers (chips, cereals, soda…) → leaf + tier. */
const LEGACY_ARCHETYPES: Record<string, { leaf: string; tier: ShelfTier }> = {
  fried_chips: { leaf: "chips", tier: "better" },
  baked_air_popped: { leaf: "chips", tier: "better" },
  sweet_cereal: { leaf: "cereals", tier: "better" },
  plain_cereal: { leaf: "cereals", tier: "better" },
  conventional_soda: { leaf: "soda", tier: "everyday" },
  diet_zero_soda: { leaf: "soda", tier: "everyday" },
  functional_soda: { leaf: "soda", tier: "better" },
  flavored_yogurt: { leaf: "yogurt", tier: "everyday" },
  plain_greek_yogurt: { leaf: "yogurt", tier: "better" },
  conventional_cookie: { leaf: "cookies", tier: "everyday" },
  better_for_you_cookie: { leaf: "cookies", tier: "better" },
  indulgent_ice_cream: { leaf: "iceCream", tier: "everyday" },
  better_for_you_ice_cream: { leaf: "iceCream", tier: "better" },
};

export function leafOfArchetype(archetype: string): { leaf: string; tier: ShelfTier } | null {
  if (archetype.endsWith("_better_for_you")) {
    return { leaf: archetype.slice(0, -"_better_for_you".length), tier: "better" };
  }
  if (archetype.endsWith("_conventional")) {
    return { leaf: archetype.slice(0, -"_conventional".length), tier: "everyday" };
  }
  return LEGACY_ARCHETYPES[archetype] ?? null;
}

const SMALL_WORDS = new Set(["and", "or", "of", "with", "the", "a", "in", "&"]);

/** "ORGANIC YELLOW MUSTARD" → "Organic Yellow Mustard"; mixed-case names are left alone. */
function tidyCase(text: string): string {
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (!letters || letters !== letters.toUpperCase()) return text;
  return text
    .toLowerCase()
    .split(/(\s+)/)
    .map((word, i) => (i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join("");
}

/**
 * Card title without the brand repeated in front ("Ben's Original Ben's Original
 * Whole Grain Brown Rice" → "Whole Grain Brown Rice"), since the brand is shown
 * on its own line.
 */
export function shelfDisplayName(name: string, brand: string): string {
  const full = dropRepeatedSuffixes(name.trim());
  let out = full;
  const b = brand.trim();
  if (b) {
    const lowerBrand = b.toLowerCase();
    for (let i = 0; i < 2 && out.toLowerCase().startsWith(lowerBrand); i++) {
      const rest = out.slice(b.length);
      // Only a whole-word prefix: "Kind Bar" from brand "Kind", never "Kindness" from "Kind".
      if (!/^[\s,:–-]+/.test(rest)) break;
      out = rest.replace(/^[\s,:–-]+/, "");
    }
  }
  // "Milka (Oreo)" → "(Oreo)" → "Oreo".
  out = out.replace(/^\((.*)\)$/, "$1").trim();
  // One word left ("Golden" from "Oreo Golden", "Bar, Dark Chocolate" from "Kind Bar, …")
  // says too little; keep the brand in front.
  if (out !== full && !/\s/.test(out.split(",")[0].trim())) out = full.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
  out = tidyCase(out || name.trim());
  return out.charAt(0).toUpperCase() + out.slice(1);
}

function nameWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter(Boolean);
}

/**
 * Label databases often append the flavor again after a comma:
 * "Chocolate Sandwich Cookies, Chocolate", "Mega Stuf Oreo O's Cereal, Oreo O's".
 * A trailing part whose words all appear before it adds nothing.
 */
function dropRepeatedSuffixes(name: string): string {
  const parts = name.split(/\s*,\s*/);
  while (parts.length > 1) {
    const head = new Set(nameWords(parts.slice(0, -1).join(" ")));
    const tail = nameWords(parts[parts.length - 1]);
    if (tail.length === 0 || !tail.every((w) => head.has(w))) break;
    parts.pop();
  }
  return parts.join(", ");
}

function dedupeKey(p: { name: string; brand: string }): string {
  return `${p.brand} ${shelfDisplayName(p.name, p.brand)}`.toLowerCase().replace(/[^a-z0-9]/g, "");
}

let pool: ShelfProduct[] | null = null;

/** Every shelvable product (has a baked record and a known leaf), once per barcode and per name. */
export function getShelfPool(): ShelfProduct[] {
  if (pool) return pool;
  const byBarcode = new Map<string, ShelfProduct>();
  const seenNames = new Set<string>();
  for (const [archetype, seeds] of Object.entries(GENERIC_ARCHETYPE_SEEDS)) {
    const place = leafOfArchetype(archetype);
    if (!place) continue;
    for (const seed of seeds) {
      const record = getBakedSeedProduct(seed.barcode);
      if (!record) continue;
      const key = canonicalBarcodeKey(seed.barcode) || seed.barcode;
      const existing = byBarcode.get(key);
      if (existing) {
        // Listed under both tiers somewhere: the better tier wins.
        if (existing.tier === "everyday" && place.tier === "better") existing.tier = "better";
        continue;
      }
      const brand = record.brand || seed.brand;
      const name = record.name || seed.name;
      const nameKey = dedupeKey({ name, brand });
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);
      byBarcode.set(key, {
        barcode: record.barcode || seed.barcode,
        name,
        brand,
        imageUrl: record.imageUrl ?? seed.imageUrl,
        leaf: place.leaf,
        tier: place.tier,
        record,
      });
    }
  }
  pool = [...byBarcode.values()];
  return pool;
}

// ── Ingredient facts ──────────────────────────────────────────────────────────

const PLANT_DAIRY_WORDS =
  /\b(coconut|almond|oat|cashew|soy|rice|hemp|pea|macadamia|pistachio|peanut|nut|seed|sunflower|cocoa|cacao|shea|apple|plant[- ]based)\s+(milk|cream|butter|cheese|yogh?urt|beverage)s?\b|\bbutternut\b|\bcream of tartar\b|\bmilk[- ]free\b|\bdairy[- ]free\b|\bnon[- ]dairy\b/gi;
const DAIRY_WORDS =
  /\b(milk|cream|butter|buttermilk|cheese|whey|casein|caseinate|lactose|yogh?urt|ghee|kefir|curds?|lactalbumin|milkfat)\b/i;

/** True only when there is an ingredient list and it names no dairy. */
export function isDairyFree(record: Pick<ProductInfo, "ingredients">): boolean {
  const text = record.ingredients?.trim();
  if (!text) return false;
  return !DAIRY_WORDS.test(text.replace(PLANT_DAIRY_WORDS, " "));
}

const GLUTEN_WORDS = /\b(wheat|barley|rye|spelt|malt|gluten|semolina|farro|triticale|durum)\b/i;
const GLUTEN_FREE_CLAIM = /\bgluten[- ]free\b/i;

export function isGlutenFree(record: Pick<ProductInfo, "ingredients" | "name">): boolean {
  if (GLUTEN_FREE_CLAIM.test(record.name ?? "")) return true;
  const text = record.ingredients?.trim();
  if (!text) return false;
  return !GLUTEN_WORDS.test(text.replace(/\bgluten[- ]free\b/gi, " ").replace(/\bbuckwheat\b/gi, " "));
}

const ADDED_SUGAR_WORDS =
  /\b(sugar|cane sugar|cane juice|syrup|dextrose|fructose|glucose|sucrose|maltodextrin|molasses|honey|agave|nectar|caramel|treacle)\b/i;
const NO_SUGAR_PHRASES = /\b(no|without) (added )?sugars?\b|\bsugar[- ]free\b|\bunsweetened\b/gi;

export function hasNoAddedSugar(record: Pick<ProductInfo, "ingredients">): boolean {
  const text = record.ingredients?.trim();
  if (!text) return false;
  return !ADDED_SUGAR_WORDS.test(text.replace(NO_SUGAR_PHRASES, " "));
}

const ARTIFICIAL_SWEETENERS = /\b(sucralose|aspartame|acesulfame|saccharin|neotame|advantame)\b/i;
const LIVE_CULTURES = /\b(live|active) (and active )?cultures?\b|\bprobiotic|\bkombucha\b|\bkefir\b|\bbacillus\b|\blactobacillus\b|\bbifidobacteri|\bscoby\b/i;
const WHOLE_GRAIN = /\bwhole[- ](grain|wheat|oats?)\b|\brolled oats\b|\bbrown rice\b|\bsprouted\b|\bquinoa\b/i;

/** Per-100 g (or ml) value, converting per-serving records when the serving weight is known. */
function per100(record: ProductInfo, value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  if (record.nutrition_basis !== "per_serving") return value;
  if (!record.serving_g || record.serving_g <= 0) return undefined;
  return (value * 100) / record.serving_g;
}

function ingredientCount(record: ProductInfo): number {
  const text = record.ingredients?.trim();
  if (!text) return 0;
  // Ignore sub-lists in brackets ("organic chocolate (cocoa, sugar)") and "contains…" notes.
  const top = text
    .replace(/\([^)]*\)|\[[^\]]*\]/g, "")
    .split(/\bcontains\b|\bmay contain\b/i)[0];
  return top.split(/[,;]/).map((s) => s.trim()).filter((s) => s.length > 1).length;
}

export type ShelfReason =
  | "Live cultures"
  | "High fiber"
  | "High protein"
  | "Low sugar"
  | "No added sugar"
  | "Whole grain"
  | "Short ingredient list";

const DRINK_LEAVES = new Set(["kombucha", "juice", "tea", "water", "sportsDrinks", "coffee", "energyDrinks", "soda", "milk", "meltDrinks"]);

/** Plain facts from the record, strongest first. Empty when the record can't support any. */
export function shelfReasons(product: Pick<ShelfProduct, "record" | "leaf" | "name">): ShelfReason[] {
  const { record } = product;
  const out: ShelfReason[] = [];
  const text = `${product.name} ${record.ingredients ?? ""}`;
  const drink = DRINK_LEAVES.has(product.leaf);
  const fiber = per100(record, record.nutrition.fiber_g);
  const protein = per100(record, record.nutrition.protein_g);
  const sugar = per100(record, record.nutrition.sugar_g);
  const count = ingredientCount(record);

  if (LIVE_CULTURES.test(text)) out.push("Live cultures");
  if (!drink && fiber !== undefined && fiber >= 6) out.push("High fiber");
  if (!drink && protein !== undefined && protein >= 15) out.push("High protein");
  if (hasNoAddedSugar(record)) out.push("No added sugar");
  if (sugar !== undefined && sugar <= (drink ? 2.5 : 5)) out.push("Low sugar");
  if (WHOLE_GRAIN.test(record.ingredients ?? "")) out.push("Whole grain");
  if (count > 0 && count <= 5) out.push("Short ingredient list");
  return out;
}

/** One sentence for the Pick of the week card. */
export function shelfWhySentence(product: Pick<ShelfProduct, "record" | "leaf" | "name">): string | null {
  const reasons = shelfReasons(product);
  const count = ingredientCount(product.record);
  const parts = reasons.slice(0, 3).map((r) => {
    if (r === "Short ingredient list") return count === 1 ? "just one ingredient" : `only ${count} ingredients`;
    return r.toLowerCase();
  });
  if (parts.length === 0) return null;
  const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return joined.charAt(0).toUpperCase() + joined.slice(1) + ".";
}

// ── Ranking ───────────────────────────────────────────────────────────────────

export type Ranked = { product: ShelfProduct; score: number };

export function getAisleProducts(aisle: DiscoverAisle): ShelfProduct[] {
  const leaves = new Set(aisle.leaves);
  return getShelfPool().filter(
    (p) => leaves.has(p.leaf) && p.tier === "better" && (!aisle.dairyFreeOnly || isDairyFree(p.record)),
  );
}

/** Score desc, then name — only products whose canonical score is known. */
export function rankByScore(products: ShelfProduct[], scores: Record<string, number | undefined>): Ranked[] {
  const out: Ranked[] = [];
  for (const product of products) {
    const score = scores[product.barcode];
    if (typeof score === "number") out.push({ product, score });
  }
  return out.sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name));
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** 5 Jan 1970 was a Monday. */
const FIRST_MONDAY_UTC = Date.UTC(1970, 0, 5);

/** Weeks since the first Monday, counted in local time, so the pick changes at local Monday 00:00. */
export function weekNumber(now: Date = new Date()): number {
  const localMidnightAsUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((localMidnightAsUtc - FIRST_MONDAY_UTC) / (7 * DAY_MS));
}

/** Only green-tier products (75+) can be a pick. */
export const PICK_MIN_SCORE = 75;

/**
 * This week's pick: the best product of one leaf, rotating through the aisle's
 * leaves week by week (so it isn't almonds forever). Only leaves whose best
 * product scores ≥ PICK_MIN_SCORE take part; leaves rotate in a fixed
 * (alphabetical) order so a small score change can't swap the pick mid-week.
 */
export function choosePickOfWeek(ranked: Ranked[], week: number): Ranked | null {
  if (ranked.length === 0) return null;
  const bestPerLeaf = new Map<string, Ranked>();
  for (const r of ranked) if (!bestPerLeaf.has(r.product.leaf)) bestPerLeaf.set(r.product.leaf, r);
  const eligible = [...bestPerLeaf.entries()]
    .filter(([, r]) => r.score >= PICK_MIN_SCORE)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, r]) => r);
  if (eligible.length === 0) return ranked[0];
  return eligible[((week % eligible.length) + eligible.length) % eligible.length];
}

/** Everyday products in the same leaf to compare the pick with, worst first is decided by the caller. */
export function everydayComparators(leaf: string): ShelfProduct[] {
  return getShelfPool().filter((p) => p.leaf === leaf && p.tier === "everyday");
}

/** Show "Instead of X" only when the pick is clearly better. */
export const MIN_GAIN_TO_SHOW = 8;

export function chooseComparator(
  pick: Ranked,
  comparators: ShelfProduct[],
  scores: Record<string, number | undefined>,
): Ranked | null {
  let worst: Ranked | null = null;
  for (const product of comparators) {
    const score = scores[product.barcode];
    if (typeof score !== "number") continue;
    if (!worst || score < worst.score) worst = { product, score };
  }
  if (!worst || pick.score - worst.score < MIN_GAIN_TO_SHOW) return null;
  return worst;
}

// ── Personal picks ────────────────────────────────────────────────────────────

export type ForYouProfile = {
  /** Onboarding goal label, e.g. "Reduce bloating". */
  goal?: string | null;
  /** Onboarding trigger label, e.g. "Dairy products". */
  trigger?: string | null;
  /** All their answers: allergies, sensitivities and diet are kept out of the picks. */
  answers?: OnboardingProfile | null;
};

/** Goal → the facts that serve it, most telling first (shown on the tile in this order). */
const GOAL_REASONS: { match: RegExp; reasons: ShelfReason[] }[] = [
  { match: /bloat/i, reasons: ["Short ingredient list", "Low sugar", "No added sugar"] },
  { match: /skin/i, reasons: ["Low sugar", "No added sugar", "Short ingredient list"] },
  { match: /energy/i, reasons: ["High protein", "High fiber", "Whole grain"] },
  { match: /digest/i, reasons: ["Live cultures", "High fiber", "Whole grain"] },
  { match: /clean|additive/i, reasons: ["Short ingredient list", "No added sugar"] },
];

export function goalReasons(goal: string | null | undefined): ShelfReason[] {
  if (!goal) return ["Live cultures", "High fiber"];
  return GOAL_REASONS.find((g) => g.match.test(goal))?.reasons ?? ["Live cultures", "High fiber"];
}

/** The user's onboarding trigger as a product filter. Unknown / "Not sure yet" → keep all. */
export function passesTrigger(product: ShelfProduct, trigger: string | null | undefined): boolean {
  if (!trigger) return true;
  const t = trigger.toLowerCase();
  const { record } = product;
  const text = `${product.name} ${record.ingredients ?? ""}`;
  if (t.includes("dairy")) return isDairyFree(record);
  if (t.includes("gluten") || t.includes("wheat")) return isGlutenFree(record);
  if (t.includes("sweetener")) return !ARTIFICIAL_SWEETENERS.test(text);
  if (t.includes("carbonated")) return !/\b(sparkling|carbonated|soda|kombucha|seltzer)\b/i.test(text);
  if (t.includes("bean") || t.includes("legume")) {
    return !/\b(beans?|chickpeas?|lentils?|peas?|pea protein|legumes?|soy)\b/i.test(text);
  }
  if (t.includes("spicy")) return !/\b(spicy|hot|chili|chilli|jalape|habanero|sriracha|cayenne)\b/i.test(text);
  return true;
}

export type ForYouPick = Ranked & { reason: ShelfReason | null; matchesGoal: boolean };

export const FOR_YOU_MIN_SCORE = 75;
const GOAL_BONUS = 6;
const TRIED_PENALTY = 8;

/**
 * "Top picks for your gut": products from every aisle that score well, pass the
 * user's trigger filter and carry a fact matching their goal. One per leaf, so
 * the row isn't six almond brands; untried products first.
 */
export function chooseForYou(
  products: ShelfProduct[],
  scores: Record<string, number | undefined>,
  profile: ForYouProfile,
  tried: ReadonlySet<string>,
  limit = 8,
): ForYouPick[] {
  const wanted = goalReasons(profile.goal);
  // Beans and fizzy drinks are classic bloating culprits — never suggest them for that goal.
  const isBloatGoal = /bloat/i.test(profile.goal ?? "");
  const candidates: (ForYouPick & { rank: number })[] = [];
  for (const product of products) {
    const score = scores[product.barcode];
    if (typeof score !== "number" || score < FOR_YOU_MIN_SCORE) continue;
    if (!passesTrigger(product, profile.trigger)) continue;
    if (!clearOfWatchList(product.record, profile.answers)) continue;
    if (isBloatGoal && !passesTrigger(product, "beans")) continue;
    if (isBloatGoal && !passesTrigger(product, "carbonated")) continue;
    const reasons = shelfReasons(product);
    const goalReason = wanted.find((r) => reasons.includes(r)) ?? null;
    const isTried = tried.has(canonicalBarcodeKey(product.barcode) || product.barcode);
    candidates.push({
      product,
      score,
      reason: goalReason ?? reasons[0] ?? null,
      matchesGoal: goalReason !== null,
      rank: score + (goalReason ? GOAL_BONUS : 0) - (isTried ? TRIED_PENALTY : 0),
    });
  }
  candidates.sort((a, b) => b.rank - a.rank || b.score - a.score || a.product.name.localeCompare(b.product.name));
  const seenLeaves = new Set<string>();
  const out: ForYouPick[] = [];
  for (const { rank: _rank, ...pick } of candidates) {
    if (seenLeaves.has(pick.product.leaf)) continue;
    seenLeaves.add(pick.product.leaf);
    out.push(pick);
    if (out.length >= limit) break;
  }
  return out;
}

/** All products of every aisle (deduped) — the pool for personal picks. */
export function getAllAisleProducts(): ShelfProduct[] {
  const seen = new Set<string>();
  const out: ShelfProduct[] = [];
  for (const aisle of DISCOVER_AISLES) {
    for (const p of getAisleProducts(aisle)) {
      if (seen.has(p.barcode)) continue;
      seen.add(p.barcode);
      out.push(p);
    }
  }
  return out;
}

/** Soft tint for a product tile, from the aisle its leaf belongs to. */
export function tintForLeaf(leaf: string): string {
  return DISCOVER_AISLES.find((a) => a.leaves.includes(leaf))?.tint ?? "#EAF3DE";
}
