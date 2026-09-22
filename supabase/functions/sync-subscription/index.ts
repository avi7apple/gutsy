// Supabase Edge Function: sync-subscription
//
// Why this exists:
//   Before this function, the app wrote subscription_status/subscription_tier/
//   trial fields directly to `user_profiles` from the client (anon key + the
//   user's own session). Postgres RLS on that table only checks row
//   ownership ("auth.uid() = id"), never which columns are touched, so any
//   signed-in user could call the Supabase REST API themselves and set
//   subscription_status: 'active' with zero involvement from RevenueCat,
//   Apple, or Google billing. See supabase/migrations/
//   20260922000000_lock_subscription_columns.sql for the DB-side half of
//   this fix (a trigger that reverts those columns unless the write comes
//   from the service role).
//
//   This function is now the ONLY legitimate way to set those columns. It:
//     1. Resolves the caller from THEIR OWN JWT (never trusts a user id in
//        the request body) — same pattern as delete-account.
//     2. Independently fetches the caller's REAL subscriber record from
//        RevenueCat's REST API using a server-side secret key. This is the
//        part that can't be spoofed by the client.
//     3. Refuses to write subscription_status: 'active' | 'trialing' unless
//        that verified RevenueCat data actually shows a currently-active
//        entitlement for this user.
//     4. Overrides the entitlement-derived fields (product_id, store,
//        current_period_ends_at, original_purchase_date, will_renew) with
//        the server-verified values rather than trusting whatever the
//        client sent for them, closing the "claim a far-future expiry date"
//        angle too.
//     5. Trusts the client for the nuanced trial-vs-full-price
//        classification (is_trial_active, trial_started_at,
//        trial_started_count) and low-stakes fields (has_seen_paywall,
//        price_paid, currency) — that logic already lives in
//        lib/subscription-access.ts and is intentionally NOT duplicated
//        here; duplicating a hundred-plus lines of intro-offer/annual-trial
//        heuristics in a second runtime is how the two drift and break. The
//        one thing this function exists to guarantee is that you cannot
//        claim access without a real entitlement — it is not a full
//        reimplementation of the client's trial-detection logic.
//     6. A demotion (subscription_status: 'inactive' | 'cancelled') is
//        written through without requiring proof of "no entitlement" —
//        a user can only ever affect their own row, so self-demotion isn't
//        a security concern, just self-harm they'd have to go out of their
//        way to cause.
//
// Auth model: identical to delete-account — resolve the caller from the
// ANON-key client using their bearer token, then perform the actual write
// with the SERVICE-ROLE client.
//
// ─────────────────────────────────────────────────────────────────────────
// DEPLOY (do this BEFORE applying the 20260922000000 migration — see that
// migration file's header for why the order matters):
//   1. supabase secrets set REVENUECAT_SECRET_KEY=sk_...
//      (RevenueCat dashboard → Project Settings → API Keys → Secret API key.
//       This is DIFFERENT from the public SDK keys already in .env — never
//       put a secret key in an EXPO_PUBLIC_* variable.)
//   2. supabase secrets set REVENUECAT_ENTITLEMENT_ID=<same value as
//      EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID in .env>
//      (Optional but recommended — without it, the function falls back to
//       "exactly one active entitlement" the same way the client does.)
//   3. supabase functions deploy sync-subscription
//   4. Update lib/subscription-access.ts's updateSubscriptionProfile() to
//      call this function instead of writing the table directly (see the
//      comment left in that file pointing here).
//   5. TEST END TO END before applying the migration: a real sandbox
//      purchase, a trial start, a restore-purchases call, and — with the
//      migration NOT yet applied — confirm this function's writes still
//      match what the old direct-write path produced. Only apply the
//      migration once you've verified this function works correctly.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const REVENUECAT_SECRET_KEY = Deno.env.get("REVENUECAT_SECRET_KEY") ?? "";
const REVENUECAT_ENTITLEMENT_ID = Deno.env.get("REVENUECAT_ENTITLEMENT_ID") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

// The subset of user_profiles columns this function is allowed to touch —
// must stay in sync with the trigger in
// supabase/migrations/20260922000000_lock_subscription_columns.sql.
const WRITABLE_FIELDS = new Set([
  "has_seen_paywall",
  "subscription_tier",
  "subscription_status",
  "is_trial_active",
  "trial_started_at",
  "trial_ends_at",
  "trial_started_count",
  "current_period_ends_at",
  "original_purchase_date",
  "will_renew",
  "cancelled_at",
  "store",
  "product_id",
  "currency",
  "price_paid",
  "revenuecat_app_user_id",
]);

// Fields whose value this function computes from verified RevenueCat data
// rather than trusting the client's claim, whenever a matching entitlement
// was found server-side.
const SERVER_VERIFIED_FIELDS = new Set([
  "product_id",
  "store",
  "current_period_ends_at",
  "original_purchase_date",
  "will_renew",
]);

type RcEntitlement = {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier: string;
  purchase_date: string | null;
};

type RcSubscription = {
  store?: string;
  period_type?: string;
  will_renew?: boolean;
  expires_date?: string | null;
  original_purchase_date?: string | null;
};

