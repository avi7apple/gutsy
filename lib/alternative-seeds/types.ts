import type { AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import type { CategoryCuratedProduct } from "@/lib/discover-category-seeds";

export type ArchetypeSeedProduct = CategoryCuratedProduct & {
  archetype: AlternativeArchetypeId;
};

export type LeafSeedInput = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
  nutrition?: CategoryCuratedProduct["nutrition"];
  ingredients?: string;
};
