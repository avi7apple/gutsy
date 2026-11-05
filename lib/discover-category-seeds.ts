/**
 * Curated US household products per Discover leaf subcategory.
 * Legacy group keys are migrated to leaf keys at runtime via classification.
 */

import type { AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import { detectAlternativeArchetype } from "@/lib/alternative-archetypes";
import { getAlternativesSeedsForArchetype } from "@/lib/alternative-seeds";
import { getBakedSeedProduct, isSeedInMarket } from "@/lib/alternative-seeds/baked";
import { isPlaceholderSeed } from "@/lib/alternative-seeds/seed-validity";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { getActiveMarket } from "@/lib/market";
import {
  detectProductCategory,
  getCuratedPoolKey,
  LEGACY_DISCOVER_GROUP_IDS,
  normalizeLeafKey,
} from "@/lib/food-categories";

export const DISCOVER_CATEGORY_PRODUCT_COUNT = 11;

export type CuratedSeedNutrition = {
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  saturated_fat_g?: number;
};

export type CategoryCuratedProduct = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
  /** Alternatives-only quality tier override. */
  archetype?: AlternativeArchetypeId;
  /** Override automatic leaf classification in buildLeafPool. */
  leaf?: string;
  /**
   * Baked-in nutrition per 100g (label-verified) so alternatives score
   * deterministically even when the live OFF lookup fails or rate-limits.
   */
  nutrition?: CuratedSeedNutrition;
  /** Baked-in ingredient list for offline scoring. */
  ingredients?: string;
};

