/**
 * Step 1 of the ingredient library: which ingredients to write up.
 *
 * Ranks the ingredients on the most-scanned US products (Open Food Facts
 * Search-a-licious, US barcodes only), keeps the ones OFF recognises (its
 * ingredient taxonomy), names them, and attaches the rating Gutsy's own rules
 * already give (lib/ingredient-db). Ingredients the rules don't rate are
 * marked so the draft step proposes a rating for review.
 *
 * Measured 2026-11-28 on the top 10,000 products: the top 1,000 recognised
 * ingredients cover ~85% of real ingredient mentions; ~13% of mentions are
 * label text OFF couldn't parse (handled at scan time by the fallback).
 *
 *   npx tsx scripts/ingredient-library/build-candidates.ts [--products 10000] [--top 1000]
 *
 * Downloads are cached in scripts/.cache/ingredient-library/ (git-ignored).
 * Writes scripts/ingredient-library/candidates.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extractENumbers, INGREDIENT_DB } from "@/lib/ingredient-db";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);
const PRODUCTS = Number(args.get("products") ?? 10_000);
const TOP = Number(args.get("top") ?? 1_000);

const CACHE = join(__dirname, "../.cache/ingredient-library");
const OUT = join(__dirname, "candidates.json");
const UA = { "User-Agent": "Gutsy/1.0 (ingredient library build)" };
mkdirSync(CACHE, { recursive: true });

async function cachedJson<T>(file: string, url: string): Promise<T> {
  const path = join(CACHE, file);
  if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8")) as T;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: UA });
    if (res.ok) {
      const text = await res.text();
      writeFileSync(path, text);
      return JSON.parse(text) as T;
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  throw new Error(`Download failed: ${url}`);
}

type OffIngredient = { id?: string; is_in_taxonomy?: boolean | number; ingredients?: OffIngredient[] };
type Hit = { code: string; ingredients?: OffIngredient[] };
type Taxonomy = Record<string, { name?: Record<string, string>; parents?: string[] }>;

function* walk(items: OffIngredient[] | undefined): Generator<OffIngredient> {
  for (const it of items ?? []) {
    yield it;
    yield* walk(it.ingredients);
  }
}

async function main() {
  // "Sold in the US" alone ranks French products first; US/Canada barcodes start with 0.
  const q = encodeURIComponent('countries:"en:united-states" code:0*');
  const counts = new Map<string, number>();
  let withIngredients = 0;
  for (let page = 1; page <= Math.ceil(PRODUCTS / 100); page++) {
    const data = await cachedJson<{ hits?: Hit[] }>(
      `products-p${page}.json`,
      `https://search.openfoodfacts.org/search?q=${q}&sort_by=-unique_scans_n&page_size=100&page=${page}&fields=code,ingredients`,
    );
    for (const hit of data.hits ?? []) {
      const ids = new Set<string>();
      for (const it of walk(hit.ingredients)) if (it.id && it.is_in_taxonomy) ids.add(it.id);
      if (ids.size) withIngredients++;
      for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  const ingredients = await cachedJson<Taxonomy>("ingredients-taxonomy.json", "https://static.openfoodfacts.org/data/taxonomies/ingredients.json");
  const additives = await cachedJson<Taxonomy>("additives-taxonomy.json", "https://static.openfoodfacts.org/data/taxonomies/additives.json");

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP);
  const candidates = ranked.map(([id, products], rank) => {
    const additive = additives[id];
    const rawName = additive?.name?.en ?? ingredients[id]?.name?.en ?? id.replace(/^[a-z]{2}:/, "").replace(/-/g, " ");
    // "E330 - Citric acid" → "citric acid"; British spellings → US label spellings.
    const name = rawName
      .replace(/^E\d+[a-z]*\s*-\s*/i, "")
      .replace(/flavouring/gi, "flavoring")
      .replace(/colour/gi, "color")
      .replace(/fibre/gi, "fiber")
      .trim();
    const label = name.toLowerCase();
    const eNumbers = additive ? extractENumbers(rawName) : [];
    const rule = INGREDIENT_DB.find(
      (d) => d.pattern.test(label) || (eNumbers.length > 0 && d.eNumbers?.some((n) => eNumbers.includes(n))),
    );
    return {
      id,
      name,
      eNumber: eNumbers[0] ?? null,
      products: products,
      rank: rank + 1,
      parents: ingredients[id]?.parents ?? [],
      rule: rule
        ? {
            displayName: rule.displayName,
            impact: rule.impact,
            riskLevel: rule.riskLevel,
            tier: rule.tier,
            category: rule.category ?? null,
            why: rule.why,
          }
        : null,
    };
  });

  writeFileSync(
    OUT,
    JSON.stringify(
      {
        builtAt: new Date().toISOString().slice(0, 10),
        source: `Top ${PRODUCTS} US products by scans (Open Food Facts), ${withIngredients} with parsed ingredients`,
        candidates,
      },
      null,
      1,
    ) + "\n",
  );
  const rated = candidates.filter((c) => c.rule).length;
  console.log(`${candidates.length} candidates written to ${OUT}; ${rated} already rated by the rules, ${candidates.length - rated} need a proposed rating.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
