// Check: OFF search rows trimmed by the swap search cache map and score exactly like the full rows.
// Run: npx tsx scripts/compare-swap-fields.ts
import { mapOffSearchRows } from "@/lib/product-lookup";
import { computeScores } from "@/lib/scoring-engine";
import { swapSearchUrl, trimSwapSearchRow } from "../supabase/functions/swap-search-cache/trim";

const KEYS = ["term:greek yogurt", "term:potato chips", "term:protein bars", "cat:en:breakfast-cereals", "term:prebiotic soda"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get(url: string, tries = 4): Promise<any[]> {
  const r = await fetch(url, { headers: { "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)" } });
  if (r.ok) return ((await r.json()) as any).products ?? [];
  if (tries <= 1) throw new Error(`HTTP ${r.status}`);
  await sleep(5000);
  return get(url, tries - 1);
}
(async () => {
  const log = console.error;
  console.log = () => {};
  console.warn = () => {};
  let rows = 0, diffs = 0, full = 0, slim = 0;
  for (const key of KEYS) {
    const raw = await get(swapSearchUrl(key)!);
    const trimmed = raw.map(trimSwapSearchRow).filter(Boolean);
    full += JSON.stringify(raw).length;
    slim += JSON.stringify(trimmed).length;
    const opts = { usOnly: true, preferEnglish: true };
    const a = mapOffSearchRows(raw, undefined, opts);
    const b = mapOffSearchRows(trimmed, undefined, opts);
    rows += a.length;
    if (a.length !== b.length) { diffs++; log(key, "count", a.length, b.length); }
    for (const p of a) {
      const q = b.find((x) => x.barcode === p.barcode);
      if (!q || JSON.stringify(p) !== JSON.stringify(q) || JSON.stringify(computeScores(p as any, null)) !== JSON.stringify(computeScores(q as any, null))) {
        diffs++;
        log(key, "differs", p.barcode);
      }
    }
    await sleep(1500);
  }
  log(`${rows} products, ${diffs} differences; ${Math.round(full / 1024)} KB full -> ${Math.round(slim / 1024)} KB trimmed`);
  process.exit(diffs ? 1 : 0);
})();
