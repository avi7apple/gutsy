#!/usr/bin/env node
/**
 * Batch-download AI food thumbnails for curated menu items.
 * Uses Pollinations image API (no API key). Skips files that already exist.
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "assets/images/menu-items");

const STYLE =
  "professional food photography, single dish centered, soft neutral background, appetizing, square crop, no text, no logo, no watermark, restaurant menu app thumbnail";

const ITEMS = [
  // chipotle
  ["chipotle", "chicken-bowl", "chipotle chicken burrito bowl with rice beans chicken salsa"],
  ["chipotle", "chicken-burrito", "chicken burrito wrapped in flour tortilla with rice and beans"],
  ["chipotle", "steak-bowl", "steak burrito bowl with rice fajita veggies and salsa"],
  ["chipotle", "carnitas-bowl", "carnitas pork burrito bowl with rice and beans"],
  ["chipotle", "veggie-bowl", "veggie tofu sofritas burrito bowl with guacamole"],
  ["chipotle", "chicken-tacos", "three crispy chicken tacos with salsa"],
  ["chipotle", "chips-guac", "tortilla chips with guacamole bowl"],
  ["chipotle", "barbacoa-burrito", "barbacoa beef burrito with rice and beans"],
  // mcdonalds
  ["mcdonalds", "big-mac", "big mac double burger with special sauce"],
  ["mcdonalds", "quarter-pounder-cheese", "quarter pounder cheeseburger"],
  ["mcdonalds", "mcchicken", "crispy chicken sandwich with lettuce mayo"],
  ["mcdonalds", "chicken-mcnuggets-10", "chicken nuggets in box with sauce"],
  ["mcdonalds", "medium-fries", "medium french fries fast food"],
  ["mcdonalds", "egg-mcmuffin", "egg mcmuffin breakfast sandwich"],
  ["mcdonalds", "filet-o-fish", "fish filet sandwich with tartar sauce"],
  ["mcdonalds", "apple-slices", "fresh apple slices snack pouch"],
  // starbucks
  ["starbucks", "caffe-americano-grande", "black americano coffee in white cup"],
  ["starbucks", "caffe-latte-2pct-grande", "cafe latte with foam in mug"],
  ["starbucks", "cold-brew-grande", "iced cold brew coffee in clear cup"],
  ["starbucks", "nitro-cold-brew-grande", "nitro cold brew coffee creamy cascade"],
  ["starbucks", "bacon-gruyere-egg-bites", "sous vide egg bites with bacon"],
  ["starbucks", "spinach-feta-wrap", "spinach feta egg white breakfast wrap"],
  ["starbucks", "classic-oatmeal", "oatmeal bowl with fruit and nuts"],
  ["starbucks", "butter-croissant", "golden butter croissant pastry"],
  // subway
  ["subway", "turkey-breast-footlong", "turkey sub sandwich footlong wheat bread"],
  ["subway", "rotisserie-chicken-footlong", "chicken sub sandwich footlong"],
  ["subway", "veggie-delite-6-inch", "veggie sub sandwich with fresh vegetables"],
  ["subway", "italian-bmt-6-inch", "italian BMT sub with salami pepperoni ham"],
  ["subway", "tuna-6-inch", "tuna sub sandwich"],
  ["subway", "meatball-marinara-footlong", "meatball marinara sub with cheese"],
  ["subway", "steak-cheese-6-inch", "steak and cheese sub sandwich"],
  ["subway", "egg-cheese-6-inch", "bacon egg cheese breakfast sub"],
  // chick-fil-a
  ["chick-fil-a", "chicken-sandwich", "chick fil a style chicken sandwich with pickles"],
  ["chick-fil-a", "spicy-deluxe-sandwich", "spicy chicken deluxe sandwich with cheese lettuce tomato"],
  ["chick-fil-a", "grilled-chicken-sandwich", "grilled chicken sandwich healthy"],
  ["chick-fil-a", "nuggets-8-count", "chicken nuggets eight piece"],
  ["chick-fil-a", "waffle-potato-fries-medium", "waffle cut french fries"],
  ["chick-fil-a", "cobb-salad-grilled", "cobb salad with grilled chicken"],
  ["chick-fil-a", "mac-cheese", "mac and cheese side cup"],
  ["chick-fil-a", "greek-yogurt-parfait", "greek yogurt parfait with granola berries"],
  // wendys
  ["wendys", "daves-single", "wendys style single cheeseburger"],
  ["wendys", "spicy-chicken-sandwich", "spicy crispy chicken sandwich"],
  ["wendys", "jr-bacon-cheeseburger", "junior bacon cheeseburger"],
  ["wendys", "apple-pecan-salad", "apple pecan chicken salad bowl"],
  ["wendys", "baked-potato-plain", "plain baked potato"],
  ["wendys", "chili-small", "bowl of beef chili"],
  ["wendys", "chicken-nuggets-10", "ten piece chicken nuggets"],
  ["wendys", "medium-fries", "natural cut french fries medium"],
  // popeyes
  ["popeyes", "classic-chicken-sandwich", "popeyes classic fried chicken sandwich"],
  ["popeyes", "spicy-chicken-sandwich", "spicy fried chicken sandwich"],
  ["popeyes", "tenders-3-piece", "three chicken tenders"],
  ["popeyes", "red-beans-rice-regular", "red beans and rice side"],
  ["popeyes", "coleslaw-regular", "coleslaw side cup"],
  ["popeyes", "mashed-potatoes-gravy", "mashed potatoes with gravy"],
  ["popeyes", "biscuit", "buttermilk biscuit"],
  ["popeyes", "cajun-fries-regular", "cajun seasoned french fries"],
  // in-n-out
  ["in-n-out", "hamburger", "in n out style hamburger with fresh onion tomato"],
  ["in-n-out", "cheeseburger", "cheeseburger with american cheese"],
  ["in-n-out", "double-double", "double double cheeseburger two patties"],
  ["in-n-out", "protein-style-cheeseburger", "lettuce wrapped protein style cheeseburger"],
  ["in-n-out", "french-fries", "fresh cut french fries"],
  ["in-n-out", "grilled-cheese", "grilled cheese sandwich"],
  ["in-n-out", "chocolate-shake", "chocolate milkshake in cup"],
  ["in-n-out", "vanilla-shake", "vanilla milkshake in cup"],
  // taco-bell
  ["taco-bell", "crunchy-taco", "crunchy taco with seasoned beef lettuce cheese"],
  ["taco-bell", "soft-taco-supreme", "soft taco supreme with sour cream tomato"],
  ["taco-bell", "bean-burrito", "bean and cheese burrito"],
  ["taco-bell", "power-menu-bowl-chicken", "mexican power bowl with chicken rice beans"],
  ["taco-bell", "chicken-quesadilla", "chicken quesadilla cut triangle"],
  ["taco-bell", "nachos-bellgrande", "loaded nachos with beef beans cheese"],
  ["taco-bell", "mexican-pizza", "mexican pizza with beef and beans"],
  ["taco-bell", "cinnamon-twists", "cinnamon twist pastries"],
  // five-guys
  ["five-guys", "little-hamburger", "five guys style hamburger no toppings pile"],
  ["five-guys", "hamburger", "double patty hamburger"],
  ["five-guys", "cheeseburger", "cheeseburger two patties american cheese"],
  ["five-guys", "bacon-burger", "bacon burger"],
  ["five-guys", "bacon-cheeseburger", "bacon cheeseburger"],
  ["five-guys", "little-fries", "cup of fresh french fries"],
  ["five-guys", "regular-fries", "large bag of french fries"],
  ["five-guys", "veggie-sandwich", "veggie sandwich with grilled mushrooms peppers"],
  // dominos
  ["dominos", "cheese-pizza-hand-tossed-slice", "cheese pizza slice hand tossed"],
  ["dominos", "pepperoni-pizza-thin-crust-slice", "pepperoni pizza thin crust slice"],
  ["dominos", "pacific-veggie-thin-slice", "veggie pizza slice with peppers mushrooms"],
  ["dominos", "chicken-wings-8pc", "plain baked chicken wings"],
  ["dominos", "parmesan-bread-bites", "parmesan bread bites"],
  ["dominos", "garden-salad", "garden side salad"],
  ["dominos", "pasta-marinara", "pasta with marinara sauce bowl"],
  ["dominos", "chocolate-lava-cake", "chocolate lava cake dessert"],
  // pizza-hut
  ["pizza-hut", "pepperoni-thin-slice", "pepperoni thin crust pizza slice"],
  ["pizza-hut", "cheese-pan-slice", "cheese pan pizza slice thick"],
  ["pizza-hut", "meat-lovers-slice", "meat lovers pizza slice"],
  ["pizza-hut", "veggie-lovers-slice", "veggie lovers pizza slice"],
  ["pizza-hut", "breadsticks-order", "pizza breadstick with cheese"],
  ["pizza-hut", "traditional-wings-8pc", "chicken wings plate"],
  ["pizza-hut", "garden-salad", "side garden salad"],
  ["pizza-hut", "personal-pan-pepperoni", "personal pan pepperoni pizza"],
  // arbys
  ["arbys", "classic-roast-beef", "arbys classic roast beef sandwich"],
  ["arbys", "beef-n-cheddar", "roast beef and cheddar sandwich with sauce"],
  ["arbys", "roast-turkey-swiss", "roast turkey swiss sandwich"],
  ["arbys", "curly-fries-small", "curly fries"],
  ["arbys", "mozzarella-sticks-4pc", "mozzarella sticks with marinara"],
  ["arbys", "jamocha-shake", "coffee chocolate milkshake"],
  ["arbys", "greek-gyro", "greek lamb beef gyro wrap"],
  ["arbys", "side-salad", "side salad bowl"],
  // dunkin
  ["dunkin", "hot-coffee-medium", "hot black coffee cup"],
  ["dunkin", "iced-coffee-medium", "iced coffee in plastic cup"],
  ["dunkin", "latte-medium", "cafe latte with milk foam"],
  ["dunkin", "bacon-egg-cheese-croissant", "bacon egg cheese croissant sandwich"],
  ["dunkin", "wake-up-wrap-bacon", "bacon egg cheese breakfast wrap"],
  ["dunkin", "glazed-donut", "glazed yeast donut"],
  ["dunkin", "egg-white-veggie-wrap", "egg white veggie breakfast wrap"],
  ["dunkin", "sourdough-breakfast-sandwich", "sourdough breakfast sandwich bacon egg cheese"],
  // burger-king
  ["burger-king", "whopper", "whopper burger with lettuce tomato onion"],
  ["burger-king", "cheeseburger", "classic cheeseburger"],
  ["burger-king", "crispy-chicken-sandwich", "crispy chicken sandwich"],
  ["burger-king", "chicken-fries-9pc", "chicken fries sticks"],
  ["burger-king", "medium-fries", "french fries medium"],
  ["burger-king", "onion-rings-medium", "onion rings"],
  ["burger-king", "egg-normous-burrito", "breakfast burrito with eggs sausage bacon"],
  ["burger-king", "french-toast-sticks-5pc", "french toast sticks with syrup"],
];

async function downloadImage(chainId, menuItemId, subject) {
  const dir = path.join(OUT_DIR, chainId);
  const out = path.join(dir, `${menuItemId}.png`);
  if (fs.existsSync(out)) {
    return "skip";
  }
  fs.mkdirSync(dir, { recursive: true });
  const prompt = encodeURIComponent(`${subject}, ${STYLE}`);
  const url = `https://image.pollinations.ai/prompt/${prompt}?width=512&height=512&nologo=true`;
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${chainId}/${menuItemId}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error(`Tiny response for ${chainId}/${menuItemId}`);
  fs.writeFileSync(out, buf);
  return "ok";
}

const concurrency = 4;
let index = 0;
let ok = 0;
let skipped = 0;
let failed = 0;

async function worker() {
  while (index < ITEMS.length) {
    const i = index++;
    const [chainId, menuItemId, subject] = ITEMS[i];
    try {
      const result = await downloadImage(chainId, menuItemId, subject);
      if (result === "skip") {
        skipped++;
        console.log(`skip ${chainId}/${menuItemId}`);
      } else {
        ok++;
        console.log(`ok   ${chainId}/${menuItemId}`);
      }
    } catch (err) {
      failed++;
      console.error(`fail ${chainId}/${menuItemId}:`, err.message);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
console.log(`Done: ${ok} downloaded, ${skipped} skipped, ${failed} failed, ${ITEMS.length} total`);
