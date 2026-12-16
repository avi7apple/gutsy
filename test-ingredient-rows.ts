/**
 * The ingredient list shows each ingredient once, under a name close to the label.
 * Run with: npm run test:ingredient-rows
 */
import { isSameIngredient, libraryAnalyzeIngredients, type AnalyzedIngredient } from "@/lib/ingredient-analysis";
import { isNotAnIngredient } from "@/lib/ingredient-library";
import { parseProductIngredientList } from "@/lib/ingredient-normalize";
import { mapAnalysisItemsToProductIngredients, prepareIngredientsForDisplay } from "@/lib/product-ingredients";
import { buildScanDescription, firstIngredients } from "@/lib/scan-description";
import { detectSeedOils } from "@/lib/seed-oils";
import type { ScanResult } from "@/types/scan";

let failures = 0;
function check(ok: boolean, msg: string) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) failures++;
}

function rowsFor(label: string, name: string, saved?: string[]) {
  const list = parseProductIngredientList(label) ?? [];
  const analysis = libraryAnalyzeIngredients(list, name);
  const items: AnalyzedIngredient[] = saved
    ? saved.map((displayName) => ({ displayName, impact: "moderate", whyMatters: "Saved by an older version." }))
    : analysis.items;
  const result = { product_name: name, ingredients: list, analysis: { ingredientAnalysis: { ...analysis, items } } };
  return prepareIngredientsForDisplay(mapAnalysisItemsToProductIngredients(items, name), result as unknown as ScanResult).ingredients;
}
const repeats = (names: string[]) => names.filter((n, i) => names.some((m, j) => j < i && isSameIngredient(m, n)));

const POP_TARTS =
  "enriched flour (wheat flour, niacin, reduced iron, vitamin by (thiamin mononitrate), vitarnin b2 (riboflavin], folic acid), corn syrup, high fructose corn syrup, dextrose, soybean and palm oil (with tbhq for freshness), sugar, bleached wheat flour, contains 2% or less of wheat starch, salt, dried strawberries, dried pears, dried apples, leavening (baking soda, sodium acid pyrophosphate, monocalcium phosphate), citric acid, gelatin, modified wheat starch, yellow corm flour, caramel color, xanthan gum, cornstarch, turmeric extract color, soy lecithin, red 40, yellow 6, blue 1, color added, contains wheat and soy ingredients";

const pop = rowsFor(POP_TARTS, "Frosted Strawberry");
const names = pop.map((r) => r.name);
check(repeats(names).length === 0, `Pop-Tarts: nothing repeats (${repeats(names).join(", ")})`);
check(pop.length === 27, `Pop-Tarts: 27 ingredients on the label, ${pop.length} rows`);
for (const dye of ["Red 40", "Yellow 6", "Blue 1"]) {
  const hits = pop.filter((r) => r.name.startsWith(dye));
  check(hits.length === 1 && hits[0].level === "hi", `Pop-Tarts: ${dye} once, High risk`);
}
check(/flour/i.test(pop[0].name) && !names.some((n) => /thiami/i.test(n)), `enriched flour reads as flour (${pop[0].name})`);
for (const oil of ["Soybean Oil", "Palm Oil"]) {
  check(pop.filter((r) => r.name === oil && r.labelIndex === 4).length === 1, `"soybean and palm oil": ${oil} has its own row`);
}
check(names.includes("Pear") && !names.includes("Fruit"), "pears read as Pear, not Fruit");
check(pop.find((r) => /high fructose/i.test(r.name))?.labelIndex === 2, "HFCS keeps its own place on the label");
check(!pop.some((r) => /2% of product/.test(r.quantityContext ?? "")), '"2% or less" is not shown as an amount');

// Scans saved before this fix hold the library names; they must come out clean too.
const saved = rowsFor(POP_TARTS, "Frosted Strawberry", [
  "Nicotinic Acid", "Thiamin Mononitrate", "Corn Syrup", "High Fructose Corn Syrup", "Sugar", "Strawberry", "Corn Starch", "Soy Lecithin", "Sunset Yellow FCF", "Brilliant Blue FCF", "Artificial Colors",
]);
check(repeats(saved.map((r) => r.name)).length === 0, "saved scan: nothing repeats");
check(saved.length === 27, `saved scan: vitamins inside the flour get no row of their own (${saved.length} rows)`);
for (const dye of ["Red 40", "Yellow 6", "Blue 1"]) {
  check(saved.filter((r) => r.name.startsWith(dye) && r.level === "hi").length === 1, `saved scan: ${dye} once, still High risk`);
}

const bar = rowsFor("Dates, Almonds, Cashews, Blueberries, Strawberries, Raspberries, Brown Sugar, Cane Sugar, Sea Salt", "Fruit bar").map((r) => r.name);
check(bar.length === 9 && repeats(bar).length === 0, `foods in the same group each get a row (${bar.join(", ")})`);

