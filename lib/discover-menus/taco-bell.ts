import type { CuratedChainMenu, CuratedChainMenuItem } from "@/lib/discover-menus/types";

const LAST_VERIFIED = "2026-07-13";
const NUTRITION_URL = "https://www.tacobell.com/nutrition/info";

const TACO_BELL_ITEMS: CuratedChainMenuItem[] = [
  {
    id: "crunchy-taco",
    name: "Crunchy Taco",
    ingredients:
      "Seasoned Beef (Beef, Water, Seasoning [Cellulose, Chili Pepper, Maltodextrin, Salt, Oats, Soy Lecithin, Spices, Tomato Powder, Sugar, Onion Powder, Citric Acid, Natural Flavors, Torula Yeast, Cocoa, Disodium Inosinate and Guanylate, Dextrose, Lactic Acid, Modified Corn Starch], Salt, Sodium Phosphates), Crunchy Taco Shell (Ground Corn Treated with Lime, Vegetable Oil [Soybean, Corn, Canola], Salt), Shredded Cheddar Cheese (Cultured Pasteurized Milk, Salt, Enzymes, Annatto, Potato Starch, Corn Starch, Powdered Cellulose), Lettuce",
    nutrition: {
      calories: 170,
      protein_g: 8,
      fat_g: 10,
      carbs_g: 13,
      fiber_g: 3,
      sugar_g: 1,
      sodium_mg: 310,
      saturated_fat_g: 4,
    },
    servingDescription: "1 taco",
    allergens: ["milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "soft-taco-supreme",
    name: "Soft Taco Supreme",
    ingredients:
      "Seasoned Beef (Beef, Water, Seasoning [Cellulose, Chili Pepper, Maltodextrin, Salt, Oats, Soy Lecithin, Spices, Tomato Powder, Sugar, Onion Powder, Citric Acid, Natural Flavors, Torula Yeast, Cocoa, Disodium Inosinate and Guanylate, Dextrose, Lactic Acid, Modified Corn Starch], Salt, Sodium Phosphates), Flour Tortilla (Enriched Bleached Wheat Flour, Water, Vegetable Shortening [Soybean, Hydrogenated Soybean, Cottonseed Oil], Sugar, Salt, Leavening [Baking Soda, Sodium Acid Pyrophosphate], Molasses, Yeast, Dough Conditioner [Fumaric Acid, Distilled Monoglycerides, Enzymes], Calcium Propionate, Potassium Sorbate), Reduced-Fat Sour Cream (Cultured Milk and Cream, Modified Corn Starch, Maltodextrin, Sodium Phosphate, Gelatin, Guar Gum, Locust Bean Gum, Potassium Sorbate), Shredded Cheddar Cheese (Cultured Pasteurized Milk, Salt, Enzymes, Annatto, Potato Starch, Corn Starch, Powdered Cellulose), Lettuce, Tomatoes",
    nutrition: {
      calories: 210,
      protein_g: 9,
      fat_g: 11,
      carbs_g: 19,
      fiber_g: 3,
      sugar_g: 2,
      sodium_mg: 390,
      saturated_fat_g: 5,
    },
    servingDescription: "1 taco",
    allergens: ["wheat", "milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "bean-burrito",
    name: "Bean Burrito",
    ingredients:
      "Refried Beans (Pinto Beans, Soybean Oil, Salt, Sunflower Oil), Flour Tortilla (Enriched Bleached Wheat Flour, Water, Vegetable Shortening [Soybean, Hydrogenated Soybean, Cottonseed Oil], Sugar, Salt, Leavening [Baking Soda, Sodium Acid Pyrophosphate], Molasses, Yeast, Dough Conditioner [Fumaric Acid, Distilled Monoglycerides, Enzymes], Calcium Propionate, Potassium Sorbate), Red Sauce (Water, Tomato Paste, Modified Corn Starch, Salt, Spices, Chili Pepper, Dried Onion, Dried Garlic, Citric Acid, Sugar, Natural Flavor, Potassium Chloride, Xanthan Gum), Shredded Cheddar Cheese (Cultured Pasteurized Milk, Salt, Enzymes, Annatto, Potato Starch, Corn Starch, Powdered Cellulose), Onions",
    nutrition: {
      calories: 350,
      protein_g: 13,
      fat_g: 9,
      carbs_g: 54,
      fiber_g: 9,
      sugar_g: 4,
      sodium_mg: 1040,
      saturated_fat_g: 4.5,
    },
    servingDescription: "1 burrito",
    allergens: ["wheat", "milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "power-menu-bowl-chicken",
    name: "Power Menu Bowl — Chicken",
    ingredients:
      "Grilled Chicken (Chicken, Water, Seasoning [Salt, Sugar, Dried Garlic, Chili Pepper, Onion Powder, Maltodextrin, Paprika, Spices, Citric Acid, Yeast Extract, Natural Smoke Flavor], Sodium Phosphates, Modified Potato Starch), Seasoned Rice (Rice, Water, Canola Oil, Seasoning [Tomato Powder, Salt, Sugar, Dried Onion, Dried Garlic, Spices, Paprika, Yeast Extract, Natural Flavors, Citric Acid]), Black Beans (Black Beans, Water, Salt), Lettuce, Guacamole (Hass Avocados, Tomatoes, Onions, Cilantro, Jalapeno Peppers, Salt, Lime Juice, Garlic), Avocado Ranch Sauce (Water, Soybean Oil, Buttermilk, Avocado Powder, Distilled Vinegar, Egg Yolk, Modified Corn Starch, Salt, Sugar, Garlic Powder, Onion Powder, Spices, Lactic Acid, Xanthan Gum, Natural Flavors, Potassium Sorbate, Calcium Disodium EDTA), Reduced-Fat Sour Cream, Shredded Cheddar Cheese, Pico de Gallo (Tomatoes, Onions, Cilantro)",
    nutrition: {
      calories: 470,
      protein_g: 26,
      fat_g: 20,
      carbs_g: 47,
      fiber_g: 8,
      sugar_g: 4,
      sodium_mg: 1110,
      saturated_fat_g: 6,
    },
    servingDescription: "1 bowl",
    allergens: ["milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "chicken-quesadilla",
    name: "Chicken Quesadilla",
    ingredients:
      "Grilled Chicken (Chicken, Water, Seasoning [Salt, Sugar, Dried Garlic, Chili Pepper, Onion Powder, Maltodextrin, Paprika, Spices, Citric Acid, Yeast Extract, Natural Smoke Flavor], Sodium Phosphates, Modified Potato Starch), Flour Tortilla (Enriched Bleached Wheat Flour, Water, Vegetable Shortening [Soybean, Hydrogenated Soybean, Cottonseed Oil], Sugar, Salt, Leavening, Molasses, Yeast, Dough Conditioner, Calcium Propionate, Potassium Sorbate), Three-Cheese Blend (Monterey Jack, Cheddar, Mozzarella [Cultured Pasteurized Milk, Salt, Enzymes, Annatto], Potato Starch, Corn Starch, Powdered Cellulose), Creamy Jalapeno Sauce (Soybean Oil, Buttermilk, Jalapeno Peppers, Water, Egg Yolk, Distilled Vinegar, Salt, Spices, Dried Garlic, Dried Onion, Sugar, Paprika Extract, Xanthan Gum, Propylene Glycol Alginate, Potassium Sorbate, Calcium Disodium EDTA, Natural Flavors)",
    nutrition: {
      calories: 510,
      protein_g: 27,
      fat_g: 26,
      carbs_g: 39,
      fiber_g: 3,
      sugar_g: 3,
      sodium_mg: 1260,
      saturated_fat_g: 12,
    },
    servingDescription: "1 quesadilla",
    allergens: ["wheat", "milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "nachos-bellgrande",
    name: "Nachos BellGrande",
    ingredients:
      "Nacho Chips (Ground Corn Treated with Lime, Vegetable Oil [Soybean, Corn, Canola], Salt), Seasoned Beef (Beef, Water, Seasoning [Cellulose, Chili Pepper, Maltodextrin, Salt, Oats, Soy Lecithin, Spices, Tomato Powder, Sugar, Onion Powder, Citric Acid, Natural Flavors, Torula Yeast, Cocoa, Disodium Inosinate and Guanylate], Salt, Sodium Phosphates), Nacho Cheese Sauce (Nonfat Milk, Cheese Whey, Canola Oil, Modified Corn Starch, Maltodextrin, Natural Flavors, Salt, Jalapeno Puree, Vinegar, Sodium Phosphate, Lactic Acid, Sodium Stearoyl Lactylate, Sodium Citrate, Citric Acid, Sorbic Acid, Yellow 6, Yellow 5), Refried Beans (Pinto Beans, Soybean Oil, Salt, Sunflower Oil), Reduced-Fat Sour Cream (Cultured Milk and Cream, Modified Corn Starch, Maltodextrin, Sodium Phosphate, Gelatin, Guar Gum, Locust Bean Gum, Potassium Sorbate), Tomatoes",
    nutrition: {
      calories: 740,
      protein_g: 17,
      fat_g: 39,
      carbs_g: 82,
      fiber_g: 10,
      sugar_g: 5,
      sodium_mg: 1050,
      saturated_fat_g: 9,
    },
    servingDescription: "1 order",
    allergens: ["milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "mexican-pizza",
    name: "Mexican Pizza",
    ingredients:
      "Seasoned Beef (Beef, Water, Seasoning [Cellulose, Chili Pepper, Maltodextrin, Salt, Oats, Soy Lecithin, Spices, Tomato Powder, Sugar, Onion Powder, Citric Acid, Natural Flavors, Torula Yeast, Cocoa, Disodium Inosinate and Guanylate], Salt, Sodium Phosphates), Pizza Shells (Enriched Bleached Wheat Flour, Water, Vegetable Shortening, Salt, Leavening; Fried in Soybean Oil with TBHQ), Refried Beans (Pinto Beans, Soybean Oil, Salt, Sunflower Oil), Mexican Pizza Sauce (Water, Tomato Paste, Chili Peppers, Modified Corn Starch, Salt, Spices, Sugar, Dried Onion, Dried Garlic, Citric Acid, Natural Flavors), Three-Cheese Blend (Monterey Jack, Cheddar, Mozzarella [Cultured Pasteurized Milk, Salt, Enzymes, Annatto], Potato Starch, Corn Starch, Powdered Cellulose), Tomatoes",
    nutrition: {
      calories: 540,
      protein_g: 20,
      fat_g: 30,
      carbs_g: 47,
      fiber_g: 7,
      sugar_g: 4,
      sodium_mg: 990,
      saturated_fat_g: 10,
    },
    servingDescription: "1 pizza",
    allergens: ["wheat", "milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "cinnamon-twists",
    name: "Cinnamon Twists",
    ingredients: "Wheat Flour, Yellow Corn Meal, Rice Flour, Salt; Fried in Soybean Oil (with TBHQ and Dimethylpolysiloxane), Cinnamon Sugar (Sugar, Cinnamon)",
    nutrition: {
      calories: 170,
      protein_g: 1,
      fat_g: 7,
      carbs_g: 26,
      fiber_g: 1,
      sugar_g: 10,
      sodium_mg: 210,
      saturated_fat_g: 1,
    },
    servingDescription: "1 order",
    allergens: ["wheat"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
];

export const TACO_BELL_MENU: CuratedChainMenu = {
  chainId: "taco-bell",
  disclaimer:
    "Nutrition and ingredients from Taco Bell's official nutrition information. Fresco-style swaps reduce cheese and sauce.",
  items: TACO_BELL_ITEMS,
};
