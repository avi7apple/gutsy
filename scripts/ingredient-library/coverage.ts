/**
 * How much of real US label text the library covers, split the way the app splits it.
 * Uses 300 popular US products' ingredient text (cached by fetch below).
 *
 *   npx tsx --tsconfig tsconfig.json scripts/ingredient-library/coverage.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isAllergenStatement, lookupIngredient, lookupSubIngredients, normalizeLabelText } from "@/lib/ingredient-library";
import { splitIngredientsRespectingParens } from "@/lib/ingredient-normalize";

const CACHE = join(__dirname, "../.cache/ingredient-library/text");
const texts: string[] = [];
for (const p of [1, 2, 3]) {
  const f = join(CACHE, `p${p}.json`);
  if (!existsSync(f)) continue;
  for (const h of JSON.parse(readFileSync(f, "utf8")).hits as { ingredients_text_en?: string; ingredients_text?: string }[]) {
    const t = h.ingredients_text_en || h.ingredients_text;
    if (t) texts.push(t);
  }
}

let tokens = 0;
let hit = 0;
let viaSubs = 0;
const misses = new Map<string, number>();
for (const t of texts) {
  for (const tok of splitIngredientsRespectingParens(t)) {
    const key = normalizeLabelText(tok);
    if (!key || key.length < 2 || isAllergenStatement(tok)) continue;
    tokens++;
    if (lookupIngredient(tok)) hit++;
    else if (lookupSubIngredients(tok).length) viaSubs++;
    else misses.set(key, (misses.get(key) ?? 0) + 1);
  }
}
const pct = (n: number) => `${((100 * n) / tokens).toFixed(1)}%`;
console.log(`${texts.length} products, ${tokens} label tokens`);
console.log(`  matched directly: ${hit} (${pct(hit)})`);
console.log(`  matched through sub-ingredients: ${viaSubs} (${pct(viaSubs)})`);
console.log(`  no match: ${tokens - hit - viaSubs} (${pct(tokens - hit - viaSubs)})`);
console.log("Most common misses:");
console.log([...misses.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => `  ${n}× ${k}`).join("\n"));
