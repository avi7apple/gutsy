/**
 * Run all node_modules integrity repairs. Called from postinstall and prestart.
 */
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

const PATCHES = [
  "check-node.js",
  "patch-icloud-duplicate-modules.js",
  "patch-statuses-codes-json.js",
  "patch-expo-apple-authentication.js",
  "patch-ws.js",
  "patch-babel-plugin-polyfill-corejs3.js",
  "patch-stale-expo-nested-deps.js",
  "patch-react-native-purchases.js",
];

for (const patch of PATCHES) {
  const script = path.join(__dirname, patch);
  if (!fs.existsSync(script)) continue;
  execSync(`node "${script}"`, { cwd: ROOT, stdio: "inherit" });
}
