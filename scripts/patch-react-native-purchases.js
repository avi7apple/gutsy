/**
 * Repairs incomplete react-native-purchases installs missing dist/index.js
 * (common after interrupted npm installs or iCloud sync on node_modules).
 */
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PKG_DIR = path.join(ROOT, "node_modules", "react-native-purchases");
const ENTRY = path.join(PKG_DIR, "dist", "index.js");
const PKG_JSON = path.join(ROOT, "package.json");

function readInstalledVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_JSON, "utf8"));
    const version =
      pkg.dependencies?.["react-native-purchases"] ??
      pkg.devDependencies?.["react-native-purchases"];
    if (!version) return null;
    return version.replace(/^[\^~]/, "");
  } catch {
    return null;
  }
}

function main() {
  if (!fs.existsSync(PKG_JSON)) return;

  const hasPackageJson = fs.existsSync(path.join(PKG_DIR, "package.json"));
  if (hasPackageJson && fs.existsSync(ENTRY)) {
    console.log("[patch-react-native-purchases] dist/index.js present");
    return;
  }

  const version = readInstalledVersion() ?? "10.1.0";
  console.warn(
    `[patch-react-native-purchases] Missing ${hasPackageJson ? "dist/index.js" : "package"} — reinstalling react-native-purchases@${version}`,
  );

  fs.rmSync(PKG_DIR, { recursive: true, force: true });
  execSync(`npm install react-native-purchases@${version} --no-save`, {
    cwd: ROOT,
    stdio: "inherit",
  });

  if (!fs.existsSync(ENTRY)) {
    throw new Error(
      "[patch-react-native-purchases] Reinstall failed — dist/index.js still missing",
    );
  }

  console.log("[patch-react-native-purchases] Restored complete package");
}

main();
