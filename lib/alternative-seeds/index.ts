import type { AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import type { CategoryCuratedProduct } from "@/lib/discover-category-seeds";
import { mergeArchetypeSeeds } from "./helpers";
import { ALL_CATALOG_SEEDS } from "./seed-catalog";

const GENERIC_ARCHETYPE_SEEDS = mergeArchetypeSeeds([ALL_CATALOG_SEEDS]);

/** Curated US barcode seeds for generic `{leaf}_conventional` / `{leaf}_better_for_you` archetypes. */
export function getAlternativesSeedsForArchetype(
  archetypeId: AlternativeArchetypeId,
): CategoryCuratedProduct[] {
  return GENERIC_ARCHETYPE_SEEDS[archetypeId] ?? [];
}

export { GENERIC_ARCHETYPE_SEEDS };
