#!/usr/bin/env node
/**
 * Build category seed metadata from bundled retailer catalog (no network).
 * Usage: node scripts/build-category-seeds-from-catalog.mjs
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const CATALOG_PATH = path.join(ROOT, "lib/discover-retailer-catalog.ts");
const OUT_PATH = path.join(ROOT, "lib/discover-category-seeds.ts");

const CATEGORY_PICKS = {
  "cereals-breakfast": [
    ["0038000198410", "All-Bran Original", "Kellogg's"],
    ["0041192102110", "Raisin Bran", "Kellogg's"],
    ["0041192102394", "Frosted Mini-Wheats", "Kellogg's"],
    ["0038000265013", "Rice Krispies Treats", "Kellogg's"],
    ["0038000001208", "Toasted Rice Cereal", "Kellogg's"],
    ["099482439040", "Morning O's", "365 by Whole Foods"],
    ["4099100031065", "Crispy Oats Cereal", "Millville"],
    ["646670535345", "Cocoa Crisps", "Sprouts"],
    ["085239045893", "French Vanilla Almond Granola", "Good & Gather"],
    ["0011110079305", "Instant Oatmeal", "Simple Truth Organic"],
  ],
  "snacks-chips": [
    ["0028400090896", "Nacho Cheese Tortilla Chips", "Doritos"],
    ["0028400090858", "Cheddar & Sour Cream Puffs", "Cheetos"],
    ["0028400008839", "Nacho Cheese Tortilla Chips", "Doritos"],
    ["0028400516464", "Restaurant Style Tortilla Chips", "Tostitos"],
    ["0028400147408", "Classic Potato Chips", "Lay's"],
    ["00614207", "Rolled Corn Tortilla Chips", "Trader Joe's"],
    ["085239042687", "Yellow Corn Tortilla Chips", "Good & Gather"],
    ["4099100066692", "Wavy Potato Chips", "Clancy's"],
    ["099482471460", "Organic Blue Corn Tortilla Chips", "365 Whole Foods"],
    ["646670319198", "Organic Butter Microwave Popcorn", "Sprouts"],
  ],
  "snacks-sweet": [
    ["0044000028282", "Oreo Chocolate Sandwich Cookies", "Oreo"],
    ["0044000031930", "Chips Ahoy Chocolate Chip Cookies", "Chips Ahoy"],
    ["0044000050986", "Ritz Original Crackers", "Ritz"],
    ["0070970474088", "M&M's Milk Chocolate", "M&M's"],
    ["0022000159335", "Hershey's Milk Chocolate Bar", "Hershey's"],
    ["0038000265013", "Rice Krispies Treats", "Kellogg's"],
    ["26073378", "Chocolate Chip Cookies", "Trader Joe's"],
    ["646670313998", "Dark Chocolate Rice Cakes", "Sprouts"],
    ["00957328", "Dark Chocolate Peanut Butter Cups", "Trader Joe's"],
    ["00265270", "Dark Chocolate Covered Almonds", "Trader Joe's"],
  ],
  beverages: [
    ["0049000028911", "Coca-Cola Classic", "Coca-Cola"],
    ["0012000002304", "Pepsi Cola", "Pepsi"],
    ["0049000024685", "Sprite", "Sprite"],
    ["0012000018770", "Mountain Dew", "PepsiCo"],
    ["0012000171956", "Mountain Dew Code Red", "PepsiCo"],
    ["078742088198", "Apple 100% Juice", "Great Value"],
    ["099482454302", "Unsweetened Green Tea", "365 Everyday Value"],
    ["00745734", "Ginger Lemon Probiotic Sparkling Beverage", "Trader Joe's"],
    ["078742373591", "Cinnamon Vanilla Ground Coffee", "Great Value"],
    ["078742040370", "Purified Drinking Water", "Great Value"],
  ],
  dairy: [
    ["0036632019448", "Greek Yogurt Plain", "Chobani"],
    ["0034361482953", "Original Yogurt", "Yoplait"],
    ["0894700010137", "Medium Cheddar Cheese", "Tillamook"],
    ["646670518218", "Low-Fat Greek Yogurt Plain", "Sprouts Farmers Market"],
    ["0011110904768", "Blended Greek Yogurt", "Simple Truth"],
    ["078742369266", "Original Vanilla Low Fat Yogurt", "Great Value"],
    ["085239041475", "Mozzarella Cheese Sticks", "Good & Gather"],
    ["099482504762", "Unsalted Butter", "365 Whole Foods Market"],
    ["078742127088", "Large White Eggs", "Great Value"],
    ["00785761", "French Vanilla Ice Cream", "Trader Joe's"],
  ],
  "noodles-pasta": [
    ["0021000658831", "Spaghetti", "Barilla"],
    ["0850031990005", "Marinara Sauce", "Rao's Homemade"],
    ["0013562000043", "Elbow Macaroni", "Ronzoni"],
    ["0041789002113", "Spaghetti", "De Cecco"],
    ["0070662010037", "Instant Ramen Noodles", "Maruchan"],
    ["0071757055919", "Pad Thai Rice Noodles", "Annie Chun's"],
    ["0089686170726", "Organic Spaghetti", "Whole Foods 365"],
    ["0031146150601", "Egg Noodles", "No Yolks"],
    ["0941458000290", "Brown Rice Pasta", "Tinkyada"],
    ["078742000183", "Pasta Sauce with Meat", "Great Value"],
  ],
  "bread-bakery": [
    ["078742366906", "100% Whole Wheat Bread", "Great Value"],
    ["0011110084804", "100% Whole Wheat Bread", "Kroger"],
    ["00001526", "San Francisco Sourdough Bread", "Trader Joe's"],
    ["646670523946", "Organic Artisan Sourdough Boule", "Sprouts"],
    ["4099100253092", "Graintastic Bread", "Simply Nature"],
    ["00133036", "Whole Grain Bread", "Trader Joe's"],
    ["099482473808", "Flour Tortillas", "365 Whole Foods Market"],
    ["085239042687", "Yellow Corn Tortilla Chips", "Good & Gather"],
    ["00964289", "Fiberful Granola Bars", "Trader Joe's"],
    ["078742072531", "Honey Graham Crackers", "Great Value"],
  ],
  "condiments-sauces": [
    ["0013000001243", "Tomato Ketchup", "Heinz"],
    ["0013000006057", "Yellow Mustard", "Heinz"],
    ["0013000004640", "Sweet Relish", "Heinz"],
    ["0041500000251", "Original BBQ Sauce", "Sweet Baby Ray's"],
    ["0027000381434", "Original Ranch Dressing", "Hidden Valley"],
    ["00558600", "Organic Ketchup", "Trader Joe's"],
    ["0011110029553", "Tomato Ketchup", "Simple Truth Organic"],
    ["078742228983", "Light Buttermilk Ranch Dressing", "Great Value"],
    ["099482469542", "Organic Ranch Dressing", "365 Whole Foods Market"],
    ["646670314742", "Organic Soy Sauce", "Sprouts"],
  ],
  spreads: [
    ["0051500040423", "Creamy Peanut Butter", "Skippy"],
    ["0041800501502", "Creamy Peanut Butter", "Jif"],
    ["0084380957444", "Nutella Hazelnut Spread", "Nutella"],
    ["4099100333985", "Creamy Peanut Butter", "Simply Nature"],
    ["646670311062", "Organic Peanut Butter", "Sprouts"],
    ["0011110119438", "Creamy Almond Butter", "Simple Truth"],
    ["085239044865", "Organic Strawberry Fruit Spread", "Good & Gather"],
    ["194346196845", "Dry Roasted Peanuts", "Great Value"],
    ["00592482", "Classic Hummus", "Trader Joe's"],
    ["085239047330", "Roasted Artichoke & Spinach Hummus", "Good & Gather"],
  ],
  "frozen-foods": [
    ["0655122201745", "Chocolate Chip Cookie Dough Ice Cream", "Ben & Jerry's"],
    ["0096619031955", "Lasagna with Meat Sauce", "Stouffer's"],
    ["0071921214579", "Pepperoni Pizza", "Hot Pockets"],
    ["0072180632449", "Chicken Pot Pie", "Marie Callender's"],
    ["0028029088816", "Steamfresh Mixed Vegetables", "Birds Eye"],
    ["085239002100", "All Natural Frozen Beef Patties", "Good & Gather"],
    ["00785761", "French Vanilla Ice Cream", "Trader Joe's"],
    ["00991421", "Chicken Tikka Masala", "Trader Joe's"],
    ["078742007908", "Homestyle Vanilla Ice Cream", "Great Value"],
    ["00534413", "Hold the Cone Vanilla", "Trader Joe's"],
  ],
  "canned-foods": [
    ["0051000012616", "Condensed Tomato Soup", "Campbell's"],
    ["0051000121141", "Chicken Noodle Soup", "Campbell's"],
    ["0051000132796", "Cream of Mushroom Soup", "Campbell's"],
    ["0041196010121", "Cinnamon Toast Crunch Cereal", "General Mills"],
    ["4099100013177", "Black Beans", "Simply Nature"],
    ["0011110121189", "Organic Black Beans", "Simple Truth Organic"],
    ["085239095546", "Low Sodium Black Beans", "Good & Gather"],
    ["646670310270", "Organic Black Beans", "Sprouts"],
    ["078742033587", "Chicken Broth", "Great Value"],
    ["4099100021608", "Thick & Chunky Salsa", "Simply Nature"],
  ],
  "meat-protein": [
    ["0021000241011", "Original Bologna", "Oscar Mayer"],
    ["0854837006151", "Original Bacon", "Smithfield"],
    ["0853016002076", "Deli Turkey Breast", "Hillshire Farm"],
    ["0856584004763", "Classic Franks", "Ball Park"],
    ["0039000086639", "Original Breakfast Sausage", "Jimmy Dean"],
    ["085239002100", "All Natural Frozen Beef Patties", "Good & Gather"],
    ["00991421", "Chicken Tikka Masala", "Trader Joe's"],
    ["078742127088", "Large White Eggs", "Great Value"],
    ["085239041475", "Mozzarella Cheese Sticks", "Good & Gather"],
    ["194346196845", "Dry Roasted Peanuts", "Great Value"],
  ],
  "protein-bars-supplements": [
    ["0857777004195", "Dark Chocolate Nuts & Sea Salt Bar", "Kind"],
    ["0857777004232", "Peanut Butter Dark Chocolate Bar", "Kind"],
    ["0722252101204", "Chocolate Chip Energy Bar", "Clif Bar"],
    ["0850004554869", "Chocolate Brownie Protein Bar", "Quest"],
    ["0857111004232", "Chocolate Peanut Butter Bar", "RXBAR"],
    ["0888849000012", "Whey Protein Powder", "Optimum Nutrition"],
    ["00964289", "Fiberful Granola Bars", "Trader Joe's"],
    ["085239045893", "French Vanilla Almond Granola", "Good & Gather"],
    ["078742365466", "Oats & Honey Granola", "Great Value"],
    ["0011110141149", "Oats & Honey Granola", "Simple Truth Organic"],
  ],
  "baby-food": [
    ["0015000070212", "Banana Puree", "Gerber"],
    ["0015000045203", "Sweet Potato Puree", "Gerber"],
    ["0015000070519", "Apple Puree", "Gerber"],
    ["0819573011753", "Organic Apple & Spinach Pouch", "Happy Baby"],
    ["0070074559582", "Organic Pear Pouch", "Plum Organics"],
    ["0810003512666", "Whole Grain Oatmeal Cereal", "Beech-Nut"],
    ["0810003512642", "Sweet Potato & Corn", "Beech-Nut"],
    ["0850045238001", "Organic Apple Pouch", "Earth's Best"],
    ["0052159701161", "Stage 2 Carrots", "Gerber"],
    ["0681131152747", "Organic Banana Pouch", "Happy Baby"],
  ],
  "pet-food": [
    ["025110015707", "Dog Chow Complete Adult", "Purina"],
    ["002551001570", "Adult Complete Nutrition", "Pedigree"],
    ["071590000030", "Friskies Wet Cat Food", "Purina"],
    ["018000052015", "Fancy Feast Wet Cat Food", "Purina"],
    ["009445010016", "Beneful Dry Dog Food", "Purina"],
    ["007986001015", "Meow Mix Dry Cat Food", "Meow Mix"],
    ["017800112333", "Blue Buffalo Life Protection", "Blue Buffalo"],
    ["017800112334", "Blue Buffalo Wilderness", "Blue Buffalo"],
    ["017800112335", "Blue Buffalo Basics", "Blue Buffalo"],
    ["018000052022", "Fancy Feast Classic Pate", "Purina"],
  ],
  misc: [
    ["646670316609", "Organic Virgin Coconut Oil", "Sprouts"],
    ["085239058404", "Extra Virgin Olive Oil", "Good & Gather"],
    ["0011110142061", "Italian Extra Virgin Olive Oil", "Kroger"],
    ["078742373591", "Cinnamon Vanilla Coffee", "Great Value"],
    ["078742254524", "Guacamole Dip Mix", "Great Value"],
    ["646670314742", "Organic Soy Sauce", "Sprouts"],
    ["099482469542", "Organic Ranch Dressing", "365 Whole Foods"],
    ["078742228983", "Ranch Dressing", "Great Value"],
    ["00558600", "Organic Ketchup", "Trader Joe's"],
    ["0011110029553", "Tomato Ketchup", "Simple Truth Organic"],
  ],
  additional: [
    ["00745734", "Ginger Lemon Probiotic Sparkling Beverage", "Trader Joe's"],
    ["00670104", "Organic Soy Beverage", "Trader Joe's"],
    ["099482519339", "Organic Omega-3 Trail Mix", "365 by Whole Foods"],
    ["00806657", "Freeze Dried Strawberries", "Trader Joe's"],
    ["00957328", "Dark Chocolate Peanut Butter Cups", "Trader Joe's"],
    ["00265270", "Dark Chocolate Covered Almonds", "Trader Joe's"],
    ["00534413", "Hold the Cone Vanilla", "Trader Joe's"],
    ["00991421", "Chicken Tikka Masala", "Trader Joe's"],
    ["26073378", "Chocolate Chip Cookies", "Trader Joe's"],
    ["00614207", "Rolled Corn Tortilla Chips", "Trader Joe's"],
  ],
};

function parseCatalogEntries(source) {
  const entries = {};
  const re = /"(\d+)":\s*\{[\s\S]*?"name":\s*"([^"]*)"[\s\S]*?"brand":\s*"([^"]*)"(?:[\s\S]*?"imageUrl":\s*"([^"]*)")?/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    entries[m[1]] = { barcode: m[1], name: m[2], brand: m[3], imageUrl: m[4] };
  }
  return entries;
}

function escape(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function dedupeBarcodes(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (seen.has(item.barcode)) continue;
    seen.add(item.barcode);
    out.push(item);
    if (out.length >= 10) break;
  }
  return out;
}

function main() {
  const catalogSource = fs.readFileSync(CATALOG_PATH, "utf8");
  const catalog = parseCatalogEntries(catalogSource);

  const blocks = [];
  for (const [groupId, picks] of Object.entries(CATEGORY_PICKS)) {
    const products = dedupeBarcodes(
      picks.map(([barcode, name, brand]) => {
        const hit = catalog[barcode];
        return {
          barcode,
          name: hit?.name && hit.name !== "Store brand product" ? hit.name : name,
          brand: hit?.brand || brand,
          imageUrl: hit?.imageUrl,
        };
      }),
    );

    while (products.length < 10) {
      products.push({
        barcode: `00000000000${products.length}`,
        name: "Placeholder",
        brand: "Unknown",
      });
    }

    const lines = products.map((p) => {
      const parts = [
        `      barcode: "${p.barcode}"`,
        `      name: "${escape(p.name)}"`,
        `      brand: "${escape(p.brand)}"`,
      ];
      if (p.imageUrl) parts.push(`      imageUrl: "${escape(p.imageUrl)}"`);
      return `    {\n${parts.join(",\n")},\n    }`;
    });

    blocks.push(`  "${groupId}": [\n${lines.join(",\n")}\n  ]`);
  }

  const file = `/**
 * Curated US household products per Discover category (10 per group).
 * Bundled metadata + images — no live OFF lookup required for display.
 */

export const DISCOVER_CATEGORY_PRODUCT_COUNT = 10;

export type CategoryCuratedProduct = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
};

const CATEGORY_PRODUCTS: Record<string, CategoryCuratedProduct[]> = {
${blocks.join(",\n")}
};

export function getDiscoverCategoryProducts(groupId: string): CategoryCuratedProduct[] {
  return (CATEGORY_PRODUCTS[groupId] ?? []).slice(0, DISCOVER_CATEGORY_PRODUCT_COUNT);
}

/** @deprecated */
export function getDiscoverCategoryProductBarcodes(groupId: string): string[] {
  return getDiscoverCategoryProducts(groupId).map((p) => p.barcode);
}

/** @deprecated */
export function getDiscoverCategoryStapleBarcodes(groupId: string): string[] {
  return getDiscoverCategoryProductBarcodes(groupId);
}
`;

  fs.writeFileSync(OUT_PATH, file);
  console.log(`Wrote ${OUT_PATH}`);
}

main();
