/** Pure-logic checks for the recall detail helpers, using real FDA records. Run: npx tsx test-recall-detail.ts */
import {
  checkLot, classLevel, compareProduct, formatRecallDate, normalizeCode, parseDistribution, parseLots,
  parseQuantity, plainHeadline, reasonKind, sameFirm, sentenceCase, splitProducts,
} from "@/lib/recall-detail-model";

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail !== undefined ? `  → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}

// --- Real: PepsiCo Gatorade 28 oz, H-0009-2027 ------------------------------------------------
const GATORADE_CODES = "Lot 091026 DL - JUN 07 27; Lot 091126 DL - JUN 08 27; Lot 072226 DT - APR 18 27; Lot 072426 TL - APR 20 27; Lot 073126 TL - APR 27 27";
const lots = parseLots(GATORADE_CODES);
check("lots: five parsed, reliable", lots.lots.length === 5 && lots.reliable, lots);
check("lots: code without the 'Lot' prefix", lots.lots[0].code === "091026 DL", lots.lots[0]);
check("lots: note kept as written", lots.lots[0].note === "JUN 07 27", lots.lots[0]);
check("check: exact lot matches", checkLot("091026 DL", GATORADE_CODES) === "match");
check("check: spacing and case do not matter", checkLot("091026dl", GATORADE_CODES) === "match" && checkLot("091026-dl", GATORADE_CODES) === "match");
check("check: lot digits without the suffix still match", checkLot("091026", GATORADE_CODES) === "match");
check("check: a different lot is not on the list", checkLot("101526 DL", GATORADE_CODES) === "no-match");
check("check: too short to judge", checkLot("09", GATORADE_CODES) === "too-short");

// --- Real: Mars Combos F-2167-2016 -------------------------------------------------------------
const MARS_CODES = "614AAALB01  614ABALB01  614ACALB01  614BAALB01        Best before 4/2017";
const mars = parseLots(MARS_CODES);
check("mars: four lots, the best-before phrase is not a lot", mars.lots.length === 4, mars.lots.map((l) => l.code));
check("mars: best-before kept as a note", Boolean(mars.lots[0].note?.toLowerCase().includes("best before")), mars.lots[0]);
check("mars: lot matches", checkLot("614ACALB01", MARS_CODES) === "match");
check("mars: other lot does not", checkLot("614ZZZLB01", MARS_CODES) === "no-match");

// --- Vague text must never produce a verdict ----------------------------------------------------
for (const vague of ["", "N/A", "All lots", "All products sold in 2026", "See website for details", "None"]) {
  check(`vague '${vague}': unknown`, checkLot("091026 DL", vague) === "unknown" && !parseLots(vague).reliable);
}

// --- Distribution -------------------------------------------------------------------------------
const GATORADE_DIST = "AK, AL, AR, AZ, CA, CO, FL, GA, HI, IA, ID, IL, IN, KS, KY, LA, MI, MN, MO, MS, NC, ND, NE, NJ, NM, NV, NY, OH, OK, PA, SC, SD, TN, TX, UT, WA, WI";
const dist = parseDistribution(GATORADE_DIST);
check("distribution: all 37 states found", dist.states.length === 37, dist.states.length);
check("distribution: includes ambiguous codes in a list (IN, OK, HI, LA, OH)", ["IN", "OK", "HI", "LA", "OH"].every((s) => dist.states.includes(s)));
check("distribution: absent states are absent", !dist.states.includes("OR") && !dist.states.includes("ME") && !dist.states.includes("MT"));
check("distribution: nationwide", parseDistribution("Nationwide; Foreign").nationwide && parseDistribution("Nationwide; Foreign").international);
check("distribution: full names", parseDistribution("California, New York and West Virginia").states.join() === "CA,NY,WV", parseDistribution("California, New York and West Virginia").states);
check("distribution: prose words are not states", parseDistribution("Distributed to retailers IN the region, OR direct to consumers").states.length === 0, parseDistribution("Distributed to retailers IN the region, OR direct to consumers").states);
check("distribution: empty", parseDistribution("").states.length === 0 && !parseDistribution("").nationwide);

// --- Products and quantity ---------------------------------------------------------------------
const GATORADE_DESC = "28 oz. Gatorade Lemon Lime, Gatorade Lemon Lime Zero, Gatorade Orange, and Gatorade Orange Zero.";
const products = splitProducts(GATORADE_DESC);
check("products: four flavors", products.length === 4 && products[3] === "Gatorade Orange Zero", products);
check("products: a single product with 'and' and a package note is not split", splitProducts("Made Fresh brand Black Bean and Corn Salad; 5lb white plastic tub").length === 0);
check("products: one long line is not split", splitProducts("COMBOS CHEDDAR CHEESE CRACKER - Net Wt. 6.30 oz (178.6 g) Mars Chocolate North America, LLC Hackettstown, NJ 07840-1503 USA UPC 41419420072").length === 0);
check("quantity: cases", parseQuantity("122,021 Cases (28 oz.)")?.value === "122,021" && parseQuantity("122,021 Cases (28 oz.)")?.unit === "cases");
check("quantity: none", parseQuantity("Unknown") === null);

// --- Wording -------------------------------------------------------------------------------------
check("kind: yellow dyes", reasonKind("Undeclared Yellow No. 6 and/or Yellow No. 5") === "dye");
check("kind: peanut allergen", reasonKind("potential for undeclared peanut residue") === "allergen");
check("kind: salmonella", reasonKind("potential Salmonella") === "pathogen");
check("headline: dye", plainHeadline("Undeclared Yellow No. 6 and/or Yellow No. 5") === "May contain Yellow 6 or Yellow 5 dye that isn't listed on the label.", plainHeadline("Undeclared Yellow No. 6 and/or Yellow No. 5"));
check("headline: pathogen", plainHeadline("potential Salmonella") === "May be contaminated with Salmonella.", plainHeadline("potential Salmonella"));
check("headline: undeclared allergen", plainHeadline("Undeclared milk") === "May contain milk that isn't listed on the label.", plainHeadline("Undeclared milk"));
check("headline: empty reason", plainHeadline("").length > 0);
check("class: II", classLevel("Class II") === 2 && classLevel("Class I") === 1 && classLevel("Class III") === 3 && classLevel("") === null);

// --- Is it the product you are looking at? -------------------------------------------------------
const COMBOS = "COMBOS CHEDDAR CHEESE CRACKER - Net Wt. 6.30 oz (178.6 g) Mars Chocolate North America, LLC Hackettstown, NJ 07840-1503 USA UPC 41419420072";
check("product: a Mars bar is not a Combos snack", compareProduct("mars", "Mars", COMBOS) === "different");
check("product: Combos is Combos", compareProduct("Combos Cheddar Cheese Cracker", "Combos", COMBOS) === "same");
const HOLSUM = "Holsum Spinach Flour Tortillas Large, 8 count (20 oz.)    UPC: 810023430629, packaged in a plastic bag";
check("product: a recall's own (truncated) description is the same product", compareProduct(HOLSUM.slice(0, 80), "Holsum De Puerto Rico", HOLSUM, "Holsum De Puerto Rico, Inc.") === "same");
check("product: Gatorade lemon lime is part of the Gatorade recall", compareProduct("Gatorade Lemon Lime", "Gatorade", GATORADE_DESC) === "same");
check("product: Honey Nut Cheerios matches a Cheerios recall", compareProduct("Honey Nut Cheerios", "General Mills", "Cheerios Honey Nut Cereal 10.8 oz box") === "same");
check("product: Cheerios does not match a Lucky Charms recall", compareProduct("Cheerios", "General Mills", "Lucky Charms Marshmallow Cereal 10.5 oz") === "different");
check("product: Oreo matches an Oreo recall, not a Chips Ahoy one", compareProduct("Cadbury Original Oreo", "Cadbury", "OREO Chocolate Sandwich Cookies 14.3 oz") === "same" && compareProduct("Cadbury Original Oreo", "Cadbury", "Chips Ahoy Chewy Cookies 13 oz") === "different");
const MNMS = "Mars Chocolate North America Milk Chocolate M & M's Net Wt. 3.40 oz packed in a brown, 3 inch x 6.5 inch cardboard box";
check("product: a Mars bar is not an M&M's recall just because the company name opens the text", compareProduct("Mars", "Mars", MNMS, "Mars Chocolate North America") === "different");
check("product: a real Mars bar recall still matches", compareProduct("Mars", "Mars", "Mars Bar Milk Chocolate Net Wt. 1.76 oz", "Mars Chocolate North America") === "same");
check("product: M&M's matches an M&M's recall", compareProduct("M&M's Milk Chocolate", "Mars", MNMS, "Mars Chocolate North America") === "same");
const WELLS = 'Plastic 1-gallon clear pail blue label which reads in part as "BLUE RIBBON CLASSICS FRENCH VANILLA, MFD. BY WELLS ENTERPRISES, INC. D/B/A WELLS DAIRY, INC., P.O. BOX 1310 LE MARS, IA 51031';
check("product: a city in the maker's address (Le Mars) is not the product", compareProduct("Mars", "Mars", WELLS, "Wells Enterprises, Inc.") === "different");
check("product: a maker's city after the company name is not the product", compareProduct("Mars", "Mars", "Vanilla Frozen Yogurt, 3 GAL, Wells Enterprises, INC dba Wells Dairy, Inc Le Mars, IA 51031, UPC: 00070640022144", "Wells Enterprises, Inc.") === "different");
check("product: unknown name gives no verdict", compareProduct("", "Mars", COMBOS) === "unknown");

// --- Companies -----------------------------------------------------------------------------------
check("firm: same company, different suffix", sameFirm("Made Fresh Salads Inc", "Made Fresh Salads, LLC"));
check("firm: unrelated companies", !sameFirm("Made Fresh Salads Inc", "Refresco Beverages Us") && !sameFirm("Made Fresh Salads Inc", "Holsum Spinach Flour"));
check("firm: PepsiCo variants", sameFirm("Pepsico Inc", "PepsiCo, Inc.") && !sameFirm("Pepsico Inc", "The Quaker Oats Co."));
check("firm: shared brand word counts", sameFirm("Mars Chocolate North America", "Mars Inc"));
check("firm: one common word is not enough", !sameFirm("Made Fresh Salads Inc", "Taylor Fresh Foods"));
check("firm: empty never matches", !sameFirm("", "Mars Inc") && !sameFirm("Mars Inc", undefined));

check("case: all caps is softened, mixed case untouched", sentenceCase("COMBOS CHEDDAR CHEESE CRACKER") === "Combos cheddar cheese cracker" && sentenceCase("Gatorade Lemon Lime") === "Gatorade Lemon Lime" && sentenceCase("ABC") === "ABC");

// --- Dates --------------------------------------------------------------------------------------
check("date: iso", formatRecallDate("2026-09-25") === "Sep 25, 2026" && formatRecallDate("20260925") === "Sep 25, 2026");
check("date: unchanged when unreadable", formatRecallDate("soon") === "soon" && formatRecallDate("") === "");
check("normalize", normalizeCode(" 091026-dl ") === "091026DL");

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nAll checks passed.");
