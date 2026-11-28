/**
 * Step 2 of the ingredient library: AI drafts of the card text, once per
 * ingredient, offline. Nothing here runs in the app.
 *
 * - Calls go through the live groq-proxy as the public (anon) caller, labelled
 *   "library_draft", 5 ingredients per call, paced under the anon limit
 *   (60 a minute, 600 a day per IP). 1,000 ingredients ≈ 200 calls ≈ US$1–3.
 * - The rating Gutsy's rules give is passed in as fixed; the text must agree
 *   with it. Ingredients the rules don't rate get a proposed rating (reviewed).
 * - Regulatory status is limited to FDA and a fixed list of statuses, so the
 *   model can't invent a ruling. No numbers or study claims are allowed.
 * - Resumable: drafts already in drafts.json are skipped. --redo id,id redraws.
 *
 *   npx tsx scripts/ingredient-library/draft.ts [--limit 50] [--redo en:salt,en:water]
 *
 * Reads candidates.json, writes drafts.json (both in this folder).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);
const LIMIT = Number(args.get("limit") ?? Infinity);
const REDO = new Set((args.get("redo") ?? "").split(",").filter(Boolean));

const DIR = __dirname;
const CANDIDATES = join(DIR, "candidates.json");
const DRAFTS = join(DIR, "drafts.json");
const BATCH = 5;
const PACE_MS = 4_000;
const MAX_TOKENS = 4096;

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
if (!SUPABASE_URL || !ANON_KEY) {
  console.error("Load .env first: set -a; . ./.env; set +a");
  process.exit(1);
}
const PROXY = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/groq-proxy`;

/** The only regulatory statuses an entry may state (US app: FDA only). */
export const FDA_STATUSES = [
  "Generally recognized as safe (GRAS)",
  "Approved food additive",
  "Approved color additive",
  "Allowed as a food",
  "Allowed with use limits",
  "Allowed as a nutrient",
  "Banned in food",
] as const;

type Candidate = {
  id: string;
  name: string;
  eNumber: string | null;
  products: number;
  rank: number;
  rule: { displayName: string; impact: string; riskLevel: number; tier: string; category: string | null; why: string } | null;
};

export type Draft = {
  id: string;
  name: string;
  aliases: string[];
  why: string;
  whatItIs: string;
  positives: string[];
  concerns: string[];
  riskContext: string;
  regulatoryStatus: { body: string; flag: string; status: string }[];
  proposedRating?: { impact: string; riskLevel: number; tier: string; category: string };
  draftedAt: string;
};

const SYSTEM = `You write entries for an ingredient reference library in Gutsy, a US food-scanning app. Each entry describes the ingredient in general, as it is used across packaged foods, never one specific product.

Respond with exactly one JSON object, no markdown: {"entries": [...]}, one entry per ingredient given, in the same order. Each entry has:
- id: copy the given id exactly.
- name: the clean name as printed on US labels, Title Case, US spelling (flavor, color, fiber).
- aliases: 1-6 lowercase spellings that appear on US ingredient lists, the name included.
- why: ONE sentence on why it matters for health, consistent with the rating.
- whatItIs: 2-3 full sentences, 40-80 words. Sentence 1: what it is and its natural or industrial source. Sentence 2: how it is made or processed for food use. Sentence 3: its usual role in packaged foods. NO health claims here.
- positives: 2-3 short, honest upsides (energy, nutrients, flavor, texture, long safe use, natural occurrence). Never invent medical benefits.
- concerns: rating negative or moderate → 2-4 distinct health downsides (metabolic, cardiovascular, inflammatory, endocrine, gut, allergen). Rating neutral or positive → 0-2, only real ones (an allergen, a common intolerance).
- riskContext: ONE sentence on regulatory status or typical exposure.
- regulatoryStatus: 1 item {"body": "FDA", "flag": "🇺🇸", "status": S} where S is exactly one of: ${FDA_STATUSES.map((s) => `"${s}"`).join(", ")}. If unsure, use "Allowed as a food" for ordinary foods.

Hard rules:
- No numbers, percentages, doses, study results or named studies, except a regulatory fact you are certain of.
- No "this product". Plain language a shopper understands. US spelling.
- The text must agree with the rating: never call a negative ingredient healthy; never make a neutral or positive one sound dangerous.
- When an ingredient says RATING: PROPOSE, also add "proposedRating": {"impact": "negative"|"moderate"|"positive"|"neutral", "riskLevel": 0-4, "tier": "main"|"supporting"|"micro", "category": one of sweetener, emulsifier, gum, preservative, color, flavor, oil, protein, whole_food, fortificant, inert, other}. Scale: 0 neutral (truly inert: water), 1 positive or moderate (whole foods, vitamins), 2 moderate (refined but common), 3 negative (elevated concern), 4 negative (high concern). Tier: main = can be a primary ingredient, supporting = common secondary, micro = additive or trace.`;

