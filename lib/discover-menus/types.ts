export type ChainAllergen =
  | "milk"
  | "eggs"
  | "fish"
  | "shellfish"
  | "tree_nuts"
  | "peanuts"
  | "wheat"
  | "soy"
  | "sesame";

export type CuratedMenuNutrition = {
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  saturated_fat_g?: number;
};

export type CuratedMenuComponent = {
  id: string;
  name: string;
  ingredients: string;
  nutrition: CuratedMenuNutrition;
  servingDescription?: string;
  allergens?: ChainAllergen[];
  sourceUrl: string;
};

export type CuratedChainMenuItem = {
  id: string;
  name: string;
  description?: string;
  /** Full official published ingredient statement (all additives included),
   * concatenated across components. Sourced from the chain's website. */
  ingredients: string;
  /** Nutrition values are absolute PER SERVING (whole item), never per 100 g. */
  nutrition: CuratedMenuNutrition;
  /** Published serving weight in grams, when the chain discloses it. */
  servingG?: number;
  servingDescription?: string;
  allergens?: ChainAllergen[];
  sourceUrl: string;
  lastVerified: string;
  componentIds?: string[];
};

export type CuratedChainMenu = {
  chainId: string;
  disclaimer: string;
  items: CuratedChainMenuItem[];
  components?: CuratedMenuComponent[];
};

export type DiscoverMenuItemPreview = {
  menuItemId: string;
  name: string;
  description?: string;
  calories?: number;
  protein_g?: number;
  sodium_mg?: number;
  servingDescription?: string;
  hasIngredients: boolean;
  allergens?: ChainAllergen[];
  gutScore?: number;
};

export const CHAIN_ALLERGEN_LABELS: Record<ChainAllergen, string> = {
  milk: "Milk",
  eggs: "Eggs",
  fish: "Fish",
  shellfish: "Shellfish",
  tree_nuts: "Tree Nuts",
  peanuts: "Peanuts",
  wheat: "Wheat",
  soy: "Soy",
  sesame: "Sesame",
};
