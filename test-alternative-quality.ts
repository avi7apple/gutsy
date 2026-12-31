/**
 * Display-quality rules for Better Alternatives + the processed-meat flag.
 * Cases are taken from real scans in the simulator (Oct 2026).
 * Run: npx tsx test-alternative-quality.ts
 */
import "./scripts/shims/mock-native.cjs";
import {
  brandFamilyKey,
  capAlternativesPerBrand,
  isSameBrand,
  MIN_DISPLAY_GUT_DELTA,
  normalizeBrandKey,
  passesAlternativeQualityRules,
  productWordKey,
} from "@/lib/alternative-display-filter";
import { failsNutritionDowngradeGuard } from "@/lib/alternative-better-than";
import { detectProductCategory } from "@/lib/food-categories";
import { isCeleryCuredMeat, NITRITE_CURING_PATTERNS } from "@/lib/health-flags";
import { brandFromProductName, type ProductInfo } from "@/lib/product-lookup";
import { compareForSwap, nutritionPer100g, swapComparisonSummary } from "@/lib/swap-compare";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { ScanResult } from "@/types/scan";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const scan = (name: string, brand: string, gut: number) =>
  ({ product_name: name, food_name: name, manufacturer: brand, gut_score: gut }) as unknown as ScanResult;
const alt = (name: string, brand: string, gut: number, mode: AlternativeProduct["mode"] = "best_available") =>
  ({ product: { name, brand, barcode: "1", nutrition: {}, source: "openfoodfacts" }, scores: { gut_score: gut }, mode }) as unknown as AlternativeProduct;

// Keep: real, clearly better swaps seen in the run
check("Pepsi → Olipop (+27) kept", passesAlternativeQualityRules(scan("Pepsi", "Pepsi", 28), alt("Classic Root Beer", "Olipop", 55, "better")));
check("Progresso → TJ lentil soup (+37) kept", passesAlternativeQualityRules(scan("Beef & Vegetable Soup", "Progresso", 48), alt("Organic Lentil Vegetable Soup", "Trader Joe's", 85, "better")));
check("Jif → Skippy Natural (+8) kept", passesAlternativeQualityRules(scan("Creamy Peanut Butter", "Jif", 61), alt("Natural Creamy Peanut Butter Spread", "Skippy", 69)));
check("same brand but clearly better (+16) kept", passesAlternativeQualityRules(scan("Greek Yogurt Strawberry", "Chobani", 68), alt("Nonfat Plain Greek Yogurt", "Chobani", 84, "better")));

// Drop: noise and same-product picks
check("Honey Nut Cheerios → Frosted Flakes (+3) dropped", !passesAlternativeQualityRules(scan("Honey Nut Cheerios", "General Mills", 43), alt("Frosted Flakes", "Kellogg's", 46)));
check("Yoplait → Chobani strawberry (+1) dropped", !passesAlternativeQualityRules(scan("Original Cherry Orchard", "Yoplait", 68), alt("Greek Yogurt Strawberry", "Chobani", 69)));
check(`delta just under ${MIN_DISPLAY_GUT_DELTA} dropped`, !passesAlternativeQualityRules(scan("X", "A", 50), alt("Y", "B", 50 + MIN_DISPLAY_GUT_DELTA - 1)));
check("Red Bull → Red Bull White Peach (+13, same brand) dropped", !passesAlternativeQualityRules(scan("Red Bull", "Red Bull GmbH", 30), alt("White Peach", "Red Bull", 43)));
check("Gatorade → Gatorade Zero (+7) dropped", !passesAlternativeQualityRules(scan("Thirst Quencher", "GATORADE", 41), alt("Gatorade Zero Glacier Freeze", "Gatorade", 48)));
check("Nutella → Nutella (other barcode) dropped", !passesAlternativeQualityRules(scan("Nutella", "Nutella", 55), alt("Nutella", "Nutella, Ferrero Technical Service", 60)));
check("adult yogurt → YoBaby dropped", !passesAlternativeQualityRules(scan("Original Cherry Orchard", "Yoplait", 68), alt("Organic YoBaby Pear Yogurt", "Stonyfield", 85, "better")));
check("baby food scan → baby alternative allowed", passesAlternativeQualityRules(scan("Baby Oatmeal Cereal", "Gerber", 50), alt("Organic Baby Oatmeal", "Happy Baby", 75, "better")));
check("peer pick for a mid-score scan (54 chips → 54 popcorn) dropped", !passesAlternativeQualityRules(scan("Kettle Brand Krinkle Cut Pink Salt Potato Chips", "Kettle Brand", 54), alt("Sea Salt Popcorn", "Angie's Boom Chicka Pop", 54, "peer")));
check("peer pick for a mid-score scan that is clearly better kept", passesAlternativeQualityRules(scan("Chips", "Lay's", 40), alt("Popcorn", "Angie's", 54, "peer")));
check("peer pick (top-tier product) still allowed", passesAlternativeQualityRules(scan("Plain Greek Yogurt", "Fage", 85), alt("Plain Greek Yogurt 0%", "Siggi's", 86, "peer")));

