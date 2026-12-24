/** Flour improvers with a cancer concern. First in the database: "bromated wheat flour" must not read as plain flour. */

import { BROMATED_FLOUR_RE, POTASSIUM_BROMATE_RE } from "@/lib/bromate";
import type { IngredientDbEntry } from "@/lib/ingredient-db/types";

export const FLOUR_TREATMENT_ENTRIES: IngredientDbEntry[] = [
  { pattern: BROMATED_FLOUR_RE, displayName: "Bromated Flour", impact: "negative", riskLevel: 4, tier: "main", category: "other",
    why: "Refined flour treated with potassium bromate, which the WHO's cancer agency lists as possibly cancer-causing to humans (IARC Group 2B)." },
  { pattern: POTASSIUM_BROMATE_RE, displayName: "Potassium Bromate", impact: "negative", riskLevel: 4, tier: "micro", category: "other", eNumbers: ["e924", "e924a"],
    why: "Flour additive the WHO's cancer agency lists as possibly cancer-causing to humans (IARC Group 2B), because it caused kidney and thyroid tumors in rats." },
];
