import type { Ionicons } from "@expo/vector-icons";
import type { ProductInfo } from "@/lib/product-lookup";

export interface FoodCategoryDefinition {
  patterns: RegExp[];
  // High-specificity patterns (brand names, unambiguous product identifiers)
  // — matching any of these locks the category with very high confidence.
  brandPatterns?: RegExp[];
  // Patterns that DISQUALIFY this category when matched in the scanned product
  // name. Used to disambiguate overlapping categories (e.g., "peanut butter
  // cup" → chocolate, not peanutButter).
  disqualifyPatterns?: RegExp[];
  // Relative priority when multiple categories match with equal pattern count.
  // Higher wins. Default 0. Use for resolving inherent overlaps.
  priority?: number;
  searchTerms: string[];
  fallbackTerms: string[];
  offCategoryTags: string[]; // For OFF category API
}

/** Beverage indicators in product names — used to block drinks on solid-food scans. */
export const BEVERAGE_NAME_PATTERNS = [
  /\bsparkling\s*water\b/i,
  /\bmineral\s*water\b/i,
  /\bflavored\s*water\b/i,
  /\bseltzer\b/i,
  /\bsoft\s*drink\b/i,
  /\benergy\s*drink\b/i,
  /\bsports?\s*drink\b/i,
  /\bprotein\s*shake\b/i,
  /\bmilkshake\b/i,
  /\bcola\b/i,
  /\bsoda\b/i,
  /\bjuice\b/i,
  /\biced\s*coffee\b/i,
  /\bcold\s*brew\b/i,
  /\belectrolyte\b/i,
];

const CEREAL_BEVERAGE_DISQUALIFY_PATTERNS = [...BEVERAGE_NAME_PATTERNS, /\bdrink\b/i, /\bbeverage\b/i];

/** Solid-food leaves where beverage alternatives must be rejected. */
export const SOLID_FOOD_LEAVES = new Set<string>([
  "cereals",
  "oatmeal",
  "pancakeMix",
  "chips",
  "popcorn",
  "pretzels",
  "nuts",
  "crackers",
  "cookies",
  "candy",
  "chocolate",
  "bars",
  "proteinBars",
  "fruitSnacks",
  "bakingMix",
  "bread",
  "pasta",
  "rice",
  "frozenMeals",
  "peanutButter",
  "jam",
  "honey",
  "sweeteners",
  "seasoning",
]);

const BEVERAGE_LEAVES = new Set<string>([
  "water",
  "soda",
  "juice",
  "sportsDrinks",
  "energyDrinks",
  "tea",
  "coffee",
  "meltDrinks",
  "plantMilk",
  "milk",
  "wine",
  "beer",
  "spirits",
]);

