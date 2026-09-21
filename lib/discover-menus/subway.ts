import type { CuratedChainMenu, CuratedChainMenuItem } from "@/lib/discover-menus/types";

const LAST_VERIFIED = "2026-07-13";
const NUTRITION_URL = "https://www.subway.com/en-US/MenuNutrition/Nutrition";

const SUBWAY_ITEMS: CuratedChainMenuItem[] = [
  {
    id: "turkey-breast-footlong",
    name: "Turkey Breast Sub (Footlong)",
    description: "6\" equivalent nutrition shown per footlong on 9-Grain Wheat",
    ingredients:
      "Italian Bread (Enriched Wheat Flour [Wheat Flour, Malted Barley Flour, Niacin, Iron, Thiamine Mononitrate, Riboflavin, Folic Acid], Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes], Yeast Nutrients [Calcium Sulfate, Ammonium Sulfate]), Oven-Roasted Turkey Breast (Turkey Breast, Water, Modified Potato Starch, Salt, Dextrose, Sodium Phosphates, Carrageenan, Potassium Chloride, Flavoring), Lettuce, Tomatoes, Cucumbers, Green Peppers, Red Onions, Spinach",
    nutrition: {
      calories: 280,
      protein_g: 18,
      fat_g: 3.5,
      carbs_g: 46,
      fiber_g: 5,
      sugar_g: 7,
      sodium_mg: 810,
      saturated_fat_g: 1,
    },
    servingDescription: "Footlong on 9-Grain Wheat",
    allergens: ["wheat", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "rotisserie-chicken-footlong",
    name: "Rotisserie-Style Chicken Sub (Footlong)",
    ingredients:
      "Italian Bread (Enriched Wheat Flour, Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes], Yeast Nutrients [Calcium Sulfate, Ammonium Sulfate]), Rotisserie-Style Chicken (Chicken Breast with Rib Meat, Water, Seasoning [Rice Starch, Salt, Sugar, Chicken Stock, Salt, Flavors, Spice], Sodium Phosphates), Lettuce, Tomatoes, Cucumbers, Green Peppers, Red Onions, Spinach",
    nutrition: {
      calories: 310,
      protein_g: 29,
      fat_g: 6,
      carbs_g: 40,
      fiber_g: 5,
      sugar_g: 7,
      sodium_mg: 890,
      saturated_fat_g: 1.5,
    },
    servingDescription: "Footlong on 9-Grain Wheat",
    allergens: ["wheat", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "veggie-delite-6-inch",
    name: "Veggie Delite (6\")",
    ingredients:
      "Italian Bread (Enriched Wheat Flour [Wheat Flour, Malted Barley Flour, Niacin, Iron, Thiamine Mononitrate, Riboflavin, Folic Acid], Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes], Yeast Nutrients [Calcium Sulfate, Ammonium Sulfate]), Lettuce, Tomatoes, Cucumbers, Green Peppers, Red Onions, Spinach",
    nutrition: {
      calories: 200,
      protein_g: 8,
      fat_g: 2,
      carbs_g: 39,
      fiber_g: 5,
      sugar_g: 6,
      sodium_mg: 280,
      saturated_fat_g: 0,
    },
    servingDescription: "6\" on 9-Grain Wheat",
    allergens: ["wheat", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "italian-bmt-6-inch",
    name: "Italian B.M.T. (6\")",
    ingredients:
      "Italian Bread (Enriched Wheat Flour, Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes]), Genoa Salami (Pork, Beef, Salt, Dextrose, Spices, Lactic Acid Starter Culture, Natural Flavoring, Sodium Nitrite, BHA, BHT, Citric Acid), Pepperoni (Pork, Beef, Salt, Spices, Dextrose, Lactic Acid Starter Culture, Oleoresin of Paprika, Flavoring, Sodium Nitrite, BHA, BHT, Citric Acid), Black Forest Ham (Pork, Water, Salt, Sugar, Sodium Phosphates, Sodium Erythorbate, Sodium Nitrite), Lettuce, Tomatoes, Cucumbers, Green Peppers, Red Onions",
    nutrition: {
      calories: 410,
      protein_g: 17,
      fat_g: 20,
      carbs_g: 42,
      fiber_g: 4,
      sugar_g: 6,
      sodium_mg: 1280,
      saturated_fat_g: 7,
    },
    servingDescription: "6\" on 9-Grain Wheat",
    allergens: ["wheat", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "tuna-6-inch",
    name: "Tuna (6\")",
    ingredients:
      "Italian Bread (Enriched Wheat Flour, Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes]), Tuna Salad (Flaked Tuna in Brine [Tuna, Water, Salt], Mayonnaise [Soybean Oil, Eggs, Water, Distilled Vinegar, Salt, Sugar, Lemon Juice Concentrate, Calcium Disodium EDTA, Natural Flavor]), Lettuce, Tomatoes, Cucumbers, Green Peppers, Red Onions",
    nutrition: {
      calories: 450,
      protein_g: 19,
      fat_g: 25,
      carbs_g: 38,
      fiber_g: 4,
      sugar_g: 6,
      sodium_mg: 610,
      saturated_fat_g: 4.5,
    },
    servingDescription: "6\" on 9-Grain Wheat",
    allergens: ["wheat", "eggs", "fish", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "meatball-marinara-footlong",
    name: "Meatball Marinara (Footlong)",
    ingredients:
      "Italian Bread (Enriched Wheat Flour, Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes]), Meatballs (Beef, Pork, Water, Bread Crumbs [Toasted Wheat Crumbs {Enriched Flour, Sugar, Salt, Yeast}], Textured Soy Protein Concentrate, Seasoning [Spices, Salt, Dehydrated Onion and Garlic, Sugar], Soy Protein Concentrate, Romano Cheese, Sodium Phosphates, Caramel Color, Natural Flavors), Marinara Sauce (Tomato Puree [Water, Tomato Paste], Diced Tomatoes in Juice, Sugar, Salt, Soybean Oil, Garlic Powder, Spices, Onion Powder, Citric Acid, Basil, Xanthan Gum, Natural Flavor), Parmesan Cheese (Pasteurized Part-Skim Milk, Cheese Cultures, Salt, Enzymes, Powdered Cellulose)",
    nutrition: {
      calories: 480,
      protein_g: 20,
      fat_g: 18,
      carbs_g: 62,
      fiber_g: 8,
      sugar_g: 14,
      sodium_mg: 1520,
      saturated_fat_g: 7,
    },
    servingDescription: "Footlong on 9-Grain Wheat",
    allergens: ["wheat", "milk", "eggs", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "steak-cheese-6-inch",
    name: "Steak & Cheese (6\")",
    ingredients:
      "Italian Bread (Enriched Wheat Flour, Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes]), Seasoned Steak (Beef, Water, Seasoning [Modified Corn Starch, Salt, Dextrose, Spices, Dried Onion and Garlic, Caramel Color, Yeast Extract, Natural Flavors, Disodium Inosinate and Guanylate], Sodium Phosphates), Processed American Cheese (Cultured Milk, Water, Cream, Sodium Citrate, Salt, Sorbic Acid, Enzymes, Annatto and Apocarotenal Color, Soy Lecithin), Green Peppers, Red Onions",
    nutrition: {
      calories: 360,
      protein_g: 24,
      fat_g: 10,
      carbs_g: 42,
      fiber_g: 4,
      sugar_g: 6,
      sodium_mg: 1000,
      saturated_fat_g: 4.5,
    },
    servingDescription: "6\" on 9-Grain Wheat",
    allergens: ["wheat", "milk", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
  {
    id: "egg-cheese-6-inch",
    name: "Bacon, Egg & Cheese (6\")",
    ingredients:
      "Italian Bread (Enriched Wheat Flour, Water, Yeast, Sugar, Soybean Oil, Salt, Wheat Gluten, Dough Conditioners [DATEM, Sodium Stearoyl Lactylate, Ascorbic Acid, Enzymes]), Egg Patty (Whole Eggs, Egg Whites, Water, Soybean Oil, Modified Corn Starch, Whey Powder, Salt, Nonfat Dry Milk, Xanthan Gum, Citric Acid, Beta Carotene Color), Processed American Cheese (Cultured Milk, Water, Cream, Sodium Citrate, Salt, Sorbic Acid, Enzymes, Annatto and Apocarotenal Color, Soy Lecithin), Lettuce, Tomatoes, Green Peppers, Red Onions",
    nutrition: {
      calories: 450,
      protein_g: 23,
      fat_g: 18,
      carbs_g: 44,
      fiber_g: 4,
      sugar_g: 6,
      sodium_mg: 1110,
      saturated_fat_g: 7,
    },
    servingDescription: "6\" on 9-Grain Wheat",
    allergens: ["wheat", "milk", "eggs", "soy"],
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
  },
];

export const SUBWAY_MENU: CuratedChainMenu = {
  chainId: "subway",
  disclaimer:
    "Nutrition and ingredients from Subway's official nutrition information. Build and bread choices affect totals — see Subway for the latest allergen details.",
  items: SUBWAY_ITEMS,
};
