/**
 * Where people land after signing in, on a phone that has just reinstalled the app.
 * The server, RevenueCat and the native sign-in modules are stand-ins.
 *
 * Run: npm run test:sign-in-route
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import AsyncStorage from "@react-native-async-storage/async-storage";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Module = require("module");

const state = {
  /** The account's saved answers; "error" = the account can't be read. */
  cloud: null as Record<string, unknown> | null | "error",
  paid: false,
  linked: 0,
};
const read = async () =>
  state.cloud === "error"
    ? { data: null, error: { message: "offline" } }
    : { data: { onboarding: state.cloud, full_name: null }, error: null };
const query = { select: () => query, eq: () => query, single: read, maybeSingle: read, upsert: async () => ({ error: null }) };
const user = { id: "u1", email: "x@example.com", user_metadata: {}, identities: [] };

const STUBS: Record<string, unknown> = {
  "shims/stub-supabase.cjs": { supabase: { from: () => query, auth: { getUser: async () => ({ data: { user } }) } } },
  "shims/stub-subscription-access.cjs": {
    linkRevenueCatSubscriptionForUser: async () => {
      state.linked++;
      return state.paid;
    },
    evaluateSubscriptionAccess: async () => ({ hasPaidAccess: state.paid, profile: null }),
  },
  "lib/notification-service.ts": { notificationService: { cancelCompleteAccountReminder: async () => {} } },
};
const NATIVE = ["expo-apple-authentication", "expo-web-browser", "expo-router"];
const originalLoad = Module._load;
Module._load = function (request: string, parent: unknown, isMain: boolean) {
  if (NATIVE.includes(request)) return { maybeCompleteAuthSession() {}, useRouter() {} };
  let file = "";
  try {
    file = Module._resolveFilename(request, parent, isMain);
  } catch {
    // Not a file: let the normal loader report it.
  }
  for (const [suffix, stub] of Object.entries(STUBS)) if (file.endsWith(`/${suffix}`)) return stub;
  return originalLoad.call(this, request, parent, isMain);
};

const ALL = { goal: "Less bloating", bloating: "Sometimes", allergies: ["none"], sensitivities: ["unsure"], diet: "No preference" };
const NO_ACCOUNT = "/onboarding/welcome?noAccount=1";

(async () => {
  const { finalizePostAuth } = await import("@/lib/auth");
  const progress = await import("@/lib/onboarding-progress");
  const { savePendingPurchase } = await import("@/lib/pending-purchase-storage");
  let failed = 0;

  async function check(
    name: string,
    setup: { cloud: typeof state.cloud; paid: boolean; before?: () => Promise<unknown> },
    expected: string | "throws",
    linked?: number,
  ) {
    await AsyncStorage.clear();
    // Signing in happens on Welcome, so that is the last screen saved.
    await progress.saveOnboardingLastRoute("/onboarding/welcome");
    Object.assign(state, { cloud: setup.cloud, paid: setup.paid, linked: 0 });
    await setup.before?.();
    const opened: string[] = [];
    let threw = false;
    try {
      await finalizePostAuth({ replace: (href: unknown) => void opened.push(String(href)) } as never);
    } catch {
      threw = true;
    }
    try {
      if (expected === "throws") {
        assert.equal(threw, true, "should stop and offer a retry");
        assert.deepEqual(opened, []);
      } else {
        assert.equal(threw, false);
        assert.deepEqual(opened, [expected]);
      }
      if (linked !== undefined) assert.equal(state.linked, linked, "subscription links");
      // Home sends away anyone this is false for: opening it would bounce them.
      if (expected === "/(tabs)") assert.equal(await progress.userHasCompletedQuestionnaire(user.id), true, "Home keeps them");
      console.log(`PASS  ${name} → ${expected}`);
    } catch (err) {
      failed++;
      console.log(`FAIL  ${name}: opened ${JSON.stringify(opened)}, threw ${threw} (${(err as Error).message})`);
    }
  }

  await check("paid customer, all answers", { cloud: ALL, paid: true }, "/(tabs)");
  await check("wrong button: new empty account, subscription on the phone", { cloud: {}, paid: true }, NO_ACCOUNT, 0);
  await check("wrong button: no saved row", { cloud: null, paid: false }, NO_ACCOUNT, 0);
  await check("the account can't be read", { cloud: "error", paid: true }, "throws", 0);
  await check("paid, stopped after two questions", { cloud: { goal: ALL.goal, bloating: ALL.bloating }, paid: true }, "/onboarding/allergies");
  await check("not paid, stopped after two questions", { cloud: { goal: ALL.goal, bloating: ALL.bloating }, paid: false }, "/onboarding/allergies");
  await check(
    "just bought before making the account",
    { cloud: null, paid: true, before: () => savePendingPurchase({} as never, null as never) },
    "/onboarding/goal",
    1,
  );
  await check("not paid, all answers", { cloud: ALL, paid: false }, "/try-free");

  await AsyncStorage.clear();
  state.cloud = { goal: ALL.goal };
  assert.equal((await progress.loadAccountAnswers(user.id)).inAccount, true);
  state.cloud = {};
  // Answers left on the phone don't make an empty account look real.
  const left = await progress.loadAccountAnswers(user.id);
  assert.equal(left.inAccount, false);
  assert.equal(left.answers.goal, ALL.goal);
  console.log("PASS  answers left on the phone don't count as an account");

  // Reopening the app while signed in to an account.
  async function reopen(name: string, cloud: typeof state.cloud, lastRoute: string, expected: string) {
    await AsyncStorage.clear();
    await progress.saveOnboardingLastRoute(lastRoute);
    state.cloud = cloud;
    const got = await progress.resolveOnboardingResumeRoute(user.id);
    if (got !== expected) failed++;
    console.log(`${got === expected ? "PASS" : "FAIL"}  reopen: ${name} → ${got}`);
  }
  await reopen("empty account, last on Welcome", {}, "/onboarding/welcome", NO_ACCOUNT);
  await reopen("offline: never claims there's no account", "error", "/onboarding/welcome", "/onboarding/welcome");
  await reopen("chose to set up a new account", {}, "/onboarding/problem-hook", "/onboarding/problem-hook");
  await reopen("answers in the account", ALL, "/onboarding/welcome", "/onboarding/building-profile");

  // A Modal here gets stuck, invisible, over the buttons when Google's window closes.
  const welcome = readFileSync("app/onboarding/welcome.tsx", "utf8");
  assert.doesNotMatch(welcome, /<Modal\b/, "Welcome must draw its sheets in the screen, not in a Modal");
  console.log("PASS  Welcome doesn't use a Modal");

  console.log(failed ? `\n${failed} failed` : "\nAll checks passed.");
  process.exit(failed ? 1 : 0);
})();
