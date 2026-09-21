#!/usr/bin/env node
/**
 * Validate curated category seed barcodes against Open Food Facts (US, image, English name).
 *
 * Usage: node scripts/validate-category-seeds.mjs
 * Exit 1 on any broken seed.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SEEDS_PATH = path.join(ROOT, "lib/discover-category-seeds.ts");
const ALT_SEEDS_DIR = path.join(ROOT, "lib/alternative-seeds");

const NON_LATIN = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0590-\u05FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF]/;

function isValidArchetype(id) {
  if (VALID_LEGACY_ARCHETYPES.has(id)) return true;
  return /^[a-zA-Z]+_(conventional|better_for_you)$/.test(id);
}

const VALID_LEGACY_ARCHETYPES = new Set([
  "standard",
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
]);

function latinRatio(text) {
  const t = String(text || "").trim();
  if (!t) return 0;
  return (t.match(/[A-Za-z]/g) ?? []).length / t.length;
}

function normalizeBarcode(barcode) {
  const digits = String(barcode).replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

async function fetchOffProduct(barcode) {
  const code = normalizeBarcode(barcode);
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_en,brands,countries_tags,image_front_url`;
  const res = await fetch(url, { headers: { "User-Agent": "GutsySeedValidator/1.0" } });
  if (!res.ok) return null;
  const json = await res.json();
  return json.status === 1 ? json.product : null;
}

function extractBarcodesFromSeeds(source) {
  const barcodes = new Map();
  const re = /barcode:\s*"([^"]+)"/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    const barcode = match[1];
    barcodes.set(normalizeBarcode(barcode), barcode);
  }
  return [...barcodes.entries()];
}

/** Validate archetype-tagged seeds in ARCHETYPE_EXTRA and inline archetype fields. */
function validateArchetypeSeeds(source) {
  const failures = [];

  const archetypeFieldRe = /archetype:\s*"([^"]+)"/g;
  let fieldMatch;
  while ((fieldMatch = archetypeFieldRe.exec(source)) !== null) {
    const id = fieldMatch[1];
    if (!isValidArchetype(id)) {
      failures.push({ kind: "archetype", reason: `unknown archetype id: ${id}` });
    }
  }

  const poolRe = /^\s{2}(\w+):\s*\[/gm;
  const archetypeBlockStart = source.indexOf("const ARCHETYPE_EXTRA");
  if (archetypeBlockStart >= 0) {
    const block = source.slice(archetypeBlockStart);
    const blockEnd = block.indexOf("};");
    const poolSource = blockEnd >= 0 ? block.slice(0, blockEnd) : block;
    let poolMatch;
    while ((poolMatch = poolRe.exec(poolSource)) !== null) {
      const poolKey = poolMatch[1];
      if (!isValidArchetype(poolKey)) {
        failures.push({ kind: "archetype-pool", reason: `unknown ARCHETYPE_EXTRA pool key: ${poolKey}` });
      }
    }
  }

  return failures;
}

function readAllSeedSources() {
  const parts = [fs.readFileSync(SEEDS_PATH, "utf8")];
  const catalogPath = path.join(ALT_SEEDS_DIR, "seed-catalog.ts");
  if (fs.existsSync(catalogPath)) {
    parts.push(fs.readFileSync(catalogPath, "utf8"));
  }
  return parts.join("\n");
}

function validateGenericLeafSeeds(source) {
  const failures = [];
  const leafRe = /leafSeeds\(\s*"([^"]+)"/g;
  let match;
  while ((match = leafRe.exec(source)) !== null) {
    const leaf = match[1];
    if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(leaf)) {
      failures.push({ kind: "leaf", reason: `invalid leaf key in leafSeeds: ${leaf}` });
    }
  }
  return failures;
}

async function main() {
  const source = readAllSeedSources();
  const archetypeFailures = [
    ...validateArchetypeSeeds(source),
    ...validateGenericLeafSeeds(source),
  ];
  if (archetypeFailures.length > 0) {
    console.error(`❌ ${archetypeFailures.length} archetype validation failure(s):`);
    for (const f of archetypeFailures) {
      console.error(`  ${f.reason}`);
    }
    process.exit(1);
  }
  console.log(`✅ Archetype-tagged seeds are valid (legacy + generic leaf tiers).`);

  const entries = extractBarcodesFromSeeds(source);
  console.log(`Validating ${entries.length} unique seed barcodes…`);

  const failures = [];

  for (const [normalized, original] of entries) {
    const product = await fetchOffProduct(normalized);
    if (!product) {
      failures.push({ barcode: original, reason: "OFF lookup failed" });
      continue;
    }

    const name = product.product_name_en || product.product_name || "";
    if (!name.trim()) {
      failures.push({ barcode: original, reason: "missing product name" });
      continue;
    }
    if (NON_LATIN.test(name) || latinRatio(name) < 0.35) {
      failures.push({ barcode: original, reason: `non-English name: ${name.slice(0, 40)}` });
      continue;
    }

    const tags = (product.countries_tags ?? []).map((t) => String(t).toLowerCase());
    const isUs = tags.some(
      (t) => t.includes("united-states") || t.includes("en:us") || t === "us",
    );
    if (tags.length > 0 && !isUs && normalized.length === 12) {
      // Warn but don't fail if barcode looks US (many OFF entries lack country tags)
      if (!normalized.startsWith("0")) {
        failures.push({ barcode: original, reason: `not tagged US: ${tags.slice(0, 3).join(", ")}` });
        continue;
      }
    }

    const image = product.image_front_url;
    if (!image?.trim()) {
      failures.push({ barcode: original, reason: "missing image_front_url" });
      continue;
    }

    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 120));
  }

  console.log("\n");
  if (failures.length > 0) {
    console.error(`❌ ${failures.length} seed validation failure(s):`);
    for (const f of failures) {
      console.error(`  ${f.barcode}: ${f.reason}`);
    }
    process.exit(1);
  }
  console.log(`✅ All ${entries.length} seeds passed validation.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
