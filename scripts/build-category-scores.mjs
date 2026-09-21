#!/usr/bin/env node
/**
 * Precompute Gutsy scores for curated category seeds using the same resolver
 * and scoring engine as scan-result.
 *
 * Usage: node scripts/build-category-scores.mjs
 */
import { build } from "esbuild";
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CACHE_DIR = path.join(__dirname, ".cache");
const OUT_PATH = path.join(ROOT, "lib/discover-category-scores.ts");
const SEEDS_PATH = path.join(ROOT, "lib/discover-category-seeds.ts");

/**
 * When the resolver finds nothing, score a minimal name/brand product through
 * the engine anyway — the v5 engine differentiates via category priors, name
 * signals, and a deterministic tie-break, so unresolved seeds no longer
 * collapse onto one constant score.
 */
function fallbackScore(computeScores, product) {
  const computed = computeScores(
    {
      name: product.name,
      brand: product.brand,
      barcode: product.barcode,
      nutrition: {},
      source: "openfoodfacts",
    },
    null,
  );
  return {
    gutScore: Math.max(1, Math.round(computed.gut_score ?? 50)),
    bloatScore: computed.bloat_score,
    skinScore: computed.skin_score,
    digestionScore: computed.digestion_score,
    energyScore: computed.energy_score,
    confidence: "low",
  };
}

const SHIMS = {
  "expo-image": path.join(__dirname, "shims/expo-image.cjs"),
  "expo-constants": path.join(__dirname, "shims/expo-constants.cjs"),
  "@react-native-async-storage/async-storage": path.join(
    __dirname,
    "shims/async-storage.cjs",
  ),
  "react-native": path.join(__dirname, "shims/react-native.cjs"),
};

const EXternals = Object.keys(SHIMS);

function canonicalKey(barcode) {
  const digits = String(barcode).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 13 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length === 12) return digits;
  if (digits.length === 13) return digits.slice(0, 12);
  return digits.replace(/^0+/, "") || "0";
}

function parseSeedsFromFile(contents) {
  const products = [];
  const re =
    /barcode:\s*"([^"]+)"[\s\S]*?name:\s*"([^"]+)"[\s\S]*?brand:\s*"([^"]*)"/g;
  let match;
  while ((match = re.exec(contents)) !== null) {
    products.push({ barcode: match[1], name: match[2], brand: match[3] });
  }

  const seen = new Set();
  return products.filter((product) => {
    const key = canonicalKey(product.barcode);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function bundleModule(entry, outfile) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile,
    alias: SHIMS,
    logLevel: "silent",
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const scoringBundle = path.join(CACHE_DIR, "scoring.cjs");
  const curatedBundle = path.join(CACHE_DIR, "curated.cjs");

  await bundleModule(path.join(ROOT, "lib/scoring-engine.ts"), scoringBundle);
  await bundleModule(path.join(ROOT, "lib/curated-product-resolve.ts"), curatedBundle);

  const { computeScores } = require(scoringBundle);
  const { lookupProductForCuratedIdentity } = require(curatedBundle);

  const seeds = parseSeedsFromFile(fs.readFileSync(SEEDS_PATH, "utf8"));
  const scores = {};
  let resolved = 0;

  for (const [index, product] of seeds.entries()) {
    const key = canonicalKey(product.barcode);
    if (!key) continue;

    try {
      const resolvedProduct = await lookupProductForCuratedIdentity({
        barcode: product.barcode,
        name: product.name,
        brand: product.brand,
      });

      if (!resolvedProduct) {
        console.warn(`[${index + 1}/${seeds.length}] no product: ${product.brand} ${product.name}`);
        scores[key] = fallbackScore(computeScores, product);
      } else {
        const computed = computeScores(resolvedProduct, null);
        scores[key] = {
          gutScore: Math.max(1, Math.round(computed.gut_score ?? 50)),
          bloatScore: computed.bloat_score,
          skinScore: computed.skin_score,
          digestionScore: computed.digestion_score,
          energyScore: computed.energy_score,
          confidence: computed.confidence,
        };
        resolved += 1;
        console.log(
          `[${index + 1}/${seeds.length}] ${product.brand} ${product.name} -> gut ${scores[key].gutScore}`,
        );
      }
    } catch (error) {
      console.warn(`[${index + 1}/${seeds.length}] error for ${product.name}:`, error);
      scores[key] = fallbackScore(computeScores, product);
    }

    // Keep well under Open Food Facts rate limits — 429s degrade resolution
    // to name-only fallbacks and hurt bundled score quality.
    await sleep(450);
  }

  const lines = Object.entries(scores)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([barcode, score]) =>
        `  "${barcode}": { gutScore: ${score.gutScore}, bloatScore: ${score.bloatScore}, skinScore: ${score.skinScore}, digestionScore: ${score.digestionScore}, energyScore: ${score.energyScore}, confidence: "${score.confidence}" },`,
    );

  const file = `/**
 * Precomputed Gutsy scores for curated category seed barcodes.
 * Generated by scripts/build-category-scores.mjs — do not edit by hand.
 */
export type BundledCategoryScore = {
  gutScore: number;
  bloatScore: number;
  skinScore: number;
  digestionScore: number;
  energyScore: number;
  confidence: "high" | "medium" | "low";
};

export const DISCOVER_CATEGORY_SCORES: Record<string, BundledCategoryScore> = {
${lines.join("\n")}
};
`;

  fs.writeFileSync(OUT_PATH, file);
  console.log(`\nWrote ${Object.keys(scores).length} scores (${resolved} resolved) to ${OUT_PATH}`);
}

void main();
