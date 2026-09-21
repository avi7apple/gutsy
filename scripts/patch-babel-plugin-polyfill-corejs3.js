/**
 * Repairs truncated babel-plugin-polyfill-corejs3 installs missing the bundled
 * core-js-compat/data.js (breaks Metro/Babel with "Call retries were exceeded").
 */
const { execSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PKG_DIR = path.join(ROOT, "node_modules", "babel-plugin-polyfill-corejs3");

const REQUIRED_FILES = [
  "package.json",
  "lib/index.js",
  "core-js-compat/data.js",
  "core-js-compat/entries.js",
];

function missingRequiredFiles() {
  if (!fs.existsSync(PKG_DIR)) return ["<package dir>"];
  return REQUIRED_FILES.filter(
    (rel) => !fs.existsSync(path.join(PKG_DIR, rel)),
  );
}

function readExpectedVersion() {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(PKG_DIR, "package.json"), "utf8"),
    );
    return pkg.version || "0.13.0";
  } catch {
    return "0.13.0";
  }
}

function restoreFromTarball(version) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "babel-polyfill-"));
  try {
    execSync(`npm pack babel-plugin-polyfill-corejs3@${version}`, {
      cwd: tmpDir,
      stdio: "pipe",
    });
    const tgz = fs.readdirSync(tmpDir).find((name) => name.endsWith(".tgz"));
    if (!tgz) throw new Error("npm pack did not produce a tarball");

    execSync(`tar -xzf "${path.join(tmpDir, tgz)}"`, {
      cwd: tmpDir,
      stdio: "pipe",
    });
    const extracted = path.join(tmpDir, "package");
    if (!fs.existsSync(path.join(extracted, "core-js-compat", "data.js"))) {
      throw new Error("Extracted tarball missing core-js-compat/data.js");
    }

    fs.rmSync(PKG_DIR, { recursive: true, force: true });
    fs.cpSync(extracted, PKG_DIR, { recursive: true });
    console.log(
      `[patch-babel-plugin-polyfill-corejs3] Restored full package@${version}`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const missing = missingRequiredFiles();
  if (missing.length === 0) {
    console.log("[patch-babel-plugin-polyfill-corejs3] Package complete");
    return;
  }

  console.warn(
    `[patch-babel-plugin-polyfill-corejs3] Missing ${missing.join(", ")} — restoring`,
  );

  const version = readExpectedVersion();
  restoreFromTarball(version);

  const stillMissing = missingRequiredFiles();
  if (stillMissing.length > 0) {
    throw new Error(
      `[patch-babel-plugin-polyfill-corejs3] Restore failed; still missing: ${stillMissing.join(", ")}`,
    );
  }
}

main();
