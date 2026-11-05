/**
 * Which representative photo a recall gets when no real photo of the product
 * exists. Pure (no React Native) so it can be tested in Node. Order matters:
 * more specific rules first ("ice cream bar" before "bar", "cheese popcorn"
 * before "cheese").
 */
import type { BrandReport } from "@/lib/product-recalls";

export const RECALL_PHOTO_CATEGORIES = [
  "ice-cream-bar", "ice-cream", "popcorn", "pizza", "sprouts", "cookies", "donuts", "gummies", "candy",
  "chocolate", "caviar", "cheese", "milk", "drink", "supplement", "powder", "ginseng", "sugar", "bread",
  "seafood", "fish", "chicken", "meat", "eggs", "nuts", "berries", "mango", "peppers", "salsa", "dressing",
  "pasta", "oil", "spice", "vegetables", "snack", "grocery",
] as const;
export type RecallPhotoCategory = (typeof RECALL_PHOTO_CATEGORIES)[number];

const RULES: [RegExp, RecallPhotoCategory][] = [
  [/ice cream bar|ice cream sandwich|frozen (?:dessert )?bar/i, "ice-cream-bar"],
  [/ice cream|gelato|frozen dessert|sorbet|frozen yogurt/i, "ice-cream"],
  [/popcorn/i, "popcorn"],
  [/pizza/i, "pizza"],
  [/sprout|alfalfa|microgreen/i, "sprouts"],
  [/cookie|biscuit|cracker/i, "cookies"],
  [/donut|doughnut/i, "donuts"],
  [/gum ?drop|gumm|edible|jelly|fruit snack/i, "gummies"],
  [/candy|confection|lollipop|toffee|mint/i, "candy"],
  [/chocolate/i, "chocolate"],
  [/caviar|roe\b/i, "caviar"],
  [/cheese|fromage|queso|brie|cheddar|pecorino|mozzarella|parmesan/i, "cheese"],
  [/\bmilk\b|yogurt|kefir|cream\b|latte/i, "milk"],
  [/beverage|drink|soda|juice|\bwater\b|\btea\b|coffee|kombucha|gatorade|lemonade/i, "drink"],
  [/powder|collagen|protein|peptide/i, "powder"],
  [/capsule|tablet|softgel|supplement|sachet|enhancement|vitamin/i, "supplement"],
  [/ginseng|herb|root\b/i, "ginseng"],
  [/sugar|syrup|honey/i, "sugar"],
  [/bread|roll|bun|bagel|cake|muffin|pastr|bakery|croissant|tortilla|pie\b|pastel/i, "bread"],
  [/shrimp|crab|lobster|oyster|clam|scallop|seafood|sashimi/i, "seafood"],
  [/fish|salmon|tuna|cod|halibut|flounder/i, "fish"],
  [/chicken|turkey|poultry/i, "chicken"],
  [/beef|pork|sausage|jerky|meat|ham\b|bacon|salami|pepperoni/i, "meat"],
  [/\beggs?\b/i, "eggs"],
  [/peanut|almond|cashew|walnut|pistachio|\bnuts?\b|nut butter/i, "nuts"],
  [/berr|strawberr|blueberr|raspberr|cherr/i, "berries"],
  [/mango|papaya|pineapple|fruit/i, "mango"],
  [/dressing|sauce|dip\b|mayo|ketchup|mustard|vinaigrette/i, "dressing"],
  [/jalape|pepper(?!oni)|chili|peperoncini/i, "peppers"],
  [/salsa|pico de gallo|guacamole/i, "salsa"],
  [/pasta|fettuccine|noodle|spaghetti|macaroni|ravioli/i, "pasta"],
  [/\boil\b/i, "oil"],
  [/spice|seasoning|cinnamon|cumin|paprika|turmeric|salt\b|fennel/i, "spice"],
  [/vegetable|salad|lettuce|spinach|kale|onion|tomato|cucumber|celery|carrot|broccoli/i, "vegetables"],
  [/chip|crisp|snack|pretzel/i, "snack"],
];

/** Product-name part of the FDA text only — never the ingredient list. */
function productText(description: string): string {
  return (description.split(/ingredients?\s*:|;|,\s*packaged|\bpackaged\b/i)[0] ?? "").slice(0, 200);
}

export function recallPhotoCategory(report: Pick<BrandReport, "details">): RecallPhotoCategory {
  const text = productText(report.details.productDescription) || report.details.productDescription;
  for (const [pattern, category] of RULES) if (pattern.test(text)) return category;
  return "grocery";
}