const CATEGORY_PRODUCTS: Record<string, CategoryCuratedProduct[]> = {
  "cereals-breakfast": [
    {
      barcode: "016000169685",
      name: "Honey Nut Cheerios",
      brand: "General Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/600/016/9685/front_en.78.200.jpg",
    },
    {
      barcode: "041192100437",
      name: "Frosted Flakes",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/119/210/0437/front_en.34.200.jpg",
    },
    {
      barcode: "038000219740",
      name: "Froot Loops",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/800/021/9740/front_en.20.200.jpg",
    },
    {
      barcode: "016000275348",
      name: "Lucky Charms",
      brand: "General Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/600/027/5348/front_en.34.200.jpg",
    },
    {
      barcode: "016000171138",
      name: "Cinnamon Toast Crunch",
      brand: "General Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/600/017/1138/front_en.42.200.jpg",
    },
    {
      barcode: "065633134430",
      name: "Reese's Puffs",
      brand: "General Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/006/563/313/4430/front_en.22.200.jpg",
    },
    {
      barcode: "030000063019",
      name: "Cap'n Crunch Original",
      brand: "Cap'n Crunch",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/000/006/3019/front_en.6.200.jpg",
    },
    {
      barcode: "0038000016219",
      name: "Special K Original",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/800/001/6219/front_en.21.400.jpg",
    },
    {
      barcode: "041192102431",
      name: "Raisin Bran",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/119/210/2431/front_en.39.200.jpg",
    },
  ],
  "snacks-chips": [
    {
      barcode: "0028400199148",
      name: "Classic Potato Chips",
      brand: "Lay's",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/019/9148/front_en.82.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0028400517799",
      name: "Nacho Cheese Tortilla Chips",
      brand: "Doritos",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/051/7799/front_en.43.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0028400314091",
      name: "Cheetos Crunchy",
      brand: "Cheetos",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/031/4091/front_en.10.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0028400516686",
      name: "Original Potato Chips",
      brand: "Ruffles",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/051/6686/front_en.35.400.jpg",
      leaf: "chips",
    },
    {
      barcode: "0038000138416",
      name: "Original Potato Crisps",
      brand: "Pringles",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/800/013/8416/front_en.140.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0816925022450",
      name: "Original Popcorn",
      brand: "SkinnyPop",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/692/502/2450/front_en.62.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0014100085782",
      name: "Goldfish Whole Grain Cheddar Crackers",
      brand: "Pepperidge Farm",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/410/008/5782/front_en.13.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0044000058241",
      name: "Original Crackers",
      brand: "Ritz",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/400/005/8241/front_en.9.400.jpg",
      leaf: "chips",
    },
    {
      barcode: "0077975088159",
      name: "Mini Pretzels",
      brand: "Snyder's of Hanover",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/797/508/8159/front_en.5.200.jpg",
      leaf: "chips",
    },
    {
      barcode: "0029000016293",
      name: "Dry Roasted Peanuts",
      brand: "Planters",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/900/001/6293/front_en.5.200.jpg",
      leaf: "chips",
    },
  ],
  "snacks-sweet": [
    {
      barcode: "0044000032029",
      name: "Oreo Original",
      brand: "Oreo",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/400/003/2029/front_en.7.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0044000033385",
      name: "Chips Ahoy Original",
      brand: "Chips Ahoy",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/400/003/3385/front_en.36.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0034000241002",
      name: "Hershey's Milk Chocolate with Almonds",
      brand: "Hershey's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/400/024/1002/front_en.3.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0034000442959",
      name: "Reese's Peanut Butter Cups",
      brand: "Reese's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/400/044/2959/front_fr.92.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "04043108",
      name: "M&M's Milk Chocolate",
      brand: "M&M's",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/404/3108/front_en.11.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "5900951311505",
      name: "Snickers",
      brand: "Snickers",
      imageUrl: "https://images.openfoodfacts.org/images/products/590/095/131/1505/front_en.198.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0034000087525",
      name: "KitKat Crisp Wafers",
      brand: "Hershey's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/400/008/7525/front_en.3.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0058496893903",
      name: "Skittles Original",
      brand: "Skittles",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/849/689/3903/front_en.26.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0076840100477",
      name: "Ben & Jerry's Chocolate Fudge Brownie",
      brand: "Ben & Jerry's",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/684/010/0477/front_en.8.400.jpg",
      leaf: "cookies",
    },
    {
      barcode: "0074570082025",
      name: "Häagen-Dazs Vanilla Ice Cream",
      brand: "Häagen-Dazs",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/457/008/2025/front_en.12.400.jpg",
      leaf: "cookies",
    },
  ],
  "beverages": [
    {
      barcode: "04904403",
      name: "Coca-Cola Original",
      brand: "Coca-Cola",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/490/4403/front_en.93.400.jpg",
      leaf: "soda",
    },
    {
      barcode: "01201303",
      name: "Pepsi",
      brand: "Pepsi",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/120/1303/front_en.68.400.jpg",
      leaf: "soda",
    },
    {
      barcode: "07831504",
      name: "Dr Pepper",
      brand: "Dr Pepper",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/783/1504/front_en.222.400.jpg",
      leaf: "soda",
    },
    {
      barcode: "0611269991000",
      name: "Red Bull Energy Drink",
      brand: "Red Bull",
      imageUrl: "https://images.openfoodfacts.org/images/products/061/126/999/1000/front_en.108.200.jpg",
      leaf: "energyDrinks",
    },
    {
      barcode: "0070847012474",
      name: "Monster Zero Ultra",
      brand: "Monster Energy",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/084/701/2474/front_en.272.400.jpg",
      leaf: "energyDrinks",
    },
    {
      barcode: "0052000121780",
      name: "Gatorade Thirst Quencher Lemon Lime",
      brand: "Gatorade",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/200/012/1780/front_en.4.400.jpg",
      leaf: "sportsDrinks",
    },
    {
      barcode: "0048500202746",
      name: "Tropicana Orange Juice",
      brand: "Tropicana",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/850/020/2746/front_en.11.400.jpg",
      leaf: "juice",
    },
    {
      barcode: "5711953117985",
      name: "Frappuccino Mocha",
      brand: "Starbucks",
      imageUrl: "https://images.openfoodfacts.org/images/products/571/195/311/7985/front_en.8.400.jpg",
      leaf: "coffee",
    },
    {
      barcode: "0613008743888",
      name: "Arizona Green Tea with Honey",
      brand: "Arizona",
      imageUrl: "https://images.openfoodfacts.org/images/products/061/300/874/3888/front_fr.59.400.jpg",
      leaf: "tea",
    },
    {
      barcode: "0049000026566",
      name: "Dasani Purified Water",
      brand: "Dasani",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/002/6566/front_fr.10.400.jpg",
      leaf: "water",
    },
  ],
  "dairy": [
    {
      barcode: "0742365006791",
      name: "Organic Whole Milk",
      brand: "Horizon Organic",
      imageUrl: "https://images.openfoodfacts.org/images/products/074/236/500/6791/front_en.4.200.jpg",
    },
    {
      barcode: "0041383090103",
      name: "2% Reduced Fat Milk",
      brand: "Lactaid",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/138/309/0103/front_en.48.200.jpg",
    },
    {
      barcode: "0894700010199",
      name: "Greek Yogurt Lowfat Plain",
      brand: "Chobani",
      imageUrl: "https://images.openfoodfacts.org/images/products/089/470/001/0199/front_en.54.200.jpg",
    },
    {
      barcode: "0894700010045",
      name: "Greek Yogurt Strawberry",
      brand: "Chobani",
      imageUrl: "https://images.openfoodfacts.org/images/products/089/470/001/0045/front_en.170.200.jpg",
    },
    {
      barcode: "0070470004303",
      name: "Original Strawberry Yogurt",
      brand: "Yoplait",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/047/000/4303/front_en.84.200.jpg",
    },
    {
      barcode: "0046100007174",
      name: "Light String Cheese",
      brand: "Sargento",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/610/000/7174/front_en.56.200.jpg",
    },
    {
      barcode: "0021000615261",
      name: "American Cheese Singles",
      brand: "Kraft",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/100/061/5261/front_en.79.200.jpg",
    },
    {
      barcode: "0072830005579",
      name: "Extra Sharp White Cheddar",
      brand: "Tillamook",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/283/000/5579/front_en.7.200.jpg",
    },
    {
      barcode: "0034500151818",
      name: "Salted Butter",
      brand: "Land O Lakes",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/450/015/1818/front_en.28.200.jpg",
    },
    {
      barcode: "0767707001067",
      name: "Pure Irish Butter",
      brand: "Kerrygold",
      imageUrl: "https://images.openfoodfacts.org/images/products/076/770/700/1067/front_en.83.400.jpg",
    },
  ],
  "noodles-pasta": [
    {
      barcode: "0031146150601",
      name: "Shin Ramyun Noodle Soup",
      brand: "Nongshim",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/114/615/0601/front_en.297.400.jpg",
    },
    {
      barcode: "0070662026038",
      name: "Top Ramen Chicken Flavor",
      brand: "Nissin",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/066/202/6038/front_en.35.200.jpg",
    },
    {
      barcode: "8801073144484",
      name: "Buldak Carbonara Ramen",
      brand: "Buldak",
      imageUrl: "https://images.openfoodfacts.org/images/products/880/107/314/4484/front_de.13.200.jpg",
    },
    {
      barcode: "0021000010875",
      name: "Mac & Cheese",
      brand: "Kraft",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/100/001/0875/front_en.115.200.jpg",
    },
    {
      barcode: "0015300014985",
      name: "Mac 'n Cheese Bold & Cheesy",
      brand: "Cheetos",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/530/001/4985/front_en.8.200.jpg",
    },
    {
      barcode: "0021000658930",
      name: "Shell Pasta & Cheese",
      brand: "Velveeta",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/100/065/8930/front_en.43.200.jpg",
    },
    {
      barcode: "8076809529419",
      name: "Whole Wheat Spaghetti",
      brand: "Barilla",
      imageUrl: "https://images.openfoodfacts.org/images/products/807/680/952/9419/front_fr.1666.200.jpg",
    },
    {
      barcode: "0076808005851",
      name: "Whole Grain Penne",
      brand: "Barilla",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/680/800/5851/front_en.62.400.jpg",
    },
    {
      barcode: "0076808518290",
      name: "Tri-Color Rotini",
      brand: "Barilla",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/680/851/8290/front_en.45.200.jpg",
    },
    {
      barcode: "0857183005670",
      name: "Chickpea Rotini",
      brand: "Banza",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/718/300/5670/front_en.68.200.jpg",
    },
  ],
  "bread-bakery": [
    {
      barcode: "0064947130213",
      name: "Classic White Bread",
      brand: "Wonder",
      imageUrl: "https://images.openfoodfacts.org/images/products/006/494/713/0213/front_en.15.200.jpg",
    },
    {
      barcode: "0072250037129",
      name: "100% Whole Wheat Bread",
      brand: "Nature's Own",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/225/003/7129/front_en.159.200.jpg",
    },
    {
      barcode: "0048121277079",
      name: "Plain Bagels",
      brand: "Thomas'",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/812/127/7079/front_en.156.200.jpg",
    },
    {
      barcode: "0048121253196",
      name: "Everything Bagels",
      brand: "Thomas'",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/812/125/3196/front_en.129.200.jpg",
    },
    {
      barcode: "0073731200056",
      name: "Street Tacos Yellow Corn Tortillas",
      brand: "Mission",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/373/120/0056/front_en.6.200.jpg",
    },
    {
      barcode: "0869066000368",
      name: "Almond Flour Tortillas",
      brand: "Siete",
      imageUrl: "https://images.openfoodfacts.org/images/products/086/906/600/0368/front_en.109.200.jpg",
    },
    {
      barcode: "0013087101430",
      name: "Wild Blueberry Muffin",
      brand: "Otis Spunkmeyer",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/308/710/1430/front_en.9.200.jpg",
    },
    {
      barcode: "0072030018379",
      name: "Chocolate Chip Muffins",
      brand: "Entenmann's Little Bites",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/203/001/8379/front_en.5.200.jpg",
    },
    {
      barcode: "0024300041020",
      name: "Honey Buns",
      brand: "Little Debbie",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/430/004/1020/front_en.28.200.jpg",
    },
    {
      barcode: "0888109150044",
      name: "Powdered Mini Donuts",
      brand: "Hostess",
      imageUrl: "https://images.openfoodfacts.org/images/products/088/810/915/0044/front_en.33.200.jpg",
    },
  ],
  "condiments-sauces": [
    {
      barcode: "0013000006057",
      name: "Tomato Ketchup",
      brand: "Heinz",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/300/000/6057/front_en.98.400.jpg",
    },
    {
      barcode: "0041500007229",
      name: "Classic Yellow Mustard",
      brand: "French's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/150/000/7229/front_en.26.200.jpg",
    },
    {
      barcode: "0048001213487",
      name: "Real Mayonnaise",
      brand: "Hellmann's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/800/121/3487/front_en.105.400.jpg",
    },
    {
      barcode: "0071100005783",
      name: "Original Ranch Dressing",
      brand: "Hidden Valley",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/110/000/5783/front_en.5.200.jpg",
    },
    {
      barcode: "0041321006609",
      name: "Italian Dressing",
      brand: "Wish-Bone",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/132/100/6609/front_en.11.200.jpg",
    },
    {
      barcode: "0028400032827",
      name: "Chunky Salsa Medium",
      brand: "Tostitos",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/003/2827/front_en.9.200.jpg",
    },
    {
      barcode: "0041565141166",
      name: "Chunky Salsa Medium",
      brand: "Pace",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/156/514/1166/front_en.3.200.jpg",
    },
    {
      barcode: "0734756010098",
      name: "Original BBQ Sauce",
      brand: "Stubb's",
      imageUrl: "https://images.openfoodfacts.org/images/products/073/475/601/0098/front_en.20.200.jpg",
    },
    {
      barcode: "0041390000904",
      name: "Soy Sauce",
      brand: "Kikkoman",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/139/000/0904/front_en.31.400.jpg",
    },
    {
      barcode: "0041500951249",
      name: "RedHot Buffalo Wings Sauce",
      brand: "Frank's RedHot",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/150/095/1249/front_en.22.200.jpg",
    },
  ],
  "spreads": [
    {
      barcode: "0051500255162",
      name: "Creamy Peanut Butter",
      brand: "Jif",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/150/025/5162/front_en.197.200.jpg",
    },
    {
      barcode: "0037600105682",
      name: "Natural Creamy Peanut Butter",
      brand: "Skippy",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/760/010/5682/front_en.28.200.jpg",
    },
    {
      barcode: "0051500016671",
      name: "Low Sugar Concord Grape Jelly",
      brand: "Smucker's",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/150/001/6671/front_en.3.200.jpg",
    },
    {
      barcode: "0088702108347",
      name: "Strawberry Fruit Spread",
      brand: "Bonne Maman",
      imageUrl: "https://images.openfoodfacts.org/images/products/008/870/210/8347/front_en.11.400.jpg",
    },
    {
      barcode: "0051500023259",
      name: "Simply Fruit Strawberry",
      brand: "Smucker's",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/150/002/3259/front_en.16.200.jpg",
    },
    {
      barcode: "0040822011143",
      name: "Classic Hummus",
      brand: "Sabra",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/082/201/1143/front_en.66.200.jpg",
    },
    {
      barcode: "0040822011549",
      name: "Roasted Red Pepper Hummus",
      brand: "Sabra",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/082/201/1549/front_en.56.200.jpg",
    },
    {
      barcode: "0044115016013",
      name: "Classic Original Hummus",
      brand: "Cedar's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/411/501/6013/front_en.3.200.jpg",
    },
    {
      barcode: "0009800895007",
      name: "Nutella Hazelnut Spread",
      brand: "Nutella",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/980/089/5007/front_en.106.400.jpg",
    },
    {
      barcode: "0021788506959",
      name: "Biscoff Cookie Butter",
      brand: "Lotus",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/178/850/6959/front_en.30.200.jpg",
    },
  ],
  "frozen-foods": [
    {
      barcode: "0071921873547",
      name: "Rising Crust Sausage & Pepperoni Pizza",
      brand: "DiGiorno",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/192/187/3547/front_en.8.200.jpg",
    },
    {
      barcode: "0072180632456",
      name: "French Bread Five Cheese & Garlic Pizza",
      brand: "Red Baron",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/218/063/2456/front_en.20.200.jpg",
    },
    {
      barcode: "0013800103420",
      name: "Macaroni & Cheese",
      brand: "Stouffer's",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/380/010/3420/front_en.5.200.jpg",
    },
    {
      barcode: "0072655401044",
      name: "Chicken Fried Rice",
      brand: "Healthy Choice",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/265/540/1044/front_en.53.200.jpg",
    },
    {
      barcode: "0014500021830",
      name: "Broccoli Florets",
      brand: "Birds Eye",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/450/002/1830/front_en.43.200.jpg",
    },
    {
      barcode: "0014500014092",
      name: "Mixed Vegetables",
      brand: "Birds Eye",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/450/001/4092/front_en.12.200.jpg",
    },
    {
      barcode: "0013120002861",
      name: "Crispy Crinkles French Fries",
      brand: "Ore-Ida",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/312/000/2861/front_en.58.200.jpg",
    },
    {
      barcode: "0013120085727",
      name: "Golden Crinkles Fries",
      brand: "Ore-Ida",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/312/008/5727/front_en.20.400.jpg",
    },
    {
      barcode: "0013120000829",
      name: "Crispy Tater Tots",
      brand: "Ore-Ida",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/312/000/0829/front_en.83.200.jpg",
    },
    {
      barcode: "0013800174208",
      name: "Five Cheese Rigatoni",
      brand: "Lean Cuisine",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/380/017/4208/front_en.104.200.jpg",
    },
  ],
  "canned-foods": [
    {
      barcode: "0063211024579",
      name: "Condensed Homestyle Chicken Noodle Soup",
      brand: "Campbell's",
      imageUrl: "https://images.openfoodfacts.org/images/products/006/321/102/4579/front_en.8.200.jpg",
    },
    {
      barcode: "0051000058874",
      name: "Tomato Soup",
      brand: "Campbell's",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/100/005/8874/front_en.32.200.jpg",
    },
    {
      barcode: "0020000104737",
      name: "Whole Kernel Sweet Corn",
      brand: "Green Giant",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/000/010/4737/front_en.12.400.jpg",
    },
    {
      barcode: "0024000162872",
      name: "Cut Green Beans",
      brand: "Del Monte",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/400/016/2872/front_en.3.200.jpg",
    },
    {
      barcode: "0039400018803",
      name: "Black Beans",
      brand: "Bush's Best",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/940/001/8803/front_en.108.200.jpg",
    },
    {
      barcode: "0039400017080",
      name: "Organic Chick Peas",
      brand: "Bush's Best",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/940/001/7080/front_en.13.200.jpg",
    },
    {
      barcode: "08052801",
      name: "Chunk Light Tuna in Water",
      brand: "StarKist",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/805/2801/front_en.18.200.jpg",
    },
    {
      barcode: "0027000380406",
      name: "Diced Tomatoes",
      brand: "Hunt's",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/700/038/0406/front_en.36.200.jpg",
    },
    {
      barcode: "0051000232830",
      name: "SpaghettiOs Original",
      brand: "Campbell's",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/100/023/2830/front_en.36.200.jpg",
    },
    {
      barcode: "0039400016144",
      name: "Original Baked Beans",
      brand: "Bush's Best",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/940/001/6144/front_en.8.200.jpg",
    },
  ],
  "meat-protein": [
    {
      barcode: "0044700008577",
      name: "Bologna",
      brand: "Oscar Mayer",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/470/000/8577/front_en.38.400.jpg",
    },
    {
      barcode: "0070800041183",
      name: "Bacon",
      brand: "Smithfield",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/080/004/1183/front_en.15.400.jpg",
    },
    {
      barcode: "0044500201376",
      name: "Slow Roasted Turkey Breast",
      brand: "Hillshire Farm",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/450/020/1376/front_en.57.400.jpg",
    },
    {
      barcode: "0054500193243",
      name: "Beef Franks",
      brand: "Ball Park",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/450/019/3243/front_en.10.400.jpg",
    },
    {
      barcode: "0077900003141",
      name: "Original Pork Sausage Patties",
      brand: "Jimmy Dean",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/790/000/3141/front_en.4.400.jpg",
    },
    {
      barcode: "085239002100",
      name: "All natural frozen beef patties",
      brand: "Good & Gather",
      imageUrl: "https://images.openfoodfacts.org/images/products/008/523/900/2100/front_en.11.200.jpg",
    },
    {
      barcode: "0078742127088",
      name: "LARGE WHITE EGGS",
      brand: "Great Value",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/874/212/7088/front_en.104.200.jpg",
    },
    {
      barcode: "085239041475",
      name: "Good & gather low moisture part skim mozzarella single sticks",
      brand: "Good and Gather",
      imageUrl: "https://images.openfoodfacts.org/images/products/008/523/904/1475/front_en.5.200.jpg",
    },
    {
      barcode: "0078742122045",
      name: "Dry Roasted Peanuts",
      brand: "Great Value",
      imageUrl: "https://images.openfoodfacts.org/images/products/019/434/619/6845/front_en.6.200.jpg",
    }
  ],
  "protein-bars-supplements": [
    {
      barcode: "0643843714477",
      name: "Chocolate Protein Shake",
      brand: "Premier Protein",
      imageUrl: "https://images.openfoodfacts.org/images/products/064/384/371/4477/front_en.347.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0180530000715",
      name: "Protein Shake",
      brand: "Muscle Milk",
      imageUrl: "https://images.openfoodfacts.org/images/products/018/053/000/0715/front_en.65.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0811620021951",
      name: "High Protein Milk Shake Chocolate",
      brand: "Core Power",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/162/002/1951/front_en.716.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0888849000012",
      name: "Chocolate Chip Cookie Dough Protein Bar",
      brand: "Quest",
      imageUrl: "https://images.openfoodfacts.org/images/products/088/884/900/0012/front_en.320.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0749826126487",
      name: "Chocolate Peanut Butter Bar",
      brand: "Pure Protein",
      imageUrl: "https://images.openfoodfacts.org/images/products/074/982/612/6487/front_en.147.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0722252600448",
      name: "Chocolate Mint Protein Bar",
      brand: "Clif Builders",
      imageUrl: "https://images.openfoodfacts.org/images/products/072/225/260/0448/front_en.5.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0016000457232",
      name: "Protein Chewy Bars",
      brand: "Nature Valley",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/600/045/7232/front_en.71.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0748927052404",
      name: "Gold Standard 100% Whey",
      brand: "Optimum Nutrition",
      imageUrl: "https://images.openfoodfacts.org/images/products/074/892/705/2404/front_en.4.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0851770008631",
      name: "Organic Protein",
      brand: "Orgain",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/177/000/8631/front_en.152.400.jpg",
      leaf: "proteinBars",
    },
    {
      barcode: "0811620022187",
      name: "Nutrition Plan Shake",
      brand: "Fairlife",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/162/002/2187/front_en.31.400.jpg",
      leaf: "proteinBars",
    },
  ],
  "baby-food": [
    {
      barcode: "0015000044992",
      name: "Strawberry Banana Puree",
      brand: "Gerber",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/500/004/4992/front_en.3.400.jpg",
    },
    {
      barcode: "0015000044862",
      name: "Sweet Potato Puree",
      brand: "Gerber",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/500/004/4862/front_en.10.400.jpg",
    },
    {
      barcode: "0015000070519",
      name: "Oatmeal Cereal",
      brand: "Gerber",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/500/007/0519/front_en.5.400.jpg",
    },
    {
      barcode: "73546344",
      name: "Whole Grain Oatmeal Cereal",
      brand: "Beech-Nut",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/007/354/6344/front_en.3.400.jpg",
    },
    {
      barcode: "05257627",
      name: "Sweet Potato & Corn",
      brand: "Beech-Nut",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/525/7627/front_en.4.400.jpg",
    },
    {
      barcode: "0015000048365",
      name: "Lil' Crunchies Snack",
      brand: "Gerber",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/500/004/8365/front_en.33.400.jpg",
    },
    {
      barcode: "0819573012798",
      name: "Pea Vegetable Purée",
      brand: "Good & Gather Baby",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/957/301/2798/front_en.11.400.jpg",
    },
    {
      barcode: "0819573011753",
      name: "Organic Teethers",
      brand: "HappyBABY",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/957/301/1753/front_en.14.400.jpg",
    },
    {
      barcode: "0681131152747",
      name: "Organic Banana Rice Rusks",
      brand: "Parent's Choice",
      imageUrl: "https://images.openfoodfacts.org/images/products/068/113/115/2747/front_en.13.400.jpg",
    },
    {
      barcode: "0052159701161",
      name: "YoBaby Pear Yogurt",
      brand: "Stonyfield Organic",
      imageUrl: "https://images.openfoodfacts.org/images/products/005/215/970/1161/front_en.25.400.jpg",
    },
  ],
};

