#!/usr/bin/env node
/**
 * Resize bundled logo PNGs for fast decode in small UI wells (Discover, Home).
 * Run: node scripts/optimize-logo-assets.js
 */
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DIRS = [
  "assets/images/logos/stores",
  "assets/images/logos/restaurants",
  "assets/images/logos/categories",
  "assets/images/logos/brands",
  "assets/images/brand-logos",
  "assets/images/brand-products",
];

const MAX_DIMENSION = 192;

function optimizeDir(relDir) {
  const abs = path.join(ROOT, relDir);
  if (!fs.existsSync(abs)) return;

  for (const file of fs.readdirSync(abs)) {
    if (!file.endsWith(".png")) continue;
    const filePath = path.join(abs, file);
    const before = fs.statSync(filePath).size;
    execSync(`sips -Z ${MAX_DIMENSION} "${filePath}" --out "${filePath}"`, {
      stdio: "pipe",
    });
    const after = fs.statSync(filePath).size;
    console.log(`${relDir}/${file}  ${Math.round(before / 1024)}KB → ${Math.round(after / 1024)}KB`);
  }
}

for (const dir of DIRS) {
  optimizeDir(dir);
}

console.log("Done optimizing logo assets.");