function describe(c: Candidate): string {
  const head = `- id: ${c.id}; name: ${c.name}${c.eNumber ? `; E-number: ${c.eNumber.toUpperCase()}` : ""}`;
  if (!c.rule) return `${head}; RATING: PROPOSE`;
  return `${head}; rating: ${c.rule.impact} (risk ${c.rule.riskLevel}/4, ${c.rule.category ?? "other"}); Gutsy's note: ${c.rule.why}`;
}

function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
}

async function draftBatch(batch: Candidate[]): Promise<Draft[]> {
  const res = await fetch(PROXY, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify({
      model: "llama-3.1-8b-instant",
      feature: "library_draft",
      max_tokens: MAX_TOKENS,
      temperature: 0.3,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Ingredients:\n${batch.map(describe).join("\n")}` },
      ],
    }),
  });
  const data = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`proxy ${res.status}: ${data.error?.message ?? ""}`);
  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length") throw new Error("reply cut off");
  const parsed = extractJson(choice?.message?.content ?? "") as { entries?: Omit<Draft, "draftedAt">[] };
  const byId = new Map((parsed.entries ?? []).map((e) => [e.id, e]));
  const now = new Date().toISOString();
  return batch.flatMap((c) => {
    const e = byId.get(c.id);
    return e ? [{ ...e, id: c.id, draftedAt: now }] : [];
  });
}

async function main() {
  const { candidates } = JSON.parse(readFileSync(CANDIDATES, "utf8")) as { candidates: Candidate[] };
  const drafts: Record<string, Draft> = existsSync(DRAFTS) ? JSON.parse(readFileSync(DRAFTS, "utf8")) : {};
  const todo = candidates.filter((c) => !drafts[c.id] || REDO.has(c.id)).slice(0, LIMIT);
  console.log(`${Object.keys(drafts).length} already drafted, ${todo.length} to draft.`);

  const save = () => writeFileSync(DRAFTS, JSON.stringify(drafts, null, 1) + "\n");
  let calls = 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const started = Date.now();
    let got: Draft[] = [];
    try {
      got = await draftBatch(batch);
    } catch (err) {
      console.log(`  batch failed (${err instanceof Error ? err.message : err}); retrying one by one`);
      for (const c of batch) {
        await new Promise((r) => setTimeout(r, PACE_MS));
        try {
          got.push(...(await draftBatch([c])));
        } catch (e) {
          console.log(`  skip ${c.id}: ${e instanceof Error ? e.message : e}`);
        }
      }
    }
    calls++;
    for (const d of got) drafts[d.id] = d;
    save();
    const missing = batch.filter((c) => !got.some((d) => d.id === c.id)).map((c) => c.id);
    console.log(`${Math.min(i + BATCH, todo.length)}/${todo.length}  ${got.map((d) => d.name).join(", ")}${missing.length ? `  (missing: ${missing.join(", ")})` : ""}`);
    const wait = PACE_MS - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  console.log(`Done: ${calls} calls, ${Object.keys(drafts).length} drafts in ${DRAFTS}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
