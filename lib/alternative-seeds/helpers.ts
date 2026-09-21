import type { AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import type { GenericLeafKey } from "@/lib/alternative-leaf-profiles";
import type { CategoryCuratedProduct } from "@/lib/discover-category-seeds";
import type { ArchetypeSeedProduct, LeafSeedInput } from "./types";

function withArchetype(
  leaf: GenericLeafKey,
  tier: "conventional" | "better_for_you",
  seeds: LeafSeedInput[],
): ArchetypeSeedProduct[] {
  const archetype = `${leaf}_${tier}` as AlternativeArchetypeId;
  return seeds.map((seed) => ({ ...seed, archetype }));
}

export function leafSeeds(
  leaf: GenericLeafKey,
  conventional: LeafSeedInput[],
  better: LeafSeedInput[],
): ArchetypeSeedProduct[] {
  return [
    ...withArchetype(leaf, "conventional", conventional),
    ...withArchetype(leaf, "better_for_you", better),
  ];
}

export function mergeArchetypeSeeds(
  batches: ArchetypeSeedProduct[][],
): Partial<Record<AlternativeArchetypeId, CategoryCuratedProduct[]>> {
  const out: Partial<Record<AlternativeArchetypeId, CategoryCuratedProduct[]>> = {};
  for (const batch of batches) {
    for (const product of batch) {
      const key = product.archetype!;
      if (!out[key]) out[key] = [];
      out[key]!.push(product);
    }
  }
  return out;
}
