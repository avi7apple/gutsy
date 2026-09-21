/**
 * Repairs truncated expo-apple-authentication installs (missing package.json,
 * app.plugin.js, build/index.js, etc.) — common after interrupted npm installs
 * or iCloud sync on node_modules.
 */
const { execSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PKG_DIR = path.join(ROOT, "node_modules", "expo-apple-authentication");

const REQUIRED_FILES = [
  "package.json",
  "app.plugin.js",
  "build/index.js",
  "build/AppleAuthentication.js",
  "build/AppleAuthentication.types.js",
];

function missingRequiredFiles() {
  if (!fs.existsSync(PKG_DIR)) return ["<package dir>"];
  return REQUIRED_FILES.filter(
    (rel) => !fs.existsSync(path.join(PKG_DIR, rel)),
  );
}

function readExpectedVersion() {
  try {
    const rootPkg = JSON.parse(
      fs.readFileSync(path.join(ROOT, "package.json"), "utf8"),
    );
    const spec = rootPkg.dependencies?.["expo-apple-authentication"];
    if (!spec) return "56.0.4";
    return spec.replace(/^[\^~]/, "");
  } catch {
    return "56.0.4";
  }
}

function restoreFromTarball(version) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "expo-apple-auth-"));
  try {
    execSync(`npm pack expo-apple-authentication@${version}`, {
      cwd: tmpDir,
      stdio: "pipe",
    });
    const tgz = fs
      .readdirSync(tmpDir)
      .find((name) => name.endsWith(".tgz"));
    if (!tgz) {
      throw new Error("npm pack did not produce a tarball");
    }

    execSync(`tar -xzf "${path.join(tmpDir, tgz)}"`, { cwd: tmpDir, stdio: "pipe" });
    const extracted = path.join(tmpDir, "package");
    if (!fs.existsSync(path.join(extracted, "package.json"))) {
      throw new Error("Extracted tarball missing package.json");
    }

    fs.rmSync(PKG_DIR, { recursive: true, force: true });
    fs.cpSync(extracted, PKG_DIR, { recursive: true });
    console.log(
      `[patch-expo-apple-authentication] Restored full package@${version}`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const missing = missingRequiredFiles();
  if (missing.length === 0) {
    console.log("[patch-expo-apple-authentication] Package complete");
    return;
  }

  console.warn(
    `[patch-expo-apple-authentication] Missing ${missing.join(", ")} — restoring`,
  );

  const version = readExpectedVersion();
  restoreFromTarball(version);

  const stillMissing = missingRequiredFiles();
  if (stillMissing.length > 0) {
    throw new Error(
      `[patch-expo-apple-authentication] Restore failed; still missing: ${stillMissing.join(", ")}`,
    );
  }
}

main();
