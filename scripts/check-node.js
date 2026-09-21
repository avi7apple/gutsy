/**
 * Warn or exit when Node is outside the supported range for Expo SDK 56.
 * Node 24 breaks Metro cache deserialization and causes recurring node_modules issues.
 */
const [major] = process.versions.node.split(".").map(Number);

const MIN = 20;
const MAX = 22;

if (major < MIN || major > MAX) {
  const msg = [
    "",
    "⚠️  Unsupported Node.js version:",
    `   Current: v${process.versions.node}`,
    `   Required: v${MIN}.x – v${MAX}.x (use Node 22 LTS)`,
    "",
    "Fix:",
    "  nvm install 22 && nvm use 22",
    "  # or: fnm install 22 && fnm use 22",
    "",
    "Then run: npm run clean:deps",
    "",
  ].join("\n");

  if (process.env.GUTSY_SKIP_NODE_CHECK === "1") {
    console.warn(msg);
    process.exit(0);
  }

  console.error(msg);
  process.exit(1);
}
