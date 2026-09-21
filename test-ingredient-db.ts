/**
 * Ingredient DB consistency tests. Run with: npx tsx test-ingredient-db.ts
 *
 * Verifies:
 *  1. Every entry's impact is consistent with its riskLevel.
 *  2. Unknown ingredients classify as "moderate" (never neutral).
 *  3. Only genuinely inert substances (water) classify as "neutral".
 *  4. Key additives the user flagged (acetylated monoglycerides, MCT) are not neutral.
 *  5. E-number token forms resolve to their named entries.
 */

import { INGREDIENT_DB, matchIngredientDbEntry, isKnownInert } from "./lib/ingredient-db";
import type { IngredientImpact, RiskLevel } from "./lib/ingredient-db";
import { ruleBasedAnalyzeIngredients } from "./lib/ingredient-analysis";

let failures = 0;
function check(cond: boolean, msg: string) {
  if (!cond) {
    failures++;
    console.error(`FAIL: ${msg}`);
  }
}

// 1. impact ↔ riskLevel consistency
const allowed: Record<RiskLevel, IngredientImpact[]> = {
  0: ["neutral"],
  1: ["positive", "moderate"],
  2: ["moderate"],
  3: ["negative"],
  4: ["negative"],
};
for (const entry of INGREDIENT_DB) {
  check(
    allowed[entry.riskLevel].includes(entry.impact),
    `${entry.displayName}: riskLevel ${entry.riskLevel} incompatible with impact "${entry.impact}"`,
  );
}
console.log(`Checked ${INGREDIENT_DB.length} entries for impact/riskLevel consistency.`);
check(INGREDIENT_DB.length >= 300, `DB has only ${INGREDIENT_DB.length} entries (expected 300+)`);

// 2. Specific classifications
const cases: Array<{ token: string; expectImpact?: IngredientImpact; forbidNeutral?: boolean; expectName?: string }> = [
  { token: "water", expectImpact: "neutral" },
  { token: "purified water", expectImpact: "neutral" },
  { token: "carbonated water", expectImpact: "moderate", expectName: "Carbonated Water" },
  { token: "acetylated monoglycerides", expectImpact: "moderate", expectName: "Acetylated Monoglycerides" },
  { token: "medium chain triglycerides", expectImpact: "moderate", expectName: "MCT Oil" },
  { token: "mct oil", expectImpact: "moderate" },
  { token: "high fructose corn syrup", expectImpact: "negative" },
  { token: "carrageenan", expectImpact: "negative" },
  { token: "tbhq", expectImpact: "negative" },
  { token: "sodium nitrite", expectImpact: "negative" },
  { token: "red 40", expectImpact: "negative" },
  { token: "polysorbate 80", expectImpact: "negative" },
  { token: "xanthan gum", expectImpact: "moderate" },
  { token: "datem", expectImpact: "moderate" },
  { token: "rolled oats", expectImpact: "positive" },
  { token: "extra virgin olive oil", expectImpact: "positive" },
  { token: "e472a", expectName: "Acetylated Monoglycerides" },
  { token: "e 471", expectName: "Mono- and Diglycerides" },
  { token: "ins 466", expectName: "Carboxymethyl Cellulose" },
  { token: "e250", expectName: "Nitrites" },
];
for (const c of cases) {
  const match = matchIngredientDbEntry(c.token);
  check(match != null, `"${c.token}" did not match any DB entry`);
  if (!match) continue;
  if (c.expectImpact) {
    check(match.impact === c.expectImpact, `"${c.token}" → ${match.impact} (expected ${c.expectImpact}, matched ${match.displayName})`);
  }
  if (c.expectName) {
    check(match.displayName === c.expectName, `"${c.token}" → ${match.displayName} (expected ${c.expectName})`);
  }
}

// 3. Unknown ingredient → moderate, never neutral
const unknownResult = ruleBasedAnalyzeIngredients(
  ["Zorbatrexol Phosphate", "Water", "Quixotic Extract"],
  "Test Product",
);
for (const item of unknownResult.items) {
  if (item.displayName.toLowerCase() === "water") {
    check(item.impact === "neutral", `Water should be neutral, got ${item.impact}`);
  } else {
    check(item.impact !== "neutral", `Unknown "${item.displayName}" must not be neutral`);
  }
}

// 4. Full rule-based pass on a real-world list: no non-inert neutrals
const realWorld = ruleBasedAnalyzeIngredients(
  [
    "Chicken", "Water", "Acetylated Monoglycerides", "Medium Chain Triglycerides",
    "Sodium Stearoyl Lactylate", "Cellulose Gum", "Natural Flavors", "Dextrose",
  ],
  "Frozen Chicken Product",
);
for (const item of realWorld.items) {
  if (item.impact === "neutral") {
    check(isKnownInert(item.displayName), `Non-inert "${item.displayName}" classified neutral`);
  }
}

// 5. isKnownInert sanity
check(isKnownInert("Water"), "isKnownInert should accept Water");
check(!isKnownInert("Sugar"), "isKnownInert must reject Sugar");
check(!isKnownInert("Acetylated Monoglycerides"), "isKnownInert must reject emulsifiers");

if (failures === 0) {
  console.log("\nAll ingredient DB tests passed!");
  process.exit(0);
} else {
  console.error(`\n${failures} test(s) FAILED.`);
  process.exit(1);
}
