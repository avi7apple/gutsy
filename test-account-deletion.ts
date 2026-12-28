/**
 * Deleting an account, from the button to the server, with Apple and Supabase faked:
 * the app's own code calls the real delete-account function, which calls a fake Apple.
 *
 * Run: npm run test:account-deletion
 */
import assert from "node:assert/strict";
import { generateKeyPairSync, verify, type KeyObject } from "node:crypto";
import { deleteAccount } from "@/lib/account-deletion";
import type { AppleRevocation } from "./supabase/functions/delete-account/apple-revoke";

const g = globalThis as any;
const reactNative = require("react-native");
const { supabase } = require("@/lib/supabase");

// A throwaway key made for this run; Apple's real key never comes near the repo.
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }) as string;
const SECRETS = {
  SUPABASE_URL: "https://test.invalid",
  SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  APPLE_TEAM_ID: "TEAM123456",
  APPLE_KEY_ID: "KEY1234567",
  APPLE_PRIVATE_KEY: pem,
};

const appleUser = { id: "u1", identities: [{ provider: "apple", id: "apple-sub", identity_data: { sub: "apple-sub" } }] };
const googleUser = { id: "u2", identities: [{ provider: "google", id: "google-sub", identity_data: { sub: "google-sub" } }] };
const emailUser = { id: "u3", identities: [{ provider: "email", id: "u3", identity_data: { sub: "u3" } }] };

/** What happened during one run, in order. */
let events: string[] = [];
let logs: string[] = [];
let appleCalls: { path: string; fields: Record<string, string> }[] = [];

interface Setup {
  user: any;
  sheet?: () => Promise<any>;
  /** The person's answer when asked whether to delete without Apple. */
  answer?: "Go back" | "Delete anyway";
  secrets?: Record<string, string | undefined>;
  token?: () => Response;
  revoke?: (attempt: number) => Response;
  deleteFails?: boolean;
  oldServer?: boolean;
}

const idToken = (sub: string) =>
  ["{}", JSON.stringify({ sub, name: "Zoë" }), "sig"].map((part) => Buffer.from(part).toString("base64url")).join(".");
const tokenReply = (sub = "apple-sub") =>
  Response.json({ access_token: "access", refresh_token: "refresh", id_token: idToken(sub) });
const sheetOk = (user = "apple-sub") => async () => ({ user, authorizationCode: "one-time-code", identityToken: "x" });
const sheetFails = (code: string) => async () => {
  throw Object.assign(new Error("sheet"), { code });
};

async function run(setup: Setup) {
  events = [];
  logs = [];
  appleCalls = [];
  let revokeAttempts = 0;
  g.fakeSecrets = { ...SECRETS, ...setup.secrets };

  reactNative.Platform.OS = "ios";
  reactNative.Alert = {
    alert: (title: string, _message: string, buttons: any[]) => {
      events.push(`asked: ${title}`);
      buttons.find((button) => button.text === setup.answer)!.onPress();
    },
  };
  g.fakeAppleSheet = () => {
    events.push("apple sheet");
    return (setup.sheet ?? sheetOk())();
  };

  g.fakeSupabaseServer = () => ({
    auth: {
      getUser: async () => ({ data: { user: setup.user }, error: null }),
      admin: {
        deleteUser: async () => {
          if (setup.deleteFails) return { error: { message: "database down" } };
          events.push("account deleted");
          return { error: null };
        },
      },
    },
    storage: { from: () => ({ list: async () => ({ data: [], error: null }) }) },
    from: () => ({ delete: () => ({ eq: async () => ({}) }) }),
  });

  g.fetch = async (url: string, init: any) => {
    const path = new URL(url).pathname;
    assert.equal(new URL(url).origin, "https://appleid.apple.com");
    appleCalls.push({ path, fields: Object.fromEntries(new URLSearchParams(init.body)) });
    events.push(path);
    return path === "/auth/token"
      ? (setup.token ?? tokenReply)()
      : (setup.revoke ?? (() => new Response(null, { status: 200 })))(++revokeAttempts);
  };

  supabase.auth.getUser = async () => ({ data: { user: setup.user } });
  supabase.functions = {
    invoke: async (name: string, options: any) => {
      assert.equal(name, "delete-account");
      const response: Response = await g.deleteAccountHandler(
        new Request("https://test.invalid/delete-account", {
          method: "POST",
          headers: { Authorization: "Bearer token" },
          body: JSON.stringify(options.body),
        }),
      );
      const data = await response.json();
      if (setup.oldServer) delete data.apple;
      return response.ok ? { data, error: null } : { data: null, error: new Error(`status ${response.status}`) };
    },
  };

  const original = console.error;
  console.error = (...args) => logs.push(args.join(" "));
  try {
    return await deleteAccount();
  } catch (error) {
    return `threw: ${(error as Error).message}`;
  } finally {
    console.error = original;
  }
}

