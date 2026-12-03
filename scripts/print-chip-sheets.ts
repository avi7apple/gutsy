/** Print the four chip sheets for baked products (and the demo bar). Usage: npx tsx scripts/print-chip-sheets.ts [name filter...] */
import baked from "@/lib/alternative-seeds/baked-products.json";
import demo from "@/lib/onboarding-demo-scan.json";
import { buildChipExplanations } from "@/lib/chip-explanations";
import type { ProductInfo } from "@/lib/product-lookup";
import type { OnboardingProfile } from "@/lib/onboarding-storage";

const all: ProductInfo[] = [(demo as any).product, ...Object.values(baked as any).map((x: any) => x.product ?? x)];
const filters = process.argv.slice(2).map((s) => s.toLowerCase());
const pick = (filters.length
  ? filters.map((f) => all.find((p) => `${p.brand} ${p.name}`.toLowerCase().includes(f)))
  : all.slice(0, 5)).filter(Boolean) as ProductInfo[];
const profile = { goal: "Less bloating", trigger: null, allergies: [], sensitivities: ["fodmap", "lactose"] } as unknown as OnboardingProfile;
for (const p of pick) {
  console.log(`\n████ ${p.brand} — ${p.name}  [serving ${p.serving_size_display ?? p.serving_g ?? "?"}]`);
  const d = buildChipExplanations(p, profile) as any;
  for (const [k, v] of Object.entries(d) as any) {
    console.log(`\n── ${k}: ${v.learnMore.title}  | chip line: ${v.description}\n${v.learnMore.content}`);
  }
}
