// Supabase Edge Function: revenuecat-webhook
//
// Keeps user_profiles' subscription columns current without the app being
// open. Before this, they only changed when the app synced, so a trial that
// ended, a renewal, a cancellation or a refund sat stale in the database until
// the user next opened the app.
//
// RevenueCat calls this on every subscription event. The payload is never
// trusted: the function only takes the app user id(s) from it, then asks
// RevenueCat's REST API (server-side secret key) for that user's real state and
// writes that with the service role. A forged call can at most make us refresh
// a user from RevenueCat; it can't grant or remove access by itself.
//
// Auth: the gateway still verifies a JWT (never deploy with --no-verify-jwt),
// so RevenueCat's "Authorization header value" is set to `Bearer <anon key>`
// (the public key already in the app). On top of that, the webhook URL carries
// ?token=<REVENUECAT_WEBHOOK_TOKEN>, a random secret only RevenueCat and this
// function know.
//
// SETUP
//   1. supabase secrets set REVENUECAT_WEBHOOK_TOKEN=<long random string>
//      (REVENUECAT_SECRET_KEY / REVENUECAT_ENTITLEMENT_ID are already set for
//      sync-subscription and are reused.)
//   2. supabase functions deploy revenuecat-webhook
//   3. RevenueCat → Project → Integrations → Webhooks → Add:
//        URL: https://<project>.supabase.co/functions/v1/revenuecat-webhook?token=<same string>
//        Authorization header value: Bearer <SUPABASE anon key>
//        Environment: both (sandbox events are useful while testing)
//   4. Send a test event from that page: it should answer 200.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const REVENUECAT_SECRET_KEY = Deno.env.get("REVENUECAT_SECRET_KEY") ?? "";
const REVENUECAT_ENTITLEMENT_ID = Deno.env.get("REVENUECAT_ENTITLEMENT_ID") ?? "";
const WEBHOOK_TOKEN = Deno.env.get("REVENUECAT_WEBHOOK_TOKEN") ?? "";

// App user ids are Supabase auth ids (lib/revenuecat.ts logInRevenueCatUser).
// Anonymous RevenueCat ids ($RCAnonymousID:…) have no profile row to update.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RcEntitlement = {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier: string;
  purchase_date: string | null;
};

type RcSubscription = {
  store?: string;
  period_type?: string; // "normal" | "trial" | "intro"
  will_renew?: boolean;
  expires_date?: string | null;
  purchase_date?: string | null;
  original_purchase_date?: string | null;
  unsubscribe_detected_at?: string | null;
};

type RcSubscriberResponse = {
  subscriber?: {
    entitlements?: Record<string, RcEntitlement>;
    subscriptions?: Record<string, RcSubscription>;
  };
};

type WebhookBody = {
  event?: {
    type?: string;
    app_user_id?: string;
    original_app_user_id?: string;
    aliases?: string[];
    transferred_from?: string[];
    transferred_to?: string[];
  };
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function isFutureOrNull(dateStr: string | null | undefined): boolean {
  if (!dateStr) return true; // null expires_date = non-expiring
  const ms = Date.parse(dateStr);
  return Number.isFinite(ms) && ms > Date.now();
}

/** The user's live entitlement, null when they have none, or throws when RevenueCat can't say. */
async function fetchEntitlement(
  appUserId: string,
): Promise<{ entitlement: RcEntitlement; subscription: RcSubscription | null } | null> {
  const res = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
    { headers: { Authorization: `Bearer ${REVENUECAT_SECRET_KEY}` } },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`RevenueCat lookup failed: HTTP ${res.status}`);

  const data = (await res.json()) as RcSubscriberResponse;
  const entitlements = data.subscriber?.entitlements ?? {};
  const subscriptions = data.subscriber?.subscriptions ?? {};
  const live = Object.entries(entitlements).filter(
    ([, e]) => isFutureOrNull(e.expires_date) || isFutureOrNull(e.grace_period_expires_date),
  );

  // Same rule as sync-subscription and the app: the named entitlement, else
  // the only live one.
  let picked = REVENUECAT_ENTITLEMENT_ID ? live.find(([id]) => id === REVENUECAT_ENTITLEMENT_ID) : undefined;
  if (!picked && live.length === 1) picked = live[0];
  if (!picked) return null;

  const entitlement = picked[1];
  return { entitlement, subscription: subscriptions[entitlement.product_identifier] ?? null };
}