function checkClientSecret(jwt: string, key: KeyObject) {
  const [header, payload, signature] = jwt.split(".");
  const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
  assert.deepEqual(read(header), { alg: "ES256", kid: "KEY1234567" });
  const claims = read(payload);
  assert.equal(claims.iss, "TEAM123456");
  assert.equal(claims.sub, "com.gutsyai.app");
  assert.equal(claims.aud, "https://appleid.apple.com");
  assert.equal(claims.exp - claims.iat, 300);
  assert.ok(Math.abs(claims.iat - Date.now() / 1000) < 5);
  assert.ok(
    verify("sha256", Buffer.from(`${header}.${payload}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")),
    "signature matches the key",
  );
}

let failed = 0;
async function check(name: string, test: () => Promise<void>) {
  try {
    await test();
    // Whatever went wrong, no code, token or key may reach the logs.
    assert.doesNotMatch(logs.join("\n"), /one-time-code|refresh"|access"|PRIVATE KEY-/);
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${(error as Error).message}`);
  }
}

const FULL = ["apple sheet", "account deleted", "/auth/token", "/auth/revoke"];

(async () => {
  // Plain require: the type checker doesn't know Deno, so it must not follow this one.
  g.fakeSecrets = SECRETS;
  require("./supabase/functions/delete-account/index");

  await check("Apple account: deleted and revoked", async () => {
    assert.equal(await run({ user: appleUser }), "deleted");
    assert.deepEqual(events, FULL);
    const [exchange, revoke] = appleCalls;
    assert.equal(exchange.fields.code, "one-time-code");
    assert.equal(exchange.fields.grant_type, "authorization_code");
    assert.equal(exchange.fields.client_id, "com.gutsyai.app");
    assert.equal(revoke.fields.token, "refresh");
    assert.equal(revoke.fields.token_type_hint, "refresh_token");
    checkClientSecret(exchange.fields.client_secret, publicKey);
  });

  await check("key pasted with lost or escaped line breaks still works", async () => {
    for (const mangled of [pem.replace(/\n/g, "\\n"), pem.replace(/\n/g, ""), pem.replace(/\n/g, "\r\n")]) {
      assert.equal(await run({ user: appleUser, secrets: { APPLE_PRIVATE_KEY: mangled } }), "deleted");
    }
  });

  for (const [name, user] of [["Google", googleUser], ["email", emailUser]] as const) {
    await check(`${name} account: no Apple sheet, no Apple calls`, async () => {
      assert.equal(await run({ user }), "deleted");
      assert.deepEqual(events, ["account deleted"]);
    });
  }

  await check("Apple sheet cancelled, then Go back: nothing deleted", async () => {
    assert.equal(await run({ user: appleUser, sheet: sheetFails("ERR_REQUEST_CANCELED"), answer: "Go back" }), "kept");
    assert.deepEqual(events, ["apple sheet", "asked: Apple didn't confirm"]);
  });

  await check("Apple sheet cancelled, then Delete anyway: deleted, still linked", async () => {
    const setup = { user: appleUser, sheet: sheetFails("ERR_REQUEST_CANCELED"), answer: "Delete anyway" } as const;
    assert.equal(await run(setup), "deleted_apple_linked");
    assert.deepEqual(events, ["apple sheet", "asked: Apple didn't confirm", "account deleted"]);
  });

  await check("Apple sheet fails: deletion still possible", async () => {
    const setup = { user: appleUser, sheet: sheetFails("ERR_REQUEST_FAILED"), answer: "Delete anyway" } as const;
    assert.equal(await run(setup), "deleted_apple_linked");
  });

  await check("a different Apple Account on the phone: asks, never sends its code", async () => {
    const setup = { user: appleUser, sheet: sheetOk("someone-else"), answer: "Delete anyway" } as const;
    assert.equal(await run(setup), "deleted_apple_linked");
    assert.deepEqual(events, ["apple sheet", "asked: Different Apple Account", "account deleted"]);
  });

  await check("server: a code that belongs to someone else revokes nothing", async () => {
    assert.equal(await run({ user: appleUser, token: () => tokenReply("someone-else") }), "deleted_apple_linked");
    assert.deepEqual(events, FULL.slice(0, 3));
  });

  await check("Apple rejects the code: still deleted", async () => {
    const token = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    assert.equal(await run({ user: appleUser, token }), "deleted_apple_linked");
    assert.match(logs.join(), /400 invalid_grant/);
  });

  await check("Apple is down or times out: still deleted", async () => {
    const down = () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    assert.equal(await run({ user: appleUser, token: down }), "deleted_apple_linked");
    assert.equal(await run({ user: appleUser, revoke: down }), "deleted_apple_linked");
    assert.equal(await run({ user: appleUser, token: () => new Response("<html>", { status: 503 }) }), "deleted_apple_linked");
    assert.equal(await run({ user: appleUser, token: () => new Response("<html>") }), "deleted_apple_linked");
  });

  await check("a hiccup while revoking is tried once more", async () => {
    const revoke = (attempt: number) => new Response(null, { status: attempt === 1 ? 503 : 200 });
    assert.equal(await run({ user: appleUser, revoke }), "deleted");
    assert.equal(appleCalls.length, 3);
  });

  await check("Apple refuses to revoke: still deleted, not tried again", async () => {
    const revoke = () => Response.json({ error: "invalid_client" }, { status: 400 });
    assert.equal(await run({ user: appleUser, revoke }), "deleted_apple_linked");
    assert.equal(appleCalls.length, 2);
  });

  await check("secrets not set, or a broken key: still deleted", async () => {
    assert.equal(await run({ user: appleUser, secrets: { APPLE_PRIVATE_KEY: undefined } }), "deleted_apple_linked");
    assert.equal(await run({ user: appleUser, secrets: { APPLE_PRIVATE_KEY: "nonsense" } }), "deleted_apple_linked");
    assert.equal(appleCalls.length, 0);
  });

  await check("deletion fails on our side: Apple is left alone", async () => {
    assert.equal(await run({ user: appleUser, deleteFails: true }), "threw: status 500");
    assert.deepEqual(events, ["apple sheet"]);
  });

  await check("server not updated yet: deleted, manual steps shown", async () => {
    assert.equal(await run({ user: appleUser, oldServer: true }), "deleted_apple_linked");
  });

  await check("older app that sends no body still deletes", async () => {
    await run({ user: appleUser });
    events = [];
    const response: Response = await g.deleteAccountHandler(
      new Request("https://test.invalid/delete-account", { method: "POST", headers: { Authorization: "Bearer token" } }),
    );
    const expected: AppleRevocation = "not_revoked";
    assert.equal((await response.json()).apple, expected);
    assert.deepEqual(events, ["account deleted"]);
  });

  console.log(failed ? `\n${failed} failed` : "\nAll passed");
  process.exit(failed ? 1 : 0);
})();