/** Extra curated products per leaf subcategory (beyond legacy group migration). */
const LEAF_EXTRA: Partial<Record<string, CategoryCuratedProduct[]>> = {
  cereals: [
    {
      barcode: "0038000001208",
      name: "Corn Flakes",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/800/000/1208/front_en.45.200.jpg",
      nutrition: { calories: 357, protein_g: 7.1, carbs_g: 85.7, fat_g: 0, fiber_g: 2.4, sugar_g: 9.5, sodium_mg: 714 },
      ingredients:
        "Milled corn, sugar, malt flavor, contains 2% or less of salt, vitamins and minerals",
    },
    {
      barcode: "0018627703211",
      name: "GO Lean Original Cereal",
      brand: "Kashi",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/862/770/3211/front_en.24.200.jpg",
      nutrition: { calories: 310, protein_g: 19, carbs_g: 70.7, fat_g: 2.6, fiber_g: 22.4, sugar_g: 13.8, sodium_mg: 293 },
      ingredients:
        "Kashi seven whole grain honey puff cereal (hard red wheat, brown rice, honey, cane syrup, barley, triticale, oats, rye, buckwheat, sesame seeds), degerminated yellow corn flour, expeller pressed soy grits, cane syrup, soy protein isolate, oat fiber, wheat bran",
    },
    {
      barcode: "041192102431",
      name: "Raisin Bran",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/119/210/2431/front_en.39.200.jpg",
    },
  ],
  get soda() {
    // Same verified products as the soda archetype pools (with baked nutrition).
    return [
      ...(ARCHETYPE_EXTRA.conventional_soda ?? []),
      ...(ARCHETYPE_EXTRA.diet_zero_soda ?? []),
    ];
  },
  frozenMeals: [
    {
      barcode: "00991421",
      name: "Chicken Tikka Masala",
      brand: "Trader Joe's",
      leaf: "frozenMeals",
      imageUrl: "https://images.openfoodfacts.org/images/products/000/000/099/1421/front_en.85.200.jpg",
    },
  ],
};