check("Honey Nut Cheerios → Gerber Oatmeal Cereal (baby brand) dropped", !passesAlternativeQualityRules(scan("Honey Nut Cheerios", "General Mills", 43), alt("Oatmeal Cereal", "Gerber", 66, "better")));
check("baby scan → Beech-Nut allowed", passesAlternativeQualityRules(scan("Sweet Potato Puree", "Gerber", 50), alt("Sweet Potato & Corn", "Beech-Nut", 75, "better")));
check("milk chocolate bar → Hershey's baking cocoa dropped", !passesAlternativeQualityRules(scan("Milk Chocolate Bar", "Hershey's", 42), alt("Hershey's Cocoa 100% Cacao Natural Unsweetened", "Hershey's", 88, "better")));
check("Nutella → baking cocoa dropped", !passesAlternativeQualityRules(scan("Nutella Hazelnut Spread", "Nutella", 55), alt("Cocoa Natural Unsweetened", "Hershey's", 88, "better")));
check("milk chocolate → Hu dark chocolate kept", passesAlternativeQualityRules(scan("Milk Chocolate Bar", "Hershey's", 42), alt("Simple Dark Chocolate", "Hu Kitchen", 69, "better")));
check("cocoa scan → other cocoa allowed", passesAlternativeQualityRules(scan("Baking Cocoa Powder", "Great Value", 60), alt("Organic Cocoa Powder Unsweetened", "Navitas", 85, "better")));

check("Stouffer's Mac & Cheese → cream cheese dropped", !passesAlternativeQualityRules(scan("Macaroni & Cheese", "Stouffer's", 54), alt("Cream Cheese", "Miyoko's", 78, "better")));
check("Kraft Mac and Cheese → Goodles mac kept", passesAlternativeQualityRules(scan("Mac and Cheese Dinner", "Kraft", 49), alt("Cheddy Mac", "Goodles", 71, "better")));
check("Velveeta Shells & Cheese → Banza mac 'n cheese kept", passesAlternativeQualityRules(scan("Shell Pasta & Cheese", "Velveeta", 45), alt("Chickpea Mac n Cheese", "Banza", 70, "better")));
check("cheese slices → cheddar unaffected", passesAlternativeQualityRules(scan("American Cheese Singles", "Kraft", 52), alt("Spicy Cheddar", "Organic Valley", 71, "better")));

check("mac & cheese → cheddar block dropped", !passesAlternativeQualityRules(scan("Macaroni & Cheese", "Stouffer's", 54), alt("Spicy Cheddar", "Organic Valley", 71, "better")));

