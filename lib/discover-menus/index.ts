import { ARBYS_MENU } from "@/lib/discover-menus/arbys";
import { BURGER_KING_MENU } from "@/lib/discover-menus/burger-king";
import { CHIPOTLE_MENU } from "@/lib/discover-menus/chipotle";
import { CHICK_FIL_A_MENU } from "@/lib/discover-menus/chick-fil-a";
import { DOMINOS_MENU } from "@/lib/discover-menus/dominos";
import { DUNKIN_MENU } from "@/lib/discover-menus/dunkin";
import { FIVE_GUYS_MENU } from "@/lib/discover-menus/five-guys";
import { IN_N_OUT_MENU } from "@/lib/discover-menus/in-n-out";
import { MCDONALDS_MENU } from "@/lib/discover-menus/mcdonalds";
import { PIZZA_HUT_MENU } from "@/lib/discover-menus/pizza-hut";
import { POPEYES_MENU } from "@/lib/discover-menus/popeyes";
import { STARBUCKS_MENU } from "@/lib/discover-menus/starbucks";
import { SUBWAY_MENU } from "@/lib/discover-menus/subway";
import { TACO_BELL_MENU } from "@/lib/discover-menus/taco-bell";
import { WENDYS_MENU } from "@/lib/discover-menus/wendys";
import { getChainById } from "@/lib/discover-content";
import { normalizeProductForScoring } from "@/lib/ingredient-normalize";
import { resolveMenuItemImageUri } from "@/lib/menu-item-assets";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import { computeScores } from "@/lib/scoring-engine";
import type { ProductInfo } from "@/lib/product-lookup";
import type {
  CuratedChainMenu,
  CuratedChainMenuItem,
  DiscoverMenuItemPreview,
} from "@/lib/discover-menus/types";

export type {
  ChainAllergen,
  CuratedChainMenu,
  CuratedChainMenuItem,
  DiscoverMenuItemPreview,
} from "@/lib/discover-menus/types";
export { CHAIN_ALLERGEN_LABELS } from "@/lib/discover-menus/types";

const CHAIN_MENUS: Record<string, CuratedChainMenu> = {
  [ARBYS_MENU.chainId]: ARBYS_MENU,
  [BURGER_KING_MENU.chainId]: BURGER_KING_MENU,
  [CHIPOTLE_MENU.chainId]: CHIPOTLE_MENU,
  [CHICK_FIL_A_MENU.chainId]: CHICK_FIL_A_MENU,
  [DOMINOS_MENU.chainId]: DOMINOS_MENU,
  [DUNKIN_MENU.chainId]: DUNKIN_MENU,
  [FIVE_GUYS_MENU.chainId]: FIVE_GUYS_MENU,
  [IN_N_OUT_MENU.chainId]: IN_N_OUT_MENU,
  [MCDONALDS_MENU.chainId]: MCDONALDS_MENU,
  [PIZZA_HUT_MENU.chainId]: PIZZA_HUT_MENU,
  [POPEYES_MENU.chainId]: POPEYES_MENU,
  [STARBUCKS_MENU.chainId]: STARBUCKS_MENU,
  [SUBWAY_MENU.chainId]: SUBWAY_MENU,
  [TACO_BELL_MENU.chainId]: TACO_BELL_MENU,
  [WENDYS_MENU.chainId]: WENDYS_MENU,
};

function isValidMenuItem(item: CuratedChainMenuItem): boolean {
  return Boolean(item.ingredients?.trim() && item.name?.trim() && item.id?.trim());
}

export function getCuratedChainMenu(chainId: string): CuratedChainMenu | undefined {
  return CHAIN_MENUS[chainId];
}

export function chainHasCuratedMenu(chainId: string): boolean {
  const menu = CHAIN_MENUS[chainId];
  return Boolean(menu && menu.items.some(isValidMenuItem));
}

export function getCuratedMenuItem(
  chainId: string,
  menuItemId: string,
): CuratedChainMenuItem | null {
  const menu = CHAIN_MENUS[chainId];
  if (!menu) return null;
  const item = menu.items.find((entry) => entry.id === menuItemId);
  if (!item || !isValidMenuItem(item)) return null;
  return item;
}

export function resolveDiscoverChainMenuItems(
  chainId: string,
  profile: OnboardingProfile | null = null,
): DiscoverMenuItemPreview[] {
  const menu = CHAIN_MENUS[chainId];
  if (!menu) return [];

  const chainName = getChainById(chainId)?.name ?? "Restaurant";

  return menu.items.filter(isValidMenuItem).map((item) => {
    const product = curatedMenuItemToProductInfo(item, chainName, chainId);
    // Same (normalized product, profile) inputs as the scan result page so
    // menu card scores always match what opening the item shows.
    const scores = computeScores(normalizeProductForScoring(product), profile);

    return {
      menuItemId: item.id,
      name: item.name,
      description: item.description,
      calories: item.nutrition.calories,
      protein_g: item.nutrition.protein_g,
      sodium_mg: item.nutrition.sodium_mg,
      servingDescription: item.servingDescription,
      hasIngredients: true,
      allergens: item.allergens,
      gutScore: Math.max(1, Math.round(scores.gut_score ?? 50)),
    };
  });
}

export function curatedMenuItemToProductInfo(
  item: CuratedChainMenuItem,
  chainName: string,
  chainId: string,
): ProductInfo {
  const imageUri = resolveMenuItemImageUri(chainId, item.id);

  return {
    name: item.name,
    brand: chainName,
    barcode: "",
    imageUrl: imageUri || undefined,
    ingredients: item.ingredients,
    categories: "chain_menu",
    // Curated menu nutrition is always absolute per item — the scoring
    // engine must not rescale it as if it were per 100 g.
    nutrition_basis: "per_serving",
    serving_g: item.servingG,
    serving_size_display: item.servingDescription,
    nutrition: {
      calories: item.nutrition.calories,
      protein_g: item.nutrition.protein_g,
      carbs_g: item.nutrition.carbs_g,
      fat_g: item.nutrition.fat_g,
      fiber_g: item.nutrition.fiber_g,
      sugar_g: item.nutrition.sugar_g,
      sodium_mg: item.nutrition.sodium_mg,
      saturated_fat_g: item.nutrition.saturated_fat_g,
    },
    source: "chain_menu",
  };
}

export function getChainMenuDisclaimer(chainId: string): string | undefined {
  return CHAIN_MENUS[chainId]?.disclaimer;
}

export function getCuratedMenuChainIds(): string[] {
  return Object.keys(CHAIN_MENUS).filter(chainHasCuratedMenu);
}
