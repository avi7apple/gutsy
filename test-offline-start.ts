/**
 * Opening the app without a connection keeps people signed in, and a refusal from
 * the server still signs them out. Uses the real sign-in library; only the network,
 * RevenueCat and the native modules are stand-ins.
 *
 * Run: npm run test:offline-start
 */
import assert from "node:assert/strict";
import AsyncStorage from "@react-native-async-storage/async-storage";

process.env.EXPO_PUBLIC_SUPABASE_URL = "https://pretend.supabase.co";
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "pretend";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Module = require("module");

const phone = { subscribed: false };
const STUBS: Record<string, unknown> = {
  "lib/revenuecat.ts": {
    isRevenueCatSupported: () => true,
    logInRevenueCatUser: async () => null,
    logOutRevenueCatUser: async () => {},
    getRevenueCatCustomerInfo: async () => phone,
    getActiveRevenueCatEntitlement: (info: typeof phone | null) => (info?.subscribed ? {} : null),
  },
  "lib/notification-service.ts": { notificationService: {} },
  "lib/analytics.ts": {},
  "lib/analytics-identity.ts": {},
};
const originalLoad = Module._load;
Module._load = function (request: string, parent: unknown, isMain: boolean) {
  if (request === "react-native-url-polyfill/auto") return {}; // Node has URL.
  let file = "";
  try {
    file = Module._resolveFilename(request, parent, isMain);
  } catch {
    // Not a file: let the normal loader report it.
  }
  for (const [suffix, stub] of Object.entries(STUBS)) if (file.endsWith(`/${suffix}`)) return stub;
  return originalLoad.call(this, request, parent, isMain);
};

type Network = "offline" | "hanging" | "down" | "refuses" | "online";
let network: Network = "online";
const user = { id: "u1", email: "x@example.com" };
const now = () => Math.floor(Date.now() / 1000);
const session = (secondsLeft: number, token = "old") => ({
  access_token: token,
  refresh_token: `refresh-${token}`,
  token_type: "bearer",
  expires_in: 3600,
  expires_at: now() + secondsLeft,
  user,
});
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  // The words iOS uses in airplane mode.
  if (network === "offline") throw new Error("fetch failed: The Internet connection appears to be offline.");
  if (network === "hanging") return new Promise(() => {});
  if (network === "down") return json({ message: "unavailable" }, 502);
  if (url.includes("/token")) {
    return network === "refuses"
      ? json({ error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" }, 400)
      : json(session(3600, "new"));
  }
  if (url.includes("/auth/v1/user")) return json(user);
  return json({ subscription_status: "active" });
}) as typeof fetch;

const KEY = "sb-pretend-auth-token";
const HOUR_OLD = -7200;

