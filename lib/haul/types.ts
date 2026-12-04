export type HaulItemKind = "packaged" | "fresh";

export type HaulItem = {
  id: string;
  name: string;
  brand: string | null;
  kind: HaulItemKind;
  /** Gutsy score 0-100, or null when we could not confidently match + score it. */
  score: number | null;
  /** Product name we matched in the food database (may differ from `name`). */
  matchedName: string | null;
  barcode: string | null;
};

export type Haul = {
  id: string;
  createdAt: string;
  items: HaulItem[];
  /** Average of scored packaged items, or null if none could be scored. */
  cartScore: number | null;
  /** How the haul was captured. Missing on hauls saved before trips existed. */
  source?: "photo" | "trip";
  /** Products scanned during a shopping trip and left on the shelf. */
  skipped?: { name: string; brand: string | null; score: number | null }[];
  /** Swaps made during the trip: what was replaced and what went in instead. */
  swaps?: HaulSwap[];
  /** When this phone last saved it; the newer copy wins when syncing. Missing on older hauls (createdAt is used). */
  updatedAt?: string;
};

export type HaulSwapProduct = {
  name: string;
  brand: string | null;
  score: number | null;
  /** For the product photo on share cards. Missing on swaps saved before Oct 2026. */
  barcode?: string | null;
};

export type HaulSwap = {
  from: HaulSwapProduct;
  to: HaulSwapProduct;
};

/** What the vision model returns before we try to score anything. */
export type RawHaulItem = {
  name: string;
  brand: string | null;
  kind: HaulItemKind;
};
