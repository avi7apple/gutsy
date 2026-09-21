import { buildMenuItemFromComponents } from "@/lib/discover-menus/merge-menu-build";
import type { CuratedChainMenu, CuratedMenuComponent } from "@/lib/discover-menus/types";

const LAST_VERIFIED = "2026-07-13";
const INGREDIENTS_URL = "https://www.chipotle.com/ingredients";
const NUTRITION_URL = "https://www.chipotle.com/nutrition-calculator";

const CHIPOTLE_COMPONENTS: CuratedMenuComponent[] = [
  {
    id: "chicken",
    name: "Chicken",
    ingredients:
      "Chicken (Adobo: Chipotle Chile, Rice Bran Oil, Cumin, Garlic, Oregano, Black Pepper, Salt)",
    nutrition: { calories: 180, protein_g: 32, fat_g: 7, carbs_g: 0, sodium_mg: 310 },
    servingDescription: "4 oz",
    allergens: ["soy"],
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "steak",
    name: "Steak",
    ingredients:
      "Steak (Adobo: Chipotle Chile, Rice Bran Oil, Cumin, Garlic, Oregano, Black Pepper, Salt)",
    nutrition: { calories: 150, protein_g: 21, fat_g: 6, carbs_g: 1, sodium_mg: 320 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "barbacoa",
    name: "Barbacoa",
    ingredients:
      "Beef Barbacoa (Beef, Water, Adobo [Chipotle Chile, Rice Bran Oil, Garlic, Cumin, Oregano, Black Pepper, Cloves, Salt], Apple Cider Vinegar, Bay Leaves)",
    nutrition: { calories: 170, protein_g: 24, fat_g: 7, carbs_g: 2, sodium_mg: 530 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "carnitas",
    name: "Carnitas",
    ingredients: "Pork Carnitas (Pork, Water, Rice Bran Oil, Salt, Cracked Black Pepper, Juniper Berries, Thyme, Bay Leaves)",
    nutrition: { calories: 210, protein_g: 23, fat_g: 12, carbs_g: 0, sodium_mg: 450 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "sofritas",
    name: "Sofritas",
    ingredients:
      "Sofritas (Organic Tofu [Water, Organic Soybeans, Calcium Sulfate, Nigari], Rice Bran Oil, Poblano Peppers, Chipotle Chile, Roasted Tomatoes, Garlic, Spices, Salt, Apple Cider Vinegar)",
    nutrition: { calories: 150, protein_g: 8, fat_g: 10, carbs_g: 9, sodium_mg: 560, fiber_g: 3 },
    servingDescription: "4 oz",
    allergens: ["soy"],
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "brown-rice",
    name: "Brown Rice",
    ingredients: "Brown Rice (Whole Grain Brown Rice, Rice Bran Oil, Lime Juice, Cilantro, Salt)",
    nutrition: { calories: 210, protein_g: 5, fat_g: 4, carbs_g: 36, sodium_mg: 210, fiber_g: 3 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "white-rice",
    name: "White Rice",
    ingredients: "Cilantro-Lime White Rice (Long Grain White Rice, Rice Bran Oil, Lime Juice, Cilantro, Salt)",
    nutrition: { calories: 210, protein_g: 4, fat_g: 4, carbs_g: 40, sodium_mg: 350 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "black-beans",
    name: "Black Beans",
    ingredients: "Black Beans (Black Beans, Water, Onions, Rice Bran Oil, Garlic, Chipotle Chile, Chili Powder, Cumin, Oregano, Bay Leaves, Salt, Lime Juice)",
    nutrition: { calories: 130, protein_g: 8, fat_g: 2, carbs_g: 22, sodium_mg: 210, fiber_g: 7 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "pinto-beans",
    name: "Pinto Beans",
    ingredients: "Pinto Beans (Pinto Beans, Water, Onions, Rice Bran Oil, Garlic, Chipotle Chile, Chili Powder, Cumin, Oregano, Bay Leaves, Salt, Lime Juice)",
    nutrition: { calories: 130, protein_g: 8, fat_g: 2, carbs_g: 21, sodium_mg: 210, fiber_g: 8 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "fajita-veggies",
    name: "Fajita Veggies",
    ingredients: "Fajita Veggies (Bell Peppers, Red Onions, Rice Bran Oil, Oregano, Salt)",
    nutrition: { calories: 20, protein_g: 1, fat_g: 0, carbs_g: 4, sodium_mg: 25, fiber_g: 1 },
    servingDescription: "2 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "fresh-tomato-salsa",
    name: "Fresh Tomato Salsa",
    ingredients: "Fresh Tomato Salsa (Tomatoes, Red Onions, Jalapeños, Cilantro, Lime Juice, Salt)",
    nutrition: { calories: 25, protein_g: 0, fat_g: 0, carbs_g: 4, sodium_mg: 370 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "roasted-chili-corn-salsa",
    name: "Roasted Chili-Corn Salsa",
    ingredients: "Roasted Chili-Corn Salsa (White Corn, Poblano Peppers, Jalapeños, Red Onions, Cilantro, Lime Juice, Lemon Juice, Salt)",
    nutrition: { calories: 80, protein_g: 1, fat_g: 1.5, carbs_g: 16, sodium_mg: 330, fiber_g: 2 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "tomatillo-green-salsa",
    name: "Tomatillo-Green Chili Salsa",
    ingredients: "Tomatillo-Green Chili Salsa (Tomatillos, Green Chilies, Jalapeños, Onions, Cilantro, Lime Juice, Salt)",
    nutrition: { calories: 15, protein_g: 0, fat_g: 0, carbs_g: 3, sodium_mg: 260 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "guacamole",
    name: "Guacamole",
    ingredients: "Guacamole (Hass Avocados, Red Onions, Jalapeños, Cilantro, Lime Juice, Salt)",
    nutrition: { calories: 230, protein_g: 2, fat_g: 22, carbs_g: 8, sodium_mg: 370, fiber_g: 6 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "romaine",
    name: "Romaine Lettuce",
    ingredients: "Romaine Lettuce",
    nutrition: { calories: 5, protein_g: 0, fat_g: 0, carbs_g: 1, sodium_mg: 0, fiber_g: 1 },
    servingDescription: "1 oz",
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "flour-tortilla-burrito",
    name: "Flour Tortilla (Burrito)",
    ingredients: "Flour Tortilla (Wheat Flour, Water, Non-GMO Canola Oil, Salt, Baking Powder [Sodium Acid Pyrophosphate, Sodium Bicarbonate], Sugar, Yeast)",
    nutrition: { calories: 320, protein_g: 8, fat_g: 9, carbs_g: 50, sodium_mg: 600, fiber_g: 3 },
    servingDescription: "1 tortilla",
    allergens: ["wheat"],
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "crispy-corn-taco-3",
    name: "Crispy Corn Tacos (3)",
    ingredients: "Crispy Corn Tortillas (Ground Corn Masa Flour, Water, Sunflower Oil and/or Rice Bran Oil, Lime)",
    nutrition: { calories: 200, protein_g: 3, fat_g: 9, carbs_g: 27, sodium_mg: 0, fiber_g: 3 },
    servingDescription: "3 tacos",
    allergens: ["soy"],
    sourceUrl: INGREDIENTS_URL,
  },
  {
    id: "chips",
    name: "Chips",
    ingredients: "Tortilla Chips (Ground Corn Masa Flour, Water, Sunflower Oil and/or Rice Bran Oil, Lime Juice, Salt)",
    nutrition: { calories: 540, protein_g: 7, fat_g: 25, carbs_g: 73, sodium_mg: 390, fiber_g: 7 },
    servingDescription: "4 oz",
    sourceUrl: INGREDIENTS_URL,
  },
];

function buildChipotleItem(
  id: string,
  name: string,
  description: string,
  componentIds: string[],
  servingDescription?: string,
) {
  return buildMenuItemFromComponents(CHIPOTLE_COMPONENTS, {
    id,
    name,
    description,
    componentIds,
    sourceUrl: NUTRITION_URL,
    lastVerified: LAST_VERIFIED,
    servingDescription,
  });
}

export const CHIPOTLE_MENU: CuratedChainMenu = {
  chainId: "chipotle",
  disclaimer:
    "Nutrition and ingredients from Chipotle's official nutrition information. Popular builds are representative — customize your order on the official site. Recipes may vary by location.",
  components: CHIPOTLE_COMPONENTS,
  items: [
    buildChipotleItem(
      "chicken-bowl",
      "Chicken Bowl",
      "Brown rice, black beans, chicken, fajita veggies, fresh tomato salsa, romaine",
      ["brown-rice", "black-beans", "chicken", "fajita-veggies", "fresh-tomato-salsa", "romaine"],
      "1 bowl",
    ),
    buildChipotleItem(
      "chicken-burrito",
      "Chicken Burrito",
      "Flour tortilla, chicken, white rice, black beans, fresh tomato salsa, romaine",
      [
        "flour-tortilla-burrito",
        "chicken",
        "white-rice",
        "black-beans",
        "fresh-tomato-salsa",
        "romaine",
      ],
      "1 burrito",
    ),
    buildChipotleItem(
      "steak-bowl",
      "Steak Bowl",
      "Brown rice, black beans, steak, fajita veggies, tomatillo-green salsa, romaine",
      [
        "brown-rice",
        "black-beans",
        "steak",
        "fajita-veggies",
        "tomatillo-green-salsa",
        "romaine",
      ],
      "1 bowl",
    ),
    buildChipotleItem(
      "carnitas-bowl",
      "Carnitas Bowl",
      "Brown rice, pinto beans, carnitas, fajita veggies, fresh tomato salsa",
      ["brown-rice", "pinto-beans", "carnitas", "fajita-veggies", "fresh-tomato-salsa"],
      "1 bowl",
    ),
    buildChipotleItem(
      "veggie-bowl",
      "Veggie Bowl",
      "Brown rice, black beans, sofritas, fajita veggies, guacamole, romaine",
      ["brown-rice", "black-beans", "sofritas", "fajita-veggies", "guacamole", "romaine"],
      "1 bowl",
    ),
    buildChipotleItem(
      "chicken-tacos",
      "Chicken Tacos",
      "3 crispy corn tacos with chicken, fresh tomato salsa, romaine",
      ["crispy-corn-taco-3", "chicken", "fresh-tomato-salsa", "romaine"],
      "3 tacos",
    ),
    buildChipotleItem(
      "chips-guac",
      "Chips & Guacamole",
      "Chips with guacamole side",
      ["chips", "guacamole"],
      "1 serving",
    ),
    buildChipotleItem(
      "barbacoa-burrito",
      "Barbacoa Burrito",
      "Flour tortilla, barbacoa, white rice, pinto beans, roasted chili-corn salsa",
      [
        "flour-tortilla-burrito",
        "barbacoa",
        "white-rice",
        "pinto-beans",
        "roasted-chili-corn-salsa",
      ],
      "1 burrito",
    ),
  ],
};
