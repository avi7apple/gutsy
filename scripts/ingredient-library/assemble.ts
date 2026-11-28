/**
 * Step 3 of the ingredient library: automatic checks, then the shipped file.
 *
 * For every draft it:
 *  - takes the rating from Gutsy's rules when they rate the ingredient (the
 *    draft's proposed rating is ignored then); otherwise uses the proposed one,
 *    marked "proposed";
 *  - normalizes shapes (aliases, regulatory status) and checks the text:
 *    lengths, sentence counts, concerns vs rating, no numbers or study claims,
 *    no health claims in "what it is", only the allowed FDA statuses;
 *  - applies review decisions from reviews.json (approve / edit / reject).
 *
 * Hard failures leave the entry out (the scan falls back to the rules for it)
 * and are listed for a redraft. Softer findings are kept as flags for review.
 *
 *   npx tsx scripts/ingredient-library/assemble.ts
 *
 * Writes lib/ingredient-library/library.json and check-report.json here.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { IngredientLibraryEntry, IngredientLibraryFile, LibraryReview } from "@/lib/ingredient-library/types";
import type { IngredientCategory, IngredientImpact, IngredientTier, RiskLevel } from "@/lib/ingredient-db/types";

const DIR = __dirname;
const LIBRARY_VERSION = 1;
const FDA_STATUSES = new Set([
  "Generally recognized as safe (GRAS)",
  "Approved food additive",
  "Approved color additive",
  "Allowed as a food",
  "Allowed with use limits",
  "Allowed as a nutrient",
  "Banned in food",
]);
const IMPACTS = new Set(["negative", "moderate", "positive", "neutral"]);
const TIERS = new Set(["main", "supporting", "micro"]);
const CATEGORIES = new Set([
  "sweetener", "emulsifier", "gum", "preservative", "color", "flavor", "oil",
  "protein", "whole_food", "fortificant", "inert", "other",
]);

type Candidate = {
  id: string; name: string; eNumber: string | null; products: number; rank: number;
  rule: { displayName: string; impact: string; riskLevel: number; tier: string; category: string | null; why: string } | null;
};
type RawDraft = Record<string, unknown> & { id: string };
/** A person's decision on one entry; `edits` replaces those fields as written. */
type Review = { status: Exclude<LibraryReview, "draft">; edits?: Partial<IngredientLibraryEntry>; note?: string; by?: string; at?: string };

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const sentences = (s: string) => (s.match(/[.!?](\s|$)/g) ?? []).length;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const strList = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const titleCase = (s: string) => s.replace(/(^|[\s(\/-])([a-z])/g, (_m, pre: string, ch: string) => pre + ch.toUpperCase());
const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Digits are only allowed inside names: E-numbers, vitamins (B12, D3), omega-3, red 40. */
const ALLOWED_NUMBER = /\b(?:e\d{3,4}[a-z]?|b\d{1,2}|d[23]|k[12]|omega[- ]?\d|red\s?\d+|yellow\s?\d+|blue\s?\d+|green\s?\d+|ins\s?\d+)\b/gi;
const STUDY_CLAIM = /\b(stud(?:y|ies)|research(?:ers)? (?:show|found|suggest)|clinical(?:ly)?|trial|meta-analys|according to)\b/i;
const OVERCLAIM = /\b(cures?|prevents? (?:cancer|disease)|detox|miracle|superfood|toxic poison)\b/i;
const HEALTH_CLAIM = /may cause|linked to|associated with|increases? risk|carcinogen|inflamm|blood sugar|insulin|disrupt|bloat|gut barrier|microbiome|heart disease/i;
const PRAISE = /\b(healthy|nutritious|beneficial|good for you)\b/i;

function riskConsistent(impact: string, risk: number): boolean {
  if (risk === 0) return impact === "neutral";
  if (risk === 1) return impact === "positive" || impact === "moderate";
  if (risk === 2) return impact === "moderate";
  return impact === "negative";
}

function snapRating(impact: string, risk: number): { impact: string; risk: number } | null {
  if (impact === "positive" && risk === 0) return { impact: "positive", risk: 1 };
  if (impact === "neutral" && risk === 1) return { impact: "moderate", risk: 1 };
  if (impact === "moderate" && risk === 0) return { impact: "moderate", risk: 1 };
  if (impact === "moderate" && risk === 3) return { impact: "moderate", risk: 2 };
  return null;
}

function main() {
  const { candidates } = JSON.parse(readFileSync(join(DIR, "candidates.json"), "utf8")) as { candidates: Candidate[] };
  const drafts = JSON.parse(readFileSync(join(DIR, "drafts.json"), "utf8")) as Record<string, RawDraft>;
  const reviewsPath = join(DIR, "reviews.json");
  const reviews: Record<string, Review> = existsSync(reviewsPath) ? JSON.parse(readFileSync(reviewsPath, "utf8")) : {};

  const entries: IngredientLibraryEntry[] = [];
  const report: { id: string; name: string; rank: number; failures: string[]; flags: string[] }[] = [];

  for (const c of candidates) {
    const d = drafts[c.id];
    const failures: string[] = [];
    const flags: string[] = [];
    if (!d) {
      report.push({ id: c.id, name: c.name, rank: c.rank, failures: ["not drafted"], flags });
      continue;
    }

    // Rating: the rules win; a proposed one must be well-formed and is flagged for review.
    let rating: IngredientLibraryEntry["rating"];
    if (c.rule) {
      rating = {
        impact: c.rule.impact as IngredientImpact,
        riskLevel: c.rule.riskLevel as RiskLevel,
        tier: c.rule.tier as IngredientTier,
        category: (c.rule.category ?? null) as IngredientCategory | null,
        source: "rules",
      };
    } else {
      const p = (d.proposedRating ?? {}) as Record<string, unknown>;
      let impact = str(p.impact);
      let risk = Number(p.riskLevel);
      if (!IMPACTS.has(impact) || !Number.isInteger(risk) || risk < 0 || risk > 4 || !TIERS.has(str(p.tier))) {
        failures.push("missing or malformed proposed rating");
      } else if (!riskConsistent(impact, risk)) {
        // Snap near-misses onto the rules' scale (neutral only at 0); a person reviews every AI rating anyway.
        const snapped = snapRating(impact, risk);
        if (snapped) {
          flags.push(`rating adjusted to fit the scale (${impact} at ${risk} → ${snapped.impact} at ${snapped.risk})`);
          ({ impact, risk } = snapped);
        } else failures.push(`proposed rating inconsistent (${impact} at risk ${risk})`);
      }
      rating = {
        impact: (impact || "neutral") as IngredientImpact,
        riskLevel: (Number.isInteger(risk) ? risk : 1) as RiskLevel,
        tier: (str(p.tier) || "supporting") as IngredientTier,
        category: (CATEGORIES.has(str(p.category)) ? str(p.category) : "other") as IngredientCategory,
        source: "proposed",
      };
      flags.push("rating proposed by AI: needs review");
    }

    // A reviewer's edits replace the draft's fields before the checks, so edited text is checked too.
    const review = reviews[c.id];
    const ed = { ...d, ...((review?.edits ?? {}) as Record<string, unknown>) };
    const er = (review?.edits?.rating ?? null) as { impact?: string; riskLevel?: number } | null;
    if (er) {
      const impact = er.impact ?? rating.impact;
      const risk = er.riskLevel ?? rating.riskLevel;
      if (!IMPACTS.has(impact) || !riskConsistent(impact, risk)) failures.push(`edited rating inconsistent (${impact} at risk ${risk})`);
      rating = { ...rating, impact: impact as IngredientImpact, riskLevel: risk as RiskLevel };
    }
    const name = titleCase(str(ed.name) || c.name);
    const why = str(ed.why);
    const whatItIs = str(ed.whatItIs);
    const positives = strList(ed.positives).slice(0, 4).map(capFirst);
    const concerns = strList(ed.concerns).slice(0, 4).map(capFirst);
    const riskContext = str(ed.riskContext);
    const regRaw = Array.isArray(d.regulatoryStatus) ? d.regulatoryStatus : d.regulatoryStatus ? [d.regulatoryStatus] : [];
    const regulatoryStatus = regRaw
      .map((r) => r as Record<string, unknown>)
      .map((r) => ({ body: "FDA", flag: "🇺🇸", status: str(r.status) }))
      .filter((r) => FDA_STATUSES.has(r.status))
      .slice(0, 1);

    // Hard checks
    if (!why) failures.push("no why");
    if (words(whatItIs) < 25 || words(whatItIs) > 110) failures.push(`whatItIs length ${words(whatItIs)} words`);
    if (positives.length < 1) failures.push("no positives");
    // Concerns must match the rating, but mild "moderate" (risk 1: lecithin, pectin, vinegar) may honestly have few.
    const minConcerns = rating.impact === "negative" ? 2 : rating.impact === "moderate" && rating.riskLevel >= 2 ? 1 : 0;
    if (concerns.length < minConcerns) failures.push(`only ${concerns.length} concerns for a ${rating.impact} ingredient at risk ${rating.riskLevel}`);
    if (rating.impact === "moderate" && concerns.length < 2) flags.push(`moderate rating with ${concerns.length} concern${concerns.length === 1 ? "" : "s"}`);
    if ((rating.impact === "positive" || rating.impact === "neutral") && concerns.length > 2) failures.push(`${concerns.length} concerns for a ${rating.impact} ingredient`);
    if (regulatoryStatus.length === 0) failures.push("regulatory status missing or not in the allowed list");
    const all = [why, whatItIs, riskContext, ...positives, ...concerns].join(" ");
    if (OVERCLAIM.test(all)) failures.push(`overclaim: "${all.match(OVERCLAIM)?.[0]}"`);
    if (/\bthis product\b/i.test(all)) failures.push('says "this product"');

    // Soft checks (kept, flagged for the reviewer)
    if (sentences(whatItIs) < 2 || sentences(whatItIs) > 4) flags.push(`whatItIs has ${sentences(whatItIs)} sentences`);
    if (sentences(why) > 1 || words(why) > 40) flags.push("why is longer than one sentence");
    if (HEALTH_CLAIM.test(whatItIs)) flags.push(`health claim in whatItIs: "${whatItIs.match(HEALTH_CLAIM)?.[0]}"`);
    if (STUDY_CLAIM.test(all)) flags.push(`study language: "${all.match(STUDY_CLAIM)?.[0]}"`);
    if (/\d/.test(all.replace(ALLOWED_NUMBER, ""))) flags.push("contains a number");
    if (rating.impact === "negative" && PRAISE.test(`${why} ${positives.join(" ")}`)) flags.push("praises a negative ingredient");
    if (positives.length < 2) flags.push("fewer than 2 positives");

    const aliases = [...new Set([name.toLowerCase(), c.name.toLowerCase(), ...strList(d.aliases).map((a) => a.toLowerCase())])].filter(
      (a) => a.length >= 2 && a.length <= 60,
    );

    let entry: IngredientLibraryEntry = {
      id: c.id,
      name,
      aliases,
      eNumber: c.eNumber,
      rating,
      why,
      whatItIs,
      positives,
      concerns,
      riskContext,
      regulatoryStatus,
      products: c.products,
      review: "draft",
    };

    if (review) {
      entry = { ...entry, review: review.status };
      if (review.status === "rejected") failures.push("rejected in review");
      if (review.status !== "rejected" && entry.rating.source === "proposed") {
        // A reviewed rating is no longer just a proposal.
        entry.rating = { ...entry.rating, source: "rules" };
        const i = flags.indexOf("rating proposed by AI: needs review");
        if (i >= 0) flags.splice(i, 1);
      }
    }

    report.push({ id: c.id, name, rank: c.rank, failures, flags });
    if (failures.length === 0) entries.push(entry);
  }

  // One alias → one entry: an exact name match wins, otherwise the more common ingredient.
  const owner = new Map<string, IngredientLibraryEntry>();
  for (const e of [...entries].sort((a, b) => b.products - a.products)) {
    for (const a of e.aliases) {
      const current = owner.get(a);
      if (!current || (a === e.name.toLowerCase() && a !== current.name.toLowerCase())) owner.set(a, e);
    }
  }
  for (const e of entries) e.aliases = e.aliases.filter((a) => owner.get(a) === e);

  const file: IngredientLibraryFile = { version: LIBRARY_VERSION, builtAt: new Date().toISOString().slice(0, 10), entries };
  writeFileSync(join(DIR, "../../lib/ingredient-library/library.json"), JSON.stringify(file) + "\n");
  writeFileSync(join(DIR, "check-report.json"), JSON.stringify(report, null, 1) + "\n");

  const failed = report.filter((r) => r.failures.length);
  const flagged = report.filter((r) => !r.failures.length && r.flags.length);
  const reasons = new Map<string, number>();
  for (const r of report) for (const f of [...r.failures, ...r.flags]) {
    const key = f.replace(/".*"/, '"…"').replace(/\d+/g, "N");
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }
  console.log(`${entries.length} entries in the library, ${failed.length} left out, ${flagged.length} kept with flags.`);
  console.log([...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${n}× ${k}`).join("\n"));
  if (failed.length) console.log(`Redraft: npx tsx scripts/ingredient-library/draft.ts --redo ${failed.filter((r) => !r.failures.includes("rejected in review")).map((r) => r.id).join(",")}`);
}

main();
