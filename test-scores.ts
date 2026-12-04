import { computeScoresWithBreakdown } from "./lib/scoring-engine";

const tests = [
  {
    label: "Plain kefir 200ml",
    expected: "85-92",
    product: {
      name: "Lifeway Plain Kefir",
      brand: "Lifeway",
      barcode: "0001",
      categories: "dairy drinks, fermented milk",
      ingredients:
        "Pasteurized Cultured Lowfat Milk, Vitamin A Palmitate, Vitamin D3, Live Active Cultures: Lactobacillus Rhamnosus, Bifidobacterium Longum, Lactobacillus Acidophilus",
      nutrition: {
        calories: 40, protein_g: 3.3, carbs_g: 4.5, fat_g: 1.0,
        fiber_g: 0, sugar_g: 4.2, sodium_mg: 50, saturated_fat_g: 0.6,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Doritos 30g",
    expected: "28-38",
    product: {
      name: "Doritos Nacho Cheese",
      brand: "Frito-Lay",
      barcode: "0002",
      categories: "chips, snacks",
      ingredients:
        "Corn, Vegetable Oil, Maltodextrin, Salt, Cheddar Cheese, Whey, Monosodium Glutamate, Buttermilk, Romano Cheese, Whey Protein, Onion Powder, Corn Flour, Natural and Artificial Flavors, Dextrose, Tomato Powder, Lactose, Spices, Artificial Color (Yellow 6, Yellow 5, Red 40), Lactic Acid, Citric Acid, Sugar, Garlic Powder, Skim Milk",
      nutrition: {
        calories: 520, protein_g: 7, carbs_g: 61, fat_g: 28,
        fiber_g: 3, sugar_g: 3, sodium_mg: 1100, saturated_fat_g: 4,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Banana 1 medium",
    expected: "70-78",
    product: {
      name: "Banana",
      brand: "",
      barcode: "0003",
      categories: "fruits",
      ingredients: "",
      nutrition: {
        calories: 89, protein_g: 1.1, carbs_g: 23, fat_g: 0.3,
        fiber_g: 2.6, sugar_g: 12, sodium_mg: 1, saturated_fat_g: 0.1,
      },
      source: "usda" as const,
    },
  },
  {
    label: "Big Mac",
    expected: "15-25",
    product: {
      name: "McDonalds Big Mac",
      brand: "McDonalds",
      barcode: "0004",
      categories: "fast food, burgers",
      ingredients:
        "Beef Patty, Enriched Flour Bleached Wheat Flour, Water, High Fructose Corn Syrup, Soybean Oil, Partially Hydrogenated Soybean Oil, Salt, Calcium Sulfate, Sodium Stearoyl Lactylate, Artificial Color, Artificial Flavor, Sodium Benzoate, Modified Food Starch, Monosodium Glutamate, Caramel Color",
      nutrition: {
        calories: 257, protein_g: 13, carbs_g: 22, fat_g: 14,
        fiber_g: 1, sugar_g: 5, sodium_mg: 480, saturated_fat_g: 5.5,
      },
      source: "usda" as const,
    },
  },
  {
    label: "Kimchi 50g",
    expected: "84-90",
    product: {
      name: "Traditional Korean Kimchi",
      brand: "",
      barcode: "0005",
      categories: "fermented vegetables",
      ingredients:
        "Napa Cabbage, Korean Radish, Salt, Garlic, Ginger, Korean Red Pepper Flakes, Fish Sauce, Green Onion, Fermented with Live Cultures",
      nutrition: {
        calories: 15, protein_g: 1.1, carbs_g: 2.4, fat_g: 0.5,
        fiber_g: 1.6, sugar_g: 1.1, sodium_mg: 498, saturated_fat_g: 0.1,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Greek Yogurt 150g",
    expected: "83-90",
    product: {
      name: "Fage Total Greek Yogurt with Live Cultures",
      brand: "Fage",
      barcode: "0006",
      categories: "dairy, yogurt",
      ingredients:
        "Pasteurized Skimmed Milk, Cream, Live Active Yogurt Cultures L. Bulgaricus S. Thermophilus L. Acidophilus Bifidus L. Casei",
      nutrition: {
        calories: 97, protein_g: 9, carbs_g: 3.8, fat_g: 5,
        fiber_g: 0, sugar_g: 3.8, sodium_mg: 47, saturated_fat_g: 3.5,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Oats 80g",
    expected: "75-85",
    product: {
      name: "Quaker Old Fashioned Oats",
      brand: "Quaker",
      barcode: "0007",
      categories: "cereals, oats",
      ingredients: "100% Whole Grain Rolled Oats",
      nutrition: {
        calories: 379, protein_g: 13, carbs_g: 68, fat_g: 7,
        fiber_g: 10, sugar_g: 1, sodium_mg: 2, saturated_fat_g: 1.2,
      },
      source: "usda" as const,
    },
  },
  {
    label: "Coca-Cola 12oz",
    expected: "18-28",
    product: {
      name: "Coca-Cola Classic",
      brand: "Coca-Cola",
      barcode: "0008",
      categories: "beverages, soda, soft drink",
      ingredients:
        "Carbonated Water, High Fructose Corn Syrup, Caramel Color, Phosphoric Acid, Natural Flavors, Caffeine",
      nutrition: {
        calories: 42, protein_g: 0, carbs_g: 10.6, fat_g: 0,
        fiber_g: 0, sugar_g: 10.6, sodium_mg: 10, saturated_fat_g: 0,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "EVOO 1 tbsp",
    expected: "88-95",
    product: {
      name: "Extra Virgin Olive Oil",
      brand: "California Olive Ranch",
      barcode: "0009",
      categories: "oils, olive oil",
      ingredients: "Extra Virgin Olive Oil",
      nutrition: {
        calories: 884, protein_g: 0, carbs_g: 0, fat_g: 100,
        fiber_g: 0, sugar_g: 0, sodium_mg: 2, saturated_fat_g: 14,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Wonder Bread",
    expected: "35-45",
    product: {
      name: "Wonder Bread Classic White",
      brand: "Wonder",
      barcode: "0010",
      categories: "bread, bakery",
      ingredients:
        "Enriched Wheat Flour, Water, Sugar, Yeast, Soybean Oil, Salt, Calcium Propionate, Monoglycerides, DATEM, Sodium Stearoyl Lactylate",
      nutrition: {
        calories: 265, protein_g: 8, carbs_g: 49, fat_g: 3.5,
        fiber_g: 2, sugar_g: 5, sodium_mg: 430, saturated_fat_g: 0.5,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Honey Nut Cheerios",
    expected: "45-58",
    product: {
      name: "Honey Nut Cheerios",
      brand: "General Mills",
      barcode: "0011",
      categories: "breakfast cereals",
      ingredients:
        "Whole Grain Oats, Sugar, Oat Bran, Corn Starch, Honey, Brown Sugar Syrup, Salt, Tripotassium Phosphate, Vitamin E, Niacinamide, Vitamin B6, Riboflavin, Thiamin Mononitrate, Folic Acid, Vitamin B12, Vitamin A, Vitamin D3",
      nutrition: {
        calories: 379, protein_g: 8, carbs_g: 80, fat_g: 5,
        fiber_g: 7, sugar_g: 32, sodium_mg: 490, saturated_fat_g: 0.7,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Plain Greek yogurt",
    expected: "78-92",
    product: {
      name: "Fage Total 0% Plain Greek Yogurt",
      brand: "Fage",
      barcode: "0012",
      categories: "dairy, yogurt",
      ingredients: "Grade A Pasteurized Skimmed Milk, Live Active Yogurt Cultures",
      nutrition: {
        calories: 59, protein_g: 10, carbs_g: 3.6, fat_g: 0.4,
        fiber_g: 0, sugar_g: 3.2, sodium_mg: 36, saturated_fat_g: 0.1,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Kind bar",
    expected: "40-55",
    product: {
      name: "KIND Dark Chocolate Nuts & Sea Salt Bar",
      brand: "KIND",
      barcode: "0013",
      categories: "snack bar, granola bar",
      ingredients:
        "Almonds, Peanuts, Chicory Root Fiber, Honey, Palm Kernel Oil, Sugar, Dark Chocolate, Sea Salt, Soy Lecithin, Vanilla Extract",
      nutrition: {
        calories: 500, protein_g: 15, carbs_g: 45, fat_g: 35,
        fiber_g: 15, sugar_g: 15, sodium_mg: 280, saturated_fat_g: 10,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Apple",
    expected: "85-95",
    product: {
      name: "Apple",
      brand: "",
      barcode: "0014",
      categories: "fruits",
      ingredients: "Apple",
      nutrition: {
        calories: 52, protein_g: 0.3, carbs_g: 14, fat_g: 0.2,
        fiber_g: 2.4, sugar_g: 10, sodium_mg: 1, saturated_fat_g: 0,
      },
      source: "usda" as const,
    },
  },
  {
    label: "Name-only crackers",
    expected: "35-65",
    product: {
      name: "Ritz Original Crackers",
      brand: "Ritz",
      barcode: "0015",
      nutrition: {},
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Name-only granola",
    expected: "40-75",
    product: {
      name: "Purely Elizabeth Ancient Grain Granola",
      brand: "Purely Elizabeth",
      barcode: "0016",
      nutrition: {},
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Nutrition-only soup",
    expected: "45-70",
    product: {
      name: "Chicken Noodle Soup",
      brand: "Homestyle",
      barcode: "0017",
      categories: "soups",
      ingredients: "",
      nutrition: {
        calories: 60, protein_g: 3, carbs_g: 8, fat_g: 1.5,
        fiber_g: 1, sugar_g: 1, sodium_mg: 650, saturated_fat_g: 0.5,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Big Mac (chain menu)",
    expected: "15-32",
    product: {
      name: "Big Mac",
      brand: "McDonald's",
      barcode: "",
      categories: "chain_menu",
      ingredients:
        "100% Pure USDA Inspected Beef, Enriched Flour (Wheat Flour, Malted Barley Flour, Niacin, Iron, Thiamine, Riboflavin, Folic Acid), Water, Sugar, Soybean Oil, Yeast, Salt, Wheat Gluten, Sesame Seeds, Vegetable Proteins (Pea, Potato, Rice), May Contain Dextrose, Vinegar, Dough Conditioners (DATEM, Ascorbic Acid, Mono and Diglycerides, Enzymes), Vitamin D3, Soy Lecithin, Big Mac Sauce (Soybean Oil, Sweet Relish [Diced Pickles, Sugar, High Fructose Corn Syrup, Distilled Vinegar, Salt, Xanthan Gum, Calcium Chloride, Spice Extractives], Distilled Vinegar, Water, Egg Yolks, Onion Powder, Spices, Salt, Propylene Glycol Alginate, Garlic Powder, Vegetable Protein [Hydrolyzed Corn, Soy and Wheat], Caramel Color, Turmeric, Paprika, Soy Lecithin), Pasteurized Process American Cheese (Milk, Cream, Water, Sodium Citrate, Salt, Cheese Cultures, Citric Acid, Enzymes, Soy Lecithin, Color Added), Shredded Lettuce, Pickle Slices (Cucumbers, Water, Distilled Vinegar, Salt, Calcium Chloride, Alum, Potassium Sorbate, Natural Flavors, Polysorbate 80, Turmeric Extract), Onions",
      nutrition: {
        calories: 590, protein_g: 25, carbs_g: 46, fat_g: 34,
        fiber_g: 3, sugar_g: 9, sodium_mg: 1050, saturated_fat_g: 11,
      },
      nutrition_basis: "per_serving" as const,
      serving_g: 219,
      source: "chain_menu" as const,
    },
  },
  {
    label: "Chipotle chicken bowl",
    expected: "48-68",
    product: {
      name: "Chicken Bowl",
      brand: "Chipotle",
      barcode: "",
      categories: "chain_menu",
      ingredients:
        "Chicken (Chicken, Chipotle Chile, Rice Bran Oil, Garlic, Salt, Black Pepper, Cumin, Oregano), Cilantro-Lime White Rice (Long Grain Rice, Rice Bran Oil, Cilantro, Lime Juice, Salt), Black Beans (Black Beans, Water, Onion, Rice Bran Oil, Garlic, Chipotle Chile, Salt, Spices), Fresh Tomato Salsa (Tomato, Red Onion, Jalapeño, Cilantro, Lime Juice, Salt), Cheese (Monterey Jack Cheese [Milk, Cheese Cultures, Salt, Enzymes]), Romaine Lettuce",
      nutrition: {
        calories: 665, protein_g: 45, carbs_g: 68, fat_g: 22,
        fiber_g: 12, sugar_g: 4, sodium_mg: 1345, saturated_fat_g: 8,
      },
      nutrition_basis: "per_serving" as const,
      serving_g: 500,
      source: "chain_menu" as const,
    },
  },
  {
    label: "E-number heavy snack",
    expected: "18-35",
    product: {
      name: "Frosted Snack Cakes",
      brand: "Generic",
      barcode: "0018",
      categories: "snack cakes, pastries",
      ingredients:
        "Sugar, Enriched Bleached Flour, Water, High Fructose Corn Syrup, Palm Oil, Mono and Diglycerides (E471), Acetylated Monoglycerides (E472a), Cellulose Gum (E466), Citric Acid (E330), Polysorbate 60, Sodium Stearoyl Lactylate, Artificial Flavor, Yellow 5, Red 40, Sodium Benzoate, Potassium Sorbate",
      nutrition: {
        calories: 380, protein_g: 3, carbs_g: 55, fat_g: 16,
        fiber_g: 0.5, sugar_g: 36, sodium_mg: 360, saturated_fat_g: 7,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "MCT keto shake",
    expected: "45-65",
    product: {
      name: "Keto Vanilla Shake",
      brand: "Generic",
      barcode: "0019",
      categories: "meal replacement, shakes",
      ingredients:
        "Water, Milk Protein Concentrate, Medium Chain Triglycerides (MCT Oil), Natural Flavor, Cellulose Gel, Sunflower Lecithin, Sea Salt, Monk Fruit Extract, Stevia Leaf Extract",
      nutrition: {
        calories: 70, protein_g: 10, carbs_g: 2, fat_g: 3,
        fiber_g: 0.5, sugar_g: 0.5, sodium_mg: 115, saturated_fat_g: 2.5,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Diet cola",
    expected: "38-52",
    product: {
      name: "Diet Cola",
      brand: "Generic",
      barcode: "0020",
      categories: "beverages, soda",
      ingredients:
        "Carbonated Water, Caramel Color, Aspartame, Phosphoric Acid, Potassium Benzoate, Natural Flavors, Citric Acid, Caffeine",
      nutrition: {
        calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0,
        fiber_g: 0, sugar_g: 0, sodium_mg: 16, saturated_fat_g: 0,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Functional prebiotic soda",
    expected: "55-70",
    product: {
      name: "Olipop Classic Root Beer",
      brand: "Olipop",
      barcode: "0021",
      categories: "beverages, soda",
      ingredients:
        "Carbonated Water, OLISMART (Cassava Root Fiber, Chicory Root Inulin, Jerusalem Artichoke Inulin, Nopal Cactus, Marshmallow Root, Calendula Flower, Kudzu Root), Cassava Root Syrup, Apple Juice Concentrate, Stevia Leaf Extract, Natural Root Beer Flavor, Vanilla Extract, Sea Salt, Cinnamon",
      nutrition: {
        calories: 10, protein_g: 0, carbs_g: 4.5, fat_g: 0,
        fiber_g: 2.5, sugar_g: 0.7, sodium_mg: 8, saturated_fat_g: 0,
      },
      source: "openfoodfacts" as const,
    },
  },
  // Processed foods that contain a whole-food ingredient must not get the
  // whole-food / anti-inflammatory category bonus (real OFF records, Nov 2026).
  {
    label: "Heinz ketchup (OFF)",
    expected: "38-50",
    product: {
      name: "Tomato Ketchup",
      brand: "Heinz",
      barcode: "0013000006408",
      categories: "Ketchup, Groceries",
      ingredients:
        "Tomato concentrate from red ripe tomatoes, distilled vinegar, high fructose corn syrup, corn syrup, salt, spice, onion powder, natural flavoring.",
      nutrition: {
        calories: 97, protein_g: 1.2, carbs_g: 24, fat_g: 0,
        fiber_g: 0.7, sugar_g: 23, sodium_mg: 720, saturated_fat_g: 0,
      },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Kraft mac & cheese (OFF)",
    expected: "42-55",
    product: {
      name: "mac & cheese",
      brand: "Kraft",
      barcode: "0021000658831",
      categories: "Pastas, Macaroni and cheese",
      ingredients:
        "MACARONI (70%) (WHEAT FLOUR (45%), DURUM FLOUR (14%), NIACIN (2%), FERROUS SULFATE (2%) (IRON (2%)), THIAMIN MONONITRATE (2%) (VITAMIN B1 (2%)), RIBOFLAVIN (2%), FOLIC ACID (2%)), CHEESE SAUCE MIX (30%) (WHEY (13%), MILKFAT (4%), SALT (2%), MILK PROTEIN CONCENTRATE (2%), SODIUM TRIPHOSPHATE (1%), TAPIOCA FLOUR (1%), CITRIC ACID (1%), CALCIUM PHOSPHATE (1%), SODIUM PHOSPHATE (1%), LACTIC ACID (1%), PAPRIKA (1%), TURMERIC (1%), ANNATTO (1%), CHEESE CULTURE (1%), ENZYMES (1%))",
      nutrition: {},
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Welch's fruit snacks (OFF)",
    expected: "38-52",
    product: {
      name: "Welch's Fruit snacks",
      brand: "",
      barcode: "0034856004080",
      categories: "Confectioneries",
      ingredients:
        "fruit puree (53%) (grape (27%), peach (13%), orange (6%), strawberry (3%), raspberry (3%)), corn syrup (24%), sugar (7%), modified corn starch (7%), gelatin (5%), concord grape juice (3%), citric acid (1%), lactic acid (1%), natural and artificial flavors (0%), ascorbic acid (0%) (vitamin c (0%)), alpha tocopherol acetate (0%) (vitamin e (0%)), vitamin a palmitate (0%), sodium citrate (0%), coconut oil (0%), carnauba wax (0%), annatto (0%) (color (0%)), turmeric (0%) (color (0%)), red 40 (0%), and blue 1 (0%)",
      nutrition: {
        calories: 90, protein_g: 1, carbs_g: 22, fat_g: 0,
        sugar_g: 13, sodium_mg: 33, saturated_fat_g: 0,
      },
      source: "openfoodfacts" as const,
    },
  },
  // Drinks: soda words only count when the drink is sweetened (plain seltzer was scoring like Coke).
  {
    label: "Plain seltzer",
    expected: "70-90",
    product: {
      name: "Seltzer",
      brand: "Polar",
      barcode: "drink-plain-seltzer",
      categories: "waters",
      ingredients: "Carbonated water",
      nutrition: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, sugar_g: 0, sodium_mg: 0 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Flavored sparkling water",
    expected: "62-80",
    product: {
      name: "Sparkling Water Lime",
      brand: "LaCroix",
      barcode: "drink-flavored-sparkling-water",
      categories: "beverages, carbonated-drinks, waters",
      ingredients: "Carbonated water, natural flavor",
      nutrition: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, sugar_g: 0, sodium_mg: 0 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Store-brand cola",
    expected: "18-32",
    product: {
      name: "Cola",
      brand: "Great Value",
      barcode: "drink-store-brand-cola",
      categories: "sodas",
      ingredients: "Carbonated water, high fructose corn syrup, caramel color, phosphoric acid, natural flavors, caffeine",
      nutrition: { calories: 42, sugar_g: 11, sodium_mg: 10 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Store-brand diet cola",
    expected: "38-50",
    product: {
      name: "Diet Cola",
      brand: "Great Value",
      barcode: "drink-store-brand-diet-cola",
      categories: "sodas",
      ingredients: "Carbonated water, caramel color, aspartame, phosphoric acid, potassium benzoate, natural flavors, caffeine",
      nutrition: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, sugar_g: 0, sodium_mg: 0 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Spiked seltzer",
    expected: "25-40",
    product: {
      name: "Spiked Seltzer Lime",
      brand: "",
      barcode: "drink-spiked-seltzer",
      categories: "beverages",
      ingredients: "Carbonated water, alcohol, natural flavor",
      nutrition: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, sugar_g: 0, sodium_mg: 0 },
      source: "openfoodfacts" as const,
    },
  },
  // Alcohol is soft-capped at 35 whatever the label shows (hard seltzers scored up to 80).
  {
    label: "Hard seltzer no label",
    expected: "30-47",
    product: {
      name: "Hard Seltzer Natural Lime",
      brand: "White Claw",
      barcode: "alcohol-hard-seltzer-no-label",
      categories: "Hard Seltzers",
      ingredients: "",
      nutrition: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, sugar_g: 0, sodium_mg: 0 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Light beer",
    expected: "30-47",
    product: {
      name: "Light Beer",
      brand: "Coors",
      barcode: "alcohol-light-beer",
      categories: "Beers",
      ingredients: "Water, barley malt, corn syrup, yeast, hops",
      nutrition: { calories: 29, carbs_g: 1.4, sugar_g: 0, protein_g: 0.2, fat_g: 0, sodium_mg: 4 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Red wine vinegar",
    expected: "70-90",
    product: {
      name: "Red Wine Vinegar",
      brand: "Pompeian",
      barcode: "alcohol-red-wine-vinegar",
      categories: "Vinegars, Condiments",
      ingredients: "Red wine vinegar",
      nutrition: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, sugar_g: 0, sodium_mg: 0 },
      source: "openfoodfacts" as const,
    },
  },
  {
    label: "Starbucks bottled coffee",
    expected: "40-80",
    product: {
      name: "Frappuccino Chilled Coffee Drink",
      brand: "Starbucks",
      barcode: "alcohol-starbucks-bottled-coffee",
      categories: "Beverages, Coffee drinks",
      ingredients: "Brewed Starbucks coffee, reduced-fat milk, sugar, pectin",
      nutrition: { calories: 65, sugar_g: 11, protein_g: 2, fat_g: 1, sodium_mg: 40 },
      source: "openfoodfacts" as const,
    },
  },
];

let allPass = true;
for (const t of tests) {
  const result = computeScoresWithBreakdown(t.product, null);
  const [lo, hi] = t.expected.split("-").map(Number);
  const pass = result.gut_score >= lo && result.gut_score <= hi;
  if (!pass) allPass = false;
  const b = result.breakdown;
  console.log(
    `${pass ? "PASS" : "FAIL"} | ${t.label.padEnd(25)} gut=${String(result.gut_score).padStart(3)} (expected ${t.expected}) | ing=${b.ingredientQuality} proc=${b.processingLevel} nut=${b.nutritionalProfile} pos=${b.positiveSignals} gut=${b.gutHint}`
  );
  console.log(
    `       chips: bloat=${result.bloat_score} dig=${result.digestion_score} skin=${result.skin_score} energy=${result.energy_score} conf=${result.confidence}`
  );
}
console.log(allPass ? "\nAll tests passed!" : "\nSome tests FAILED — tuning needed.");
process.exit(allPass ? 0 : 1);
