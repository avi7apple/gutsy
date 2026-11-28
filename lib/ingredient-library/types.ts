/**
 * Ingredient library: stored text for the ingredient cards, written once per
 * ingredient (not per product) and reviewed, so a scan needs no AI for them.
 *
 * Built by scripts/ingredient-library/ (candidates → drafts → checks → review).
 * The rating comes from Gutsy's rules (lib/ingredient-db) whenever they rate
 * the ingredient; the text is written to agree with it. Only ingredients the
 * rules don't rate carry a proposed rating, which needs review before it ships.
 */
import type { IngredientCategory, IngredientImpact, IngredientTier, RiskLevel } from "@/lib/ingredient-db/types";
import type { RegulatoryStatus } from "@/types/product-scan";

export type LibraryReview =
  /** Drafted, passed the automatic checks, not read by a person yet. */
  | "draft"
  /** Read and approved as written. */
  | "approved"
  /** Read and corrected by hand. */
  | "edited"
  /** Read and rejected: not shipped; the scan falls back to the rules. */
  | "rejected";

export interface LibraryRating {
  impact: IngredientImpact;
  riskLevel: RiskLevel;
  tier: IngredientTier;
  category: IngredientCategory | null;
  /** "rules" = copied from lib/ingredient-db; "proposed" = drafted, must be reviewed. */
  source: "rules" | "proposed";
}

export interface IngredientLibraryEntry {
  /** Open Food Facts ingredient taxonomy id, e.g. "en:cane-sugar". */
  id: string;
  /** Name shown on the card, title case, US spelling. */
  name: string;
  /** Lowercase label spellings this entry answers to (the name included). */
  aliases: string[];
  /** E-number, lowercase ("e330"), when it is an additive. */
  eNumber: string | null;
  rating: LibraryRating;
  /** One sentence: why it matters for health (the card's summary line). */
  why: string;
  /** 2–3 sentences: what it is, how it's made, what it does in food. No health claims. */
  whatItIs: string;
  /** 2–3 honest upsides. */
  positives: string[];
  /** 2–4 health downsides; empty for neutral/positive ingredients. */
  concerns: string[];
  /** One sentence: regulatory status or typical exposure. */
  riskContext: string;
  regulatoryStatus: RegulatoryStatus[];
  /** How many of the 10,000 most-scanned US products list it (for review order). */
  products: number;
  review: LibraryReview;
}

export interface IngredientLibraryFile {
  version: number;
  builtAt: string;
  entries: IngredientLibraryEntry[];
}