type RcSubscriberResponse = {
  subscriber?: {
    entitlements?: Record<string, RcEntitlement>;
    subscriptions?: Record<string, RcSubscription>;
  };
};

function isFutureOrNull(dateStr: string | null | undefined): boolean {
  if (!dateStr) return true; // null expires_date = non-expiring (lifetime/promotional)
  const ms = Date.parse(dateStr);
  return Number.isFinite(ms) && ms > Date.now();
}

async function fetchVerifiedEntitlement(
  appUserId: string,
): Promise<{ entitlement: RcEntitlement; subscription: RcSubscription | null } | null> {
  if (!REVENUECAT_SECRET_KEY) {
    throw new Error("sync-subscription misconfigured: REVENUECAT_SECRET_KEY missing from secrets");
  }

  const res = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
    { headers: { Authorization: `Bearer ${REVENUECAT_SECRET_KEY}` } },
  );

  if (res.status === 404) return null; // no RC subscriber record yet
  if (!res.ok) {
    throw new Error(`RevenueCat subscriber lookup failed: HTTP ${res.status}`);
  }

  const data = (await res.json()) as RcSubscriberResponse;
  const entitlements = data.subscriber?.entitlements ?? {};
  const subscriptions = data.subscriber?.subscriptions ?? {};

  const candidates = Object.entries(entitlements).filter(
    ([, ent]) => isFutureOrNull(ent.expires_date) || isFutureOrNull(ent.grace_period_expires_date),
  );

  let picked: [string, RcEntitlement] | undefined;
  if (REVENUECAT_ENTITLEMENT_ID) {
    picked = candidates.find(([id]) => id === REVENUECAT_ENTITLEMENT_ID);
  }
  // Same fallback the client uses (lib/revenuecat.ts getActiveRevenueCatEntitlement):
  // only trust "the only active entitlement" when there's no ambiguity.
  if (!picked && candidates.length === 1) {
    picked = candidates[0];
  }
  if (!picked) return null;

  const [, entitlement] = picked;
  const subscription = subscriptions[entitlement.product_identifier] ?? null;
  return { entitlement, subscription };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse(
      {
        error:
          "sync-subscription is misconfigured: SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY missing from secrets.",
      },
      500,
    );
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return jsonResponse({ error: "Missing Authorization: Bearer <jwt> header" }, 401);
  }

  // 1. Identify the caller from THEIR token, never from the request body.
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: userErr,
  } = await userClient.auth.getUser();

  if (userErr || !user) {
    return jsonResponse({ error: "Could not authenticate caller", details: userErr?.message }, 401);
  }

  let body: { fields?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const requestedFields = body.fields ?? {};
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(requestedFields)) {
    if (WRITABLE_FIELDS.has(key)) {
      fields[key] = value;
    }
  }

  const claimedStatus = String(fields.subscription_status ?? "").toLowerCase();
  const claimsPaidAccess = claimedStatus === "active" || claimedStatus === "trialing";

  if (claimsPaidAccess) {
    let verified: Awaited<ReturnType<typeof fetchVerifiedEntitlement>>;
    try {
      verified = await fetchVerifiedEntitlement(user.id);
    } catch (e) {
      console.error("[sync-subscription] RevenueCat lookup failed:", e);
      return jsonResponse(
        { error: "Could not verify subscription with RevenueCat — try again shortly." },
        502,
      );
    }

    if (!verified) {
      return jsonResponse(
        {
          error:
            "Refused: no active RevenueCat entitlement found for this account — cannot grant paid access.",
        },
        403,
      );
    }

    // Override entitlement-derived fields with server-verified values rather
    // than trusting the client's claim for them.
    const { entitlement, subscription } = verified;
    if (SERVER_VERIFIED_FIELDS.has("product_id")) {
      fields.product_id = entitlement.product_identifier;
    }
    if (SERVER_VERIFIED_FIELDS.has("current_period_ends_at")) {
      fields.current_period_ends_at = entitlement.expires_date;
    }
    if (SERVER_VERIFIED_FIELDS.has("original_purchase_date")) {
      fields.original_purchase_date =
        subscription?.original_purchase_date ?? entitlement.purchase_date;
    }
    if (subscription) {
      if (SERVER_VERIFIED_FIELDS.has("store") && subscription.store) {
        fields.store = subscription.store.toUpperCase();
      }
      if (SERVER_VERIFIED_FIELDS.has("will_renew") && typeof subscription.will_renew === "boolean") {
        fields.will_renew = subscription.will_renew;
      }
    }
  }

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Guarantee the row exists (mirrors ensureUserProfileRow client-side).
  await adminClient
    .from("user_profiles")
    .upsert({ id: user.id, updated_at: new Date().toISOString() }, { onConflict: "id" });

  const { data, error } = await adminClient
    .from("user_profiles")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return jsonResponse({ error: "Failed to update subscription", details: error.message }, 500);
  }
  if (!data?.id) {
    return jsonResponse({ error: `No user_profiles row updated for ${user.id}` }, 500);
  }

  return jsonResponse({ ok: true });
});