/** Curated US category leaders keyed by alternatives archetype. */
const ARCHETYPE_EXTRA: Partial<Record<AlternativeArchetypeId, CategoryCuratedProduct[]>> = {
  functional_soda: [
    {
      barcode: "0850027702889",
      name: "Classic Root Beer",
      brand: "Olipop",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/002/770/2889/front_en.90.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 10, carbs_g: 3.1, fiber_g: 1.4, sugar_g: 0.8, sodium_mg: 8, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, Olismart (cassava root fiber, acacia fiber, guar fiber, nopal cactus, marshmallow root, calendula flower, kudzu root), cassava root syrup, apple juice concentrate, natural root beer flavor, lemon juice, burdock root, stevia leaf, Himalayan pink salt, natural vanilla flavor",
    },
    {
      barcode: "0850027702896",
      name: "Cream Soda",
      brand: "Olipop",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/002/770/2896/front_en.34.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 11, carbs_g: 4.2, fiber_g: 1.7, sugar_g: 0.6, sodium_mg: 8, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, Olismart (cassava root fiber, acacia fiber, guar fiber, nopal cactus, marshmallow root, calendula flower, kudzu root), cassava root syrup, allulose syrup, natural flavors, lemon juice concentrate, stevia leaf, Himalayan pink salt extract",
    },
    {
      barcode: "0850027702919",
      name: "Strawberry Vanilla",
      brand: "Olipop",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/002/770/2919/front_en.96.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 10, carbs_g: 3.4, fiber_g: 1.5, sugar_g: 1, sodium_mg: 6, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, Olismart (cassava root fiber, acacia fiber, guar fiber, nopal cactus, marshmallow root, calendula flower, kudzu root), strawberry juice concentrate, cassava root syrup, apple juice concentrate, lemon, Himalayan pink salt, natural flavors",
    },
    {
      barcode: "0850027702193",
      name: "Crisp Apple",
      brand: "Olipop",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/002/770/2193/front_en.57.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 13, carbs_g: 4.4, fiber_g: 2.3, sugar_g: 1.3, sodium_mg: 8, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, Olismart (cassava root fiber, chicory root inulin, Jerusalem artichoke inulin, nopal cactus, marshmallow root, calendula flower, kudzu root), apple juice concentrate, cassava root syrup, apricot juice concentrate, lemon juice concentrate, stevia leaf, malic acid, Himalayan pink salt, natural flavors",
    },
    {
      barcode: "0860003223307",
      name: "Cherry Vanilla",
      brand: "Olipop",
      imageUrl: "https://images.openfoodfacts.org/images/products/086/000/322/3307/front_en.119.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 13, carbs_g: 4.5, fiber_g: 2.5, sugar_g: 1.4, sodium_mg: 10, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, tart cherry juice concentrate, cassava root fiber, chicory root inulin, cassava root syrup, apple juice concentrate, Jerusalem artichoke inulin, lime juice, natural cherry flavor, kudzu root, marshmallow root, nopal cactus, natural vanilla flavor, calendula flower, stevia, Himalayan pink salt",
    },
    {
      barcode: "0860003223390",
      name: "Classic Grape",
      brand: "Olipop",
      imageUrl: "https://images.openfoodfacts.org/images/products/086/000/322/3390/front_en.45.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 14, carbs_g: 4.5, fiber_g: 2.5, sugar_g: 1.4, sodium_mg: 8, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, Olismart (cassava root fiber, chicory root inulin, Jerusalem artichoke inulin, nopal cactus extract, marshmallow root extract, calendula flower extract, kudzu root extract), Concord grape juice concentrate, lime juice, apple juice concentrate, cassava root syrup, tartaric acid, stevia leaf extract, Himalayan pink salt, natural grape flavor",
    },
    {
      barcode: "0810063710309",
      name: "Doc Pop",
      brand: "Poppi",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/0309/front_en.103.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 8, carbs_g: 2.5, fiber_g: 0.8, sugar_g: 1.4, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients:
        "Sparkling water, organic cane sugar, apple juice concentrate, fruit juice for color, organic apple cider vinegar, organic agave inulin, natural flavors, stevia, natural tartaric acid, natural caffeine",
    },
    {
      barcode: "0810063711054",
      name: "Cherry Cola",
      brand: "Poppi",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/1054/front_en.84.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 8, carbs_g: 2.3, fiber_g: 0.8, sugar_g: 1.4, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients:
        "Sparkling water, cassava root fiber, organic cane sugar, organic apple cider vinegar, natural flavors, apple juice concentrate, organic agave inulin, natural tartaric acid, stevia leaf extract, natural caffeine",
    },
    {
      barcode: "0810063710071",
      name: "Cherry Limeade",
      brand: "Poppi",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/0071/front_en.99.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 10, carbs_g: 2.5, fiber_g: 0.8, sugar_g: 1.4, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients:
        "Sparkling water, organic cane sugar, organic apple cider vinegar, cherry juice concentrate, organic agave inulin, natural flavors, lemon juice concentrate, lime juice concentrate, stevia",
    },
    {
      barcode: "0810063710323",
      name: "Root Beer",
      brand: "Poppi",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/0323/front_en.28.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 8, carbs_g: 2.5, fiber_g: 0.8, sugar_g: 1.4, sodium_mg: 1, protein_g: 0, fat_g: 0 },
      ingredients:
        "Sparkling water, cassava root fiber, organic cane sugar, natural flavors, apple juice concentrate, organic apple cider vinegar, organic agave inulin, stevia leaf extract, natural tartaric acid",
    },
    {
      barcode: "0810063710880",
      name: "Orange Cream",
      brand: "Poppi",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/006/371/0880/front_en.43.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 8, carbs_g: 2.5, fiber_g: 0.8, sugar_g: 1.4, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients:
        "Sparkling water, cassava root fiber, organic cane sugar, apple juice, organic apple cider vinegar, natural flavors, citric acid, organic agave inulin, stevia leaf extract, beta carotene (color), orange juice",
    },
    {
      barcode: "0849429003410",
      name: "Cola",
      brand: "Zevia",
      imageUrl: "https://images.openfoodfacts.org/images/products/084/942/900/3410/front_en.25.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 0, carbs_g: 0, sugar_g: 0, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, natural flavors, stevia leaf extract, tartaric acid, caffeine, citric acid",
    },
    {
      barcode: "0849429003380",
      name: "Ginger Root Beer",
      brand: "Zevia",
      imageUrl: "https://images.openfoodfacts.org/images/products/084/942/900/3380/front_en.3.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 0, carbs_g: 0, fiber_g: 0, sugar_g: 0, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients: "Carbonated water, natural flavors, stevia leaf extract, citric acid",
    },
    {
      barcode: "0849429003304",
      name: "Cream Soda",
      brand: "Zevia",
      imageUrl: "https://images.openfoodfacts.org/images/products/084/942/900/3304/front_en.7.200.jpg",
      archetype: "functional_soda",
      nutrition: { calories: 0, carbs_g: 0, sugar_g: 0, sodium_mg: 0, protein_g: 0, fat_g: 0 },
      ingredients: "Carbonated water, natural flavors, stevia leaf extract, citric acid",
    },
  ],
  diet_zero_soda: [
    {
      barcode: "0049000061055",
      name: "Diet Coke",
      brand: "Coca-Cola",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/006/1055/front_en.33.200.jpg",
      archetype: "diet_zero_soda",
      nutrition: { calories: 0, carbs_g: 0, sugar_g: 0, sodium_mg: 12, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, caramel color, aspartame, phosphoric acid, potassium benzoate, natural flavors, citric acid, caffeine",
    },
    {
      barcode: "0049000042566",
      name: "Coca-Cola Zero Sugar",
      brand: "Coca-Cola",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/004/2566/front_en.108.200.jpg",
      archetype: "diet_zero_soda",
      nutrition: { calories: 0, carbs_g: 0, sugar_g: 0, sodium_mg: 11, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, caramel color, phosphoric acid, aspartame, potassium benzoate, natural flavors, potassium citrate, acesulfame potassium, caffeine",
    },
    {
      barcode: "0049000037197",
      name: "Sprite Zero Sugar",
      brand: "Sprite",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/003/7197/front_en.40.200.jpg",
      archetype: "diet_zero_soda",
      nutrition: { calories: 0, carbs_g: 0.2, sugar_g: 0, sodium_mg: 10, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, citric acid, potassium citrate, natural flavors, potassium benzoate, aspartame, acesulfame potassium",
    },
    {
      barcode: "0012000018770",
      name: "Pepsi Zero Sugar",
      brand: "Pepsi",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/200/001/8770/front_en.60.200.jpg",
      archetype: "diet_zero_soda",
      nutrition: { calories: 0, carbs_g: 0, sugar_g: 0, sodium_mg: 11, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, caramel color, phosphoric acid, aspartame, natural flavor, potassium benzoate, acesulfame potassium, caffeine, citric acid, calcium disodium EDTA",
    },
    {
      barcode: "0012000171741",
      name: "Diet Pepsi",
      brand: "Pepsi",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/200/017/1741/front_en.25.200.jpg",
      archetype: "diet_zero_soda",
      nutrition: { calories: 0, carbs_g: 0, sugar_g: 0, sodium_mg: 10, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, caramel color, aspartame, phosphoric acid, potassium benzoate, caffeine, citric acid, natural flavor, acesulfame potassium",
    },
    {
      barcode: "0078000035476",
      name: "Dr Pepper Zero Sugar",
      brand: "Dr Pepper",
      imageUrl: "https://images.openfoodfacts.org/images/products/007/800/003/5476/front_en.106.200.jpg",
      archetype: "diet_zero_soda",
      nutrition: { calories: 0, carbs_g: 0, fiber_g: 0, sugar_g: 0, sodium_mg: 18, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, caramel color, phosphoric acid, aspartame, sodium benzoate, caffeine, acesulfame potassium, natural and artificial flavors, sodium phosphate",
    },
  ],
  conventional_soda: [
    {
      barcode: "0049000028904",
      name: "Coca-Cola",
      brand: "Coca-Cola",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/002/8904/front_en.16.200.jpg",
      archetype: "conventional_soda",
      nutrition: { calories: 39, carbs_g: 11, sugar_g: 11, sodium_mg: 13, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, high fructose corn syrup, caramel color, phosphoric acid, natural flavors, caffeine",
    },
    {
      barcode: "0049000024708",
      name: "Sprite",
      brand: "Sprite",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/002/4708/front_en.21.200.jpg",
      archetype: "conventional_soda",
      nutrition: { calories: 40, carbs_g: 10.8, sugar_g: 10.6, sodium_mg: 19, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, high fructose corn syrup, citric acid, natural flavors, sodium citrate, sodium benzoate",
    },
    {
      barcode: "0012000002304",
      name: "Pepsi",
      brand: "Pepsi",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/200/000/2304/front_en.54.200.jpg",
      archetype: "conventional_soda",
      nutrition: { calories: 42, carbs_g: 11.4, sugar_g: 11.4, sodium_mg: 8, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, high fructose corn syrup, caramel color, sugar, phosphoric acid, caffeine, citric acid, natural flavor",
    },
    {
      barcode: "0049000014235",
      name: "Fanta Orange",
      brand: "Fanta",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/900/001/4235/front_en.56.200.jpg",
      archetype: "conventional_soda",
      nutrition: { calories: 48, carbs_g: 13.1, sugar_g: 12.8, sodium_mg: 16, protein_g: 0, fat_g: 0 },
      ingredients:
        "Carbonated water, high fructose corn syrup, citric acid, natural flavors, sodium benzoate, modified food starch, glycerol ester of rosin, Yellow 6, Red 40",
    },
  ],
  plain_greek_yogurt: [
    {
      barcode: "0689544001737",
      name: "Total 0% Plain Greek Yogurt",
      brand: "Fage",
      imageUrl: "https://images.openfoodfacts.org/images/products/068/954/400/1737/front_en.32.200.jpg",
      archetype: "plain_greek_yogurt",
      nutrition: { calories: 53, protein_g: 10.6, carbs_g: 2.9, fat_g: 0, sugar_g: 2.9, saturated_fat_g: 0, sodium_mg: 35 },
      ingredients:
        "Grade A pasteurized skimmed milk, live active yogurt cultures (L. bulgaricus, S. thermophilus, L. acidophilus, Bifidus, L. casei)",
    },
    {
      barcode: "0689544083405",
      name: "Total 2% Plain Greek Yogurt",
      brand: "Fage",
      imageUrl: "https://images.openfoodfacts.org/images/products/068/954/408/3405/front_en.15.200.jpg",
      archetype: "plain_greek_yogurt",
      nutrition: { calories: 71, protein_g: 10, carbs_g: 2.9, fat_g: 2.1, sugar_g: 2.9, saturated_fat_g: 1.5, sodium_mg: 32 },
      ingredients:
        "Grade A pasteurized skimmed milk and cream, live active yogurt cultures (L. bulgaricus, S. thermophilus, L. acidophilus, Bifidus, L. casei)",
    },
    {
      barcode: "0894700010137",
      name: "Nonfat Plain Greek Yogurt",
      brand: "Chobani",
      imageUrl: "https://images.openfoodfacts.org/images/products/089/470/001/0137/front_en.838.200.jpg",
      archetype: "plain_greek_yogurt",
      nutrition: { calories: 53, protein_g: 9.5, carbs_g: 4, fat_g: 0, fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 35 },
      ingredients:
        "Cultured nonfat milk, S. thermophilus, L. bulgaricus, L. acidophilus, Bifidus, L. casei, L. rhamnosus",
    },
  ],
  flavored_yogurt: [
    {
      barcode: "0894700010328",
      name: "Greek Yogurt Strawberry Banana",
      brand: "Chobani",
      imageUrl: "https://images.openfoodfacts.org/images/products/089/470/001/0328/front_en.44.200.jpg",
      archetype: "flavored_yogurt",
      nutrition: { calories: 87, protein_g: 7.3, carbs_g: 10.7, fat_g: 1.7, fiber_g: 0.7, sugar_g: 9.3, saturated_fat_g: 1, sodium_mg: 37 },
      ingredients:
        "Cultured lowfat milk, cane sugar, strawberries, water, bananas, fruit pectin, guar gum, natural flavors, fruit and vegetable juice concentrate (for color), lemon juice concentrate, locust bean gum, live active cultures",
    },
    {
      barcode: "0898248001435",
      name: "Simple Ingredient Skyr Raspberry",
      brand: "Siggi's",
      imageUrl: "https://images.openfoodfacts.org/images/products/089/824/800/1435/front_en.18.200.jpg",
      archetype: "flavored_yogurt",
      nutrition: { calories: 73, protein_g: 10, carbs_g: 8, fat_g: 0, fiber_g: 0, sugar_g: 6.7, saturated_fat_g: 0, sodium_mg: 33 },
      ingredients: "Cultured pasteurized skim milk, raspberry puree, cane sugar, fruit pectin",
    },
  ],
  baked_air_popped: [
    {
      barcode: "0816925022450",
      name: "Original Popcorn",
      brand: "SkinnyPop",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/692/502/2450/front_en.62.200.jpg",
      archetype: "baked_air_popped",
      nutrition: { calories: 556, protein_g: 5.6, carbs_g: 55.6, fat_g: 38.9, fiber_g: 11.1, sugar_g: 0, saturated_fat_g: 2.8, sodium_mg: 278 },
      ingredients: "Popcorn, sunflower oil, salt",
    },
    {
      barcode: "0082666000136",
      name: "Sea Salt Popped Chips",
      brand: "Popchips",
      imageUrl: "https://images.openfoodfacts.org/images/products/008/266/600/0136/front_en.3.200.jpg",
      archetype: "baked_air_popped",
      nutrition: { calories: 435, protein_g: 4.3, carbs_g: 69.6, fat_g: 15.2, fiber_g: 2.2, sugar_g: 8.7, saturated_fat_g: 0, sodium_mg: 696 },
      ingredients: "Dried potatoes, potato starch, sunflower and/or safflower oil, rice flour, sea salt",
    },
    {
      barcode: "0818780011037",
      name: "Sea Salt Popcorn",
      brand: "Angie's Boom Chicka Pop",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/878/001/1037/front_en.9.200.jpg",
      archetype: "baked_air_popped",
      nutrition: { calories: 500, protein_g: 7.1, carbs_g: 64.3, fat_g: 28.6, fiber_g: 10.7, sugar_g: 0, saturated_fat_g: 1.8, sodium_mg: 304 },
      ingredients: "Popcorn, sunflower oil, cane sugar, sea salt",
    },
  ],
  fried_chips: [
    {
      barcode: "0028400199148",
      name: "Classic Potato Chips",
      brand: "Lay's",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/019/9148/front_en.82.200.jpg",
      archetype: "fried_chips",
      nutrition: { calories: 571, protein_g: 7.1, carbs_g: 53.6, fat_g: 35.7, fiber_g: 3.6, sugar_g: 3.6, saturated_fat_g: 5.4, sodium_mg: 500 },
      ingredients: "Potatoes, vegetable oil (canola, corn, soybean and/or sunflower oil), and salt",
    },
    {
      barcode: "0028400517799",
      name: "Nacho Cheese Tortilla Chips",
      brand: "Doritos",
      imageUrl: "https://images.openfoodfacts.org/images/products/002/840/051/7799/front_en.43.200.jpg",
      archetype: "fried_chips",
      nutrition: { calories: 536, protein_g: 7.1, carbs_g: 60.7, fat_g: 28.6, fiber_g: 3.6, sugar_g: 3.6, saturated_fat_g: 3.6, sodium_mg: 607 },
      ingredients:
        "Corn, vegetable oil (corn, canola, soybean, and/or sunflower oil), corn maltodextrin, cheddar cheese (milk, cheese cultures, salt, enzymes), salt, whey, monosodium glutamate, buttermilk, romano cheese, whey protein concentrate, onion powder, corn flour, natural and artificial flavors",
    },
  ],
  plain_cereal: [
    {
      barcode: "0038000001208",
      name: "Corn Flakes",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/003/800/000/1208/front_en.45.200.jpg",
      archetype: "plain_cereal",
      nutrition: { calories: 357, protein_g: 7.1, carbs_g: 85.7, fat_g: 0, fiber_g: 2.4, sugar_g: 9.5, sodium_mg: 714 },
      ingredients:
        "Milled corn, sugar, malt flavor, contains 2% or less of salt, vitamins and minerals: iron, niacinamide, vitamin B6, vitamin B2, vitamin B1, folic acid, vitamin D3, vitamin B12",
    },
    {
      barcode: "0018627703211",
      name: "GO Lean Original Cereal",
      brand: "Kashi",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/862/770/3211/front_en.24.200.jpg",
      archetype: "plain_cereal",
      nutrition: { calories: 310, protein_g: 19, carbs_g: 70.7, fat_g: 2.6, fiber_g: 22.4, sugar_g: 13.8, sodium_mg: 293 },
      ingredients:
        "Kashi seven whole grain honey puff cereal (hard red wheat, brown rice, honey, cane syrup, barley, triticale, oats, rye, buckwheat, sesame seeds), degerminated yellow corn flour, expeller pressed soy grits, ground degerminated corn, cane syrup, expeller pressed soy protein isolate, oat fiber, wheat bran, expeller pressed soy flour, corn bran",
    },
  ],
  sweet_cereal: [
    {
      barcode: "0016000169685",
      name: "Honey Nut Cheerios",
      brand: "General Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/600/016/9685/front_en.78.200.jpg",
      archetype: "sweet_cereal",
      nutrition: { calories: 483, protein_g: 8.1, carbs_g: 81.1, fat_g: 5.4, fiber_g: 3, sugar_g: 12, saturated_fat_g: 0, sodium_mg: 210 },
      ingredients:
        "Whole grain oats, sugar, corn starch, honey, brown sugar syrup, salt, tripotassium phosphate, canola and/or sunflower oil, natural almond flavor, vitamin E (mixed tocopherols), vitamins and minerals",
    },
    {
      barcode: "0041192100437",
      name: "Frosted Flakes",
      brand: "Kellogg's",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/119/210/0437/front_en.34.200.jpg",
      archetype: "sweet_cereal",
      nutrition: { calories: 351, protein_g: 5.4, carbs_g: 89.2, fat_g: 0, fiber_g: 2.7, sugar_g: 32.4, saturated_fat_g: 0, sodium_mg: 514 },
      ingredients:
        "Milled corn, sugar, malt flavor, contains 2% or less of salt, vitamins and minerals: iron (ferric phosphate), niacinamide, vitamin B6, vitamin B2, vitamin B1, folic acid, vitamin D3, vitamin B12",
    },
    {
      barcode: "0016000275348",
      name: "Lucky Charms",
      brand: "General Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/001/600/027/5348/front_en.34.200.jpg",
      archetype: "sweet_cereal",
      nutrition: { calories: 407, protein_g: 7.4, carbs_g: 81.5, fat_g: 3.7, fiber_g: 2, sugar_g: 37, saturated_fat_g: 0, sodium_mg: 173 },
      ingredients:
        "Whole grain oats, sugar, oat flour, corn syrup, modified corn starch, corn starch, dextrose, salt, gelatin, trisodium phosphate, Yellow 5 & 6, Red 40, Blue 1 and other color added, natural and artificial flavor",
    },
  ],
  better_for_you_cookie: [
    {
      barcode: "0856069005193",
      name: "Crunchy Almond Flour Cookies Chocolate Chip",
      brand: "Simple Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/606/900/5193/front_en.30.400.jpg",
      archetype: "better_for_you_cookie",
      nutrition: { calories: 517, protein_g: 6.9, carbs_g: 55.2, fat_g: 31, fiber_g: 3.4, sugar_g: 24.1, saturated_fat_g: 15.5, sodium_mg: 345 },
      ingredients:
        "Nut & seed flour blend (almonds, organic coconut, flaxseeds), tapioca starch, chocolate chips (cane sugar, unsweetened chocolate, cocoa butter), organic coconut sugar, organic coconut oil, arrowroot, vanilla extract, sea salt, baking soda, cream of tartar, rosemary extract",
    },
    {
      barcode: "0856069005223",
      name: "Crunchy Almond Flour Cookies Double Chocolate",
      brand: "Simple Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/606/900/5223/front_en.46.400.jpg",
      archetype: "better_for_you_cookie",
      nutrition: { calories: 500, protein_g: 6.7, carbs_g: 53.3, fat_g: 30, fiber_g: 6.7, sugar_g: 26.7, saturated_fat_g: 11.7, sodium_mg: 350 },
      ingredients:
        "Nut and seed flour blend (almonds, flax seeds), tapioca starch, organic coconut sugar, chocolate chips (cane sugar, unsweetened chocolate, cocoa butter), organic palm shortening, arrowroot, vanilla extract, dutch cocoa powder, sea salt, baking soda, rosemary extract, cream of tartar",
    },
    {
      barcode: "0810021671611",
      name: "Nut Butter Stuffed Sandwich Cookies Cocoa & Cashew Butter",
      brand: "Simple Mills",
      imageUrl: "https://images.openfoodfacts.org/images/products/081/002/167/1611/front_en.41.400.jpg",
      archetype: "better_for_you_cookie",
      nutrition: { calories: 500, protein_g: 8.3, carbs_g: 58.3, fat_g: 29.2, fiber_g: 4.2, sugar_g: 25, saturated_fat_g: 10.4, sodium_mg: 521 },
      ingredients:
        "Cashews, organic coconut sugar, organic palm shortening, tapioca starch, organic buckwheat flour, dutch cocoa powder, carrot fiber, arrowroot, organic apple cider vinegar, sea salt, baking soda, vanilla extract, rosemary extract",
    },
    {
      barcode: "0852761007008",
      name: "Chocolate Chip Crunchy Cookies",
      brand: "Partake",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/276/100/7008/front_en.27.400.jpg",
      archetype: "better_for_you_cookie",
      nutrition: { calories: 452, protein_g: 3.2, carbs_g: 61.3, fat_g: 22.6, fiber_g: 3.2, sugar_g: 25.8, saturated_fat_g: 3.2, sodium_mg: 306 },
      ingredients:
        "Gluten free flour blend (cassava flour, sprouted buckwheat flour, gluten free oat flour), organic cane sugar, expeller pressed non-GMO canola oil, water, chocolate chips (sugar, unsweetened chocolate, cocoa butter), gluten free oats, lentil protein, dehydrated pumpkin powder, dried plum juice concentrate, vanilla extract, baking soda, sea salt, rosemary extract",
    },
    {
      barcode: "0852761007961",
      name: "Soft Baked Lemon Cookies",
      brand: "Partake",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/276/100/7961/front_en.23.400.jpg",
      archetype: "better_for_you_cookie",
      nutrition: { calories: 452, protein_g: 3.2, carbs_g: 61.3, fat_g: 19.4, fiber_g: 6.5, sugar_g: 22.6, saturated_fat_g: 1.6, sodium_mg: 274 },
      ingredients:
        "Gluten free flour blend (organic light buckwheat flour, gluten free oat flour, cassava flour, tapioca flour), non-GMO sunflower oil, organic fair trade cane sugar, fructose, tapioca syrup, water, organic lemon juice powder, sea salt, baking soda, organic pure lemon extract, rosemary extract",
    },
  ],
  conventional_cookie: [
    {
      barcode: "0044000007522",
      name: "Chips Ahoy Original",
      brand: "Chips Ahoy",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/400/000/7522/front_en.13.200.jpg",
      archetype: "conventional_cookie",
      nutrition: { calories: 485, protein_g: 3, carbs_g: 66.7, fat_g: 24.2, fiber_g: 3, sugar_g: 33.3, saturated_fat_g: 7.6, sodium_mg: 333 },
      ingredients:
        "Unbleached enriched flour (wheat flour, niacin, reduced iron, thiamine mononitrate, riboflavin, folic acid), semisweet chocolate chips (sugar, chocolate, cocoa butter, dextrose, milk, soy lecithin), sugar, canola oil, palm oil, high fructose corn syrup, leavening (baking soda, ammonium phosphate), salt, artificial flavor, caramel color, natural flavor",
    },
    {
      barcode: "0044000032029",
      name: "Oreo Chocolate Sandwich Cookies",
      brand: "Oreo",
      imageUrl: "https://images.openfoodfacts.org/images/products/004/400/003/2029/front_en.7.200.jpg",
      archetype: "conventional_cookie",
      nutrition: { calories: 471, protein_g: 2.9, carbs_g: 73.5, fat_g: 20.6, fiber_g: 2.9, sugar_g: 41.2, saturated_fat_g: 5.9, sodium_mg: 382 },
      ingredients:
        "Unbleached enriched flour (wheat flour, niacin, reduced iron, thiamine mononitrate, riboflavin, folic acid), sugar, palm and/or canola oil, cocoa (processed with alkali), high fructose corn syrup, leavening (baking soda and/or calcium phosphate), salt, soy lecithin, chocolate, artificial flavor",
    },
  ],
  better_for_you_ice_cream: [
    {
      barcode: "0858089003050",
      name: "Vanilla Bean Light Ice Cream",
      brand: "Halo Top",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/808/900/3050/front_en.46.400.jpg",
      archetype: "better_for_you_ice_cream",
      nutrition: { calories: 106, protein_g: 6.3, carbs_g: 18, fat_g: 2, fiber_g: 7.1, sugar_g: 9.8, saturated_fat_g: 1.4, sodium_mg: 122 },
      ingredients:
        "Skim milk, eggs, erythritol, prebiotic fiber, milk protein concentrate, cream, organic cane sugar, vegetable glycerin, natural flavor, sea salt, vanilla beans, organic carob gum, organic guar gum, organic stevia leaf extract",
    },
    {
      barcode: "0852109331062",
      name: "Chocolate Peanut Butter Light Ice Cream",
      brand: "Enlightened",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/210/933/1062/front_en.4.200.jpg",
      archetype: "better_for_you_ice_cream",
      nutrition: { calories: 156, protein_g: 10.5, carbs_g: 24.1, fat_g: 6.5, fiber_g: 8.5, sugar_g: 8.2, saturated_fat_g: 2.4, sodium_mg: 167 },
      ingredients:
        "Skim milk, milk protein isolate, erythritol (natural sweetener), non-GMO soluble corn fiber, dutched cocoa, peanuts, peanut oil, cream, cane sugar, vegetable glycerin, natural flavor, carob gum, guar gum, monk fruit",
    },
    {
      barcode: "0853149008099",
      name: "Cherry Chip Ice Cream",
      brand: "Rebel",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/314/900/8099/front_en.3.200.jpg",
      archetype: "better_for_you_ice_cream",
      nutrition: { calories: 209, protein_g: 2.2, carbs_g: 20.9, fat_g: 17.6, fiber_g: 3.3, sugar_g: 1.1, saturated_fat_g: 12.1, sodium_mg: 71 },
      ingredients:
        "Cream, water, erythritol, sour cherries, vegetable glycerin, chocolatey flakes (coconut oil, cocoa, erythritol, sunflower lecithin, salt, dutched cocoa, vanilla extract, monk fruit), egg yolks, chicory root fiber, milk protein isolate, natural cherry flavor, lactase enzyme, carob gum, guar gum, salt, citric acid, monk fruit",
    },
    {
      barcode: "0853149008006",
      name: "Natural Vanilla Ice Cream",
      brand: "Rebel",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/314/900/8006/front_en.22.200.jpg",
      archetype: "better_for_you_ice_cream",
      nutrition: { calories: 220, protein_g: 2.3, carbs_g: 1.5, fat_g: 19.3, fiber_g: 2.6, sugar_g: 0, saturated_fat_g: 12.5, sodium_mg: 76 },
      ingredients:
        "Cream, water, erythritol, vegetable glycerin, egg yolks, chicory root fiber, milk protein isolate, natural vanilla flavor, lactase enzyme, carob gum, guar gum, salt, monk fruit",
    },
    {
      barcode: "0851035003227",
      name: "Chocolate Fudge Frozen Greek Yogurt Bars",
      brand: "Yasso",
      imageUrl: "https://images.openfoodfacts.org/images/products/085/103/500/3227/front_en.31.200.jpg",
      archetype: "better_for_you_ice_cream",
      nutrition: { calories: 123, protein_g: 8.1, carbs_g: 23.8, fat_g: 0.4, fiber_g: 0, sugar_g: 18.5, saturated_fat_g: 0.2, sodium_mg: 85 },
      ingredients:
        "Nonfat milk, greek yogurt (pasteurized nonfat milk, yogurt cultures), sugar, milk protein concentrate, maltodextrin, dutch processed cocoa, natural flavors, locust bean gum, guar gum, soy lecithin",
    },
  ],
  indulgent_ice_cream: [
    {
      barcode: "0076840100477",
      name: "Chocolate Fudge Brownie Ice Cream",
      brand: "Ben & Jerry's",
      imageUrl: "https://images.openfoodfacts.org/images/products/076/840/100/4770/front_en.45.200.jpg",
      archetype: "indulgent_ice_cream",
      nutrition: { calories: 255, protein_g: 4.3, carbs_g: 31.9, fat_g: 12.8, fiber_g: 2.1, sugar_g: 26.2, saturated_fat_g: 7.8, sodium_mg: 82 },
      ingredients:
        "Cream, liquid sugar (sugar, water), skim milk, water, sugar, cocoa (processed with alkali), wheat flour, cocoa powder, soybean oil, egg yolks, invert cane sugar, eggs, egg whites, guar gum, salt, carrageenan, vanilla extract, malted barley flour, sodium bicarbonate",
    },
  ],
};

let leafPoolCache: Record<string, CategoryCuratedProduct[]> | null = null;

function buildLeafPool(): Record<string, CategoryCuratedProduct[]> {
  const pool: Record<string, CategoryCuratedProduct[]> = {};

  const addProduct = (leaf: string, product: CategoryCuratedProduct) => {
    const key = canonicalBarcodeKey(product.barcode);
    if (!key || !isSeedInMarket(product, getActiveMarket())) return;
    if (!pool[leaf]) pool[leaf] = [];
    if (pool[leaf].some((p) => canonicalBarcodeKey(p.barcode) === key)) return;
    pool[leaf].push(product);
  };

  for (const [groupId, products] of Object.entries(CATEGORY_PRODUCTS)) {
    // The primary leaf for this legacy group (e.g. "dairy" → "milk").
    // Every product in the group gets indexed here so all N products show up
    // when the user opens that category tile, regardless of auto-classification.
    const groupPrimaryLeaf = LEGACY_DISCOVER_GROUP_IDS[groupId];
    for (const product of products) {
      const detected = product.leaf
        ? { categoryKey: product.leaf }
        : detectProductCategory(product.name, undefined, undefined);
      if (detected?.categoryKey) {
        const leaf = normalizeLeafKey(detected.categoryKey);
        addProduct(leaf, product);
      }
      if (groupPrimaryLeaf) {
        addProduct(groupPrimaryLeaf, product);
      }
    }
  }

  for (const [leaf, extras] of Object.entries(LEAF_EXTRA)) {
    for (const product of extras ?? []) {
      addProduct(leaf, product);
    }
  }

  return pool;
}

function getLeafPool(): Record<string, CategoryCuratedProduct[]> {
  if (!leafPoolCache) leafPoolCache = buildLeafPool();
  return leafPoolCache;
}

function resolveSubcategoryId(subcategoryId: string): string {
  if (LEGACY_DISCOVER_GROUP_IDS[subcategoryId]) {
    return LEGACY_DISCOVER_GROUP_IDS[subcategoryId];
  }
  return getCuratedPoolKey(subcategoryId);
}

// Reverse map: primary leaf key → legacy group key (e.g. "soda" → "beverages")
const LEAF_TO_LEGACY_GROUP: Record<string, string> = Object.fromEntries(
  Object.entries(LEGACY_DISCOVER_GROUP_IDS).map(([groupId, leafKey]) => [leafKey, groupId]),
);

export function getDiscoverCategoryProducts(subcategoryId: string): CategoryCuratedProduct[] {
  const leafId = resolveSubcategoryId(subcategoryId);
  // When browsing a legacy category tile, return exactly the curated products
  // for that group rather than the shared leaf pool (which mixes in LEAF_EXTRA
  // and ARCHETYPE_EXTRA products and changes what's shown via fame sorting).
  const legacyGroupId = LEAF_TO_LEGACY_GROUP[leafId] ?? LEAF_TO_LEGACY_GROUP[subcategoryId];
  if (legacyGroupId && CATEGORY_PRODUCTS[legacyGroupId]) {
    return dedupeCuratedProducts(CATEGORY_PRODUCTS[legacyGroupId])
      .filter((product) => isSeedInMarket(product, getActiveMarket()))
      .slice(0, DISCOVER_CATEGORY_PRODUCT_COUNT);
  }
  return (getLeafPool()[leafId] ?? []).slice(0, DISCOVER_CATEGORY_PRODUCT_COUNT);
}

/** Curated US pool for Better Alternatives (same leaf subcategory). */
export function getCuratedAlternativesPool(subcategoryId: string): CategoryCuratedProduct[] {
  const leafId = resolveSubcategoryId(subcategoryId);
  return getLeafPool()[leafId] ?? [];
}

function dedupeCuratedProducts(products: CategoryCuratedProduct[]): CategoryCuratedProduct[] {
  const seen = new Set<string>();
  const out: CategoryCuratedProduct[] = [];
  for (const product of products) {
    const key = canonicalBarcodeKey(product.barcode);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(product);
  }
  return out;
}

/** Curated category leaders for a specific alternatives archetype. */
export function getCuratedAlternativesForArchetype(
  leafKey: string,
  archetypeId: AlternativeArchetypeId,
): CategoryCuratedProduct[] {
  const direct = [
    ...(ARCHETYPE_EXTRA[archetypeId] ?? []),
    ...getAlternativesSeedsForArchetype(archetypeId),
  ];
  const fromLeaf = (getLeafPool()[leafKey] ?? []).filter((product) => {
    const tier =
      product.archetype ??
      detectAlternativeArchetype(leafKey, {
        name: product.name,
        brand: product.brand,
      });
    return tier === archetypeId;
  });
  return dedupeCuratedProducts([...direct, ...fromLeaf])
    // Placeholder seeds never resolve to a real product; looking them up only burns OFF quota.
    .filter((product) => !isPlaceholderSeed(product) && isSeedInMarket(product, getActiveMarket()))
    .map(withBakedSeedData);
}

/** Fill nutrition/ingredients from the baked record so the seed can be scored offline. */
function withBakedSeedData(product: CategoryCuratedProduct): CategoryCuratedProduct {
  const baked = getBakedSeedProduct(product.barcode);
  if (!baked) return product;
  return {
    ...product,
    imageUrl: product.imageUrl ?? baked.imageUrl,
    nutrition: { ...baked.nutrition },
    ingredients: baked.ingredients ?? product.ingredients,
  };
}

export function getAllDiscoverCategoryProducts(): CategoryCuratedProduct[] {
  const seen = new Set<string>();
  const all: CategoryCuratedProduct[] = [];

  for (const products of Object.values(CATEGORY_PRODUCTS)) {
    for (const product of products) {
      const key = canonicalBarcodeKey(product.barcode);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      all.push(product);
    }
  }

  return all;
}

/** Find bundled category metadata for any curated seed barcode. */
export function getDiscoverCategoryCuratedByBarcode(
  barcode: string,
): CategoryCuratedProduct | undefined {
  const key = canonicalBarcodeKey(barcode);
  if (!key) return undefined;

  for (const products of Object.values(CATEGORY_PRODUCTS)) {
    for (const product of products) {
      if (canonicalBarcodeKey(product.barcode) === key) return product;
    }
  }

  for (const products of Object.values(LEAF_EXTRA)) {
    for (const product of products ?? []) {
      if (canonicalBarcodeKey(product.barcode) === key) return product;
    }
  }

  for (const products of Object.values(ARCHETYPE_EXTRA)) {
    for (const product of products ?? []) {
      if (canonicalBarcodeKey(product.barcode) === key) return product;
    }
  }

  return undefined;
}

/** @deprecated */
export function getDiscoverCategoryProductBarcodes(groupId: string): string[] {
  return getDiscoverCategoryProducts(groupId).map((p) => p.barcode);
}

/** @deprecated */
export function getDiscoverCategoryStapleBarcodes(groupId: string): string[] {
  return getDiscoverCategoryProductBarcodes(groupId);
}

/**
 * True when the barcode is hand-curated for this specific archetype (not just
 * inherited from a legacy Discover group pool). Curated cross-category picks —
 * e.g. yerba mate as an energy-drink alternative — are intentional.
 */
export function isDirectSeedForArchetype(
  archetypeId: AlternativeArchetypeId,
  barcode: string | null | undefined,
): boolean {
  const key = canonicalBarcodeKey(barcode ?? "");
  if (!key) return false;
  return [...(ARCHETYPE_EXTRA[archetypeId] ?? []), ...getAlternativesSeedsForArchetype(archetypeId)].some(
    (seed) => canonicalBarcodeKey(seed.barcode) === key,
  );
}
