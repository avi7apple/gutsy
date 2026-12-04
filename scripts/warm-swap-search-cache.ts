/**
 * Fills public.swap_search_cache with every search Better Alternatives can run
 * (each archetype's terms + each food category's backup terms), so the first
 * scans after deploying don't each wait on a live Open Food Facts search.
 * Afterwards phones keep popular searches fresh on their own (weekly).
 *
 * Calls the swap-search-cache Edge Function, which runs the searches itself and
 * skips any stored in the last 6 days, so re-running is cheap.
 *
 * Run:   npx tsx scripts/warm-swap-search-cache.ts [--dry-run]
 * Needs: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (from .env).
 */
import { getArchetypeOffSearchTerms, type AlternativeArchetypeId } from "@/lib/alternative-archetypes";
import { GENERIC_LEAF_KEYS } from "@/lib/alternative-leaf-profiles";
import { FOOD_CATEGORIES } from "@/lib/food-categories";
import { SWAP_SEARCH_KEY_RE, swapSearchKey } from "@/lib/swap-search-key";

const LEGACY: AlternativeArchetypeId[] = [
  "conventional_soda",
  "diet_zero_soda",
  "functional_soda",
  "sweet_cereal",
  "plain_cereal",
  "flavored_yogurt",
  "plain_greek_yogurt",
  "fried_chips",
  "baked_air_popped",
  "conventional_cookie",
  "better_for_you_cookie",
  "indulgent_ice_cream",
  "better_for_you_ice_cream",
];
const BATCH = 6;
const GAP_MS = 4_000;

/** Same split as loadOffCandidatesForTerms: a hyphenated single word is a category tag. */
const keyFor = (term: string) => swapSearchKey(term.includes("-") && !term.includes(" ") ? "cat" : "term", term);

function allKeys(): string[] {
  const keys = new Set<string>();
  const archetypes: AlternativeArchetypeId[] = [
    ...LEGACY,
    ...GENERIC_LEAF_KEYS.flatMap((leaf) => [`${leaf}_conventional`, `${leaf}_better_for_you`] as AlternativeArchetypeId[]),
  ];
  for (const a of archetypes) for (const t of getArchetypeOffSearchTerms(a).slice(0, 3)) keys.add(keyFor(t));
  for (const cat of Object.values(FOOD_CATEGORIES)) {
    for (const tag of cat.offCategoryTags.slice(0, 1)) keys.add(swapSearchKey("cat", tag));
    for (const t of cat.searchTerms.slice(0, 2)) keys.add(keyFor(t));
    for (const t of cat.fallbackTerms.slice(0, 1)) keys.add(keyFor(t));
  }
  return [...keys].filter((k) => SWAP_SEARCH_KEY_RE.test(k)).sort();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const keys = allKeys();
  console.log(`${keys.length} searches`);
  if (process.argv.includes("--dry-run")) {
    console.log(keys.join("\n"));
    return;
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error("Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY");
  const total = { fetched: 0, skipped: 0, failed: 0 };
  for (let i = 0; i < keys.length; i += BATCH) {
    const queries = keys.slice(i, i + BATCH);
    const res = await fetch(`${url}/functions/v1/swap-search-cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${anon}`, apikey: anon, "Content-Type": "application/json" },
      body: JSON.stringify({ queries }),
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, number | boolean | string>;
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(body)}`);
    total.fetched += Number(body.fetched ?? 0);
    total.skipped += Number(body.skipped ?? 0);
    total.failed += Number(body.failed ?? 0);
    console.log(`${Math.min(i + BATCH, keys.length)}/${keys.length}`, JSON.stringify(body));
    if (body.rateLimited) {
      console.log("Open Food Facts rate limit; waiting a minute");
      await sleep(60_000);
    } else if (Number(body.fetched ?? 0) > 0) await sleep(GAP_MS);
  }
  console.log("done", total, total.failed ? "(re-run later for the failed ones)" : "");
})();
