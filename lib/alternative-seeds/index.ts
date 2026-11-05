import type { AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import type { CategoryCuratedProduct } from "@/lib/discover-category-seeds";
import { getActiveMarket } from "@/lib/market";
import { isSeedInMarket } from "./baked";
import generatedJson from "./generated-seeds.json";
import { mergeArchetypeSeeds } from "./helpers";
import { ALL_CATALOG_SEEDS } from "./seed-catalog";
import type { ArchetypeSeedProduct } from "./types";

/**
 * "Better for you" picks generated from the Open Food Facts export by
 * scripts/build-alternative-catalog.ts — every one has a baked record.
 */
const GENERATED_SEEDS: ArchetypeSeedProduct[] = Object.entries(
  generatedJson as Record<string, { barcode: string; name: string; brand: string; imageUrl?: string; archetype?: string }[]>,
).flatMap(([leaf, picks]) =>
  // Chips / cereals picks carry their own tier (plain_cereal, baked_air_popped…).
  picks.map((p) => ({ ...p, archetype: (p.archetype ?? `${leaf}_better_for_you`) as AlternativeArchetypeId })),
);

// Only the editions sold in the user's market (lib/market.ts).
const GENERIC_ARCHETYPE_SEEDS = mergeArchetypeSeeds([ALL_CATALOG_SEEDS, GENERATED_SEEDS]
  .map((batch) => batch.filter((seed) => isSeedInMarket(seed, getActiveMarket()))));

/** Curated US barcode seeds for generic `{leaf}_conventional` / `{leaf}_better_for_you` archetypes. */
export function getAlternativesSeedsForArchetype(
  archetypeId: AlternativeArchetypeId,
): CategoryCuratedProduct[] {
  return GENERIC_ARCHETYPE_SEEDS[archetypeId] ?? [];
}

export { GENERIC_ARCHETYPE_SEEDS };
