/**
 * Repairs incomplete nested `statuses` installs missing codes.json (common after
 * interrupted npm installs or iCloud sync on node_modules). Re-run via postinstall.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "node_modules");

function findStatusesDirs(dir, results = []) {
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (entry.name === "statuses" && fs.existsSync(path.join(full, "index.js"))) {
      results.push(full);
      continue;
    }
    if (entry.name === "node_modules" || entry.name.startsWith("@")) {
      findStatusesDirs(full, results);
    }
  }

  return results;
}

function main() {
  const statusesDirs = findStatusesDirs(ROOT);
  const donors = statusesDirs.filter((dir) =>
    fs.existsSync(path.join(dir, "codes.json")),
  );

  if (donors.length === 0) {
    console.warn("[patch-statuses-codes-json] No donor codes.json found; skipping");
    return;
  }

  const donor = donors[0];
  const donorCodes = path.join(donor, "codes.json");
  const donorLicense = path.join(donor, "LICENSE");
  let repaired = 0;

  for (const dir of statusesDirs) {
    const codesPath = path.join(dir, "codes.json");
    if (fs.existsSync(codesPath)) continue;

    fs.copyFileSync(donorCodes, codesPath);
    repaired += 1;
    console.log(`[patch-statuses-codes-json] Restored ${codesPath}`);

    const licensePath = path.join(dir, "LICENSE");
    if (!fs.existsSync(licensePath) && fs.existsSync(donorLicense)) {
      fs.copyFileSync(donorLicense, licensePath);
    }
  }

  if (repaired === 0) {
    console.log("[patch-statuses-codes-json] All statuses packages complete");
  }
}

main();
