#!/usr/bin/env node
/**
 * Regenerate lib/discover-retailer-catalog.ts from Discover retailer seed barcodes.
 * Fetches Open Food Facts metadata for each seed (with polite pacing).
 *
 * Usage: node scripts/build-retailer-catalog.mjs
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const CONTENT_PATH = path.join(ROOT, "lib/discover-content.ts");
const OUT_PATH = path.join(ROOT, "lib/discover-retailer-catalog.ts");

const OFF_FIELDS =
  "code,product_name,product_name_en,brands,image_front_small_url,image_front_thumb_url,image_front_url";
const REQUEST_DELAY_MS = 350;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetailers(source) {
  const retailers = [];
  const blocks = source.split(/\n  \{\n    id: "/).slice(1);

  for (const block of blocks) {
    const idMatch = block.match(/^([^"]+)"/);
    if (!idMatch) continue;
    const id = idMatch[1];

    const brandsMatch = block.match(/storeBrandNames:\s*\[([\s\S]*?)\]/);
    const seedsMatch = block.match(/seedBarcodes:\s*\[([\s\S]*?)\]/);
    if (!seedsMatch) continue;

    const storeBrandNames = brandsMatch
      ? [...brandsMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
      : [];
    const seedBarcodes = [...seedsMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

    if (seedBarcodes.length === 0) continue;
    retailers.push({ id, storeBrandNames, seedBarcodes });
  }

  return retailers;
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
  const fields = [
    "image_front_small_url",
    "image_front_thumb_url",
    "image_front_url",
  ];
  for (const field of fields) {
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

      return {
        name: name || brand,
        brand: brand || undefined,
        imageUrl,
      };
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
  const source = fs.readFileSync(CONTENT_PATH, "utf8");
  const retailers = parseRetailers(source);
  console.log(`Building catalog for ${retailers.length} retailers...`);

  const catalog = {};

  for (const retailer of retailers) {
    const fallbackBrand = retailer.storeBrandNames[0] ?? "Store brand";
    catalog[retailer.id] = {};

    for (const barcode of retailer.seedBarcodes) {
      process.stdout.write(`  ${retailer.id} ${barcode}... `);
      const off = await fetchOffProduct(barcode);
      await sleep(REQUEST_DELAY_MS);

      if (off?.name) {
        catalog[retailer.id][barcode] = {
          barcode,
          name: off.name,
          brand: off.brand || fallbackBrand,
          ...(off.imageUrl ? { imageUrl: off.imageUrl } : {}),
        };
        console.log(off.name.slice(0, 48));
      } else {
        catalog[retailer.id][barcode] = {
          barcode,
          name: "Store brand product",
          brand: fallbackBrand,
        };
        console.log("(placeholder)");
      }
    }
  }

  const retailerBlocks = Object.entries(catalog)
    .map(([retailerId, products]) => {
      const entries = Object.entries(products)
        .map(([barcode, entry]) => formatEntry(barcode, entry))
        .join(",\n");
      return `  "${retailerId}": {\n${entries}\n  }`;
    })
    .join(",\n");

  const file = `// Auto-generated retailer product catalog for curated Discover store lists.
// Regenerate: node scripts/build-retailer-catalog.mjs

export type RetailerCatalogEntry = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
};

export const RETAILER_PRODUCT_CATALOG: Record<string, Record<string, RetailerCatalogEntry>> = {
${retailerBlocks}
};

import { canonicalBarcodeKey } from "@/lib/barcode-normalize";

export function getRetailerCatalogEntry(retailerId: string, barcode: string): RetailerCatalogEntry | undefined {
  const products = RETAILER_PRODUCT_CATALOG[retailerId];
  if (!products) return undefined;

  if (products[barcode]) return products[barcode];

  const key = canonicalBarcodeKey(barcode);
  for (const [seed, entry] of Object.entries(products)) {
    if (canonicalBarcodeKey(seed) === key) return entry;
  }

  return undefined;
}

export function findRetailerCatalogEntry(barcode: string): RetailerCatalogEntry | undefined {
  const key = canonicalBarcodeKey(barcode);
  if (!key) return undefined;

  for (const products of Object.values(RETAILER_PRODUCT_CATALOG)) {
    for (const [seed, entry] of Object.entries(products)) {
      if (canonicalBarcodeKey(seed) === key) return { ...entry, barcode: seed };
    }
  }

  return undefined;
}
`;

  fs.writeFileSync(OUT_PATH, file);
  console.log(`\nWrote ${OUT_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
