// For test-account-deletion.ts: lets the delete-account Edge Function load outside
// Deno, and stands in for Apple's native sheet. The test fills in the behavior.
const Module = require("module");

const STUBS = {
  "https://esm.sh/@supabase/supabase-js@2": { createClient: () => globalThis.fakeSupabaseServer() },
  "expo-apple-authentication": {
    isAvailableAsync: async () => true,
    signInAsync: () => globalThis.fakeAppleSheet(),
  },
};
const originalLoad = Module._load;
Module._load = function stubAccountDeletion(request, ...rest) {
  return STUBS[request] ?? originalLoad.call(this, request, ...rest);
};

globalThis.Deno = {
  env: { get: (name) => globalThis.fakeSecrets[name] },
  serve: (handler) => {
    globalThis.deleteAccountHandler = handler;
  },
};
