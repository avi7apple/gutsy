/**
 * Verifies meal_scans schema prerequisites are present in local migrations
 * and optionally probes the linked Supabase project for required columns/trigger.
 *
 * Run: node scripts/verify-meal-scans-migrations.mjs
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const MIGRATIONS_DIR = join(ROOT, "supabase/migrations");

const REQUIRED_MIGRATION_FRAGMENTS = [
  "20260222000000_meal_scans_complete.sql",
  "20260305154500_ingredient_analysis_column.sql",
  "20260306010000_fix_streak_ambiguity.sql",
  "20260619000000_product_photo_capture.sql",
];

const REQUIRED_COLUMN_MARKERS = [
  "ingredient_analysis",
  "image_urls",
  "capture_method",
  "confidence",
  "total_scans",
  "on_meal_scan_inserted",
];

function verifyLocalMigrations() {
  const files = readdirSync(MIGRATIONS_DIR);
  const missing = REQUIRED_MIGRATION_FRAGMENTS.filter((name) => !files.includes(name));
  if (missing.length > 0) {
    console.error("Missing local migration files:", missing.join(", "));
    process.exit(1);
  }

  const combined = REQUIRED_MIGRATION_FRAGMENTS.map((name) =>
    readFileSync(join(MIGRATIONS_DIR, name), "utf8"),
  ).join("\n");

  const absentMarkers = REQUIRED_COLUMN_MARKERS.filter(
    (marker) => !combined.includes(marker),
  );
  if (absentMarkers.length > 0) {
    console.error("Migration bundle missing markers:", absentMarkers.join(", "));
    process.exit(1);
  }

  console.log("Local migrations OK:", REQUIRED_MIGRATION_FRAGMENTS.join(", "));
  console.log(
    "To patch remote DB manually, run scripts/apply-meal-scans-persist-columns.sql in Supabase SQL Editor.",
  );
}

async function verifyRemoteSchema() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    console.log(
      "Skipping remote check — set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY).",
    );
    return;
  }

  const probe = await fetch(`${url}/rest/v1/meal_scans?select=id&limit=1`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
  });

  if (!probe.ok) {
    console.warn(
      `Remote meal_scans probe failed (${probe.status}). Apply migrations with: supabase db push`,
    );
    return;
  }

  const columnProbe = await fetch(
    `${url}/rest/v1/meal_scans?select=id,ingredient_analysis,image_urls,capture_method,confidence&limit=0`,
    {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: "count=exact",
      },
    },
  );

  if (!columnProbe.ok) {
    console.warn(
      `Remote column probe failed (${columnProbe.status}). Run pending Supabase migrations.`,
    );
    return;
  }

  console.log("Remote meal_scans schema probe OK (required columns reachable).");
}

verifyLocalMigrations();
await verifyRemoteSchema();
