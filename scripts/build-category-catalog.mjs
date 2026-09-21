#!/usr/bin/env node
/**
 * Regenerate lib/discover-category-catalog.ts from category seed barcodes.
 * Usage: node scripts/build-category-catalog.mjs
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SEEDS_PATH = path.join(ROOT, "lib/discover-category-seeds.ts");
const OUT_PATH = path.join(ROOT, "lib/discover-category-catalog.ts");

const OFF_FIELDS =
  "code,product_name,product_name_en,brands,image_front_small_url,image_front_thumb_url,image_front_url";
const REQUEST_DELAY_MS = 400;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseCategoryBarcodes(source) {
  const groups = {};
  const blockRe = /"([a-z-]+)":\s*\[([\s\S]*?)\]/g;
  let match;
  while ((match = blockRe.exec(source)) !== null) {
    const id = match[1];
    const barcodes = [...match[2].matchAll(/"(\d+)"/g)].map((m) => m[1]);
    if (barcodes.length > 0) groups[id] = barcodes;
  }
  return groups;
}

function computeGtinCheckDigit(dataDigits) {
  const digits = dataDigits.replace(/\D/g, "");
  if (!digits) return "";
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const posFromRight = digits.length - i;
    sum += Number(digits[i]) * (posFromRight % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

function getGtinLookupVariants(barcode) {
  const digits = barcode.replace(/\D/g, "");
  if (!digits) return [];
  const variants = new Set([digits]);
  const stripped = digits.replace(/^0+/, "") || "0";
  variants.add(stripped);
  if (digits.length === 12) {
    variants.add(`0${digits}`);
    variants.add(`${digits}${computeGtinCheckDigit(digits)}`);
  } else if (digits.length === 13 && digits.startsWith("0")) {
    variants.add(digits.slice(1));
  } else if (digits.length === 13) {
    variants.add(digits.slice(0, 12));
    variants.add(`0${digits.slice(0, 12)}`);
  } else if (digits.length === 8) {
    variants.add(digits.padStart(12, "0"));
    variants.add(digits.padStart(13, "0"));
  }
  return [...variants];
}

function pickOffImageUrl(product) {
  for (const field of [
    "image_front_small_url",
    "image_front_thumb_url",
    "image_front_url",
  ]) {
    const raw = product[field];
    if (typeof raw !== "string" || !raw.trim()) continue;
    let url = raw.trim();
    if (url.includes(".jpg") && !url.includes(".200.jpg")) {
      url = url.replace(/(\.\d+)\.jpg$/, ".200.jpg");
    }
    return url;
  }
  return undefined;
}

async function fetchOffProduct(barcode) {
  const variants = getGtinLookupVariants(barcode);
  for (const digits of variants) {
    try {
      const url = `https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=${OFF_FIELDS}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Gutsy/1.0 (https://github.com/gutsy-app)",
          Accept: "application/json",
        },
      });
      if (res.status === 429) {
        console.warn("OFF rate limited — waiting 30s...");
        await sleep(30_000);
        continue;
      }
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.status !== 1 || !json.product) continue;
      const p = json.product;
      const name = String(p.product_name || p.product_name_en || "").trim();
      const brand = typeof p.brands === "string" ? p.brands.trim() : "";
      const imageUrl = pickOffImageUrl(p);
      if (!name && !brand) continue;
      return { name: name || brand, brand: brand || "Unknown", imageUrl };
    } catch (error) {
      console.warn(`OFF fetch failed for ${barcode}:`, error.message);
    }
  }
  return null;
}

function escapeString(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function formatEntry(barcode, entry) {
  const lines = [
    `    "${barcode}": {`,
    `      "barcode": "${barcode}",`,
    `      "name": "${escapeString(entry.name)}",`,
    `      "brand": "${escapeString(entry.brand)}"`,
  ];
  if (entry.imageUrl) {
    lines[lines.length - 1] += ",";
    lines.push(`      "imageUrl": "${escapeString(entry.imageUrl)}"`);
  }
  lines.push("    }");
  return lines.join("\n");
}

async function main() {
  const source = fs.readFileSync(SEEDS_PATH, "utf8");
  const groups = parseCategoryBarcodes(source);
  console.log(`Building catalog for ${Object.keys(groups).length} categories...`);

  const catalog = {};
  let ok = 0;
  let fail = 0;

  for (const [groupId, barcodes] of Object.entries(groups)) {
    catalog[groupId] = {};
    for (const barcode of barcodes) {
      process.stdout.write(`  ${groupId} ${barcode}... `);
      const off = await fetchOffProduct(barcode);
      await sleep(REQUEST_DELAY_MS);
      if (off?.name) {
        catalog[groupId][barcode] = { barcode, ...off };
        console.log(off.name.slice(0, 50));
        ok += 1;
      } else {
        fail += 1;
        console.log("(MISSING)");
      }
    }
  }

  const groupBlocks = Object.entries(catalog)
    .map(([groupId, products]) => {
      const entries = Object.entries(products)
        .map(([barcode, entry]) => formatEntry(barcode, entry))
        .join(",\n");
      return `  "${groupId}": {\n${entries}\n  }`;
    })
    .join(",\n");

  const file = `// Auto-generated category product catalog for Discover category lists.
// Regenerate: node scripts/build-category-catalog.mjs

export type CategoryCatalogEntry = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
};

export const CATEGORY_PRODUCT_CATALOG: Record<string, Record<string, CategoryCatalogEntry>> = {
${groupBlocks}
};

import { canonicalBarcodeKey } from "@/lib/barcode-normalize";

export function getCategoryCatalogEntry(groupId: string, barcode: string): CategoryCatalogEntry | undefined {
  const products = CATEGORY_PRODUCT_CATALOG[groupId];
  if (!products) return undefined;
  if (products[barcode]) return products[barcode];
  const key = canonicalBarcodeKey(barcode);
  for (const [seed, entry] of Object.entries(products)) {
    if (canonicalBarcodeKey(seed) === key) return entry;
  }
  return undefined;
}
`;

  fs.writeFileSync(OUT_PATH, file);
  console.log(`\nWrote ${OUT_PATH} (${ok} ok, ${fail} missing)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
