/** Try the AI scan summary prompt on real label data through the proxy (needs .env). Not run in CI. */
import demo from "@/lib/onboarding-demo-scan.json";
import { buildSummaryFacts, checkSummary } from "@/lib/ai-scan-summary-facts";
import { SUMMARY_SYSTEM_PROMPT } from "@/lib/ai-scan-summary-prompt";
import { fetchGroqChat, GROQ_TEXT_MODEL } from "@/lib/groq-client";
import type { SummaryFacts } from "@/types/product-scan";

async function off(code: string) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,ingredients_text_en,ingredients_text,nutriments,serving_size`, { headers: { "User-Agent": "gutsy-test/1.0" } });
  const p = ((await r.json().catch(() => ({}))) as any).product;
  if (!p) return null;
  const n = p.nutriments ?? {};
  return {
    name: p.product_name, brand: p.brands?.split(",")[0], ingredients: p.ingredients_text_en || p.ingredients_text,
    nutrition: { calories: n["energy-kcal_100g"], sugar_g: n.sugars_100g, sodium_mg: n.sodium_100g != null ? n.sodium_100g * 1000 : undefined, saturated_fat_g: n["saturated-fat_100g"], fiber_g: n.fiber_100g, protein_g: n.proteins_100g },
    nutrition_basis: "per_100g" as const, serving_size_display: p.serving_size,
  };
}

async function ask(facts: SummaryFacts) {
  const t0 = Date.now();
  const res = await fetchGroqChat({ model: GROQ_TEXT_MODEL, messages: [{ role: "system", content: SUMMARY_SYSTEM_PROMPT }, { role: "user", content: `Facts:\n${facts.text}\n\nWrite the description now.` }], max_tokens: 180, temperature: 0.3, feature: "scan_summary" });
  const data = (await res.json()) as any;
  const raw = data.choices?.[0]?.message?.content ?? JSON.stringify(data).slice(0, 200);
  console.log(`RAW (${Date.now() - t0} ms):`, raw);
  console.log("CHECK:", checkSummary(raw, facts) ? "pass" : "REJECTED");
}

(async () => {
  const d = demo as any;
  const items: { facts: SummaryFacts; label: string }[] = [
    { label: "demo bar", facts: buildSummaryFacts({ product: d.product, flags: d.result.analysis.productInsight.healthFlags, score: 44, ruleText: d.result.analysis.productInsight.healthSummary }) },
  ];
  for (const code of process.argv.slice(2)) {
    const p = await off(code);
    if (!p) { console.log("no OFF record", code); continue; }
    items.push({ label: p.name, facts: buildSummaryFacts({ product: p, flags: [], score: 50, adjustments: [], goal: "Less bloating", ruleText: `${p.name}: fine now and then.` }) });
  }
  for (const it of items) {
    console.log("\n==", it.label, "\n" + it.facts.text);
    await ask(it.facts);
  }
})();