// The app joins a second record onto the label; its vitamins repeat the flour's.
const joined = rowsFor(`${POP_TARTS}, VITAMIN B [THIAMIN MONONITRATE], VITAMIN B [RIBOFLAVIN], YELLOW CORN FLOUR`, "Frosted Strawberry").map((r) => r.name);
check(joined.length === 27 && repeats(joined).length === 0, `two joined records: still 27 rows (${joined.length})`);
check(!joined.includes("Nicotinic Acid"), "thiamin is not shown as nicotinic acid");
const cheese = rowsFor("Cheddar Cheese (Milk, Salt, Enzymes), Salt, Thiamin Mononitrate", "Cheese snack").map((r) => r.name);
check(cheese.includes("Salt") && cheese.some((n) => /thiam/i.test(n)), `salt and vitamins on their own line keep a row (${cheese.join(", ")})`);

check(!isSameIngredient("Strawberry", "Blueberry"), "strawberry and blueberry stay separate");
check(!isSameIngredient("Corn Syrup", "High Fructose Corn Syrup"), "corn syrup and HFCS stay separate");
check(!isSameIngredient("Red 40", "Yellow 6"), "different dyes stay separate");
check(isSameIngredient("Cornstarch", "Corn Starch"), "cornstarch = corn starch");
check(!isNotAnIngredient("red 40") && !isNotAnIngredient("salt (1%)") && !isNotAnIngredient("e129"), "short names with digits are ingredients");
check(!isNotAnIngredient("contains 2% or less of wheat starch"), '"contains 2% or less of X" is an ingredient');
check(isNotAnIngredient("contains wheat and soy ingredients") && isNotAnIngredient("0% 12 3g"), "allergen lines and OCR noise are still dropped");

// Seed oils
const OILS: [string, string][] = [
  [POP_TARTS, "Soybean oil"],
  ["Corn, Vegetable Oil (Corn, Canola, and/or Sunflower Oil), Maltodextrin, Salt", "Canola oil, Corn oil, Sunflower oil"],
  ["Potatoes, Vegetable Oil (Canola, Corn, Soybean, and/or Sunflower Oil), Salt", "Soybean oil, Canola oil, Corn oil, Sunflower oil"],
  ["Corn, Sunflower and Canola Oil, Sea Salt", "Canola oil, Sunflower oil"],
  ["Corn, Sunflower Oil, Salt", "Sunflower oil"],
  ["Water, Hydrogenated Soybean and Cottonseed Oils, Salt", "Soybean oil, Cottonseed oil"],
  ["Vegetable Shortening [Soybean, Hydrogenated Soybean, Cottonseed], Sugar", "Soybean oil, Cottonseed oil"],
  ["Flour, Vegetable Oil, Salt", "Vegetable oil"],
  ["Soybeans, Water, Olive Oil, Corn Starch, Soy Lecithin", ""],
  ["Sunflower Seeds, Corn, Palm and Coconut Oil, Salt", ""],
  ["Soybeans, Palm Oil, Salt", ""],
  ["Reduced Fat Cheese (Milk, Corn Starch), Butter", ""],
  ["Organic Soy Milk (Water, Soybeans), Cane Sugar", ""],
];
for (const [label, want] of OILS) {
  const got = detectSeedOils(label).join(", ");
  check(got === want, `seed oils in "${label.slice(0, 60)}": ${got || "none"}`);
}

// "Its first ingredients are …" must start with the label's first ingredient.
const FIRST: [string, string][] = [
  [POP_TARTS, "enriched flour, corn syrup, high fructose corn syrup"],
  ["Enriched flour (wheat flour, vitamin by (thiamin mononitrate), vitarnin b2 (riboflavin], folic acid), corn syrup, sugar", "enriched flour, corn syrup, sugar"],
  ["Enriched Flour (Wheat Flour, Niacin, Vitamin B1 (Thiamin Mononitrate), Sugar, Salt", "enriched flour"],
  ["Organic whole grain rolled oats, organic honey, organic cane sugar", "organic whole grain rolled oats, organic honey, organic cane sugar"],
  ["Stone-ground heritage whole wheat flour milled on our own farm, Sugar, Salt", ""],
  ["Sugar, Salt, Contains 2% or less of: Soy Lecithin", "sugar, salt, soy lecithin"],
  ["Oats (86%), Sugar (6%), Salt", "oats, sugar, salt"],
  ["Made with smiles and whole wheat flour, Cheddar Cheese (Milk), Salt", "whole wheat flour, cheddar cheese, salt"],
  ["Chick Peas, Water, and Calcium Chloride", "chick peas, water, calcium chloride"],
];
for (const [label, want] of FIRST) {
  const got = firstIngredients(label).join(", ");
  check(got === want, `first ingredients of "${label.slice(0, 50)}": ${got || "none"}`);
}
const words = buildScanDescription({ score: 50, flags: [], product: { name: "Frosted Strawberry", ingredients: POP_TARTS } });
check(/first ingredients are enriched flour, corn syrup/.test(words), `Pop-Tarts text: ${words}`);

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
