/**
 * Where a signed-out user lands after quitting the app mid-funnel:
 * the exact onboarding screen they left, until they reach the paywall section;
 * from then on, always the paywall.
 *
 * Run: npx tsx -r ./scripts/shims/mock-native.cjs -r ./scripts/shims/stub-app-services.cjs test-onboarding-resume.ts
 */
import assert from "node:assert/strict";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  clearOnboardingProgress,
  markOnboardingQuestionnaireComplete,
  resolveIncompleteOnboardingRoute,
  saveOnboardingLastRoute,
  startNewOnboardingRun,
} from "@/lib/onboarding-progress";
import {
  clearOnboardingProfile,
  saveOnboardingAllergies,
  saveOnboardingBloating,
  saveOnboardingDiet,
  saveOnboardingGoal,
  saveOnboardingSensitivities,
} from "@/lib/onboarding-storage";
import { markDeviceHasSignedIn, saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";

let failed = 0;
async function check(name: string, setup: () => Promise<void>, expected: string) {
  await AsyncStorage.clear();
  await setup();
  const got = await resolveIncompleteOnboardingRoute();
  try {
    assert.equal(got, expected);
    console.log(`PASS  ${name} → ${got}`);
  } catch {
    failed++;
    console.log(`FAIL  ${name}: got ${got}, expected ${expected}`);
  }
}

async function answerAll() {
  await saveOnboardingGoal("Fix my gut");
  await saveOnboardingBloating("Sometimes");
  await saveOnboardingAllergies(["none"]);
  await saveOnboardingSensitivities(["none"]);
  await saveOnboardingDiet("No restrictions");
  await markOnboardingQuestionnaireComplete();
}

(async () => {
  await check("fresh install", async () => {}, "/onboarding/welcome");
  await check("quit on the sample scan", () => saveOnboardingLastRoute("/onboarding/problem-hook"), "/onboarding/problem-hook");
  await check("quit on goal, nothing answered", () => saveOnboardingLastRoute("/onboarding/goal"), "/onboarding/goal");
  await check(
    "quit on allergies after goal + bloating",
    async () => {
      await saveOnboardingGoal("Fix my gut");
      await saveOnboardingBloating("Sometimes");
      await saveOnboardingLastRoute("/onboarding/allergies");
    },
    "/onboarding/allergies",
  );
  await check(
    "quit on the country question after triggers",
    async () => {
      await saveOnboardingGoal("Fix my gut");
      await saveOnboardingBloating("Sometimes");
      await saveOnboardingAllergies(["none"]);
      await saveOnboardingSensitivities(["none"]);
      await saveOnboardingLastRoute("/onboarding/country");
    },
    "/onboarding/country",
  );
  await check(
    "new run with an old diet answer, quit on the country question",
    async () => {
      await answerAll();
      await startNewOnboardingRun();
      await saveOnboardingLastRoute("/onboarding/country");
    },
    "/onboarding/country",
  );
  await check(
    "finished before the country question existed: not sent back to it",
    async () => {
      await answerAll();
      await saveOnboardingLastRoute("/onboarding/your-swap");
    },
    "/onboarding/your-swap",
  );
  await check(
    "quit on diet with no country answer (older build): stays on diet",
    async () => {
      await saveOnboardingGoal("Fix my gut");
      await saveOnboardingBloating("Sometimes");
      await saveOnboardingAllergies(["none"]);
      await saveOnboardingSensitivities(["none"]);
      await saveOnboardingLastRoute("/onboarding/diet");
    },
    "/onboarding/diet",
  );
  await check(
    "saved screen needs a missing answer → first unanswered question",
    async () => {
      await saveOnboardingGoal("Fix my gut");
      await saveOnboardingLastRoute("/onboarding/triggers");
    },
    "/onboarding/bloating",
  );
  for (const route of ["/onboarding/building-profile", "/onboarding/gut-score", "/onboarding/your-swap", "/onboarding/scan"]) {
    await check(
      `quit on ${route.split("/").pop()} after all questions`,
      async () => {
        await answerAll();
        await saveOnboardingLastRoute(route);
      },
      route,
    );
  }
  await check(
    "went back to goal after finishing the questions",
    async () => {
      await answerAll();
      await saveOnboardingLastRoute("/onboarding/goal");
    },
    "/onboarding/goal",
  );
  await check(
    "quit on the trial screen",
    async () => {
      await answerAll();
      await saveOnboardingLastRoute("/onboarding/your-swap");
      await saveLocalPaywallFunnelStep("try_free");
    },
    "/try-free",
  );
  await check(
    "quit on the trial timeline (paywall)",
    async () => {
      await answerAll();
      await saveLocalPaywallFunnelStep("try_free");
      await saveLocalPaywallFunnelStep("trial_timeline");
    },
    "/trial-timeline",
  );
  await check(
    "paid, then quit before creating the account",
    async () => {
      await answerAll();
      await saveLocalPaywallFunnelStep("create_account");
    },
    "/create-account",
  );
  await check(
    "older build: funnel step + finished questions, no marker",
    async () => {
      await answerAll();
      await AsyncStorage.setItem("gutsy:paywall_funnel_step", "trial_timeline");
    },
    "/trial-timeline",
  );
  await check(
    "leftovers from an earlier run, then Get started and quit on goal",
    async () => {
      await answerAll();
      await saveLocalPaywallFunnelStep("trial_timeline");
      await startNewOnboardingRun();
      await saveOnboardingLastRoute("/onboarding/welcome");
      await saveOnboardingLastRoute("/onboarding/goal");
    },
    "/onboarding/goal",
  );
  await check(
    "signed out, then a new run quits on allergies",
    async () => {
      await answerAll();
      await saveLocalPaywallFunnelStep("trial_timeline");
      await markDeviceHasSignedIn();
      // sign-out
      await clearOnboardingProfile();
      await clearOnboardingProgress();
      await startNewOnboardingRun();
      await saveOnboardingGoal("Fix my gut");
      await saveOnboardingBloating("Sometimes");
      await saveOnboardingLastRoute("/onboarding/allergies");
    },
    "/onboarding/allergies",
  );

  console.log(failed ? `\n${failed} failed` : "\nAll checks passed.");
  process.exit(failed ? 1 : 0);
})();
