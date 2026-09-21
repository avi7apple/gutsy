#!/usr/bin/env node
/**
 * Backfill missing imageUrl fields in discover-category-seeds.ts from OFF API.
 * Usage: node scripts/backfill-category-images.mjs [--apply]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SEEDS_PATH = path.join(ROOT, "lib/discover-category-seeds.ts");
const APPLY = process.argv.includes("--apply");

function parseProducts(contents) {
  const products = [];
  const blocks = [...contents.matchAll(/\{\s*barcode:\s*"([^"]+)"([\s\S]*?)\n\s*\}/g)];
  for (const match of blocks) {
    const barcode = match[1];
    const rest = match[2];
    const name = rest.match(/name:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? "";
    const brand = rest.match(/brand:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? "";
    const imageUrl = rest.match(/imageUrl:\s*"((?:\\.|[^"\\])*)"/)?.[1];
    products.push({ barcode, name, brand, imageUrl, index: match.index });
  }
  return products;
}

async function fetchOffImage(barcode) {
  const digits = String(barcode).replace(/\D/g, "");
  const variants = [
    digits,
    digits.padStart(13, "0"),
    digits.length === 13 && digits.startsWith("0") ? digits.slice(1) : null,
  ].filter(Boolean);

  for (const variant of variants) {
    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${variant}.json?fields=code,image_front_small_url,image_front_thumb_url,image_front_url,image_url`,
        { headers: { "User-Agent": "Gutsy/1.0" }, signal: AbortSignal.timeout(8000) },
      );
      const j = await res.json();
      if (j.status !== 1 || !j.product) continue;
      const p = j.product;
      return (
        p.image_front_small_url ||
        p.image_front_thumb_url ||
        p.image_front_url ||
        p.image_url ||
        undefined
      );
    } catch {
      continue;
    }
  }
  return undefined;
}

async function main() {
  let contents = fs.readFileSync(SEEDS_PATH, "utf8");
  const products = parseProducts(contents);
  let added = 0;
  let skipped = 0;
  let failed = 0;

  for (const [i, p] of products.entries()) {
    if (p.imageUrl) {
      skipped++;
      continue;
    }

    const imageUrl = await fetchOffImage(p.barcode);
    if (!imageUrl) {
      failed++;
      console.log(`NO IMAGE [${i + 1}/${products.length}]: ${p.brand} ${p.name} (${p.barcode})`);
      await new Promise((r) => setTimeout(r, 120));
      continue;
    }

    console.log(`FOUND [${i + 1}/${products.length}]: ${p.name}`);
    added++;

    if (APPLY) {
      const blockEnd = contents.indexOf("\n    }", p.index);
      const blockStart = p.index;
      const oldBlock = contents.slice(blockStart, blockEnd + 6);
      const newBlock = oldBlock.replace(
        /brand:\s*"((?:\\.|[^"\\])*)"\s*,?/,
        (match) => `${match}\n      imageUrl: "${imageUrl}",`,
      );
      contents = contents.replace(oldBlock, newBlock);
    }

    await new Promise((r) => setTimeout(r, 120));
  }

  if (APPLY) {
    fs.writeFileSync(SEEDS_PATH, contents);
    console.log(`\nWrote ${SEEDS_PATH}`);
  }

  console.log(`\nSummary: ${added} added, ${skipped} already had images, ${failed} not found`);
  if (!APPLY && added > 0) console.log("Re-run with --apply to update seeds.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
