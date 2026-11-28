/**
 * Step 4 of the ingredient library: the data the review page shows.
 *
 * Takes the 200 most common entries that passed the hard checks, with their
 * flags from check-report.json, and writes reports/ingredient-review/review-data.json.
 *
 *   npx tsx --tsconfig tsconfig.json scripts/ingredient-library/review-data.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { IngredientLibraryFile } from "@/lib/ingredient-library/types";

const DIR = __dirname;
const TOP = 200;

const lib = JSON.parse(readFileSync(join(DIR, "../../lib/ingredient-library/library.json"), "utf8")) as IngredientLibraryFile;
const report = JSON.parse(readFileSync(join(DIR, "check-report.json"), "utf8")) as { id: string; rank: number; flags: string[] }[];
const byId = new Map(report.map((r) => [r.id, r]));

const rows = lib.entries
  .map((e) => ({ ...e, rank: byId.get(e.id)?.rank ?? 9999, flags: byId.get(e.id)?.flags ?? [] }))
  .sort((a, b) => a.rank - b.rank)
  .slice(0, TOP)
  .map((e) => ({
    id: e.id,
    rank: e.rank,
    name: e.name,
    products: e.products,
    rating: e.rating,
    why: e.why,
    whatItIs: e.whatItIs,
    positives: e.positives,
    concerns: e.concerns,
    riskContext: e.riskContext,
    regulatoryStatus: e.regulatoryStatus,
    aliases: e.aliases,
    flags: e.flags,
  }));

const out = join(DIR, "../../reports/ingredient-review/review-data.json");
writeFileSync(out, JSON.stringify(rows) + "\n");
const lastRank = rows[rows.length - 1]?.rank;
console.log(`${rows.length} entries (ranks 1–${lastRank}), ${rows.filter((r) => r.flags.length).length} flagged, ${rows.filter((r) => r.rating.source === "proposed").length} with an AI rating → ${out}`);
