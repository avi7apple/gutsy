/**
 * Card text for ingredients the bundled library doesn't know.
 *
 * Shared across users in public.ingredient_copy (see
 * supabase/migrations/20261128000000_ingredient_copy.sql): the first scan that
 * meets a rare ingredient asks the ingredient-copy Edge Function, which has the AI
 * write the card once and stores it; every later scan, by anyone, reads the row.
 *
 * The rating never comes from here. Rows are keyed by label + the impact Gutsy's
 * rules gave, and the text was written to agree with that impact.
 *
 * Never throws and never blocks a scan for long: a slow or missing answer just
 * leaves the item on its category text.
 */
import { normalizeLabelText } from "@/lib/ingredient-library";
import type { IngredientImpact, IngredientTier } from "@/lib/ingredient-db/types";
import type { RegulatoryStatus } from "@/types/product-scan";

const READ_TIMEOUT_MS = 1_500;
const FILL_TIMEOUT_MS = 7_000;
const MAX_FILL = 8;
// When the table or function isn't reachable (not deployed, offline), stop asking for a while.
const OFF_DURATION_MS = 10 * 60_000;

export type IngredientCopy = {
  name: string;
  notIngredient: boolean;
  why: string;
  whatItIs: string;
  positives: string[];
  concerns: string[];
  riskContext: string;
  regulatoryStatus: RegulatoryStatus[];
};

export type FallbackRequest = { label: string; impact: IngredientImpact; tier?: IngredientTier };

type Row = {
  key: string;
  name: string;
  not_ingredient: boolean;
  why: string;
  what_it_is: string;
  positives: string[] | null;
  concerns: string[] | null;
  risk_context: string;
  regulatory_status: RegulatoryStatus[] | null;
};

const memory = new Map<string, IngredientCopy>();
// Keys the function couldn't write this session (failed checks): don't ask again.
const unwritable = new Set<string>();
let readsOffUntil = 0;
let fillsOffUntil = 0;

export function fallbackKey(label: string, impact: IngredientImpact): string {
  return `${normalizeLabelText(label)}|${impact}`;
}

function toCopy(row: Row): IngredientCopy {
  return {
    name: row.name,
    notIngredient: row.not_ingredient,
    why: row.why ?? "",
    whatItIs: row.what_it_is ?? "",
    positives: row.positives ?? [],
    concerns: row.concerns ?? [],
    riskContext: row.risk_context ?? "",
    regulatoryStatus: row.regulatory_status ?? [],
  };
}

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T | null> {
  return Promise.race([
    Promise.resolve(p).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

/** Stored or freshly written copy for these labels, keyed by fallbackKey. */
export async function getIngredientFallbacks(requests: FallbackRequest[]): Promise<Map<string, IngredientCopy>> {
  const found = new Map<string, IngredientCopy>();
  const wanted = new Map<string, FallbackRequest>();
  for (const r of requests) {
    const label = normalizeLabelText(r.label);
    if (label.length < 2 || label.length > 80) continue;
    const key = `${label}|${r.impact}`;
    const hit = memory.get(key);
    if (hit) found.set(key, hit);
    else if (!unwritable.has(key)) wanted.set(key, { ...r, label });
  }
  if (wanted.size === 0) return found;

  // Loaded lazily so the scoring code stays usable outside the app (Node tests).
  let supabase: typeof import("@/lib/supabase").supabase;
  try {
    supabase = (require("@/lib/supabase") as typeof import("@/lib/supabase")).supabase;
  } catch {
    return found;
  }

  // 1. The shared table.
  if (Date.now() >= readsOffUntil) {
    const res = await withTimeout(
      supabase.from("ingredient_copy").select("*").in("key", [...wanted.keys()]),
      READ_TIMEOUT_MS,
    );
    if (res?.error) readsOffUntil = Date.now() + OFF_DURATION_MS;
    for (const row of (res?.data ?? []) as Row[]) {
      const copy = toCopy(row);
      memory.set(row.key, copy);
      found.set(row.key, copy);
      wanted.delete(row.key);
    }
  }
  if (wanted.size === 0 || Date.now() < fillsOffUntil) return found;

  // 2. Ask the server to write the rest (one AI call, shared with everyone afterwards).
  const batch = [...wanted.entries()].slice(0, MAX_FILL);
  const res = await withTimeout(
    supabase.functions.invoke("ingredient-copy", {
      method: "POST",
      body: { items: batch.map(([, r]) => ({ label: r.label, impact: r.impact, tier: r.tier })) },
    }),
    FILL_TIMEOUT_MS,
  );
  if (!res) return found; // Slow: the row will be there next time.
  if (res.error) {
    fillsOffUntil = Date.now() + OFF_DURATION_MS;
    return found;
  }
  const data = res.data as { rows?: Row[]; rateLimited?: boolean } | null;
  for (const row of data?.rows ?? []) {
    const copy = toCopy(row);
    memory.set(row.key, copy);
    found.set(row.key, copy);
  }
  if (!data?.rateLimited) {
    for (const [key] of batch) if (!found.has(key)) unwritable.add(key);
  }
  return found;
}
