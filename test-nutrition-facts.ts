/** Pure-logic checks for the Nutrition facts helpers. Run: npx tsx test-nutrition-facts.ts */
import {
  dailyValuePercent,
  formatAmount,
  gutNote,
  parseServingGrams,
  rateFiber,
  rateSodium,
  rateSugar,
  scaleNutrition,
} from "@/lib/scan-result/nutrition-facts";

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail !== undefined ? `  → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}

check("serving: grams in brackets", parseServingGrams("1½ cup (39 g)") === 39);
check("serving: plain grams", parseServingGrams("30g") === 30);
check("serving: decimal", parseServingGrams("1 packet (43.5 g)") === 43.5);
check("serving: volume only gives nothing", parseServingGrams("1 cup (240ml)") === undefined);
check("serving: missing", parseServingGrams(undefined) === undefined);

const per100 = { calories: 359, sugar_g: 5.1, fiber_g: 10.3, sodium_mg: 487, fat_g: 6.4 };
const serving = scaleNutrition(per100, 39);
check("scale: calories to a 39 g serving", Math.round(serving.calories ?? 0) === 140, serving.calories);
check("scale: sodium to a serving", Math.round(serving.sodium_mg ?? 0) === 190, serving.sodium_mg);

check("daily value: 190 mg sodium is 8%", dailyValuePercent("sodium_mg", 190) === 8);
check("daily value: fiber 4 g is 14%", dailyValuePercent("fiber_g", 4) === 14);
check("daily value: sugars have none", dailyValuePercent("sugar_g", 5) === undefined);

check("sugar: 2 per 100 g is low", rateSugar(2).tone === "good");
check("sugar: 10 per 100 g is some", rateSugar(10).label === "Some");
check("sugar: 30 per 100 g is high", rateSugar(30).tone === "high");
check("fiber: 10 is good", rateFiber(10).tone === "good");
check("fiber: 0.5 is low", rateFiber(0.5).label === "Low");
check("sodium: 100 mg is low", rateSodium(100).tone === "good");
check("sodium: 487 mg is watch", rateSodium(487).label === "Watch");
check("sodium: 900 mg is high", rateSodium(900).tone === "high");

check("gut note: high sugar warns", /sugar/i.test(gutNote({ sugar_g: 30, fiber_g: 5 }) ?? ""));
check("gut note: salty warns", /sodium/i.test(gutNote({ sugar_g: 2, sodium_mg: 900, fiber_g: 5 }) ?? ""));
check("gut note: low sugar + fiber is gentle", /gentle/i.test(gutNote({ sugar_g: 3, fiber_g: 6, sodium_mg: 100 }) ?? ""));
check("gut note: low fiber says so", /fiber/i.test(gutNote({ sugar_g: 8, fiber_g: 0.5, sodium_mg: 100 }) ?? ""));
check("gut note: nothing notable gives null", gutNote({ sugar_g: 9, fiber_g: 2, sodium_mg: 200 }) === null);

check("format: whole", formatAmount(140.2) === "140");
check("format: small keeps a decimal", formatAmount(2.5) === "2.5");
check("format: tiny", formatAmount(0.46) === "0.5");

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nAll checks passed.");
