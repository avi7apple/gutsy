/**
 * On-device Photo mode: the words the phone reads off a package → the reading
 * and the US match. The line boxes below are shaped like Apple Vision's output
 * for real package fronts (sizes are a share of the photo height).
 * Run: npm run -s test:photo-on-device
 */
import { formatLinesForAi, hasEnoughPackageText, rawTextQueries, RecentPackages, usefulLines, type TextLine } from "@/lib/photo-text";
import { matchPackageText } from "@/lib/photo-on-device";
import type { ProductInfo } from "@/lib/product-lookup";
import type { InstantProductFrame } from "@/types/scan";

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail !== undefined ? `  → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}
const line = (text: string, height: number, y = 0.5, confidence = 0.9): TextLine => ({
  text,
  height,
  y,
  confidence,
  x: 0.1,
  width: 0.6,
});
const hit = (barcode: string, brand: string, name: string): ProductInfo =>
  ({
    barcode,
    brand,
    name,
    imageUrl: `https://images.openfoodfacts.org/images/products/${barcode}/front_en.1.400.jpg`,
    nutrition: {},
    source: "openfoodfacts",
  }) as ProductInfo;

const goldfish = [
  line("Pepperidge Farm", 0.03, 0.08),
  line("Goldfish", 0.13, 0.2),
  line("Baked Snack Crackers", 0.035, 0.34),
  line("CHEDDAR", 0.06, 0.42),
  line("Made with Real Cheese", 0.022, 0.6),
  line("NET WT 6.6 OZ (187g)", 0.02, 0.92),
  line("0g TRANS FAT", 0.018, 0.88),
  line("Goldfish", 0.13, 0.2), // Vision sometimes repeats a line
];

// Which lines matter
{
  const u = usefulLines(goldfish).map((l) => l.text);
  check("biggest print first", u[0] === "Goldfish", u);
  check("weight and nutrition lines dropped", !u.some((t) => /NET WT|TRANS FAT/.test(t)), u);
  check("repeated line kept once", u.filter((t) => t === "Goldfish").length === 1, u);
}

// Enough text to skip the photo?
check("package front → enough text", hasEnoughPackageText(goldfish));
check("nothing read → not enough", !hasEnoughPackageText([]));
check("only small print (counter, receipt edge) → not enough", !hasEnoughPackageText([line("Thank you for shopping", 0.012)]));
check("unsure guesses → not enough", !hasEnoughPackageText([line("Gldfsh", 0.1, 0.5, 0.1)]));
check("only a number → not enough", !hasEnoughPackageText([line("12 OZ", 0.08)]));

// What goes to the AI and to the early searches
{
  const text = formatLinesForAi(goldfish);
  check("AI gets sizes, biggest first", text.startsWith("Goldfish [size 13]\nCHEDDAR [size 6]"), text);
  const q = rawTextQueries(goldfish);
  check("early searches: two biggest lines, alone and together", JSON.stringify(q) === JSON.stringify(["Goldfish", "CHEDDAR", "Goldfish CHEDDAR"]), q);
}

// Remembering packages
{
  const r = new RecentPackages<string>(20, 60_000);
  r.remember(goldfish, "goldfish", 0);
  check("same package again → remembered", r.find(goldfish.slice(0, 5), 1_000) === "goldfish");
  const cheezit = [line("Cheez-It", 0.12), line("Original", 0.05), line("Baked Snack Crackers", 0.035)];
  check("different package → not remembered", r.find(cheezit, 1_000) === null);
  check("forgotten after it expires", r.find(goldfish, 61_000) === null);
}

// The whole step, with fake AI and search
async function main() {
  const reading: InstantProductFrame = { is_product: true, brand: "Pepperidge Farm", product_name: "Goldfish", variant: "Cheddar" };
  const calls = { read: 0, search: 0, find: 0 };
  const deps = {
    readText: async () => {
      calls.read++;
      return reading;
    },
    searchHits: async () => {
      calls.search++;
      return [hit("1", "Pepperidge Farm", "Goldfish Cheddar Baked Snack Crackers"), hit("2", "Pepperidge Farm", "Goldfish Pretzel")];
    },
    findMatch: async () => {
      calls.find++;
      return { best: null, others: [] };
    },
  };
  const first = await matchPackageText(goldfish, deps);
  check("early search hits ranked by the AI reading", first.source === "early_search" && first.match?.best?.barcode === "1", first);
  check("no second search when the early hits fit", calls.find === 0, calls);

  const again = await matchPackageText(goldfish, deps);
  check("same box again → no AI, no search", again.source === "recent" && calls.read === 1 && calls.search === 1, { again, calls });

  const screen = await matchPackageText([line("Settings", 0.08), line("Wi-Fi Bluetooth", 0.04)], {
    ...deps,
    readText: async () => ({ is_product: false, product_name: "" }),
  });
  check("words that aren't a package → not a product", screen.source === "not_a_product" && !screen.match?.best, screen);

  const cheerios = [line("Cheerios", 0.12), line("General Mills", 0.03), line("Toasted Whole Grain Oat Cereal", 0.03)];
  let found = 0;
  const fallback = await matchPackageText(cheerios, {
    readText: async () => ({ is_product: true, brand: "General Mills", product_name: "Cheerios" }),
    searchHits: async () => [hit("9", "Heinz", "Tomato Ketchup")],
    findMatch: async () => {
      found++;
      return { best: hit("3", "General Mills", "Cheerios"), others: [] };
    },
  });
  check("early hits don't fit → searches again with the AI reading", fallback.source === "search" && found === 1 && fallback.match?.best?.barcode === "3", fallback);

  const offline = await matchPackageText([line("Oreo", 0.12), line("Chocolate Sandwich Cookies", 0.04)], {
    readText: async () => ({ is_product: true, brand: "Oreo", product_name: "Chocolate Sandwich Cookies" }),
    searchHits: async () => {
      throw new Error("offline");
    },
    findMatch: async () => {
      throw new Error("offline");
    },
  });
  check("no network → match is null (search failed), not 'not found'", offline.match === null, offline);

  console.log(failures ? `\n${failures} failed` : "\nAll passed");
  process.exitCode = failures ? 1 : 0;
}
void main();
