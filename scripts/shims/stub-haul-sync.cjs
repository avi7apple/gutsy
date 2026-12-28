// For test-haul-sync.ts: an in-memory account (public.user_hauls) and a signed-in
// user, in place of Supabase. Tests set globalThis.__testUserId and read
// globalThis.__remoteHauls.
const Module = require("module");
const path = require("path");

globalThis.__DEV__ = false; // lib/analytics.ts reads it
globalThis.__remoteHauls = new Map(); // `${userId}:${id}` -> row
globalThis.__testUserId = "user-1";
globalThis.__remoteOnline = true;

const rows = (userId) =>
  [...globalThis.__remoteHauls.entries()]
    .filter(([k]) => k.startsWith(`${userId}:`))
    .map(([, r]) => ({ ...r }));

const remote = {
  async fetchRemoteHauls(userId) {
    return globalThis.__remoteOnline ? rows(userId) : null;
  },
  async uploadHauls(userId, hauls) {
    if (!globalThis.__remoteOnline) return false;
    for (const h of hauls) {
      globalThis.__remoteHauls.set(`${userId}:${h.id}`, {
        id: h.id,
        data: JSON.parse(JSON.stringify(h)),
        updated_at: new Date(Date.parse(h.updatedAt ?? h.createdAt)).toISOString(),
        deleted_at: null,
      });
    }
    return true;
  },
  async markRemoteHaulsDeleted(userId, tombs) {
    if (!globalThis.__remoteOnline) return false;
    for (const t of tombs) {
      const row = globalThis.__remoteHauls.get(`${userId}:${t.id}`);
      if (row) Object.assign(row, { deleted_at: t.deletedAt, updated_at: t.deletedAt });
    }
    return true;
  },
};

const auth = {
  async resolveAuthenticatedUser() {
    if (globalThis.__authHangs) await new Promise(() => {});
    const id = globalThis.__testUserId;
    return { user: id ? { id } : null, error: null };
  },
};

const STUBS = {
  [path.join("lib", "haul", "haul-remote.ts")]: remote,
  [path.join("lib", "auth-session.ts")]: auth,
  [path.join("lib", "local-user.ts")]: { getLocalUserId: async () => globalThis.__testUserId },
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function stubHaulSync(request, parent, isMain, options) {
  const resolved = originalResolve.call(this, request, parent, isMain, options);
  for (const [suffix, stub] of Object.entries(STUBS)) {
    if (resolved.endsWith(path.sep + suffix)) {
      const id = `stub:${suffix}`;
      require.cache[id] ??= { id, filename: id, loaded: true, exports: stub };
      return id;
    }
  }
  return resolved;
};
