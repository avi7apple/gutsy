/**
 * Stages B–C of the alternatives catalog build (Stage A: off-extract-us.py).
 *
 * B. From the US extract, pick "better for you" products per category using the
 *    app's own category detection, archetype tiers and scoring, behind strict
 *    gates (US, complete + readable data, right category, not baby/baking,
 *    clearly good score, real brand + image).
 * C. Re-fetch each pick by barcode through the same resolver the scan page uses
 *    and bake the record, so card score === scan page score.
 *
 * Usage: npx tsx scripts/build-alternative-catalog.ts <us.jsonl> [--dry-run] [--only=chips,cereals]
 * Writes: lib/alternative-seeds/generated-seeds.json, merges baked-products.json,
 *         and a review report to stdout.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { detectArchetypeFromProduct, ALTERNATIVE_CATEGORY_LEADER_MIN } from "@/lib/alternative-archetypes";
import { brandFamilyKey } from "@/lib/alternative-display-filter";
import { GENERIC_LEAF_KEYS } from "@/lib/alternative-leaf-profiles";
import { isPlaceholderSeed } from "@/lib/alternative-seeds/seed-validity";
import { scoreCanonicalProduct } from "@/lib/canonical-product";
import { lookupProductForCuratedIdentity } from "@/lib/curated-product-resolve";
import { detectProductCategory, detectProductCategoryFromName, getCuratedPoolKey, normalizeLeafKey } from "@/lib/food-categories";
import { getActiveMarket, isInMarket } from "@/lib/market";
import { isOpenFoodFactsRateLimited, type ProductInfo } from "@/lib/product-lookup";
import { BAKING_COCOA, buildLexicon, CHILD, isReadableEnglish, prettyBrand } from "./catalog-gates";

const ROOT = process.cwd();
const BAKED = path.join(ROOT, "lib/alternative-seeds/baked-products.json");
const GENERATED = path.join(ROOT, "lib/alternative-seeds/generated-seeds.json");
const DENY: Record<string, string> = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/bake-denylist.json"), "utf8"));
/** Manual review decisions: category -> name substrings that aren't genuine swaps. */
const REVIEW_REJECTS: Record<string, string[]> = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/catalog-review-rejects.json"), "utf8"));
const rejectedInReview = (leaf: string, row: { name: string; brand: string }) =>
  (REVIEW_REJECTS[leaf] ?? []).some((frag) => `${row.brand} ${row.name}`.toLowerCase().includes(frag.toLowerCase()));

const PER_LEAF = 6;
const MAX_PER_BRAND = 2;
/** Alcohol and pet food aren't gut-health swaps Gutsy should be suggesting. */
const SKIP_LEAVES = new Set(["wine", "beer", "spirits", "petFood"]);
/** Leaves where baby / baking products are the point. */
const BABY_OK = new Set(["babyFood"]);
const BAKING_OK = new Set(["flour", "bakingMix"]);
/**
 * Original leaves with their own tier labels (fried_chips / baked_air_popped,
 * sweet_cereal / plain_cereal) instead of {leaf}_better_for_you. Any tier
 * qualifies — the score floor decides — and each pick is stored under its own
 * tier so scans of that tier find it.
 */
