#!/usr/bin/env node
/**
 * Scans assets/images/menu-items/{chainId}/{menuItemId}.png
 * and prints MENU_ITEM_IMAGES entries for lib/menu-item-assets.ts
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const MENU_DIR = path.join(ROOT, "assets/images/menu-items");

function walk(dir, base = "") {
  const entries = [];
  if (!fs.existsSync(dir)) return entries;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (fs.statSync(full).isDirectory()) {
      entries.push(...walk(full, rel));
    } else if (/\.(png|webp|jpg|jpeg)$/i.test(name)) {
      const chainId = base;
      const menuItemId = name.replace(/\.(png|webp|jpg|jpeg)$/i, "");
      if (chainId) entries.push({ key: `${chainId}/${menuItemId}`, importPath: `@/assets/images/menu-items/${chainId}/${name}` });
    }
  }
  return entries.sort((a, b) => a.key.localeCompare(b.key));
}

const items = walk(MENU_DIR);
console.log(`// ${items.length} menu item images found`);
for (const { key, importPath } of items) {
  console.log(`  "${key}": require("${importPath}"),`);
}