/** A cold start: the app's modules are loaded again, reading what the phone has saved. */
async function open(state: { network: Network; secondsLeft: number | null }) {
  for (const file of Object.keys(require.cache)) if (!file.includes("node_modules")) if (/\/lib\//.test(file)) delete require.cache[file];
  network = state.network;
  if (state.secondsLeft === null) await AsyncStorage.removeItem(KEY);
  else await AsyncStorage.setItem(KEY, JSON.stringify(session(state.secondsLeft)));
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { supabase } = require("./lib/supabase") as typeof import("@/lib/supabase");
  const { resolveAuthenticatedUser } = require("./lib/auth-session") as typeof import("@/lib/auth-session");
  const access = require("./lib/subscription-access") as typeof import("@/lib/subscription-access");
  /* eslint-enable @typescript-eslint/no-require-imports */
  const started = Date.now();
  const { user: found } = await resolveAuthenticatedUser();
  return { supabase, access, signedIn: found?.id === user.id, ms: Date.now() - started };
}
const saved = async () => Boolean(await AsyncStorage.getItem(KEY));

(async () => {
  let failed = 0;
  async function check(name: string, run: () => Promise<void>) {
    await AsyncStorage.clear();
    phone.subscribed = false;
    try {
      await run();
      console.log(`  ok    ${name}`);
    } catch (e) {
      failed++;
      console.log(`  FAIL  ${name}\n        ${(e as Error).message.split("\n")[0]}`);
    }
  }

  for (const [label, secondsLeft] of [["recent", 3000], ["old", HOUR_OLD]] as const) {
    await check(`offline, ${label} sign-in: stays signed in, at once`, async () => {
      const app = await open({ network: "offline", secondsLeft });
      assert.equal(app.signedIn, true, "shown as signed out");
      assert.equal(await saved(), true, "the sign-in was deleted");
      assert.ok(app.ms < 1500, `took ${app.ms} ms`);
      const { data } = await app.supabase.auth.getUser();
      assert.equal(data.user?.id, user.id, "getUser says signed out");
    });
    await check(`server down, ${label} sign-in: stays signed in`, async () => {
      assert.equal((await open({ network: "down", secondsLeft })).signedIn, true);
      assert.equal(await saved(), true, "the sign-in was deleted");
    });
  }

  await check("weak signal, old sign-in: opens within 15 seconds, signed in", async () => {
    const app = await open({ network: "hanging", secondsLeft: HOUR_OLD });
    assert.equal(app.signedIn, true);
    assert.ok(app.ms < 15_000, `took ${app.ms} ms`);
  });

  await check("connection returns: the sign-in is renewed and used", async () => {
    const app = await open({ network: "offline", secondsLeft: HOUR_OLD });
    network = "online";
    let token = "";
    for (let i = 0; i < 40 && token !== "new"; i++) {
      await new Promise((r) => setTimeout(r, 500));
      token = (await app.supabase.auth.getSession()).data.session?.access_token ?? "";
    }
    assert.equal(token, "new");
  });

  await check("the server refuses the sign-in: signed out", async () => {
    assert.equal((await open({ network: "refuses", secondsLeft: HOUR_OLD })).signedIn, false);
    assert.equal(await saved(), false, "a dead sign-in was kept");
  });

  await check("signed out, offline: still signed out", async () => {
    assert.equal((await open({ network: "offline", secondsLeft: null })).signedIn, false);
  });

  await check("signing out offline works", async () => {
    const app = await open({ network: "offline", secondsLeft: HOUR_OLD });
    await app.supabase.auth.signOut({ scope: "local" });
    assert.equal(await saved(), false);
    assert.equal((await app.supabase.auth.getSession()).data.session, null);
  });

  await check("offline access: RevenueCat's copy on the phone counts", async () => {
    const app = await open({ network: "offline", secondsLeft: 3000 });
    phone.subscribed = true;
    const access = await app.access.evaluateSubscriptionAccess(user.id);
    assert.deepEqual([access.hasPaidAccess, access.offline], [true, true]);
  });

  await check("offline access: the last check counts for a day, for that person only", async () => {
    const cache = (userId: string, hoursAgo: number) =>
      AsyncStorage.setItem(
        "gutsy_paid_access_v1",
        JSON.stringify({ userId, hasPaidAccess: true, checkedAt: Date.now() - hoursAgo * 3_600_000 }),
      );
    for (const [userId, hoursAgo, expected] of [[user.id, 2, true], [user.id, 30, false], ["someone else", 2, false]] as const) {
      await cache(userId, hoursAgo);
      const app = await open({ network: "offline", secondsLeft: 3000 });
      assert.equal(await app.access.isKnownPaidOffline(user.id), expected, `${userId}, ${hoursAgo} hours ago`);
    }
  });

  await check("offline, no known subscription: not let in", async () => {
    const app = await open({ network: "offline", secondsLeft: 3000 });
    await assert.rejects(app.access.evaluateSubscriptionAccess(user.id));
  });

  console.log(failed ? `\n${failed} failed` : "\nAll passed");
  process.exit(failed ? 1 : 0);
})();
