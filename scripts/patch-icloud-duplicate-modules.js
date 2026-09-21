/**
 * Detects iCloud Drive conflict duplicates in node_modules (e.g. "@expo 2", "metro 3").
 * These corrupt installs and make Metro hang for minutes on every start.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const NODE_MODULES = path.join(ROOT, "node_modules");

if (!fs.existsSync(NODE_MODULES)) {
  process.exit(0);
}

const ICLOUD_DUP = / \d+$/;
const duplicates = fs
  .readdirSync(NODE_MODULES)
  .filter((name) => ICLOUD_DUP.test(name));

if (duplicates.length === 0) {
  process.exit(0);
}

console.error(
  [
    "",
    "❌ iCloud-corrupted node_modules detected!",
    `   Found ${duplicates.length} duplicate folder(s), e.g. "${duplicates.slice(0, 5).join('", "')}"`,
    "",
    "This happens when the project lives in iCloud-synced ~/Documents.",
    "Metro will hang and packages will break again every day until you fix this.",
    "",
    "Permanent fix:",
    "  1. Move project:  mv ~/Documents/Projects/gutsy ~/Developer/gutsy",
    "  2. Clean install:  cd ~/Developer/gutsy && npm run clean:deps",
    "  3. Always use:     npm start   (not npx expo start)",
    "",
  ].join("\n"),
);

if (process.env.GUTSY_ALLOW_ICLOUD_NODE_MODULES !== "1") {
  process.exit(1);
}

console.warn("GUTSY_ALLOW_ICLOUD_NODE_MODULES=1 — continuing despite iCloud duplicates.\n");
