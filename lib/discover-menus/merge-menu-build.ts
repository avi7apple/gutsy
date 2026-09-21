import type {
  ChainAllergen,
  CuratedMenuComponent,
  CuratedMenuNutrition,
} from "@/lib/discover-menus/types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidLastVerified(value: string): boolean {
  return ISO_DATE_RE.test(value);
}

export function isValidSourceUrl(url: string, allowedHosts: string[]): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return allowedHosts.some(
      (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`),
    );
  } catch {
    return false;
  }
}

function getComponentsByIds(
  components: CuratedMenuComponent[],
  ids: string[],
): CuratedMenuComponent[] {
  const byId = new Map(components.map((component) => [component.id, component]));
  return ids
    .map((id) => byId.get(id))
    .filter((component): component is CuratedMenuComponent => Boolean(component));
}

/** Split ingredient strings on commas, trim, dedupe case-insensitively, preserve first-seen order. */
export function mergeComponentIngredients(
  components: CuratedMenuComponent[],
  ids: string[],
): string {
  const selected = getComponentsByIds(components, ids);
  const seen = new Set<string>();
  const parts: string[] = [];

  for (const component of selected) {
    for (const raw of component.ingredients.split(",")) {
      const piece = raw.trim();
      if (!piece) continue;
      const key = piece.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      parts.push(piece);
    }
  }

  return parts.join(", ");
}

/** Sum per-serving nutrition from official component portions (Chipotle standard portions). */
export function sumComponentNutrition(
  components: CuratedMenuComponent[],
  ids: string[],
): CuratedMenuNutrition {
  const selected = getComponentsByIds(components, ids);
  const totals: CuratedMenuNutrition = {};

  for (const component of selected) {
    const nutrition = component.nutrition;
    for (const key of Object.keys(nutrition) as (keyof CuratedMenuNutrition)[]) {
      const value = nutrition[key];
      if (typeof value !== "number") continue;
      const current = totals[key];
      totals[key] = typeof current === "number" ? current + value : value;
    }
  }

  if (typeof totals.calories === "number") totals.calories = Math.round(totals.calories);
  if (typeof totals.sodium_mg === "number") totals.sodium_mg = Math.round(totals.sodium_mg);
  if (typeof totals.protein_g === "number") {
    totals.protein_g = Math.round(totals.protein_g * 10) / 10;
  }

  return totals;
}

export function unionAllergens(
  components: CuratedMenuComponent[],
  ids: string[],
): ChainAllergen[] {
  const selected = getComponentsByIds(components, ids);
  const seen = new Set<ChainAllergen>();
  const allergens: ChainAllergen[] = [];

  for (const component of selected) {
    for (const allergen of component.allergens ?? []) {
      if (seen.has(allergen)) continue;
      seen.add(allergen);
      allergens.push(allergen);
    }
  }

  return allergens;
}

export function buildMenuItemFromComponents(
  components: CuratedMenuComponent[],
  config: {
    id: string;
    name: string;
    description: string;
    componentIds: string[];
    sourceUrl: string;
    lastVerified: string;
    servingDescription?: string;
  },
): import("@/lib/discover-menus/types").CuratedChainMenuItem {
  return {
    id: config.id,
    name: config.name,
    description: config.description,
    componentIds: config.componentIds,
    ingredients: mergeComponentIngredients(components, config.componentIds),
    nutrition: sumComponentNutrition(components, config.componentIds),
    servingDescription: config.servingDescription,
    allergens: unionAllergens(components, config.componentIds),
    sourceUrl: config.sourceUrl,
    lastVerified: config.lastVerified,
  };
}
