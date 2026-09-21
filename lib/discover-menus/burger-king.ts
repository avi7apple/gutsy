import type { CuratedChainMenu, CuratedChainMenuItem } from "@/lib/discover-menus/types";

const LAST_VERIFIED = "2026-07-13";
const NUTRITION_URL = "https://www.bk.com/nutrition";

const BURGER_KING_ITEMS: CuratedChainMenuItem[] = [
  {
    id: "whopper",
    name: "Whopper",
    ingredients:
      "Flame-Grilled Beef Patty (100% Beef), Sesame Seed Bun (Enriched Wheat Flour [Flour, Malted Barley Flour, Niacin, Reduced Iron, Thiamine Mononitrate, Riboflavin, Folic Acid], Water, High Fructose Corn Syrup, Yeast, Soybean Oil, Salt, Sesame Seeds, Dough Conditioners [Mono and Diglycerides, DATEM, Ascorbic Acid, Enzymes], Calcium Propionate, Calcium Sulfate, Soy Lecithin), Mayonnaise (Soybean Oil, Egg Yolks, Water, Distilled Vinegar, Salt, Sugar, Lemon Juice Concentrate, Calcium Disodium EDTA, Natural Flavor), Ketchup (Tomato Concentrate, High Fructose Corn Syrup, Distilled Vinegar, Salt, Onion Powder, Spice, Natural Flavor), Tomatoes, Lettuce, Pickles (Cucumbers, Water, Distilled Vinegar, Salt, Calcium Chloride, Sodium Benzoate, Natural Flavors, Polysorbate 80, Turmeric Oleoresin), Sliced Onions",
    nutrition: {
      calories: 660,
      protein_g: 28,
      fat_g: 40,
      carbs_g: 49,
      fiber_g: 3,
      sugar_g: 11,
      sodium_mg: 980,
      saturated_fat_g: 12,
    },
    servingDescription: "1 sandwich",
    allergens: ["wheat", "milk", "eggs", "soy", "sesame"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "cheeseburger",
    name: "Cheeseburger",
    ingredients:
      "Flame-Grilled Beef Patty (100% Beef), Bun (Enriched Wheat Flour, Water, High Fructose Corn Syrup, Yeast, Soybean Oil, Salt, Sesame Seeds, Dough Conditioners [Mono and Diglycerides, DATEM, Ascorbic Acid, Enzymes], Calcium Propionate, Calcium Sulfate), Pasteurized Process American Cheese (Cultured Milk and Skim Milk, Water, Milkfat, Sodium Citrate, Salt, Sorbic Acid, Sodium Phosphate, Artificial Color, Enzymes, Acetic Acid, Soy Lecithin), Ketchup (Tomato Concentrate, High Fructose Corn Syrup, Distilled Vinegar, Salt, Onion Powder, Spice, Natural Flavor), Mustard (Distilled Vinegar, Water, Mustard Seed, Salt, Turmeric, Paprika, Spice), Pickles (Cucumbers, Water, Distilled Vinegar, Salt, Calcium Chloride, Sodium Benzoate, Natural Flavors, Polysorbate 80, Turmeric Oleoresin)",
    nutrition: {
      calories: 280,
      protein_g: 15,
      fat_g: 13,
      carbs_g: 27,
      fiber_g: 1,
      sugar_g: 7,
      sodium_mg: 560,
      saturated_fat_g: 6,
    },
    servingDescription: "1 sandwich",
    allergens: ["wheat", "milk", "soy", "sesame"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "crispy-chicken-sandwich",
    name: "Crispy Chicken Sandwich",
    ingredients:
      "Chicken Breast Fillet (Chicken Breast with Rib Meat, Water, Seasoning [Salt, Yeast Extract, Modified Corn Starch, Natural Flavor, Spice], Sodium Phosphates; Breaded with Bleached Wheat Flour, Water, Salt, Spices, Modified Corn Starch, Leavening [Sodium Acid Pyrophosphate, Sodium Bicarbonate], Dextrose, Yeast Extract, Garlic Powder, Onion Powder, Paprika Extract; Fried in Corn Oil, Canola Oil, Soybean Oil, Hydrogenated Soybean Oil with TBHQ and Dimethylpolysiloxane), Potato Bun (Enriched Wheat Flour, Water, Sugar, Yeast, Soybean Oil, Potato Flour, Salt, Wheat Gluten, Dough Conditioners [Mono and Diglycerides, DATEM, Ascorbic Acid, Enzymes], Calcium Propionate, Annatto and Turmeric Extract), Mayonnaise (Soybean Oil, Egg Yolks, Water, Distilled Vinegar, Salt, Sugar, Lemon Juice Concentrate, Calcium Disodium EDTA), Lettuce",
    nutrition: {
      calories: 670,
      protein_g: 28,
      fat_g: 38,
      carbs_g: 54,
      fiber_g: 2,
      sugar_g: 8,
      sodium_mg: 1420,
      saturated_fat_g: 7,
    },
    servingDescription: "1 sandwich",
    allergens: ["wheat", "milk", "eggs", "soy", "sesame"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "chicken-fries-9pc",
    name: "Chicken Fries (9 piece)",
    ingredients:
      "Chicken Breast with Rib Meat, Water, Seasoning (Maltodextrin, Salt, Sugar, Yeast Extract, Onion Powder, Garlic Powder, Spices, Natural Flavors, Modified Corn Starch), Sodium Phosphates; Breaded with Bleached Wheat Flour, Salt, Spices, Dried Onion, Dried Garlic, Leavening (Sodium Acid Pyrophosphate, Sodium Bicarbonate), Yellow Corn Flour, Modified Corn Starch, Dextrose, Paprika Extract, Yeast; Fried in Corn Oil, Canola Oil, Soybean Oil, Hydrogenated Soybean Oil with TBHQ and Dimethylpolysiloxane",
    nutrition: {
      calories: 280,
      protein_g: 13,
      fat_g: 17,
      carbs_g: 20,
      fiber_g: 1,
      sugar_g: 0,
      sodium_mg: 780,
      saturated_fat_g: 3,
    },
    servingDescription: "9 pieces",
    allergens: ["wheat", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "medium-fries",
    name: "French Fries (Medium)",
    ingredients: "Potatoes, Soybean Oil or Canola and Palm Oil, Modified Potato Starch, Rice Flour, Potato Dextrin, Salt, Leavening (Disodium Dihydrogen Pyrophosphate, Sodium Bicarbonate), Dextrose, Xanthan Gum, Sodium Acid Pyrophosphate (Maintains Color); Fried in Corn Oil, Canola Oil, Soybean Oil, Hydrogenated Soybean Oil with TBHQ and Dimethylpolysiloxane",
    nutrition: {
      calories: 380,
      protein_g: 5,
      fat_g: 17,
      carbs_g: 51,
      fiber_g: 4,
      sugar_g: 0,
      sodium_mg: 420,
      saturated_fat_g: 3,
    },
    servingDescription: "Medium",
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "onion-rings-medium",
    name: "Onion Rings (Medium)",
    ingredients:
      "Onion Ring (Water, Bleached Wheat Flour, Dehydrated Onion, Modified Corn Starch, Yellow Corn Flour, Sugar, Salt, Corn Starch, Onion Powder, Hydrogenated Soybean and Cottonseed Oil, Leavening [Sodium Acid Pyrophosphate, Baking Soda], Guar Gum, Natural Flavor, Extractives of Paprika, Sodium Alginate, Grill Flavor [from Sunflower Oil], Calcium Chloride; Fried in Corn Oil, Canola Oil, Soybean Oil, Hydrogenated Soybean Oil with TBHQ and Dimethylpolysiloxane)",
    nutrition: {
      calories: 410,
      protein_g: 5,
      fat_g: 20,
      carbs_g: 52,
      fiber_g: 3,
      sugar_g: 7,
      sodium_mg: 820,
      saturated_fat_g: 3.5,
    },
    servingDescription: "Medium",
    allergens: ["wheat", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "egg-normous-burrito",
    name: "Egg-Normous Burrito",
    ingredients:
      "Flour Tortilla (Enriched Bleached Wheat Flour, Water, Vegetable Shortening [Palm Oil], Sugar, Salt, Leavening [Baking Soda, Sodium Acid Pyrophosphate], Mono and Diglycerides, Dough Conditioner [Fumaric Acid, Sodium Metabisulfite], Calcium Propionate, Potassium Sorbate), Scrambled Eggs (Whole Eggs, Water, Soybean Oil, Modified Food Starch, Salt, Xanthan Gum, Citric Acid, Annatto), Hash Browns (Potatoes, Vegetable Oil, Salt, Corn Flour, Dehydrated Potato, Rice Flour, Dextrin, Salt, Leavening, Dextrose, Extractives of Black Pepper), Bacon (Pork, Water, Salt, Sugar, Sodium Phosphate, Sodium Erythorbate, Sodium Nitrite, Smoke Flavoring), Sausage (Pork, Water, Salt, Spices, Dextrose, Sugar, Monosodium Glutamate, BHA, Propyl Gallate, Citric Acid), Pasteurized Process American Cheese, Creamy Queso Sauce (Water, Cheddar Cheese, Canola Oil, Modified Food Starch, Sodium Phosphate, Jalapeno Puree, Salt, Sodium Citrate, Datem, Mono and Diglycerides, Natural Flavor, Sodium Alginate, Citric Acid)",
    nutrition: {
      calories: 780,
      protein_g: 32,
      fat_g: 48,
      carbs_g: 54,
      fiber_g: 3,
      sugar_g: 4,
      sodium_mg: 1680,
      saturated_fat_g: 16,
    },
    servingDescription: "1 burrito",
    allergens: ["wheat", "milk", "eggs", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "french-toast-sticks-5pc",
    name: "French Toast Sticks (5 piece)",
    ingredients:
      "Bread (Enriched Bleached Wheat Flour [Flour, Niacin, Reduced Iron, Thiamine Mononitrate, Riboflavin, Folic Acid], Water, High Fructose Corn Syrup, Yeast, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [Mono and Diglycerides, Calcium Peroxide], Calcium Propionate), Batter (Water, Enriched Bleached Wheat Flour, Sugar, Modified Corn Starch, Whey Powder, Egg Yolks, Salt, Leavening [Sodium Acid Pyrophosphate, Sodium Bicarbonate], Natural and Artificial Flavors, Cinnamon, Dextrose, Soybean Oil, Nonfat Dry Milk; Fried in Corn Oil, Canola Oil, Soybean Oil, Hydrogenated Soybean Oil with TBHQ and Dimethylpolysiloxane)",
    nutrition: {
      calories: 380,
      protein_g: 6,
      fat_g: 18,
      carbs_g: 49,
      fiber_g: 2,
      sugar_g: 14,
      sodium_mg: 480,
      saturated_fat_g: 3.5,
    },
    servingDescription: "5 sticks",
    allergens: ["wheat", "milk", "eggs", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
];

export const BURGER_KING_MENU: CuratedChainMenu = {
  chainId: "burger-king",
  disclaimer:
    "Nutrition and ingredients from Burger King's official nutrition information. Formulations may vary by location.",
  items: BURGER_KING_ITEMS,
};