export const FOOD_CATEGORIES: Record<string, FoodCategoryDefinition> = {
  // === CEREALS & BREAKFAST ===
  cereals: {
    patterns: [
      /\bcereal/i,
      /\bgranola/i,
      /\bmuesli/i,
      /\bcorn\s*flakes/i,
      /\bcheerios/i,
      /\bfrosted\s*flakes/i,
      /\bfruit\s*loops/i,
      /\bspecial\s*k/i,
      /\bchex/i,
      /\blife\s*cereal/i,
      /\bkix/i,
      /\bhoney\s*bunches/i,
      /\braisin\s*bran/i,
      /\brice\s*krispies/i,
      /\bcocoa\s*puffs/i,
      /\blucky\s*charms/i,
      /\bcinnamon\s*toast/i,
      /\bfroot\s*loops/i,
      /\bhoney\s*nut/i,
    ],
    disqualifyPatterns: CEREAL_BEVERAGE_DISQUALIFY_PATTERNS,
    brandPatterns: [
      /\bcheerios/i,
      /\bgeneral\s*mills/i,
      /\bkellogg'?s?/i,
      /\bpost\b/i,
      /\bfrosted\s*flakes/i,
      /\bfruit\s*loops/i,
      /\blucky\s*charms/i,
      /\bcinnamon\s*toast\s*crunch/i,
      /\breese'?s?\s*puffs/i,
      /\bcap'?n\s*crunch/i,
      /\bspecial\s*k/i,
      /\braisin\s*bran/i,
      /\bwheaties/i,
      /\btrix\b/i,
    ],
    priority: 15,
    searchTerms: ["breakfast cereals", "cereals", "whole grain cereals"],
    fallbackTerms: ["breakfast", "oats", "granola"],
    offCategoryTags: ["breakfast-cereals", "cereals", "whole-grain-cereals"],
  },
  oatmeal: {
    patterns: [
      /\boatmeal/i,
      /\boats/i,
      /\bporridge/i,
      /\bquaker/i,
      /\binstant\s*oats/i,
      /\bsteel\s*cut/i,
      /\brolled\s*oats/i,
    ],
    searchTerms: ["oatmeal", "instant oats", "porridge"],
    fallbackTerms: ["breakfast cereals", "oats"],
    offCategoryTags: ["oatmeals", "porridges"],
  },
  pancakeMix: {
    patterns: [/\bpancake/i, /\bwaffle/i, /\bflapjack/i, /\bbisquick/i],
    searchTerms: ["pancake mix", "waffle mix", "pancakes"],
    fallbackTerms: ["breakfast", "baking mixes"],
    offCategoryTags: ["pancakes", "waffles"],
  },

  // === SNACKS - CHIPS & CRISPS ===
  chips: {
    patterns: [
      /\bchips?\b/i,
      /\bcrisps?\b/i,
      /\bpringles/i,
      /\bdoritos/i,
      /\blays/i,
      /\bruffles/i,
      /\btostitos/i,
      /\bfritos/i,
      /\bcheetos/i,
      /\bkettle/i,
      /\bpotato\s*chips/i,
      /\btortilla\s*chips/i,
      /\bcorn\s*chips/i,
      /\bsun\s*chips/i,
    ],
    searchTerms: ["potato chips", "chips", "crisps", "tortilla chips"],
    fallbackTerms: ["snacks", "savory snacks"],
    offCategoryTags: ["chips", "crisps", "potato-chips", "tortilla-chips"],
  },
  popcorn: {
    patterns: [/\bpopcorn/i, /\bpop\s*corn/i, /\bskinny\s*pop/i, /\bsmartfood/i, /\borville/i],
    searchTerms: ["popcorn", "microwave popcorn", "kettle corn"],
    fallbackTerms: ["snacks", "corn snacks"],
    offCategoryTags: ["popcorn", "popcorns"],
  },
  pretzels: {
    patterns: [/\bpretzel/i, /\bsnyder/i, /\brold\s*gold/i],
    searchTerms: ["pretzels", "pretzel snacks"],
    fallbackTerms: ["snacks", "savory snacks"],
    offCategoryTags: ["pretzels"],
  },
  nuts: {
    patterns: [
      /\bmixed\s*nuts\b/i,
      /\btree\s*nuts\b/i,
      /\broasted\s*nuts\b/i,
      /\bpeanuts?\b/i,
      /\balmonds?\b/i,
      /\bcashews?\b/i,
      /\bpistachios?\b/i,
      /\bwalnuts?\b/i,
      /\bmacadamia/i,
      /\btrail\s*mix/i,
      /\bplanters/i,
      /\bblue\s*diamond/i,
      /\bpecans?\b/i,
      /\bhazelnuts?\b/i,
    ],
    disqualifyPatterns: [
      /\bhoney\s*nut/i,
      /\bcheerio/i,
      /\bcereal/i,
      /\bgranola\s*bar/i,
      /\bbunches\s*of\s*oats/i,
      /\bnutella/i,
      /\bcoconut\s*nut/i,
      /\bnut\s*butter/i,
      /\bnut\s*milk/i,
      /\bnut\s*bar/i,
    ],
    searchTerms: ["mixed nuts", "roasted nuts", "almonds", "cashews"],
    fallbackTerms: ["snacks", "healthy snacks"],
    offCategoryTags: ["nuts", "almonds", "cashews", "peanuts"],
  },
  crackers: {
    patterns: [
      /\bcrackers?\b/i,
      /\britz/i,
      /\btriscuit/i,
      /\bwheat\s*thins/i,
      /\bcheez-?it/i,
      /\bgoldfish/i,
      /\bgraham/i,
      /\bsaltine/i,
      /\bclub\s*crackers/i,
    ],
    searchTerms: ["crackers", "wheat crackers", "cheese crackers"],
    fallbackTerms: ["snacks", "savory snacks"],
    offCategoryTags: ["crackers", "biscuits"],
  },

  // === SNACKS - SWEET ===
  cookies: {
    patterns: [
      /\bcookies?\b/i,
      /\boreo/i,
      /\bchips\s*ahoy/i,
      /\bnutter\s*butter/i,
      /\bnewtons/i,
      /\bshortbread/i,
      /\bbiscotti/i,
      /\bmacarons?/i,
      /\bgirl\s*scout/i,
    ],
    disqualifyPatterns: [/\bice\s*cream/i, /\bben\s*&?\s*jerry/i, /\bcookie\s*dough/i],
    searchTerms: ["cookies", "chocolate cookies", "sandwich cookies"],
    fallbackTerms: ["sweet snacks", "biscuits"],
    offCategoryTags: ["cookies", "biscuits", "chocolate-cookies"],
  },
  candy: {
    patterns: [
      /\bcandy/i,
      /\bcandies/i,
      /\bgummy/i,
      /\bgummies/i,
      /\bharibo/i,
      /\bskittles/i,
      /\bstarburst/i,
      /\bjolly\s*rancher/i,
      /\bsour\s*patch/i,
      /\btwizzlers/i,
      /\blicorice/i,
      /\bjelly\s*beans/i,
      /\blollipop/i,
    ],
    searchTerms: ["candy", "gummy candy", "fruit candy"],
    fallbackTerms: ["sweets", "confectionery"],
    offCategoryTags: ["candies", "gummy-candies", "confectioneries"],
  },
  chocolate: {
    patterns: [/\bchocolate/i, /\bcocoa\b/i, /\bcacao\b/i, /\bchoc\s*chip/i, /\bpraline/i, /\btruffle/i, /\bbrownie/i],
    disqualifyPatterns: [
      /\bben\s*&?\s*jerry/i,
      /\bhaagen/i,
      /\bhäagen/i,
      /\bbreyers/i,
      /\btalenti/i,
      /\bcookie\s*dough/i,
      /\bice\s*cream/i,
      /\bfrozen\s*(dessert|treat)/i,
      // Spreads (Nutella) belong with nut butters.
      /\bnutella/i,
      /\bspread\b/i,
      // "Protein Energy Bars … Dark Chocolate" is a protein bar with chocolate in it, not chocolate.
      /\b(protein|energy|nutrition|granola|cereal)\b[\w\s]{0,12}\bbars?\b/i,
    ],
    // Brand matches immediately lock to chocolate — these are iconic chocolate
    // products regardless of whether their name contains "peanut butter",
    // "caramel", etc.
    brandPatterns: [
      /\bhershey/i,
      /\bsnickers/i,
      /\bmilky\s*way/i,
      /\btwix/i,
      /\bkit\s*kat/i,
      /\breese/i,
      /\bm\s*&\s*m/i,
      /\blindt/i,
      /\bgodiva/i,
      /\bghirardelli/i,
      /\bdove\s*(chocolate|bar|promises)/i,
      /\bferrero/i,
      /\bcadbury/i,
      /\btoblerone/i,
      /\bmars\s*bar/i,
      /\bbounty\s*bar/i,
      /\bmilka\b/i,
      /\bkinder\b/i,
      /\brolo\b/i,
      /\baero\s*bar/i,
      /\bcrunch\s*bar/i,
      /\b100\s*grand/i,
      /\bbutterfinger/i,
      /\bheath\s*bar/i,
      /\bbaby\s*ruth/i,
      /\bwhatchamacallit/i,
      /\bskor\b/i,
      /\btakeout\b/i,
      /\btwin\s*bing/i,
      /\bnestle\s*crunch/i,
      /\bmr\.\s*goodbar/i,
      /\balmond\s*joy/i,
      /\bmounds\s*bar/i,
      /\bpayday\s*bar/i,
    ],
    priority: 10, // Chocolate wins over peanutButter/candy/cookies on ties.
    searchTerms: ["chocolate", "chocolate bars", "dark chocolate", "milk chocolate", "chocolate candy"],
    fallbackTerms: ["sweets", "confectionery"],
    offCategoryTags: ["chocolates", "chocolate-bars", "dark-chocolates", "milk-chocolates", "chocolate-candies"],
  },
  iceCream: {
    patterns: [
      /\bice\s*cream/i,
      /\bgelato/i,
      /\bsorbet/i,
      /\bfrozen\s*yogurt/i,
      /\bfroyo/i,
      /\bben\s*&?\s*jerry/i,
      /\bhaagen/i,
      /\bhäagen/i,
      /\bbreyers/i,
      /\btalenti/i,
      /\bmagnum/i,
      /\bpopsicle/i,
      /\bfudgsicle/i,
      /\bcookie\s*dough/i,
      /\bfrozen\s*dessert/i,
      /\bpint\b/i,
    ],
    brandPatterns: [
      /\bben\s*&?\s*jerry/i,
      /\bhaagen/i,
      /\bhäagen/i,
      /\bbreyers/i,
      /\btalenti/i,
      /\bmagnum/i,
      /\bcold\s*stone/i,
      /\bturkey\s*hill/i,
      /\benlightened/i,
      /\bhalo\s*top/i,
    ],
    priority: 12,
    searchTerms: ["ice cream", "frozen desserts", "gelato"],
    fallbackTerms: ["desserts", "frozen treats"],
    offCategoryTags: ["ice-creams", "frozen-desserts", "gelatos"],
  },

  // === BEVERAGES - SOFT DRINKS ===
  soda: {
    patterns: [
      /\bsoda/i,
      /\bcola/i,
      /\bcoke/i,
      /\bpepsi/i,
      /\bsprite/i,
      /\bfanta/i,
      /\b7\s*up/i,
      /\bmountain\s*dew/i,
      /\bdr\.?\s*pepper/i,
      /\broot\s*beer/i,
      /\bginger\s*ale/i,
      /\bschweppes/i,
      /\bsierra\s*mist/i,
      /\bsunkist/i,
      /\bcrush/i,
      /\bjarritos/i,
    ],
    brandPatterns: [/\bolipop\b/i, /\bpoppi\b/i, /\bzevia\b/i, /\bculture\s*pop\b/i, /\bspindrift\b/i],
    searchTerms: ["soft drinks", "soda", "cola", "carbonated drinks"],
    fallbackTerms: ["beverages", "drinks"],
    offCategoryTags: ["soft-drinks", "sodas", "carbonated-drinks"],
  },
  energyDrinks: {
    patterns: [
      /\benergy\s*drink/i,
      /\bred\s*bull/i,
      /\bmonster/i,
      /\brockstar/i,
      /\bbang/i,
      /\bcelsius/i,
      /\b5\s*hour/i,
      /\bprime/i,
      /\bgfuel/i,
      /\bzipfizz/i,
      /\bxs\s*energy/i,
    ],
    searchTerms: ["energy drinks", "energy beverages"],
    fallbackTerms: ["beverages", "caffeinated drinks"],
    offCategoryTags: ["energy-drinks"],
  },
  sportsDrinks: {
    patterns: [
      /\bsports?\s*drink/i,
      /\bgatorade/i,
      /\bpowerade/i,
      /\bbodyarmor/i,
      /\belectrolyte/i,
      /\bpropel/i,
      /\bvitamin\s*water/i,
    ],
    searchTerms: ["sports drinks", "electrolyte drinks", "isotonic drinks"],
    fallbackTerms: ["beverages", "fitness drinks"],
    offCategoryTags: ["sports-drinks", "isotonic-drinks"],
  },
  juice: {
    patterns: [
      /\bjuice/i,
      /\btropicana/i,
      /\bminute\s*maid/i,
      /\bsimply\s*orange/i,
      /\bocean\s*spray/i,
      /\bwelch/i,
      /\bv8/i,
      /\bnaked\s*juice/i,
      /\bodwalla/i,
      /\bsuja/i,
      /\bpressed/i,
    ],
    searchTerms: ["fruit juice", "orange juice", "apple juice", "juice"],
    fallbackTerms: ["beverages", "fruit drinks"],
    offCategoryTags: ["fruit-juices", "juices", "orange-juices"],
  },
  tea: {
    patterns: [
      /\btea\b/i,
      /\biced\s*tea/i,
      /\bgreen\s*tea/i,
      /\bblack\s*tea/i,
      /\bherbal\s*tea/i,
      /\blipton/i,
      /\barizona/i,
      /\bsnapple/i,
      /\bhonest\s*tea/i,
      /\bpure\s*leaf/i,
      /\bbrisk/i,
      /\btwinings/i,
      /\bcelestial/i,
      /\btazo/i,
      /\byogi\s*tea/i,
    ],
    searchTerms: ["tea", "iced tea", "green tea", "herbal tea"],
    fallbackTerms: ["beverages", "hot drinks"],
    offCategoryTags: ["teas", "iced-teas", "green-teas"],
  },
  coffee: {
    patterns: [
      /\bcoffee/i,
      /\bespresso/i,
      /\blatte/i,
      /\bcappuccino/i,
      /\bcold\s*brew/i,
      /\bstarbucks/i,
      /\bdunkin/i,
      /\bnescafe/i,
      /\bfolgers/i,
      /\bmaxwell/i,
      /\bkeurig/i,
      /\bk-?cup/i,
    ],
    searchTerms: ["coffee", "iced coffee", "cold brew coffee"],
    fallbackTerms: ["beverages", "caffeinated drinks"],
    offCategoryTags: ["coffees", "iced-coffees", "cold-brew"],
  },
  water: {
    patterns: [
      /\bwater\b/i,
      /\bsparkling\s*water/i,
      /\bmineral\s*water/i,
      /\bseltzer/i,
      /\bla\s*croix/i,
      /\bperrier/i,
      /\bsan\s*pellegrino/i,
      /\bdasani/i,
      /\baquafina/i,
      /\bevian/i,
      /\bfiji/i,
      /\bsmartwater/i,
      /\bvoss/i,
      /\btopo\s*chico/i,
      /\bbubly/i,
      /\baha\s*water/i,
    ],
    searchTerms: ["sparkling water", "mineral water", "flavored water"],
    fallbackTerms: ["beverages", "water"],
    offCategoryTags: ["waters", "sparkling-waters", "mineral-waters"],
  },

  // === DAIRY ===
  milk: {
    patterns: [
      /\bmilk\b/i,
      /\bwhole\s*milk/i,
      /\bskim\s*milk/i,
      /\b2%\s*milk/i,
      /\blactose/i,
      /\bfairlife/i,
      /\bhorizon/i,
      /\borganic\s*valley/i,
    ],
    searchTerms: ["milk", "whole milk", "low fat milk"],
    fallbackTerms: ["dairy", "dairy drinks"],
    offCategoryTags: ["milks", "whole-milks", "semi-skimmed-milks"],
  },
  plantMilk: {
    patterns: [
      /\balmond\s*milk/i,
      /\boat\s*milk/i,
      /\bsoy\s*milk/i,
      /\bcoconut\s*milk/i,
      /\bcashew\s*milk/i,
      /\brice\s*milk/i,
      /\bsilk\b/i,
      /\boatly/i,
      /\bcalifia/i,
      /\bripple/i,
      /\bplanet\s*oat/i,
      /\bchobani\s*oat/i,
    ],
    searchTerms: ["plant milk", "almond milk", "oat milk", "soy milk"],
    fallbackTerms: ["dairy alternatives", "non-dairy milk"],
    offCategoryTags: ["plant-milks", "almond-milks", "oat-milks", "soy-milks"],
  },
  yogurt: {
    patterns: [
      /\byogurt/i,
      /\byoghurt/i,
      /\bgreek\s*yogurt/i,
      /\bchobani/i,
      /\bfage/i,
      /\bdannon/i,
      /\byoplait/i,
      /\bsiggi/i,
      /\boikos/i,
      /\bactivia/i,
      /\bskyr/i,
      /\bnoosa/i,
    ],
    searchTerms: ["yogurt", "greek yogurt", "low fat yogurt"],
    fallbackTerms: ["dairy", "fermented dairy"],
    offCategoryTags: ["yogurts", "greek-yogurts"],
  },
  cheese: {
    patterns: [
      /\bcheese/i,
      /\bcheddar/i,
      /\bmozzarella/i,
      /\bparmesan/i,
      /\bswiss/i,
      /\bgouda/i,
      /\bbrie/i,
      /\bfeta/i,
      /\bcream\s*cheese/i,
      /\bcottage\s*cheese/i,
      /\bstring\s*cheese/i,
      /\bkraft/i,
      /\bsargento/i,
      /\bbabybel/i,
      /\blaughing\s*cow/i,
    ],
    searchTerms: ["cheese", "cheddar cheese", "mozzarella"],
    fallbackTerms: ["dairy", "cheese products"],
    offCategoryTags: ["cheeses", "cheddar", "mozzarella"],
  },
  butter: {
    patterns: [
      /\bbutter\b/i,
      /\bmargarine/i,
      /\bspread\b/i,
      /\bkerrygold/i,
      /\bland\s*o\s*lakes/i,
      /\bi\s*can't\s*believe/i,
      /\bcountry\s*crock/i,
    ],
    searchTerms: ["butter", "margarine", "butter spread"],
    fallbackTerms: ["dairy", "spreads"],
    offCategoryTags: ["butters", "margarines"],
  },

  // === NOODLES & PASTA ===
  instantNoodles: {
    patterns: [
      /\bramen/i,
      /\binstant\s*noodle/i,
      /\bcup\s*noodle/i,
      /\bmaruchan/i,
      /\bnissin/i,
      /\btop\s*ramen/i,
      /\bshin\s*ramyun/i,
      /\bshin\b/i,
      /\bbuldak/i,
      /\bsamyang/i,
      /\bindomie/i,
      /\bmama\s*noodle/i,
      /\bnongshim/i,
      /\bpho\s*noodle/i,
    ],
    searchTerms: ["instant noodles", "ramen", "cup noodles"],
    fallbackTerms: ["noodles", "asian noodles"],
    offCategoryTags: ["instant-noodles", "ramen", "cup-noodles"],
  },
  pasta: {
    patterns: [
      /\bpasta\b/i,
      /\bspaghetti/i,
      /\bpenne/i,
      /\bfettuccine/i,
      /\blinguine/i,
      /\bmacaroni/i,
      /\blasagna/i,
      /\bravioli/i,
      /\btortellini/i,
      /\bbarilla/i,
      /\bde\s*cecco/i,
      /\bronzoni/i,
      /\bmueller/i,
    ],
    searchTerms: ["pasta", "spaghetti", "penne pasta"],
    fallbackTerms: ["grains", "italian food"],
    offCategoryTags: ["pastas", "spaghetti", "penne"],
  },
  macAndCheese: {
    patterns: [
      /\bmac\s*(and|&|n)?\s*cheese/i,
      /\bkraft\s*dinner/i,
      /\bvelveeta/i,
      /\banni/i,
      /\bmacaroni\s*and\s*cheese/i,
    ],
    searchTerms: ["mac and cheese", "macaroni and cheese"],
    fallbackTerms: ["pasta", "cheese dishes"],
    offCategoryTags: ["macaroni-and-cheese"],
  },

  // === BREAD & BAKERY ===
  bread: {
    patterns: [
      /\bbread\b/i,
      /\bwhite\s*bread/i,
      /\bwheat\s*bread/i,
      /\bwhole\s*grain/i,
      /\bsourdough/i,
      /\brye\s*bread/i,
      /\bbaguette/i,
      /\bciabatta/i,
      /\bfocaccia/i,
      /\bwonder\s*bread/i,
      /\bsara\s*lee/i,
      /\bdave's\s*killer/i,
      /\bnature's\s*own/i,
      /\bpepperidge/i,
    ],
    searchTerms: ["bread", "whole wheat bread", "white bread"],
    fallbackTerms: ["bakery", "baked goods"],
    offCategoryTags: ["breads", "white-breads", "whole-wheat-breads"],
  },
  bagels: {
    patterns: [/\bbagel/i, /\bthomas/i, /\blender's/i],
    searchTerms: ["bagels", "plain bagels", "whole wheat bagels"],
    fallbackTerms: ["bread", "bakery"],
    offCategoryTags: ["bagels"],
  },
  tortillas: {
    patterns: [
      /\btortilla/i,
      /\bwrap/i,
      /\bflatbread/i,
      /\bpita/i,
      /\bnaan/i,
      /\bmission\s*tortilla/i,
      /\bla\s*banderita/i,
    ],
    searchTerms: ["tortillas", "flour tortillas", "wraps"],
    fallbackTerms: ["bread", "flatbreads"],
    offCategoryTags: ["tortillas", "wraps", "flatbreads"],
  },
  muffins: {
    patterns: [/\bmuffin/i, /\bcupcake/i, /\benglish\s*muffin/i, /\bthomas\s*muffin/i],
    searchTerms: ["muffins", "english muffins", "blueberry muffins"],
    fallbackTerms: ["bakery", "baked goods"],
    offCategoryTags: ["muffins", "english-muffins"],
  },
  pastries: {
    patterns: [
      /\bpastry/i,
      /\bcroissant/i,
      /\bdanish/i,
      /\bdonut/i,
      /\bdoughnut/i,
      /\bpop\s*tart/i,
      /\btoaster\s*strudel/i,
      /\bcinnamon\s*roll/i,
      /\bsweet\s*roll/i,
      // Snack cakes (Little Debbie, Hostess, Tastykake) are sweet baked goods too.
      /\bcakes?\b/i,
      /\btwinkies?\b/i,
      /\bhoney\s*buns?\b/i,
      /\bswiss\s*rolls?\b/i,
    ],
    disqualifyPatterns: [
      /\b(?:rice|crab|fish|potato|corn|oat|quinoa)\s*cakes?\b/i,
      /\bcake\s*(?:mix|frosting|icing)\b/i,
      /\bpancakes?\b/i,
    ],
    searchTerms: ["pastries", "snack cakes", "donuts", "croissants"],
    fallbackTerms: ["bakery", "sweet baked goods"],
    offCategoryTags: ["pastries", "croissants", "donuts"],
  },

  // === CONDIMENTS & SAUCES ===
  ketchup: {
    patterns: [/\bketchup/i, /\bcatsup/i, /\bheinz/i, /\bhunt's/i],
    searchTerms: ["ketchup", "tomato ketchup"],
    fallbackTerms: ["condiments", "sauces"],
    offCategoryTags: ["ketchups"],
  },
  mustard: {
    patterns: [/\bmustard/i, /\bfrench's/i, /\bgulden/i, /\bdijon/i],
    searchTerms: ["mustard", "yellow mustard", "dijon mustard"],
    fallbackTerms: ["condiments", "sauces"],
    offCategoryTags: ["mustards"],
  },
  mayonnaise: {
    patterns: [/\bmayo/i, /\bmayonnaise/i, /\bhellmann/i, /\bbest\s*foods/i, /\bduke/i, /\bmiracle\s*whip/i],
    searchTerms: ["mayonnaise", "mayo", "light mayonnaise"],
    fallbackTerms: ["condiments", "spreads"],
    offCategoryTags: ["mayonnaises"],
  },
  salsa: {
    patterns: [/\bsalsa/i, /\bpico/i, /\btostitos\s*salsa/i, /\bpace/i, /\bchi-chi/i],
    searchTerms: ["salsa", "tomato salsa", "mild salsa"],
    fallbackTerms: ["condiments", "dips"],
    offCategoryTags: ["salsas"],
  },
  hotSauce: {
    patterns: [
      /\bhot\s*sauce/i,
      /\btabasco/i,
      /\bsriracha/i,
      /\bfrank's/i,
      /\bcholula/i,
      /\btapatio/i,
      /\bvalentina/i,
      /\blouisiana/i,
    ],
    searchTerms: ["hot sauce", "chili sauce", "sriracha"],
    fallbackTerms: ["condiments", "sauces"],
    offCategoryTags: ["hot-sauces", "chili-sauces"],
  },
  bbqSauce: {
    patterns: [/\bbbq/i, /\bbarbecue/i, /\bsweet\s*baby\s*ray/i, /\bkc\s*masterpiece/i, /\bstubb/i],
    searchTerms: ["bbq sauce", "barbecue sauce"],
    fallbackTerms: ["condiments", "sauces"],
    offCategoryTags: ["barbecue-sauces"],
  },
  soySauce: {
    patterns: [/\bsoy\s*sauce/i, /\bteriyaki/i, /\bkikkoman/i, /\bla\s*choy/i, /\btamari/i, /\bcoconut\s*aminos/i],
    searchTerms: ["soy sauce", "teriyaki sauce"],
    fallbackTerms: ["asian sauces", "condiments"],
    offCategoryTags: ["soy-sauces", "teriyaki-sauces"],
  },
  pastaSauce: {
    patterns: [
      /\bpasta\s*sauce/i,
      /\bmarinara/i,
      /\balfredo/i,
      /\bprego/i,
      /\bragu/i,
      /\bbertolli/i,
      /\brao/i,
      /\bnewman/i,
      /\bclassico/i,
    ],
    searchTerms: ["pasta sauce", "marinara sauce", "tomato sauce"],
    fallbackTerms: ["sauces", "italian sauces"],
    offCategoryTags: ["pasta-sauces", "tomato-sauces"],
  },
  saladDressing: {
    patterns: [
      /\bdressing/i,
      /\branch/i,
      /\bcaesar/i,
      /\bvinaigrette/i,
      /\bitalian\s*dressing/i,
      /\bhidden\s*valley/i,
      /\bken's/i,
      /\bwishbone/i,
      /\bnewman's\s*own/i,
      /\bkraft\s*dressing/i,
    ],
    searchTerms: ["salad dressing", "ranch dressing", "vinaigrette"],
    fallbackTerms: ["condiments", "dressings"],
    offCategoryTags: ["salad-dressings", "dressings"],
  },

  // === SPREADS ===
  peanutButter: {
    patterns: [
      /\bpeanut\s*butter/i,
      /\balmond\s*butter/i,
      /\bcashew\s*butter/i,
      /\bnut\s*butter/i,
      /\bjif\b/i,
      /\bskippy\b/i,
      /\bpeter\s*pan\b/i,
      /\bjustin's/i,
      /\bsmucker's\s*natural/i,
      /\bmaranatha/i,
    ],
    // If the product is clearly a peanut butter CUP (candy) or chocolate
    // treat, it is NOT in the peanut butter spread category. This prevents
    // Reese's Peanut Butter Cups from being classified here.
    // "chocolate" disqualifies treats, but a chocolate hazelnut *spread* is a spread.
    disqualifyPatterns: [
      /\bcup\b/i,
      /\bcandy\b/i,
      /\bchocolate\b(?!.*\bspread)/i,
      /\breese/i,
      /\bminiatures?\b/i,
      /\bbites?\b/i,
      /\btreats?\b/i,
    ],
    // Sweet nut spreads go on toast like nut butters; their swaps are spreads, not candy bars.
    brandPatterns: [
      /\bnutella/i,
      /\bnocciolata/i,
      /\bhazelnut\s*spread/i,
      /\b(?:chocolate|cocoa)\s*(?:hazelnut\s*)?spread/i,
    ],
    priority: 1,
    searchTerms: ["peanut butter", "nut butter", "almond butter"],
    fallbackTerms: ["spreads", "nut spreads"],
    offCategoryTags: ["peanut-butters", "nut-butters", "hazelnut-spreads", "chocolate-spreads"],
  },
  jam: {
    patterns: [
      /\bjam\b/i,
      /\bjelly\b/i,
      /\bpreserves/i,
      /\bmarmalade/i,
      /\bsmucker/i,
      /\bwelch's\s*jelly/i,
      /\bbonne\s*maman/i,
    ],
    searchTerms: ["jam", "jelly", "fruit preserves"],
    fallbackTerms: ["spreads", "fruit spreads"],
    offCategoryTags: ["jams", "jellies", "fruit-preserves"],
  },
  hummus: {
    patterns: [/\bhummus/i, /\bsabra/i, /\bcedars/i, /\btribe/i],
    searchTerms: ["hummus", "chickpea hummus"],
    fallbackTerms: ["dips", "spreads"],
    offCategoryTags: ["hummus"],
  },

  // === FROZEN FOODS ===
  frozenPizza: {
    patterns: [
      /\bfrozen\s*pizza/i,
      /\bdigiorno/i,
      /\btotino/i,
      /\bred\s*baron/i,
      /\bfreschetta/i,
      /\bjack's\s*pizza/i,
      /\btombstone/i,
      /\bcalifornia\s*pizza/i,
      /\bamy's\s*pizza/i,
    ],
    searchTerms: ["frozen pizza", "pizza"],
    fallbackTerms: ["frozen meals", "pizza"],
    offCategoryTags: ["frozen-pizzas", "pizzas"],
  },
  frozenMeals: {
    patterns: [
      /\bfrozen\s*meal/i,
      /\bfrozen\s*dinner/i,
      /\btv\s*dinner/i,
      /\blean\s*cuisine/i,
      /\bhealthy\s*choice/i,
      /\bstouffer/i,
      /\bmarie\s*callender/i,
      /\bbanquet/i,
      /\bhungry\s*man/i,
      /\bamy's/i,
      /\bevol/i,
    ],
    searchTerms: ["frozen meals", "frozen dinners", "microwave meals"],
    fallbackTerms: ["frozen foods", "ready meals"],
    offCategoryTags: ["frozen-meals", "ready-meals"],
  },
  frozenVegetables: {
    patterns: [
      /\bfrozen\s*vegetable/i,
      /\bfrozen\s*veggie/i,
      /\bfrozen\s*peas/i,
      /\bfrozen\s*corn/i,
      /\bfrozen\s*broccoli/i,
      /\bbirds\s*eye/i,
      /\bgreen\s*giant/i,
    ],
    searchTerms: ["frozen vegetables", "frozen veggies"],
    fallbackTerms: ["frozen foods", "vegetables"],
    offCategoryTags: ["frozen-vegetables"],
  },
  frozenFries: {
    patterns: [
      /\bfrozen\s*fries/i,
      /\bfrench\s*fries/i,
      /\btater\s*tots/i,
      /\bhash\s*browns/i,
      /\bore-?ida/i,
      /\bmccain/i,
    ],
    searchTerms: ["frozen fries", "french fries", "tater tots"],
    fallbackTerms: ["frozen foods", "potato products"],
    offCategoryTags: ["frozen-fries", "french-fries"],
  },

  // === CANNED FOODS ===
  cannedSoup: {
    patterns: [
      /\bcanned\s*soup/i,
      /\bsoup\b/i,
      /\bcampbell/i,
      /\bprogresso/i,
      /\bchunky\s*soup/i,
      /\bamy's\s*soup/i,
      /\bpacific\s*foods/i,
    ],
    searchTerms: ["canned soup", "soup", "chicken soup"],
    fallbackTerms: ["canned foods", "soups"],
    offCategoryTags: ["soups", "canned-soups"],
  },
  cannedBeans: {
    patterns: [
      /\bcanned\s*beans/i,
      /\bblack\s*beans/i,
      /\bkidney\s*beans/i,
      /\bpinto\s*beans/i,
      /\bchickpeas/i,
      /\bgarbanzos/i,
      /\bbush's/i,
      /\bgoya/i,
    ],
    searchTerms: ["canned beans", "black beans", "kidney beans"],
    fallbackTerms: ["canned foods", "legumes"],
    offCategoryTags: ["canned-beans", "beans"],
  },
  cannedTuna: {
    patterns: [
      /\btuna/i,
      /\bcanned\s*fish/i,
      /\bsardines/i,
      /\bsalmon/i,
      /\bstarkist/i,
      /\bbumble\s*bee/i,
      /\bchicken\s*of\s*the\s*sea/i,
    ],
    searchTerms: ["canned tuna", "tuna", "canned fish"],
    fallbackTerms: ["canned foods", "seafood"],
    offCategoryTags: ["canned-tuna", "canned-fish"],
  },
  cannedVegetables: {
    patterns: [
      /\bcanned\s*vegetable/i,
      /\bcanned\s*corn/i,
      /\bcanned\s*peas/i,
      /\bcanned\s*tomato/i,
      /\bdel\s*monte/i,
      /\blibby/i,
      /\bgreen\s*giant\s*canned/i,
    ],
    searchTerms: ["canned vegetables", "canned corn", "canned tomatoes"],
    fallbackTerms: ["canned foods", "vegetables"],
    offCategoryTags: ["canned-vegetables"],
  },

  // === MEAT & PROTEIN ===
  bacon: {
    patterns: [/\bbacon/i, /\bturkey\s*bacon/i, /\boscar\s*mayer/i, /\bhormel/i, /\bwright/i],
    searchTerms: ["bacon", "turkey bacon"],
    fallbackTerms: ["meat", "breakfast meat"],
    offCategoryTags: ["bacons"],
  },
  sausage: {
    patterns: [
      /\bsausage/i,
      /\bbratwurst/i,
      /\bkielbasa/i,
      /\bitalian\s*sausage/i,
      /\bjohnsonville/i,
      /\bhillshire/i,
      /\beckrich/i,
    ],
    searchTerms: ["sausage", "breakfast sausage"],
    fallbackTerms: ["meat", "processed meat"],
    offCategoryTags: ["sausages"],
  },
  hotDogs: {
    patterns: [
      /\bhot\s*dog/i,
      /\bfrankfurter/i,
      /\bwiener/i,
      /\bhebrew\s*national/i,
      /\bball\s*park/i,
      /\bnathaniel/i,
      /\bapplegate/i,
    ],
    searchTerms: ["hot dogs", "frankfurters"],
    fallbackTerms: ["meat", "processed meat"],
    offCategoryTags: ["hot-dogs", "frankfurters"],
  },
  deli: {
    patterns: [
      /\bdeli\s*meat/i,
      /\blunch\s*meat/i,
      /\bham\b/i,
      /\bturkey\s*breast/i,
      /\broast\s*beef/i,
      /\bsalami/i,
      /\bpepperoni/i,
      /\bprosciutto/i,
      /\bbologna/i,
      /\bboar's\s*head/i,
      /\bhillshire\s*farm/i,
    ],
    searchTerms: ["deli meat", "lunch meat", "sliced turkey"],
    fallbackTerms: ["meat", "cold cuts"],
    offCategoryTags: ["deli-meats", "cold-cuts"],
  },

  // === PROTEIN BARS & SUPPLEMENTS ===
  proteinBars: {
    // The product calling itself a protein/energy/nutrition bar outranks what's in it
    // ("Protein Energy Bars Peanut Butter Dark Chocolate" is not nuts or chocolate).
    brandPatterns: [/\b(protein|energy|nutrition)\b[\w\s]{0,12}\bbars?\b/i],
    patterns: [
      /\bprotein\s*bar/i,
      /\benergy\s*bar/i,
      /\bnutrition\s*bar/i,
      /\bclif\s*bar/i,
      /\bkind\s*bar/i,
      /\brxbar/i,
      /\bquest\s*bar/i,
      /\blarabar/i,
      /\bbuilder/i,
      /\bpowerbar/i,
      /\bthink\s*thin/i,
      /\bone\s*bar/i,
      /\bperfect\s*bar/i,
    ],
    searchTerms: ["protein bars", "energy bars", "nutrition bars"],
    fallbackTerms: ["snack bars", "health bars"],
    offCategoryTags: ["protein-bars", "energy-bars", "cereal-bars"],
  },
  proteinPowder: {
    patterns: [
      /\bprotein\s*powder/i,
      /\bwhey/i,
      /\bcasein/i,
      /\bplant\s*protein/i,
      /\boptimum\s*nutrition/i,
      /\bmuscle\s*milk/i,
      /\borgain/i,
      /\bvega/i,
      /\bgarden\s*of\s*life/i,
    ],
    searchTerms: ["protein powder", "whey protein"],
    fallbackTerms: ["supplements", "protein"],
    offCategoryTags: ["protein-powders", "whey-proteins"],
  },

  // === BABY FOOD ===
  babyFood: {
    patterns: [
      /\bbaby\s*food/i,
      /\bgerber/i,
      /\bbeech-?nut/i,
      /\bearth's\s*best/i,
      /\bplum\s*organics/i,
      /\bhappy\s*baby/i,
    ],
    searchTerms: ["baby food", "infant food"],
    fallbackTerms: ["baby products", "pureed food"],
    offCategoryTags: ["baby-foods"],
  },

  // === PET FOOD (for completeness) ===
  petFood: {
    patterns: [
      /\bdog\s*food/i,
      /\bcat\s*food/i,
      /\bpet\s*food/i,
      /\bpurina/i,
      /\biams/i,
      /\bpedigree/i,
      /\bblue\s*buffalo/i,
      /\bfancy\s*feast/i,
      /\bfriskies/i,
    ],
    searchTerms: ["pet food", "dog food", "cat food"],
    fallbackTerms: ["pet products"],
    offCategoryTags: ["pet-foods", "dog-foods", "cat-foods"],
  },

  // === MISC ===
  pickles: {
    patterns: [/\bpickle/i, /\brelish/i, /\bvlasic/i, /\bclaussen/i, /\bmt\.\s*olive/i],
    searchTerms: ["pickles", "dill pickles"],
    fallbackTerms: ["condiments", "preserved vegetables"],
    offCategoryTags: ["pickles"],
  },
  olives: {
    patterns: [/\bolive/i, /\bkalamata/i, /\bblack\s*olives/i, /\bgreen\s*olives/i, /\blindsay/i],
    searchTerms: ["olives", "black olives", "green olives"],
    fallbackTerms: ["preserved vegetables", "mediterranean"],
    offCategoryTags: ["olives"],
  },
  rice: {
    patterns: [
      /\brice\b/i,
      /\bwhite\s*rice/i,
      /\bbrown\s*rice/i,
      /\bjasmine/i,
      /\bbasmati/i,
      /\buncle\s*ben/i,
      /\bminute\s*rice/i,
      /\bmahatma/i,
    ],
    searchTerms: ["rice", "white rice", "brown rice"],
    fallbackTerms: ["grains", "staples"],
    offCategoryTags: ["rices", "white-rices", "brown-rices"],
  },
  quinoa: {
    patterns: [/\bquinoa/i, /\bcouscous/i, /\bbulgur/i, /\bfarro/i],
    searchTerms: ["quinoa", "ancient grains"],
    fallbackTerms: ["grains", "healthy grains"],
    offCategoryTags: ["quinoa", "ancient-grains"],
  },
  kombucha: {
    patterns: [/\bkombucha/i, /\bgt's/i, /\bhealth-?ade/i, /\bkevita/i, /\bbrew\s*dr/i],
    searchTerms: ["kombucha", "fermented tea"],
    fallbackTerms: ["beverages", "fermented drinks"],
    offCategoryTags: ["kombuchas"],
  },
  kefir: {
    patterns: [/\bkefir/i, /\blifeway/i],
    searchTerms: ["kefir", "milk kefir"],
    fallbackTerms: ["dairy", "fermented dairy"],
    offCategoryTags: ["kefirs"],
  },

  // === ADDITIONAL CATEGORIES (industry parity) ===
  plantMeat: {
    patterns: [
      /\bbeyond\s*(meat|burger|sausage)/i,
      /\bimpossible\s*(meat|burger|sausage)/i,
      /\bplant[-\s]*based\s*(meat|burger|sausage|chicken|nugget)/i,
      /\bvegan\s*(burger|sausage|chicken|nugget)/i,
      /\btofurky/i,
      /\bquorn/i,
      /\bgardein/i,
      /\bmorningstar/i,
      /\bboca\s*burger/i,
      /\bfield\s*roast/i,
    ],
    searchTerms: ["plant based meat", "vegan meat", "meat alternative"],
    fallbackTerms: ["plant based", "meat alternatives"],
    offCategoryTags: ["plant-based-meat-alternatives", "meat-substitutes", "vegan-meats"],
  },
  tofu: {
    patterns: [/\btofu\b/i, /\btempeh\b/i, /\bseitan\b/i, /\bhouse\s*foods\s*tofu/i, /\bnasoya/i],
    searchTerms: ["tofu", "tempeh", "plant protein"],
    fallbackTerms: ["plant based", "vegan protein"],
    offCategoryTags: ["tofus", "tempehs", "seitans"],
  },
  eggs: {
    patterns: [/\beggs?\b/i, /\begg\s*(whites|beaters|substitute)/i, /\bjust\s*egg/i, /\bliquid\s*eggs/i],
    disqualifyPatterns: [/\beggplant/i, /\beggnog/i, /\begg\s*roll/i],
    searchTerms: ["eggs", "egg whites", "liquid eggs"],
    fallbackTerms: ["dairy", "breakfast"],
    offCategoryTags: ["eggs", "chicken-eggs"],
  },
  granolaBars: {
    patterns: [
      /\bgranola\s*bar/i,
      /\bnature\s*valley/i,
      /\bkashi\s*bar/i,
      /\bfiber\s*one\s*bar/i,
      /\bspecial\s*k\s*bar/i,
    ],
    searchTerms: ["granola bars", "cereal bars", "breakfast bars"],
    fallbackTerms: ["snack bars", "cereal bars"],
    offCategoryTags: ["granola-bars", "cereal-bars"],
  },
  driedFruit: {
    patterns: [
      /\bdried\s*(fruit|fruits|mango|pineapple|apricot|cranberr|blueberr|banana|apple)/i,
      /\braisins?\b/i,
      /\bprunes?\b/i,
      /\bdates?\b/i,
      /\bfigs?\b/i,
      /\bsun[-\s]*maid/i,
      /\bcraisins?\b/i,
    ],
    searchTerms: ["dried fruit", "raisins", "dried mango"],
    fallbackTerms: ["snacks", "fruit snacks"],
    offCategoryTags: ["dried-fruits", "raisins"],
  },
  fruitSnacks: {
    patterns: [
      /\bfruit\s*snacks?\b/i,
      /\bfruit\s*roll\s*ups?/i,
      /\bfruit\s*by\s*the\s*foot/i,
      /\bfruit\s*gushers/i,
      /\bwelch's\s*fruit\s*snacks/i,
      /\bannie's\s*fruit/i,
      /\bfruit\s*leather/i,
    ],
    searchTerms: ["fruit snacks", "fruit gummies"],
    fallbackTerms: ["sweets", "snacks"],
    offCategoryTags: ["fruit-snacks", "fruit-confectioneries"],
  },
  meltDrinks: {
    patterns: [
      /\bmilk\s*shake/i,
      /\bmilkshake/i,
      /\bprotein\s*shake/i,
      /\bensure\b/i,
      /\bboost\s*drink/i,
      /\bmuscle\s*milk\s*shake/i,
      /\borgain\s*shake/i,
    ],
    searchTerms: ["protein shake", "meal replacement shake"],
    fallbackTerms: ["beverages", "shakes"],
    offCategoryTags: ["protein-shakes", "meal-replacement-shakes"],
  },
  bakingMix: {
    patterns: [
      /\bcake\s*mix/i,
      /\bcookie\s*mix/i,
      /\bmuffin\s*mix/i,
      /\bbrownie\s*mix/i,
      /\bbetty\s*crocker/i,
      /\bduncan\s*hines/i,
      /\bpillsbury\s*mix/i,
      /\bking\s*arthur\s*flour/i,
    ],
    searchTerms: ["baking mix", "cake mix", "cookie mix"],
    fallbackTerms: ["baking", "dry mixes"],
    offCategoryTags: ["baking-mixes", "cake-mixes"],
  },
  flour: {
    patterns: [
      /\bflour\b/i,
      /\balmond\s*flour/i,
      /\bcoconut\s*flour/i,
      /\bwhole\s*wheat\s*flour/i,
      /\bbobs\s*red\s*mill/i,
      /\bgold\s*medal\s*flour/i,
    ],
    disqualifyPatterns: [/\btortilla\s*flour/i],
    searchTerms: ["flour", "all purpose flour", "whole wheat flour"],
    fallbackTerms: ["baking", "staples"],
    offCategoryTags: ["flours", "wheat-flours"],
  },
  oils: {
    patterns: [
      /\bolive\s*oil/i,
      /\bavocado\s*oil/i,
      /\bcoconut\s*oil/i,
      /\bvegetable\s*oil/i,
      /\bcanola\s*oil/i,
      /\bsunflower\s*oil/i,
      /\bsesame\s*oil/i,
      /\bcooking\s*oil/i,
      /\bcrisco/i,
      /\bbertolli\s*oil/i,
    ],
    searchTerms: ["olive oil", "cooking oil", "vegetable oil"],
    fallbackTerms: ["oils", "cooking essentials"],
    offCategoryTags: ["olive-oils", "cooking-oils", "vegetable-oils"],
  },
  honey: {
    patterns: [/\bhoney\b/i, /\bmaple\s*syrup/i, /\bagave/i, /\bmolasses/i, /\bstevia\s*syrup/i],
    disqualifyPatterns: [/\bhoneydew/i, /\bhoney\s*bunches\s*of\s*oats/i, /\bhoney\s*nut\s*cheerio/i],
    searchTerms: ["honey", "maple syrup", "natural sweetener"],
    fallbackTerms: ["sweeteners", "spreads"],
    offCategoryTags: ["honeys", "maple-syrups"],
  },
  sweeteners: {
    patterns: [
      /\bsugar\b/i,
      /\bsplenda/i,
      /\bsweet\s*n\s*low/i,
      /\bequal\b/i,
      /\btruvia/i,
      /\bstevia/i,
      /\bmonk\s*fruit/i,
      /\berythritol/i,
      /\bxylitol/i,
    ],
    disqualifyPatterns: [/\bsugar\s*cookie/i, /\bsugar\s*free\s*(gum|candy)/i],
    searchTerms: ["sugar", "sweetener", "sugar substitute"],
    fallbackTerms: ["sweeteners", "baking"],
    offCategoryTags: ["sugars", "sweeteners"],
  },
  seasoning: {
    patterns: [
      /\bseasoning\b/i,
      /\bspice\b/i,
      /\bspices\b/i,
      /\bherb\s*blend/i,
      /\bmccormick/i,
      /\btajín/i,
      /\btajin/i,
      /\btony\s*chachere/i,
      /\blawry's/i,
      /\bold\s*bay/i,
      /\bgarlic\s*powder/i,
      /\bonion\s*powder/i,
    ],
    searchTerms: ["seasoning", "spices", "spice blend"],
    fallbackTerms: ["cooking", "pantry"],
    offCategoryTags: ["seasonings", "spices"],
  },
  bars: {
    // Dedicated fallback for cookie/brownie/snack BARS that aren't protein bars.
    patterns: [
      /\bcookie\s*bar/i,
      /\bbrownie\s*bar/i,
      /\bfig\s*bar/i,
      /\bnewtons?\s*bar/i,
      /\bfruit\s*bar/i,
      /\bchewy\s*bar/i,
      /\bfiber\s*bar/i,
    ],
    searchTerms: ["snack bars", "fruit bars", "cereal bars"],
    fallbackTerms: ["bars", "snacks"],
    offCategoryTags: ["cereal-bars", "fruit-bars"],
  },
  wine: {
    patterns: [
      /\bwine\b/i,
      /\bchardonnay/i,
      /\bcabernet/i,
      /\bmerlot/i,
      /\bpinot\s*(noir|grigio)/i,
      /\bsauvignon/i,
      /\bprosecco/i,
      /\bchampagne/i,
      /\brose\s*wine/i,
    ],
    searchTerms: ["wine", "red wine", "white wine"],
    fallbackTerms: ["alcohol", "beverages"],
    offCategoryTags: ["wines", "red-wines", "white-wines"],
  },
  beer: {
    patterns: [
      /\bbeer\b/i,
      /\blager\b/i,
      /\bale\b/i,
      /\bipa\b/i,
      /\bstout\b/i,
      /\bpilsner/i,
      /\bbudweiser/i,
      /\bcoors/i,
      /\bmiller\s*light/i,
      /\bheineken/i,
      /\bcorona\s*extra/i,
      /\bmodelo/i,
      /\bguinness/i,
      /\bblue\s*moon/i,
    ],
    searchTerms: ["beer", "craft beer"],
    fallbackTerms: ["alcohol", "beverages"],
    offCategoryTags: ["beers", "craft-beers"],
  },
  seltzer: {
    patterns: [
      /\bhard\s*seltzer/i,
      /\bwhite\s*claw/i,
      /\btruly\s*hard/i,
      /\bhigh\s*noon/i,
      /\bbon\s*&\s*viv/i,
      /\bbud\s*light\s*seltzer/i,
    ],
    searchTerms: ["hard seltzer", "spiked seltzer"],
    fallbackTerms: ["alcohol", "beverages"],
    offCategoryTags: ["hard-seltzers"],
  },
  spirits: {
    patterns: [
      /\bvodka/i,
      /\bwhiskey/i,
      /\bwhisky/i,
      /\bbourbon/i,
      /\brum\b/i,
      /\btequila/i,
      /\bgin\b/i,
      /\bcognac/i,
      /\bscotch/i,
      /\bjack\s*daniel/i,
      /\bjim\s*beam/i,
      /\babsolut/i,
      /\bbacardi/i,
      /\bjose\s*cuervo/i,
    ],
    searchTerms: ["spirits", "liquor"],
    fallbackTerms: ["alcohol", "beverages"],
    offCategoryTags: ["spirits", "alcoholic-beverages"],
  },
  cereal: {
    // Alias for cereals — ensures more patterns captured.
    patterns: [
      /\bcorn\s*pops/i,
      /\bapple\s*jacks/i,
      /\bhoney\s*nut\s*cheerios/i,
      /\bcap'?n\s*crunch/i,
      /\btrix\b/i,
      /\breese's\s*puffs/i,
      /\bcookie\s*crisp/i,
      /\bgolden\s*grahams/i,
      /\bcrispix/i,
      /\btotal\s*cereal/i,
    ],
    disqualifyPatterns: CEREAL_BEVERAGE_DISQUALIFY_PATTERNS,
    searchTerms: ["breakfast cereals", "cereals"],
    fallbackTerms: ["breakfast", "cereals"],
    offCategoryTags: ["breakfast-cereals", "cereals"],
  },
};

export type FoodCategoryKey = keyof typeof FOOD_CATEGORIES;
export type FoodCategory = FoodCategoryDefinition;

export interface DetectedCategory {
  categoryKey: string;
  category: FoodCategoryDefinition;
  searchTerms: string[];
  fallbackTerms: string[];
  offCategoryTags: string[];
}

export function detectProductCategory(
  productName: string,
  ingredients?: string,
  offCategories?: string,
  brand?: string,
): DetectedCategory | null {
  const nameText = `${String(productName || "")} ${String(brand || "")}`.trim().toLowerCase();
  const categoriesText = String(offCategories ?? "").toLowerCase();
  const ingredientsText = String(ingredients ?? "").toLowerCase();

  // `strong`: the name, brand or OFF categories say what the product is. A
  // match on the ingredient list alone is weak: a snack cake lists "dried egg
  // whites" and "water", which doesn't make it eggs or water.
  type Match = { key: string; score: number; brandHit: boolean; priority: number; strong: boolean };
  const matches: Match[] = [];

  for (const [key, cat] of Object.entries(FOOD_CATEGORIES)) {
    if (cat.disqualifyPatterns && cat.disqualifyPatterns.some((p) => p.test(nameText))) {
      continue;
    }

    let score = 0;
    let brandHit = false;
    let strong = false;

    if (cat.brandPatterns) {
      for (const bp of cat.brandPatterns) {
        if (bp.test(nameText)) {
          score += 5;
          brandHit = true;
          strong = true;
        }
      }
    }

    for (const pattern of cat.patterns) {
      if (pattern.test(nameText)) {
        score += 2;
        strong = true;
      } else if (categoriesText && pattern.test(categoriesText)) {
        score += 1;
        strong = true;
      } else if (ingredientsText && pattern.test(ingredientsText)) {
        score += 1;
      }
    }

    if (categoriesText) {
      for (const tag of cat.offCategoryTags) {
        const spaced = tag.replace(/-/g, " ");
        if (categoriesText.includes(tag) || categoriesText.includes(spaced)) {
          score += 3;
          strong = true;
        }
      }
    }

    if (score > 0 && strong) {
      matches.push({ key, score, brandHit, priority: cat.priority ?? 0, strong });
    }
  }

  if (matches.length === 0) return null;

  matches.sort((a, b) => {
    if (a.brandHit !== b.brandHit) return a.brandHit ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return b.priority - a.priority;
  });

  const best = matches[0];
  const normalizedKey = normalizeLeafKey(best.key);
  const category = FOOD_CATEGORIES[normalizedKey as FoodCategoryKey] ?? FOOD_CATEGORIES[best.key as FoodCategoryKey];
  return {
    categoryKey: normalizedKey,
    category,
    searchTerms: category.searchTerms,
    fallbackTerms: category.fallbackTerms,
    offCategoryTags: category.offCategoryTags,
  };
}

/** Normalize alias keys (e.g. cereal → cereals) for leaf-level matching. */
export function normalizeLeafKey(key: string): string {
  return key === "cereal" ? "cereals" : key;
}

export function detectProductCategoryFromName(productName: string): DetectedCategory | null {
  return detectProductCategory(productName, "", "");
}

function isBeverageProductName(name: string): boolean {
  const nameText = String(name || "").toLowerCase();
  return BEVERAGE_NAME_PATTERNS.some((pattern) => pattern.test(nameText));
}

const SAVORY_PREPARED_MEAL_PATTERNS = [
  /\btikka\b/i,
  /\bmasala\b/i,
  /\bcurry\b/i,
  /\bpad\s*thai\b/i,
  /\bteriyaki\b/i,
  /\bmac\s*(and|&|n)\s*cheese\b/i,
  /\bfrozen\s*(dinner|meal|entree)\b/i,
  /\bchicken\s*(breast|thigh|wings?|tenders?|nuggets?)\b/i,
  /\bbeef\s*(stew|patty|patties|stroganoff)\b/i,
  /\bpasta\s*(sauce|meal)\b/i,
  /\blasagna\b/i,
  /\bmeatloaf\b/i,
  /\bchili\b/i,
  /\bsoup\b/i,
  /\bstroganoff\b/i,
  /\bgyro\b/i,
  /\bquesadilla\b/i,
  /\bbenefit\s*bowl\b/i,
  /\bburrito\s*bowl\b/i,
];

function isSavoryPreparedMealName(name: string): boolean {
  const nameText = String(name || "").toLowerCase();
  return SAVORY_PREPARED_MEAL_PATTERNS.some((pattern) => pattern.test(nameText));
}

/** Exact leaf subcategory match — cereal ≠ oatmeal, chips ≠ crackers. */
export function isSameLeafSubcategory(candidate: ProductInfo, detectedCategory: DetectedCategory): boolean {
  const candidateName = candidate.name ?? "";
  const candidateLabel = `${candidateName} ${candidate.brand ?? ""}`.trim();
  const detectedLeaf = normalizeLeafKey(detectedCategory.categoryKey);

  if (SOLID_FOOD_LEAVES.has(detectedLeaf) && isBeverageProductName(candidateName)) {
    return false;
  }

  if (SOLID_FOOD_LEAVES.has(detectedLeaf) && isSavoryPreparedMealName(candidateName)) {
    return false;
  }

  const nameOnlyDetected = detectProductCategoryFromName(candidateLabel);
  const candidateDetected = detectProductCategory(candidateLabel, candidate.ingredients, candidate.categories);
  if (!candidateDetected) return false;

  if (!nameOnlyDetected && isSavoryPreparedMealName(candidateName)) {
    return false;
  }

  if (nameOnlyDetected) {
    const nameOnlyLeaf = normalizeLeafKey(nameOnlyDetected.categoryKey);
    const fullLeaf = normalizeLeafKey(candidateDetected.categoryKey);
    if (nameOnlyLeaf !== fullLeaf && BEVERAGE_LEAVES.has(nameOnlyLeaf)) {
      return false;
    }
  }

  return normalizeLeafKey(candidateDetected.categoryKey) === detectedLeaf;
}

/** @deprecated Prefer isSameLeafSubcategory — kept as alias for callers. */
export function isSameFoodCategory(candidate: ProductInfo, detectedCategory: DetectedCategory): boolean {
  return isSameLeafSubcategory(candidate, detectedCategory);
}

export type DiscoverSubcategory = {
  id: FoodCategoryKey;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  section: string;
};

/** @deprecated Use DiscoverSubcategory */
export type DiscoverCategoryGroup = DiscoverSubcategory;

const DISCOVER_EXCLUDED_KEYS = new Set<FoodCategoryKey>(["cereal"]);

const SECTION_ORDER = [
  "Breakfast",
  "Savory Snacks",
  "Sweet Snacks",
  "Beverages",
  "Dairy",
  "Meals & Pasta",
  "Bakery",
  "Condiments & Sauces",
  "Spreads",
  "Frozen",
  "Canned",
  "Meat & Deli",
  "Protein & Supplements",
  "Baby & Pet",
  "Pantry",
  "Alcohol",
] as const;

const SUBCATEGORY_SECTION: Partial<Record<FoodCategoryKey, string>> = {
  cereals: "Breakfast",
  oatmeal: "Breakfast",
  pancakeMix: "Breakfast",
  chips: "Savory Snacks",
  popcorn: "Savory Snacks",
  pretzels: "Savory Snacks",
  nuts: "Savory Snacks",
  crackers: "Savory Snacks",
  cookies: "Sweet Snacks",
  candy: "Sweet Snacks",
  chocolate: "Sweet Snacks",
  iceCream: "Sweet Snacks",
  soda: "Beverages",
  energyDrinks: "Beverages",
  sportsDrinks: "Beverages",
  juice: "Beverages",
  tea: "Beverages",
  coffee: "Beverages",
  water: "Beverages",
  meltDrinks: "Beverages",
  milk: "Dairy",
  plantMilk: "Dairy",
  yogurt: "Dairy",
  cheese: "Dairy",
  butter: "Dairy",
  instantNoodles: "Meals & Pasta",
  pasta: "Meals & Pasta",
  macAndCheese: "Meals & Pasta",
  bread: "Bakery",
  bagels: "Bakery",
  tortillas: "Bakery",
  muffins: "Bakery",
  pastries: "Bakery",
  ketchup: "Condiments & Sauces",
  mustard: "Condiments & Sauces",
  mayonnaise: "Condiments & Sauces",
  salsa: "Condiments & Sauces",
  hotSauce: "Condiments & Sauces",
  bbqSauce: "Condiments & Sauces",
  soySauce: "Condiments & Sauces",
  pastaSauce: "Condiments & Sauces",
  saladDressing: "Condiments & Sauces",
  peanutButter: "Spreads",
  jam: "Spreads",
  hummus: "Spreads",
  frozenPizza: "Frozen",
  frozenMeals: "Frozen",
  frozenVegetables: "Frozen",
  frozenFries: "Frozen",
  cannedSoup: "Canned",
  cannedBeans: "Canned",
  cannedTuna: "Canned",
  cannedVegetables: "Canned",
  bacon: "Meat & Deli",
  sausage: "Meat & Deli",
  hotDogs: "Meat & Deli",
  deli: "Meat & Deli",
  proteinBars: "Protein & Supplements",
  proteinPowder: "Protein & Supplements",
  babyFood: "Baby & Pet",
  petFood: "Baby & Pet",
  wine: "Alcohol",
  beer: "Alcohol",
  seltzer: "Alcohol",
  spirits: "Alcohol",
};

const SUBCATEGORY_META: Partial<
  Record<FoodCategoryKey, { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap }>
> = {
  cereals: {
    title: "Cereals & Breakfast",
    subtitle: "Boxed cereals, oatmeal & breakfast foods",
    icon: "sunny-outline",
  },
  oatmeal: {
    title: "Cereals & Breakfast",
    subtitle: "Boxed cereals, oatmeal & breakfast foods",
    icon: "sunny-outline",
  },
  pancakeMix: {
    title: "Cereals & Breakfast",
    subtitle: "Boxed cereals, oatmeal & breakfast foods",
    icon: "sunny-outline",
  },
  chips: { title: "Chips & Salty Snacks", subtitle: "Chips, crackers, popcorn & pretzels", icon: "fast-food-outline" },
  popcorn: {
    title: "Chips & Salty Snacks",
    subtitle: "Chips, crackers, popcorn & pretzels",
    icon: "fast-food-outline",
  },
  pretzels: {
    title: "Chips & Salty Snacks",
    subtitle: "Chips, crackers, popcorn & pretzels",
    icon: "fast-food-outline",
  },
  nuts: { title: "Chips & Salty Snacks", subtitle: "Chips, crackers, popcorn & pretzels", icon: "leaf-outline" },
  crackers: {
    title: "Chips & Salty Snacks",
    subtitle: "Chips, crackers, popcorn & pretzels",
    icon: "fast-food-outline",
  },
  cookies: { title: "Cookies & Candy", subtitle: "Cookies, chocolate, candy & ice cream", icon: "ice-cream-outline" },
  candy: { title: "Cookies & Candy", subtitle: "Cookies, chocolate, candy & ice cream", icon: "ice-cream-outline" },
  chocolate: { title: "Cookies & Candy", subtitle: "Cookies, chocolate, candy & ice cream", icon: "ice-cream-outline" },
  iceCream: { title: "Cookies & Candy", subtitle: "Cookies, chocolate, candy & ice cream", icon: "ice-cream-outline" },
  soda: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  energyDrinks: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  sportsDrinks: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  juice: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  tea: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  coffee: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "cafe-outline" },
  water: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  meltDrinks: { title: "Beverages", subtitle: "Soda, juice, energy drinks, water & more", icon: "water-outline" },
  milk: { title: "Dairy", subtitle: "Milk, yogurt, cheese & butter", icon: "cafe-outline" },
  plantMilk: { title: "Dairy", subtitle: "Milk, yogurt, cheese & butter", icon: "cafe-outline" },
  yogurt: { title: "Dairy", subtitle: "Milk, yogurt, cheese & butter", icon: "cafe-outline" },
  cheese: { title: "Dairy", subtitle: "Milk, yogurt, cheese & butter", icon: "cafe-outline" },
  butter: { title: "Dairy", subtitle: "Milk, yogurt, cheese & butter", icon: "cafe-outline" },
  instantNoodles: {
    title: "Noodles & Pasta",
    subtitle: "Pasta, instant noodles & mac & cheese",
    icon: "restaurant-outline",
  },
  pasta: { title: "Noodles & Pasta", subtitle: "Pasta, instant noodles & mac & cheese", icon: "restaurant-outline" },
  macAndCheese: {
    title: "Noodles & Pasta",
    subtitle: "Pasta, instant noodles & mac & cheese",
    icon: "restaurant-outline",
  },
  bread: { title: "Bread & Bakery", subtitle: "Bread, bagels, tortillas & muffins", icon: "basket-outline" },
  bagels: { title: "Bread & Bakery", subtitle: "Bread, bagels, tortillas & muffins", icon: "basket-outline" },
  tortillas: { title: "Bread & Bakery", subtitle: "Bread, bagels, tortillas & muffins", icon: "basket-outline" },
  muffins: { title: "Bread & Bakery", subtitle: "Bread, bagels, tortillas & muffins", icon: "basket-outline" },
  pastries: { title: "Bread & Bakery", subtitle: "Bread, bagels, tortillas & muffins", icon: "basket-outline" },
  ketchup: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  mustard: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  mayonnaise: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  salsa: { title: "Condiments & Sauces", subtitle: "Ketchup, mustard, mayo, salsa & more", icon: "nutrition-outline" },
  hotSauce: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  bbqSauce: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  soySauce: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  pastaSauce: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  saladDressing: {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
  },
  peanutButter: { title: "Spreads", subtitle: "Peanut butter, jam & hummus", icon: "nutrition-outline" },
  jam: { title: "Spreads", subtitle: "Peanut butter, jam & hummus", icon: "nutrition-outline" },
  hummus: { title: "Spreads", subtitle: "Peanut butter, jam & hummus", icon: "nutrition-outline" },
  frozenPizza: { title: "Frozen Foods", subtitle: "Frozen meals, pizza, vegetables & fries", icon: "snow-outline" },
  frozenMeals: { title: "Frozen Foods", subtitle: "Frozen meals, pizza, vegetables & fries", icon: "snow-outline" },
  frozenVegetables: {
    title: "Frozen Foods",
    subtitle: "Frozen meals, pizza, vegetables & fries",
    icon: "snow-outline",
  },
  frozenFries: { title: "Frozen Foods", subtitle: "Frozen meals, pizza, vegetables & fries", icon: "snow-outline" },
  cannedSoup: { title: "Canned Foods", subtitle: "Canned soup, beans, tuna & vegetables", icon: "cube-outline" },
  cannedBeans: { title: "Canned Foods", subtitle: "Canned soup, beans, tuna & vegetables", icon: "cube-outline" },
  cannedTuna: { title: "Canned Foods", subtitle: "Canned soup, beans, tuna & vegetables", icon: "cube-outline" },
  cannedVegetables: { title: "Canned Foods", subtitle: "Canned soup, beans, tuna & vegetables", icon: "cube-outline" },
  bacon: { title: "Meat & Protein", subtitle: "Bacon, sausage, deli meats & hot dogs", icon: "fish-outline" },
  sausage: { title: "Meat & Protein", subtitle: "Bacon, sausage, deli meats & hot dogs", icon: "fish-outline" },
  hotDogs: { title: "Meat & Protein", subtitle: "Bacon, sausage, deli meats & hot dogs", icon: "fish-outline" },
  deli: { title: "Meat & Protein", subtitle: "Bacon, sausage, deli meats & hot dogs", icon: "fish-outline" },
  proteinBars: {
    title: "Protein Bars & Supplements",
    subtitle: "Protein bars, shakes & powders",
    icon: "barbell-outline",
  },
  proteinPowder: {
    title: "Protein Bars & Supplements",
    subtitle: "Protein bars, shakes & powders",
    icon: "barbell-outline",
  },
  babyFood: { title: "Baby Food", subtitle: "Infant and toddler purees", icon: "heart-outline" },
  petFood: { title: "Pet Food", subtitle: "Dog and cat food", icon: "paw-outline" },
  wine: { title: "Wine", subtitle: "Red, white, and sparkling wine", icon: "wine-outline" },
  beer: { title: "Beer", subtitle: "Lager, ale, and craft beer", icon: "beer-outline" },
  seltzer: { title: "Hard Seltzer", subtitle: "Spiked seltzers and coolers", icon: "beer-outline" },
  spirits: { title: "Spirits", subtitle: "Vodka, whiskey, rum, and liquor", icon: "beer-outline" },
};

/** Legacy grouped Discover ids → primary leaf for URL backward compatibility. */
export const LEGACY_DISCOVER_GROUP_IDS: Record<string, FoodCategoryKey> = {
  "cereals-breakfast": "cereals",
  "snacks-chips": "chips",
  "snacks-sweet": "cookies",
  beverages: "soda",
  dairy: "milk",
  "noodles-pasta": "pasta",
  "bread-bakery": "bread",
  "condiments-sauces": "ketchup",
  spreads: "peanutButter",
  "frozen-foods": "frozenMeals",
  "canned-foods": "cannedSoup",
  "meat-protein": "bacon",
  "protein-bars-supplements": "proteinBars",
  "baby-food": "babyFood",
};

function humanizeKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function buildDiscoverSubcategories(): DiscoverSubcategory[] {
  const subs: DiscoverSubcategory[] = [];
  for (const key of Object.keys(FOOD_CATEGORIES) as FoodCategoryKey[]) {
    if (DISCOVER_EXCLUDED_KEYS.has(key)) continue;
    const cat = FOOD_CATEGORIES[key];
    const meta = SUBCATEGORY_META[key];
    subs.push({
      id: key,
      title: meta?.title ?? humanizeKey(key),
      subtitle: meta?.subtitle ?? cat.searchTerms[0] ?? humanizeKey(key),
      icon: meta?.icon ?? "nutrition-outline",
      section: SUBCATEGORY_SECTION[key] ?? "Pantry",
    });
  }
  return subs.sort((a, b) => {
    const sa = SECTION_ORDER.indexOf(a.section as (typeof SECTION_ORDER)[number]);
    const sb = SECTION_ORDER.indexOf(b.section as (typeof SECTION_ORDER)[number]);
    const sectionDiff = (sa === -1 ? 999 : sa) - (sb === -1 ? 999 : sb);
    if (sectionDiff !== 0) return sectionDiff;
    return a.title.localeCompare(b.title);
  });
}

let cachedDiscoverSubcategories: DiscoverSubcategory[] | null = null;

export function getAllDiscoverSubcategories(): DiscoverSubcategory[] {
  if (!cachedDiscoverSubcategories) {
    cachedDiscoverSubcategories = buildDiscoverSubcategories();
  }
  return cachedDiscoverSubcategories;
}

export function getDiscoverSubcategoryById(id: string): DiscoverSubcategory | undefined {
  const resolved = LEGACY_DISCOVER_GROUP_IDS[id] ?? id;
  return getAllDiscoverSubcategories().find((s) => s.id === resolved);
}

/** @deprecated Use getDiscoverSubcategoryById */
export function getDiscoverCategoryGroupById(id: string): DiscoverSubcategory | undefined {
  return getDiscoverSubcategoryById(id);
}

/** @deprecated Use getAllDiscoverSubcategories */
export function getDiscoverCategoryGroups(): DiscoverSubcategory[] {
  return getAllDiscoverSubcategories();
}

const LEGACY_GROUP_DISPLAY: Record<
  string,
  { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap; section: string }
> = {
  "cereals-breakfast": {
    title: "Cereals & Breakfast",
    subtitle: "Boxed cereals, oatmeal & breakfast foods",
    icon: "sunny-outline",
    section: "Breakfast",
  },
  "snacks-chips": {
    title: "Chips & Salty Snacks",
    subtitle: "Chips, crackers, popcorn & pretzels",
    icon: "fast-food-outline",
    section: "Snacks",
  },
  "snacks-sweet": {
    title: "Cookies & Candy",
    subtitle: "Cookies, chocolate, candy & ice cream",
    icon: "ice-cream-outline",
    section: "Snacks",
  },
  beverages: {
    title: "Beverages",
    subtitle: "Soda, juice, energy drinks, water & more",
    icon: "water-outline",
    section: "Beverages",
  },
  dairy: { title: "Dairy", subtitle: "Milk, yogurt, cheese & butter", icon: "cafe-outline", section: "Dairy" },
  "noodles-pasta": {
    title: "Noodles & Pasta",
    subtitle: "Pasta, instant noodles & mac & cheese",
    icon: "restaurant-outline",
    section: "Meals",
  },
  "bread-bakery": {
    title: "Bread & Bakery",
    subtitle: "Bread, bagels, tortillas & muffins",
    icon: "basket-outline",
    section: "Bakery",
  },
  "condiments-sauces": {
    title: "Condiments & Sauces",
    subtitle: "Ketchup, mustard, mayo, salsa & more",
    icon: "nutrition-outline",
    section: "Condiments",
  },
  spreads: {
    title: "Spreads",
    subtitle: "Peanut butter, jam & hummus",
    icon: "nutrition-outline",
    section: "Condiments",
  },
  "frozen-foods": {
    title: "Frozen Foods",
    subtitle: "Frozen meals, pizza, vegetables & fries",
    icon: "snow-outline",
    section: "Frozen & Canned",
  },
  "canned-foods": {
    title: "Canned Foods",
    subtitle: "Canned soup, beans, tuna & vegetables",
    icon: "cube-outline",
    section: "Frozen & Canned",
  },
  "meat-protein": {
    title: "Meat & Protein",
    subtitle: "Bacon, sausage, deli meats & hot dogs",
    icon: "fish-outline",
    section: "Meat & Protein",
  },
  "protein-bars-supplements": {
    title: "Protein Bars & Supplements",
    subtitle: "Protein bars, shakes & powders",
    icon: "barbell-outline",
    section: "Meat & Protein",
  },
  "baby-food": { title: "Baby Food", subtitle: "Infant and toddler purees", icon: "heart-outline", section: "More" },
  "pet-food": { title: "Pet Food", subtitle: "Dog and cat food", icon: "paw-outline", section: "More" },
  misc: {
    title: "Miscellaneous",
    subtitle: "Pickles, condiments & pantry staples",
    icon: "apps-outline",
    section: "More",
  },
  additional: {
    title: "Additional",
    subtitle: "Granola bars & other packaged foods",
    icon: "apps-outline",
    section: "More",
  },
};

export function getLegacyDiscoverGroups(): DiscoverSubcategory[] {
  return Object.entries(LEGACY_DISCOVER_GROUP_IDS).map(([groupId, leafKey]) => {
    const display = LEGACY_GROUP_DISPLAY[groupId];
    return {
      id: leafKey,
      title: display.title,
      subtitle: display.subtitle,
      icon: display.icon,
      section: display.section,
    };
  });
}

export function getSubcategoryById(id: string): DiscoverSubcategory | undefined {
  return getDiscoverSubcategoryById(id);
}

/** Leaf key used for curated pools and alternatives matching. */
export function getCuratedPoolKey(subcategoryId: string): FoodCategoryKey {
  const sub = getDiscoverSubcategoryById(subcategoryId);
  return (sub?.id ?? normalizeLeafKey(subcategoryId)) as FoodCategoryKey;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function getSubcategoryOffTags(subcategory: DiscoverSubcategory): string[] {
  const cat = FOOD_CATEGORIES[subcategory.id];
  return cat ? uniqueStrings(cat.offCategoryTags) : [];
}

export function getSubcategorySearchTerms(subcategory: DiscoverSubcategory): string[] {
  const cat = FOOD_CATEGORIES[subcategory.id];
  return cat ? uniqueStrings(cat.searchTerms) : [];
}

/** @deprecated Use getSubcategoryOffTags */
export function getGroupOffTags(group: DiscoverSubcategory): string[] {
  return getSubcategoryOffTags(group);
}

/** @deprecated Use getSubcategorySearchTerms */
export function getGroupSearchTerms(group: DiscoverSubcategory): string[] {
  return getSubcategorySearchTerms(group);
}

/** Primary English search term for paginated US OFF browse. */
export function getGroupPrimarySearchTerm(group: DiscoverSubcategory): string {
  const terms = getSubcategorySearchTerms(group);
  return terms[0] ?? group.title;
}

export type GroupSearchQuery = { type: "category"; value: string } | { type: "term"; value: string };

/** Rotating OFF queries for a discover subcategory. */
export function getGroupSearchQueries(group: DiscoverSubcategory): GroupSearchQuery[] {
  const terms = getSubcategorySearchTerms(group).map((value) => ({ type: "term" as const, value }));
  const tags = getSubcategoryOffTags(group).map((value) => ({ type: "category" as const, value }));
  return [...terms, ...tags];
}

export function getGroupSearchQueryForPage(group: DiscoverSubcategory, page: number): GroupSearchQuery | null {
  const queries = getGroupSearchQueries(group);
  if (queries.length === 0) return null;
  return queries[(Math.max(1, page) - 1) % queries.length];
}