const LEGACY_LEAVES = new Set(["chips", "cereals"]);
/** Name rules for legacy leaves: what the product must be called, and look-alikes to drop. */
const LEGACY_NAME_RULES: Record<string, { must: RegExp; not: RegExp }> = {
  chips: {
    must: /\bchips?\b|\b(potato|kettle|veggie|vegetable|pea|lentil|bean|chickpea|cassava|plantain|tortilla|sweet potato)\b.*\bcrisps?\b/i,
    not: /freeze[\s-]*dried|\bfruit\b|\bapple|strawberr|banana|mango|pineapple|coconut|chili\s*crisp|crisp\s*bread|crackers?|chocolate|cookie|\bdip\b|salsa|seasoning|\bbaking\b/i,
  },
  cereals: {
    must: /\b(cereal|granola|muesli|flakes|puffs?|puffed|o'?s|crunch|clusters)\b/i,
    not: /hot\s*cereal|oatmeal|porridge|\bbars?\b|baby|infant|toddler|bites?\b/i,
  },
};
/** Legacy leaves split their picks across tiers, so they get more. */
const perLeaf = (leaf: string) => (LEGACY_LEAVES.has(leaf) ? 12 : PER_LEAF);

type Pick = { barcode: string; name: string; brand: string; imageUrl: string; archetype?: string };
type Row = { barcode: string; name: string; brand: string; imageUrl: string; ingredients: string; categories: string; nutrition: ProductInfo["nutrition"]; scans: number };

const log = console.log;
console.log = () => {};
console.warn = () => {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

function leafOf(row: Row): string | null {
  const d = detectProductCategory(row.name, row.ingredients, row.categories, row.brand);
  if (!d) return null;
  const leaf = normalizeLeafKey(getCuratedPoolKey(d.categoryKey));
  // The product's own name must positively identify the same category —
  // ingredient/category text alone put ground beef under "bagels".
  const byName = detectProductCategoryFromName(row.name);
  if (!byName || normalizeLeafKey(getCuratedPoolKey(byName.categoryKey)) !== leaf) return null;
  // Independent second signal: OFF's own category tags must agree. Flavor words
  // in names ("Everything Bagel smoked salmon", "Honey Gold potatoes") pass the
  // name check but not this one.
  const byTags = row.categories ? detectProductCategory("", "", row.categories) : null;
  const tagLeaf = byTags ? normalizeLeafKey(getCuratedPoolKey(byTags.categoryKey)) : null;
  const rule = LEGACY_NAME_RULES[leaf];
  if (rule) {
    // Many real chips carry no OFF category at all; for these leaves a strict
    // name rule stands in for the missing tag — but tags that disagree still reject.
    if (!rule.must.test(row.name) || rule.not.test(row.name)) return null;
    if (tagLeaf && tagLeaf !== leaf) return null;
    return leaf;
  }
  if (tagLeaf !== leaf) return null;
  return leaf;
}

function toProduct(row: Row): ProductInfo {
  return { barcode: row.barcode, name: row.name, brand: row.brand, imageUrl: row.imageUrl, ingredients: row.ingredients, categories: row.categories, nutrition: row.nutrition, source: "openfoodfacts" };
}

// ── Main ─────────────────────────────────────────────────────────────────
(async () => {
  const [input, ...flags] = process.argv.slice(2);
  const dryRun = flags.includes("--dry-run");
  const only = flags.find((f) => f.startsWith("--only="))?.slice("--only=".length).split(",");
  const leaves = new Set(
    [...GENERIC_LEAF_KEYS.map((l) => normalizeLeafKey(l)), ...LEGACY_LEAVES]
      .filter((l) => !SKIP_LEAVES.has(l))
      .filter((l) => !only || only.includes(l)),
  );
  const byLeaf = new Map<string, { row: Row; score: number; tier: string }[]>();
  const rejects: Record<string, number> = {};
  const bump = (k: string) => (rejects[k] = (rejects[k] ?? 0) + 1);

  // Pass 1: learn real ingredient words from every US label.
  const allIngredients: string[] = [];
  for await (const line of readline.createInterface({ input: fs.createReadStream(input) })) {
    allIngredients.push((JSON.parse(line) as Row).ingredients);
  }
  const lexicon = buildLexicon(allIngredients);
  fs.mkdirSync(path.join(ROOT, "scripts/.cache"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "scripts/.cache/ingredient-lexicon.json"), JSON.stringify([...lexicon]));
  log(`lexicon: ${lexicon.size} words from ${allIngredients.length} labels`);
  allIngredients.length = 0;

  const rl = readline.createInterface({ input: fs.createReadStream(input) });
  for await (const line of rl) {
    const row = JSON.parse(line) as Row;
    row.brand = prettyBrand(row.brand);
    if (DENY[row.barcode]) { bump("denylisted"); continue; }
    if (isPlaceholderSeed(row)) { bump("placeholder"); continue; }
    const product = toProduct(row);
    if (!isInMarket(product, getActiveMarket())) { bump("wrong_market"); continue; }
    if (!isReadableEnglish(row.name) || !isReadableEnglish(row.ingredients, lexicon)) { bump("unreadable"); continue; }
    const leaf = leafOf(row);
    if (!leaf || !leaves.has(leaf)) { bump("no_category"); continue; }
    if (rejectedInReview(leaf, row)) { bump("review_rejected"); continue; }
    if (!BABY_OK.has(leaf) && CHILD.test(`${row.name} ${row.brand}`)) { bump("baby"); continue; }
    if (!BAKING_OK.has(leaf) && BAKING_COCOA.test(row.name)) { bump("baking"); continue; }
    const tier = detectArchetypeFromProduct(leaf, product);
    if (!LEGACY_LEAVES.has(leaf) && tier !== `${leaf}_better_for_you`) { bump("not_better_tier"); continue; }
    const score = Math.round(scoreCanonicalProduct(product, null).gut_score);
    if (score < ALTERNATIVE_CATEGORY_LEADER_MIN) { bump("score_too_low"); continue; }
    const list = byLeaf.get(leaf) ?? [];
    list.push({ row, score, tier: String(tier) });
    byLeaf.set(leaf, list);
  }

  // Rank: score, then popularity; cap per brand; one per barcode.
  const picks = new Map<string, { row: Row; score: number; tier: string }[]>();
  for (const [leaf, list] of byLeaf) {
    list.sort((a, b) => b.score - a.score || b.row.scans - a.row.scans);
    const brands = new Map<string, number>();
    const names = new Set<string>();
    const chosen: { row: Row; score: number; tier: string }[] = [];
    const perTier = new Map<string, number>();
    for (const c of list) {
      // "blue-diamond" and "Blue Diamond" are one brand; same product name under many barcodes is one pick.
      const bk = brandFamilyKey(c.row.brand.replace(/-/g, " "));
      const nk = `${bk}|${c.row.name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      if (!bk || names.has(nk) || (brands.get(bk) ?? 0) >= MAX_PER_BRAND) continue;
      // Legacy leaves: half the list per tier, so plain-cereal scans get plain picks too.
      if (LEGACY_LEAVES.has(leaf) && (perTier.get(c.tier) ?? 0) >= perLeaf(leaf)) continue;
      perTier.set(c.tier, (perTier.get(c.tier) ?? 0) + 1);
      names.add(nk);
      brands.set(bk, (brands.get(bk) ?? 0) + 1);
      chosen.push(c);
      if (chosen.length >= perLeaf(leaf) * 2) break; // keep spares for Stage C failures
    }
    picks.set(leaf, chosen);
  }
  log(`Stage B rejects: ${JSON.stringify(rejects)}`);
  log(`Stage B: ${picks.size} categories with candidates`);
  if (dryRun) {
    for (const [leaf, list] of [...picks].sort()) log(`${leaf}: ${list.map((c) => `${c.row.brand} ${c.row.name} (${c.score}${LEGACY_LEAVES.has(leaf) ? ` ${c.tier}` : ""})`).join(" | ")}`);
    process.exit(0);
  }

  // Stage C: resolve each pick exactly as the scan page would, bake it.
  const baked: Record<string, ProductInfo> = JSON.parse(fs.readFileSync(BAKED, "utf8"));
  const generated: Record<string, Pick[]> = fs.existsSync(GENERATED) ? JSON.parse(fs.readFileSync(GENERATED, "utf8")) : {};
  for (const [leaf, list] of [...picks].sort()) {
    // Re-validate earlier picks too: review decisions and the score floor apply on every rebuild.
    const keep: typeof generated[string] = (generated[leaf] ?? []).filter(
      (g) =>
        baked[g.barcode] &&
        !DENY[g.barcode] &&
        !rejectedInReview(leaf, g) &&
        Math.round(scoreCanonicalProduct(baked[g.barcode], null).gut_score) >= ALTERNATIVE_CATEGORY_LEADER_MIN,
    );
    const multiTier = LEGACY_LEAVES.has(leaf) && new Set(list.map((c) => c.tier)).size > 1;
    for (const { row, tier } of list) {
      if (keep.length >= perLeaf(leaf)) break;
      if (keep.some((k) => k.barcode === row.barcode)) continue;
      if (multiTier && keep.filter((k) => k.archetype === tier).length >= perLeaf(leaf) / 2) continue;
      let record: ProductInfo | null = baked[row.barcode] ?? null;
      if (!record) {
        while (isOpenFoodFactsRateLimited()) await sleep(2000);
        record = await withTimeout(lookupProductForCuratedIdentity({ barcode: row.barcode, name: row.name, brand: row.brand }), 25_000);
        await sleep(1200);
      }
      const n = record?.nutrition ?? {};
      const complete = !!record?.ingredients?.trim() && [n.calories, n.protein_g, n.carbs_g, n.fat_g].filter((v) => typeof v === "number").length >= 3;
      // The resolved record must be the same product as the export row (calories within 15%).
      const kcalA = record?.nutrition?.calories, kcalB = row.nutrition.calories;
      const sameProduct = typeof kcalA === "number" && typeof kcalB === "number" ? Math.abs(kcalA - kcalB) <= Math.max(5, 0.15 * kcalB) : true;
      // The score the app will actually show comes from this record — it must clear the floor too.
      const finalScore = record && complete ? Math.round(scoreCanonicalProduct(record, null).gut_score) : 0;
      const lowScore = finalScore < ALTERNATIVE_CATEGORY_LEADER_MIN;
      if (!record || !complete || !sameProduct || lowScore || !isReadableEnglish(record.ingredients ?? "", lexicon)) {
        log(`  skip ${leaf} ${row.barcode} ${row.brand} ${row.name} (${!record ? "no record" : !complete ? "incomplete" : !sameProduct ? "record mismatch" : lowScore ? `score ${finalScore}` : "unreadable"})`);
        continue;
      }
      baked[row.barcode] = record;
      keep.push({
        barcode: row.barcode, name: row.name, brand: row.brand, imageUrl: row.imageUrl,
        ...(LEGACY_LEAVES.has(leaf) ? { archetype: detectArchetypeFromProduct(leaf, record) } : {}),
      });
      fs.writeFileSync(BAKED, JSON.stringify(baked, null, 1) + "\n");
    }
    generated[leaf] = keep;
    fs.writeFileSync(GENERATED, JSON.stringify(generated, null, 1) + "\n");
    log(`${leaf}: ${keep.length} picks`);
  }

  // Review report
  log("\n=== REVIEW ===");
  for (const [leaf, list] of Object.entries(generated).sort()) {
    for (const g of list) {
      const r = baked[g.barcode];
      log(`${leaf} | ${g.brand} | ${g.name} | ${Math.round(scoreCanonicalProduct(r, null).gut_score)} | ${(r.ingredients ?? "").slice(0, 70)}`);
    }
  }
  process.exit(0);
})();
