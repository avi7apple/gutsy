#!/usr/bin/env node
/**
 * Score-distribution report for the Gutsy scoring engine.
 *
 * Prints, for three product populations:
 *   1. Bundled discover category scores (lib/discover-category-scores.ts as committed)
 *   2. All curated chain menu items, scored live through the engine
 *   3. Category seeds scored offline (name/brand only — exposes missing-data collapse)
 *
 * For each population: histogram (5-point buckets), top duplicate clusters,
 * stddev, and distinct-score count.
 *
 * Usage: node scripts/score-distribution.mjs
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
const SEEDS_PATH = path.join(ROOT, "lib/discover-category-seeds.ts");
const BUNDLED_SCORES_PATH = path.join(ROOT, "lib/discover-category-scores.ts");

const SHIMS = {
  "expo-image": path.join(__dirname, "shims/expo-image.cjs"),
  "expo-constants": path.join(__dirname, "shims/expo-constants.cjs"),
  "@react-native-async-storage/async-storage": path.join(
    __dirname,
    "shims/async-storage.cjs",
  ),
  "react-native": path.join(__dirname, "shims/react-native.cjs"),
};

async function bundleModule(entry, outfile) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile,
    alias: SHIMS,
    loader: { ".png": "empty", ".jpg": "empty", ".webp": "empty" },
    logLevel: "silent",
  });
}

function parseSeedsFromFile(contents) {
  const products = [];
  const re =
    /barcode:\s*"([^"]+)"[\s\S]*?name:\s*"([^"]+)"[\s\S]*?brand:\s*"([^"]*)"/g;
  let match;
  while ((match = re.exec(contents)) !== null) {
    products.push({ barcode: match[1], name: match[2], brand: match[3] });
  }
  return products;
}

function parseBundledScores(contents) {
  const scores = [];
  const re = /gutScore:\s*(\d+)/g;
  let match;
  while ((match = re.exec(contents)) !== null) {
    scores.push(Number(match[1]));
  }
  return scores;
}

function report(label, entries) {
  // entries: [{ label, score }]
  const scores = entries.map((e) => e.score);
  if (scores.length === 0) {
    console.log(`\n=== ${label}: no data ===`);
    return;
  }
  const n = scores.length;
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  const stddev = Math.sqrt(
    scores.reduce((a, b) => a + (b - mean) ** 2, 0) / n,
  );
  const distinct = new Set(scores).size;

  console.log(`\n=== ${label} (n=${n}) ===`);
  console.log(
    `mean=${mean.toFixed(1)}  stddev=${stddev.toFixed(1)}  distinct=${distinct}  min=${Math.min(...scores)}  max=${Math.max(...scores)}`,
  );

  // Histogram, 5-point buckets
  const buckets = new Map();
  for (const s of scores) {
    const b = Math.floor(s / 5) * 5;
    buckets.set(b, (buckets.get(b) ?? 0) + 1);
  }
  console.log("histogram:");
  for (const b of [...buckets.keys()].sort((a, c) => a - c)) {
    const count = buckets.get(b);
    console.log(
      `  ${String(b).padStart(3)}-${String(b + 4).padStart(3)} ${"#".repeat(Math.min(count, 80)).padEnd(0)} (${count})`,
    );
  }

  // Duplicate clusters
  const byScore = new Map();
  for (const e of entries) {
    if (!byScore.has(e.score)) byScore.set(e.score, []);
    byScore.get(e.score).push(e.label);
  }
  const clusters = [...byScore.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 10);
  if (clusters.length > 0) {
    console.log("top duplicate clusters:");
    for (const [score, list] of clusters) {
      const sample = list.slice(0, 4).join(", ");
      console.log(
        `  score ${score}: ${list.length} products (${sample}${list.length > 4 ? ", …" : ""})`,
      );
    }
  } else {
    console.log("no duplicate clusters.");
  }
}

async function main() {
  const scoringBundle = path.join(CACHE_DIR, "scoring-dist.cjs");
  const menusBundle = path.join(CACHE_DIR, "menus-dist.cjs");

  await bundleModule(path.join(ROOT, "lib/scoring-engine.ts"), scoringBundle);
  await bundleModule(path.join(ROOT, "lib/discover-menus/index.ts"), menusBundle);

  const { computeScores } = require(scoringBundle);
  const menus = require(menusBundle);

  // 1. Bundled category scores as committed
  const bundled = parseBundledScores(
    fs.readFileSync(BUNDLED_SCORES_PATH, "utf8"),
  ).map((score, i) => ({ label: `seed#${i}`, score }));
  report("Bundled discover category scores (committed)", bundled);

  // 2. Chain menu items scored live
  const chainEntries = [];
  for (const chainId of menus.getCuratedMenuChainIds()) {
    for (const item of menus.resolveDiscoverChainMenuItems(chainId)) {
      chainEntries.push({
        label: `${chainId}:${item.name}`,
        score: item.gutScore ?? 0,
      });
    }
  }
  report("Chain menu items (live engine)", chainEntries);

  // 3. Seeds scored offline from name/brand only (missing-data path)
  const seeds = parseSeedsFromFile(fs.readFileSync(SEEDS_PATH, "utf8"));
  const offlineEntries = seeds.map((seed) => {
    const product = {
      name: seed.name,
      brand: seed.brand,
      barcode: seed.barcode,
      nutrition: {},
      source: "openfoodfacts",
    };
    const computed = computeScores(product, null);
    return {
      label: `${seed.brand} ${seed.name}`,
      score: Math.max(1, Math.round(computed.gut_score ?? 50)),
    };
  });
  report("Seeds scored offline (name/brand only)", offlineEntries);
}

void main();
