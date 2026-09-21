import {
  compareIngredientsByLabelOrder,
  compareIngredientsByRelevance,
} from "@/lib/ingredient-quantity-context";
import type { ProductIngredient } from "@/types/product-scan";

export type IngredientFilter = "all" | "high" | "warning" | "beneficial";

export function sortIngredientsByRelevance(items: ProductIngredient[]): ProductIngredient[] {
  return [...items].sort(compareIngredientsByRelevance);
}

export function filterIngredients(
  items: ProductIngredient[],
  filter: IngredientFilter,
): ProductIngredient[] {
  if (filter === "all") return items;
  if (filter === "high") return items.filter((i) => i.level === "hi");
  if (filter === "warning") return items.filter((i) => i.level === "med" || i.level === "lo");
  return items.filter((i) => i.level === "ben");
}

export function filterAndSortIngredients(
  items: ProductIngredient[],
  filter: IngredientFilter,
): ProductIngredient[] {
  const filtered = filterIngredients(items, filter);
  if (filter === "all") return [...filtered].sort(compareIngredientsByLabelOrder);
  return [...filtered].sort(compareIngredientsByRelevance);
}
