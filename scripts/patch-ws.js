/**
 * Repairs truncated `ws` installs missing lib/extension.js (and related files).
 * Common after interrupted npm installs or iCloud sync on node_modules.
 */
const { execSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PKG_DIR = path.join(ROOT, "node_modules", "ws");

const REQUIRED_FILES = [
  "package.json",
  "index.js",
  "lib/extension.js",
  "lib/stream.js",
  "lib/websocket.js",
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
    return pkg.version || "7.5.11";
  } catch {
    return "7.5.11";
  }
}

function restoreFromTarball(version) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ws-repair-"));
  try {
    execSync(`npm pack ws@${version}`, { cwd: tmpDir, stdio: "pipe" });
    const tgz = fs.readdirSync(tmpDir).find((name) => name.endsWith(".tgz"));
    if (!tgz) throw new Error("npm pack did not produce a tarball");

    execSync(`tar -xzf "${path.join(tmpDir, tgz)}"`, {
      cwd: tmpDir,
      stdio: "pipe",
    });
    const extracted = path.join(tmpDir, "package");
    if (!fs.existsSync(path.join(extracted, "lib", "extension.js"))) {
      throw new Error("Extracted ws tarball missing lib/extension.js");
    }

    fs.rmSync(PKG_DIR, { recursive: true, force: true });
    fs.cpSync(extracted, PKG_DIR, { recursive: true });
    console.log(`[patch-ws] Restored full ws@${version}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const missing = missingRequiredFiles();
  if (missing.length === 0) {
    console.log("[patch-ws] Package complete");
    return;
  }

  console.warn(`[patch-ws] Missing ${missing.join(", ")} — restoring`);

  const version = readExpectedVersion();
  restoreFromTarball(version);

  const stillMissing = missingRequiredFiles();
  if (stillMissing.length > 0) {
    throw new Error(
      `[patch-ws] Restore failed; still missing: ${stillMissing.join(", ")}`,
    );
  }
}

main();
