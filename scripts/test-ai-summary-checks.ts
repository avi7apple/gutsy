import demo from "@/lib/onboarding-demo-scan.json";
import { buildSummaryFacts, checkSummary } from "@/lib/ai-scan-summary-facts";

const product = (demo as any).product;
const insight = (demo as any).result.analysis.productInsight;
const facts = buildSummaryFacts({ product, flags: insight.healthFlags, ruleText: insight.healthSummary });
console.log(facts.text, "\n");
const cases: [string, boolean][] = [
  ["This bar is a poor everyday pick for you. It packs sugar from several sources and seed oils, with peanuts and sugar near the top. Keep it for the odd busy day and pair it with fruit.", true],
  ["This bar has 99 g of sugar and is bad. It is a big problem. Skip it.", false],
  ["This bar may raise your risk of diabetes. It is full of sugar and oils from the label. Eat it rarely if at all please.", false],
  ["**Poor pick.** It has sugar. Avoid it for now and pick something else instead today.", false],
];
let ok = true;
for (const [t, want] of cases) {
  const got = checkSummary(t, facts) !== null;
  console.log(got === want ? "PASS" : "FAIL", want, t.slice(0, 50));
  if (got !== want) ok = false;
}
process.exit(ok ? 0 : 1);