// Brand normalization
check("brand key strips suffixes", normalizeBrandKey("Red Bull GmbH") === "redbull" && normalizeBrandKey("Kellogg's") === "kellogg");
check("Kellogg's vs Kelloggs same", isSameBrand("Kellogg's", "Kelloggs"));
check("different brands not same", !isSameBrand("Simple Mills", "Nabisco"));
check("too-short brand never matches", !isSameBrand("A1", "A1 Sauce"));

// Processed meat flag: curing agents only, never vitamin B1
const meat = (s: string) => NITRITE_CURING_PATTERNS.some((r) => r.test(s.toLowerCase()));
check("thiamin mononitrate (cereal) not meat", !meat("whole grain oats, thiamin mononitrate, vitamin d3"));
check("thiamine nitrate not meat", !meat("enriched flour, thiamine nitrate, riboflavin"));
check("sodium nitrite flagged", meat("pork, water, salt, sodium nitrite"));
check("potassium nitrate flagged", meat("beef, potassium nitrate"));
check("uncured franks with celery powder count as cured", isCeleryCuredMeat("Kosher beef, water, salt, cultured celery powder, cherry powder"));
check("celery juice powder in turkey counts", isCeleryCuredMeat("Organic turkey breast, water, sea salt, celery juice powder"));
check("chicken soup with celery powder is not cured meat", !isCeleryCuredMeat("Chicken broth, carrots, celery powder"));
check("crisps with celery powder are not cured meat", !isCeleryCuredMeat("Potatoes, sunflower oil, beef flavor, celery powder"));
check("plain turkey is not flagged", !isCeleryCuredMeat("Turkey breast, water, salt, celery"));
check("bare 'nitrites' flagged", meat("turkey, celery powder, nitrites"));

// One brand can't fill the list: "Hu" and "Hu Kitchen" are one brand.
check("Hu Kitchen and Hu share a brand family", brandFamilyKey("Hu Kitchen") === brandFamilyKey("Hu"));
check("Kirkland Signature and Kirkland share a brand family", brandFamilyKey("Kirkland Signature") === brandFamilyKey("Kirkland"));
check("Primal Kitchen and Hu Kitchen stay different", brandFamilyKey("Primal Kitchen") !== brandFamilyKey("Hu Kitchen"));
const capped = capAlternativesPerBrand([alt("A", "Hu Kitchen", 80), alt("B", "Hu", 78), alt("C", "Hu", 76), alt("D", "Mast", 72)]);
check("third Hu card dropped, others kept in order", capped.map((a) => a.product.name).join() === "A,B,D");

check("reordered names of one product are one product", productWordKey("Crunchy Almond Flour Cookies Chocolate Chip", "Simple Mills") === productWordKey("Chocolate Chip Crunchy Almond Flour Cookies", "Simple Mills"));
check("different flavors stay different", productWordKey("Crunchy Almond Flour Cookies Chocolate Chip", "Simple Mills") !== productWordKey("Crunchy Almond Flour Cookies Double Chocolate", "Simple Mills"));

// Nutella's swaps are spreads, not candy bars.
const leaf = (name: string, brand: string, tags = "") => detectProductCategory(name, "", tags, brand)?.categoryKey;
check("Nutella → spreads", leaf("Nutella", "Nutella", "Spreads, Sweet spreads, Hazelnut spreads") === "peanutButter");
check("chocolate hazelnut spread → spreads", leaf("Organic Chocolate Hazelnut Spread", "Justin's") === "peanutButter");
check("dark chocolate bar with almond butter stays chocolate", leaf("Almond Butter + Puffed Quinoa Dark Chocolate", "Hu") === "chocolate");
check("Reese's cups stay chocolate", leaf("Peanut Butter Cups", "Reese's") === "chocolate");
check("Kinder stays chocolate", leaf("Kinder Bueno", "Ferrero") === "chocolate");
check("buttery spread stays butter", leaf("Original Buttery Spread", "Country Crock") === "butter");

