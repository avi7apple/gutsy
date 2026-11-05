/** Run: npx tsx test-catalog-gates.ts */
import fs from "node:fs";
import { BAKING_COCOA, CHILD, isReadableEnglish as raw, prettyBrand } from "./scripts/catalog-gates";
import bakedJson from "./lib/alternative-seeds/baked-products.json";
// Uses the lexicon learned from the real US export (built by the catalog script).
const LEX_PATH = "scripts/.cache/ingredient-lexicon.json";
const lexicon = fs.existsSync(LEX_PATH) ? new Set<string>(JSON.parse(fs.readFileSync(LEX_PATH, "utf8"))) : undefined;
if (!lexicon) console.log("NOTE: no lexicon yet — run the catalog build first; OCR checks need it.");
const isReadableEnglish = (t: string) => raw(t, lexicon);
let failures = 0;
const check = (l: string, ok: boolean) => { console.log(`${ok ? "PASS" : "FAIL"}  ${l}`); if (!ok) failures++; };
// Real garbage from the audit
check("Otis OCR garbage rejected", !isReadableEnglish("eon uos amuffin ( otat carbnfy dletary fiber at 1 5g po"));
check("StarKist OCR garbage rejected", !isReadableEnglish("LIGHT TUNA, WAVEGETABLE Fa On (0% DV), Trans Fat 0g, PR"));
check("Starbucks lot-code garbage rejected", !isReadableEnglish("06.01.2027 1605:09 151 Mocha Bada a base di latte con c"));
check("French label rejected", !isReadableEnglish("riz, sucre, sel, extrait de malt d'orge, niacine"));
check("German label rejected", !isReadableEnglish("Vollkorn - Hartweizengrieß, Wasser."));
check("Portuguese label rejected", !isReadableEnglish("Batata, óleo composto de milho, canola e girassol e sal"));
// Real good labels must pass
check("Horizon milk passes", isReadableEnglish("Grade a organic milk, vitamin d3."));
check("Kettle chips passes", isReadableEnglish("Potatoes, safflower and/or sunflower oil, sea salt"));
check("Long US label passes", isReadableEnglish("ENRICHED WHEAT FLOUR (FLOUR, NIACIN, REDUCED IRON, THIAMIN MONONITRATE, RIBOFLAVIN, FOLIC ACID), SUGAR, PALM OIL, CORN SYRUP, SALT"));
check("Lakewood juice passes", isReadableEnglish("Organic Carrot Juice, Organic Lemon Juice."));
check("Plain name passes", isReadableEnglish("Organic Rolled Oats"));
check("CHILD flags Gerber", CHILD.test("Oatmeal Cereal Gerber"));
check("CHILD ignores adult", !CHILD.test("Honey Nut Cheerios General Mills"));
check("BAKING_COCOA flags cocoa powder", BAKING_COCOA.test("Cocoa 100% Cacao Natural Unsweetened"));
check("CHILD flags HappyBaby", CHILD.test("HappyBaby Clearly Crafted"));
check("CHILD flags Loco Bebê", CHILD.test("Loco Bebê Banana Mango"));
check("BAKING flags cacao powder", BAKING_COCOA.test("Organic Cacao Powder"));
check("BAKING_COCOA ignores dark chocolate", !BAKING_COCOA.test("Simple Dark Chocolate"));
check("prettyBrand: possessive slug", prettyBrand("toby-s") === "Toby's");
check("prettyBrand: mid-name possessive", prettyBrand("let-s-do-organic") === "Let's Do Organic");
check("prettyBrand: leading number kept", prettyBrand("365-whole-foods-market") === "365 Whole Foods Market");
check("prettyBrand: readable brand unchanged", prettyBrand("Primal Kitchen") === "Primal Kitchen");
check("prettyBrand: lowercase name title-cased", prettyBrand("365 whole foods market") === "365 Whole Foods Market");
check("prettyBrand: known casing", prettyBrand("belgioioso") === "BelGioioso");
const slugBrands = Object.values(bakedJson as Record<string, { brand?: string }>).filter((r) => r.brand && prettyBrand(r.brand) !== r.brand);
check(`no baked record shows a slug brand (${slugBrands.map((r) => r.brand).join(", ")})`, slugBrands.length === 0);
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures ? 1 : 0);
