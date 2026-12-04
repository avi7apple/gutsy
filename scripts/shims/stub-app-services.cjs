// For logic tests that import routing code: stand-ins for the server and payment
// modules (nothing here may reach Supabase or RevenueCat).
const Module = require("module");
const path = require("path");

// Matched on the resolved file, since the "@/" alias may be rewritten before resolution.
const STUBS = {
  [path.join("lib", "supabase.ts")]: "stub-supabase.cjs",
  [path.join("lib", "subscription-access.ts")]: "stub-subscription-access.cjs",
  [path.join("lib", "revenuecat.ts")]: "stub-revenuecat.cjs",
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function stubAppServices(request, parent, isMain, options) {
  const resolved = originalResolve.call(this, request, parent, isMain, options);
  for (const [suffix, stub] of Object.entries(STUBS)) {
    if (resolved.endsWith(path.sep + suffix)) return path.join(__dirname, stub);
  }
  return resolved;
};
