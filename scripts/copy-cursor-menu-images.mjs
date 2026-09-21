#!/usr/bin/env node
/** Copy {chain}-{item}.png from Cursor assets into menu-items folder. */
import fs from "fs";
import path from "path";

const SRC = process.env.MENU_IMAGE_SRC ||
  "/Users/avi/.cursor/projects/Users-avi-Documents-Projects-gutsy/assets";
const DST = path.resolve(import.meta.dirname, "../assets/images/menu-items");

const CHAINS = [
  "chipotle", "mcdonalds", "starbucks", "subway", "chick-fil-a", "wendys",
  "popeyes", "in-n-out", "taco-bell", "five-guys", "dominos", "pizza-hut",
  "arbys", "dunkin", "burger-king",
];

if (!fs.existsSync(SRC)) {
  console.error("Source not found:", SRC);
  process.exit(1);
}

let copied = 0;
for (const file of fs.readdirSync(SRC)) {
  if (!file.endsWith(".png")) continue;
  const base = file.slice(0, -4);
  const chain = CHAINS.find((c) => base.startsWith(`${c}-`));
  if (!chain) continue;
  const item = base.slice(chain.length + 1);
  const outDir = path.join(DST, chain);
  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(path.join(SRC, file), path.join(outDir, `${item}.png`));
  copied++;
}
console.log(`Copied ${copied} images into ${DST}`);
