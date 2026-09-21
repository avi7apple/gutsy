/**
 * Nuclear clean: removes corrupted node_modules, Expo/Metro caches, then reinstalls.
 * Run after moving the project off iCloud (~/Developer, not ~/Documents).
 */
const { execSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");

const DIRS_TO_REMOVE = [
  path.join(ROOT, "node_modules"),
  path.join(ROOT, ".expo"),
  path.join(ROOT, "ios", "Pods"),
  path.join(ROOT, "ios", "build"),
];

function rmrf(target) {
  if (!fs.existsSync(target)) return;
  console.log(`Removing ${path.relative(ROOT, target)}`);
  fs.rmSync(target, { recursive: true, force: true });
}

function clearMetroTmpCaches() {
  const tmp = os.tmpdir();
  let removed = 0;
  for (const name of fs.readdirSync(tmp)) {
    if (
      name.startsWith("metro-file-map") ||
      name.startsWith("metro-cache") ||
      name.startsWith("haste-map")
    ) {
      try {
        fs.rmSync(path.join(tmp, name), { recursive: true, force: true });
        removed += 1;
      } catch {
        // ignore locked files
      }
    }
  }
  if (removed > 0) {
    console.log(`Cleared ${removed} Metro cache folder(s) in ${tmp}`);
  }
}

console.log("Gutsy clean install\n");

for (const dir of DIRS_TO_REMOVE) {
  rmrf(dir);
}
clearMetroTmpCaches();

console.log("\nChecking Node version before install...\n");
require("./check-node.js");

console.log("Running npm install...\n");
execSync("npm install", { cwd: ROOT, stdio: "inherit" });

console.log("\nDone. Start the app with: npm start\n");