/** Write RevenueCat's current answer for this user. Mirrors lib/subscription-access.ts promote/demote. */
async function refreshUser(
  admin: ReturnType<typeof createClient>,
  userId: string,
): Promise<"active" | "trialing" | "inactive" | "no_profile"> {
  const { data: existing } = await admin
    .from("user_profiles")
    .select("id, subscription_status, trial_started_count, trial_started_at")
    .eq("id", userId)
    .maybeSingle();
  if (!existing) return "no_profile";

  const verified = await fetchEntitlement(userId);
  const now = new Date().toISOString();
  let fields: Record<string, unknown>;
  let status: "active" | "trialing" | "inactive";

  if (!verified) {
    status = "inactive";
    fields = {
      subscription_tier: "free",
      subscription_status: "inactive",
      is_trial_active: false,
      trial_started_at: null,
      trial_ends_at: null,
      current_period_ends_at: null,
      will_renew: false,
    };
  } else {
    const { entitlement: e, subscription: s } = verified;
    const shared: Record<string, unknown> = {
      has_seen_paywall: true,
      subscription_tier: "premium",
      product_id: e.product_identifier,
      current_period_ends_at: e.expires_date,
      original_purchase_date: s?.original_purchase_date ?? e.purchase_date,
      cancelled_at: s?.unsubscribe_detected_at ?? null,
      revenuecat_app_user_id: userId,
      ...(s?.store ? { store: s.store.toUpperCase() } : {}),
      ...(typeof s?.will_renew === "boolean" ? { will_renew: s.will_renew } : {}),
    };

    if (s?.period_type === "trial") {
      status = "trialing";
      const wasTrialing = existing.subscription_status === "trialing";
      fields = {
        ...shared,
        subscription_status: "trialing",
        is_trial_active: true,
        trial_started_at: existing.trial_started_at ?? s.purchase_date ?? e.purchase_date ?? now,
        trial_ends_at: e.expires_date,
        trial_started_count: (existing.trial_started_count ?? 0) + (wasTrialing ? 0 : 1),
      };
    } else {
      status = "active";
      fields = {
        ...shared,
        subscription_status: "active",
        is_trial_active: false,
        trial_ends_at: null,
      };
    }
  }

  const { error } = await admin
    .from("user_profiles")
    .update({ ...fields, updated_at: now })
    .eq("id", userId);
  if (error) throw new Error(`user_profiles update failed: ${error.message}`);
  return status;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !REVENUECAT_SECRET_KEY || !WEBHOOK_TOKEN) {
    console.error("[revenuecat-webhook] missing secrets");
    return json({ error: "Not configured" }, 500);
  }

  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!sameSecret(token, WEBHOOK_TOKEN)) return json({ error: "Unauthorized" }, 401);

  let body: WebhookBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const event = body.event ?? {};

  // Every id the event touches (a TRANSFER moves access between two users).
  const ids = [
    event.app_user_id,
    event.original_app_user_id,
    ...(event.aliases ?? []),
    ...(event.transferred_from ?? []),
    ...(event.transferred_to ?? []),
  ].filter((id): id is string => typeof id === "string" && UUID_RE.test(id));
  const userIds = [...new Set(ids.map((id) => id.toLowerCase()))].slice(0, 5);

  if (userIds.length === 0) {
    // TEST events and anonymous users: nothing to update, but acknowledge.
    return json({ ok: true, type: event.type ?? null, updated: [] });
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const updated: Record<string, string> = {};
  try {
    for (const id of userIds) updated[id] = await refreshUser(admin, id);
  } catch (e) {
    // Non-2xx makes RevenueCat retry later, which is what we want for a blip.
    console.error("[revenuecat-webhook]", event.type, e);
    return json({ error: "Refresh failed, retry" }, 502);
  }

  console.log("[revenuecat-webhook]", event.type, updated);
  return json({ ok: true, type: event.type ?? null, updated });
});
