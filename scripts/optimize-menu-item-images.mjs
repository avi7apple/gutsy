#!/usr/bin/env node
/**
 * Resize and compress bundled menu item photos for fast in-app decode.
 * Converts large PNGs to 512px-max JPEG (~80KB each vs ~2.5MB PNGs).
 */
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const MENU_DIR = path.join(ROOT, "assets/images/menu-items");
const MAX_EDGE = 512;
const JPEG_QUALITY = 82;

function walkPngs(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      files.push(...walkPngs(full));
    } else if (/\.png$/i.test(name)) {
      files.push(full);
    }
  }
  return files;
}

function optimizeOne(pngPath) {
  const jpegPath = pngPath.replace(/\.png$/i, ".jpg");
  execSync(
    `sips -s format jpeg -s formatOptions ${JPEG_QUALITY} -Z ${MAX_EDGE} ${JSON.stringify(pngPath)} --out ${JSON.stringify(jpegPath)}`,
    { stdio: "pipe" },
  );
  fs.unlinkSync(pngPath);
  const sizeKb = Math.round(fs.statSync(jpegPath).size / 1024);
  return { jpegPath, sizeKb };
}

const pngs = walkPngs(MENU_DIR);
if (pngs.length === 0) {
  console.log("No PNG menu images to optimize.");
  process.exit(0);
}

let totalBefore = 0;
let totalAfter = 0;

for (const pngPath of pngs) {
  totalBefore += fs.statSync(pngPath).size;
  const { jpegPath, sizeKb } = optimizeOne(pngPath);
  totalAfter += fs.statSync(jpegPath).size;
  console.log(`✓ ${path.relative(MENU_DIR, jpegPath)} (${sizeKb} KB)`);
}

console.log(
  `\nOptimized ${pngs.length} images: ${Math.round(totalBefore / 1024 / 1024)}MB → ${Math.round(totalAfter / 1024)}KB`,
);