// Sugar / fiber downgrade guard (per 100 g).
const cmp = (sugar: number, fiber?: number) => ({ gut_score: 54, nutrition: { sugar_g: sugar, fiber_g: fiber } }) as never;
const cand = (sugar: number, fiber?: number) => ({ name: "x", brand: "y", nutrition: { sugar_g: sugar, fiber_g: fiber } }) as never;
check("0 g chip → 3.6 g pea crisps allowed", !failsNutritionDowngradeGuard(cmp(0, 7), cand(3.6, 8)));
check("plain yogurt (4 g) → flavored (12 g) still blocked", failsNutritionDowngradeGuard(cmp(4), cand(12)));
check("unknown candidate fiber isn't a fiber downgrade", !failsNutritionDowngradeGuard(cmp(0, 7), cand(0, undefined)));
check("real fiber drop with no sugar gain still blocked", failsNutritionDowngradeGuard(cmp(0, 7), cand(0, 3)));

// Co-packed products show the brand on the package.
check("Kettle Brand under Kirkland → Kettle Brand", brandFromProductName("Kettle Brand Krinkle Cut Pink Salt Potato Chips", "Kirkland Signature") === "Kettle Brand");
check("brand already named → unchanged", brandFromProductName("Great Value Brand Peanuts", "Great Value") === "Great Value");
check("generic 'Store Brand' ignored", brandFromProductName("Store Brand Peanuts", "Kroger") === "Kroger");
check("no 'Brand' in name → unchanged", brandFromProductName("Classic Potato Chips", "Lay's") === "Lay's");

// Swap "vs" facts
const prod = (name: string, ingredients: string, nutrition: ProductInfo["nutrition"], extra: Partial<ProductInfo> = {}) =>
  ({ name, brand: "B", barcode: "", ingredients, nutrition, source: "openfoodfacts", ...extra }) as ProductInfo;
const chipsA = prod("Classic Potato Chips", "potatoes, sunflower oil, salt", { sugar_g: 3.5, protein_g: 7, fiber_g: 3.5, sodium_mg: 495, saturated_fat_g: 5.3 });
const chipsB = prod("Potato Crisps", "dried potato, avocado oil, potato protein, salt", { sugar_g: 0, protein_g: 27, fiber_g: 10, sodium_mg: 600, saturated_fat_g: 3.3 });
const cmpAB = compareForSwap(chipsA, chipsB);
check("vs: at most 5 rows", cmpAB.rows.length <= 5 && cmpAB.rows.length >= 3);
check("vs: seed oil row when only one side has them", cmpAB.rows.some((r) => r.key === "seedOils" && r.winner === "alternative"));
check("vs: honest loss kept (sodium goes to the scanned product)", cmpAB.rows.some((r) => r.key === "sodium_mg" && r.winner === "scanned"));
check("vs: summary names the loss", swapComparisonSummary(cmpAB, "Lay's") === `Wins ${cmpAB.alternativeWins} of ${cmpAB.rows.length}. Lay's is better on sodium.`);
check("vs: identical products have no rows", compareForSwap(chipsA, chipsA).rows.length === 0);
const servingBasis = prod("X", "oats", { protein_g: 5 }, { nutrition_basis: "per_serving", serving_g: 50 });
check("vs: per-serving nutrition converted to per 100 g", nutritionPer100g(servingBasis)?.protein_g === 10);
check("vs: per-serving without a serving size isn't compared", nutritionPer100g(prod("X", "oats", { protein_g: 5 }, { nutrition_basis: "per_serving" })) === null);
const tiny = compareForSwap(prod("A", "oats", { sugar_g: 5 }), prod("B", "oats", { sugar_g: 5.5 }));
check("vs: tiny differences aren't shown", tiny.rows.length === 0);
const sugary = compareForSwap(prod("A", "oil, sugar, salt", { sugar_g: 3.3 }), prod("B", "avocado oil, vinegar", { sugar_g: 0 }));
check("vs: sugar and added sugar aren't both shown", sugary.rows.filter((r) => r.key === "sugar_g" || r.key === "addedSugar").length === 1);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
