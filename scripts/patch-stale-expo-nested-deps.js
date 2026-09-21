/**
 * Removes stale nested @expo packages under expo/node_modules that shadow
 * newer hoisted copies. Stale copies break the CLI (missing @babel/highlight,
 * missing getOriginalEnvValue) and can pin Metro to an old SDK 55 config.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const NESTED_EXPO = path.join(ROOT, "node_modules", "expo", "node_modules", "@expo");
const TOP_EXPO = path.join(ROOT, "node_modules", "@expo");

const STALE_CODE_FRAME_PATHS = [
  path.join(NESTED_EXPO, "json-file", "node_modules", "@babel", "code-frame"),
  path.join(TOP_EXPO, "json-file", "node_modules", "@babel", "code-frame"),
];

function readVersion(pkgDir) {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"),
    );
    return pkg.version || null;
  } catch {
    return null;
  }
}

function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function removeIfExists(target, reason) {
  if (!fs.existsSync(target)) return;
  fs.rmSync(target, { recursive: true, force: true });
  console.log(`patch-stale-expo-nested-deps: removed ${reason}`);
}

for (const codeFrameDir of STALE_CODE_FRAME_PATHS) {
  if (!fs.existsSync(codeFrameDir)) continue;
  const version = readVersion(codeFrameDir);
  if (version?.startsWith("7.10.")) {
    removeIfExists(path.dirname(codeFrameDir), `stale @babel/code-frame@${version}`);
  }
}

if (!fs.existsSync(NESTED_EXPO)) {
  process.exit(0);
}

for (const name of fs.readdirSync(NESTED_EXPO)) {
  const nestedDir = path.join(NESTED_EXPO, name);
  const topDir = path.join(TOP_EXPO, name);
  if (!fs.existsSync(topDir)) continue;

  const nestedVersion = readVersion(nestedDir);
  const topVersion = readVersion(topDir);
  if (!nestedVersion || !topVersion) continue;

  if (compareVersions(nestedVersion, topVersion) < 0) {
    removeIfExists(
      nestedDir,
      `stale @expo/${name}@${nestedVersion} (hoisted ${topVersion})`,
    );
  }
}
