// Supabase Edge Function: groq-proxy
//
// Why this exists:
//   The app used to call Groq straight from the phone with
//   EXPO_PUBLIC_GROQ_API_KEY, which ships inside the app bundle — anyone could
//   pull the key out of a build and spend on it. Now the key lives only here
//   (Supabase secret GROQ_API_KEY) and the app sends its chat-completion
//   requests to this function, which forwards them to Groq unchanged and
//   returns Groq's JSON as-is (so the app's parsing didn't change).
//
// Who is calling (no extra auth round trip):
//   The Supabase gateway verifies the JWT in `Authorization` BEFORE this code
//   runs (verify_jwt is on by default — never deploy with --no-verify-jwt).
//   So the payload can be read without re-verifying:
//     - role "authenticated" → a signed-in user; limited per account.
//     - role "anon"          → pre-signup (the onboarding scan) carrying only the
//                              public anon key; limited per device IP, tighter.
//
// Abuse limits:
//   - Only the models the app uses; max_tokens / temperature clamped; body size capped.
//   - Per-minute and per-day counters in Postgres (groq_rate_limit_hit, see
//     migrations/20261126000000_groq_rate_limits.sql). The check runs in
//     parallel with the Groq call, so it adds no latency; an over-limit request
//     is aborted and gets a 429. If the counter itself fails, the request is
//     allowed (a DB hiccup shouldn't break scanning).
//
// Logs: one `ai_call` line per provider call with the app's `feature` label
// (e.g. "scan_explain", "photo_frame"), so token use per feature can be summed.
//
// Deploy:
//   supabase secrets set GROQ_API_KEY=gsk_...      (may already be set from analyze-scan)
//   supabase db push                               (creates the counter table + function)
//   supabase functions deploy groq-proxy

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

// Azure OpenAI (Microsoft Foundry). When these three secrets are set, every call
// goes to Azure instead of Groq — the app doesn't change. The app still sends its
// old Groq model names; they're mapped to Azure deployments here.
//   AZURE_OPENAI_ENDPOINT    https://<resource>.openai.azure.com
//   AZURE_OPENAI_API_KEY     the resource's Key 1
//   AZURE_OPENAI_DEPLOYMENT  deployment name for text calls (e.g. gpt-6-luna)
// Optional:
//   AZURE_OPENAI_VISION_DEPLOYMENT  deployment for image calls (defaults to the one above)
//   AZURE_OPENAI_REASONING_EFFORT   none | minimal | low … (default none: fastest, cheapest).
//                                   "off" omits it — for non-reasoning models (gpt-4.1-*, gpt-4o-mini).
const AZURE_ENDPOINT = (Deno.env.get("AZURE_OPENAI_ENDPOINT") ?? "").replace(/\/+$/, "");
const AZURE_API_KEY = Deno.env.get("AZURE_OPENAI_API_KEY") ?? "";
const AZURE_TEXT_DEPLOYMENT = Deno.env.get("AZURE_OPENAI_DEPLOYMENT") ?? "";
const AZURE_VISION_DEPLOYMENT = Deno.env.get("AZURE_OPENAI_VISION_DEPLOYMENT") || AZURE_TEXT_DEPLOYMENT;
const AZURE_REASONING_EFFORT = Deno.env.get("AZURE_OPENAI_REASONING_EFFORT") || "none";
const AZURE_READY = !!(AZURE_ENDPOINT && AZURE_API_KEY && AZURE_TEXT_DEPLOYMENT);

// Any OpenAI-compatible provider (Alibaba Qwen, Mistral, DeepSeek, …), Bearer-key auth.
//   AI_COMPAT_BASE_URL       e.g. https://<workspace>.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1
//   AI_COMPAT_API_KEY        the provider's API key
//   AI_COMPAT_MODEL          model for text calls (e.g. qwen3.7-flash)
// Optional:
//   AI_COMPAT_VISION_MODEL   model for image calls (defaults to the one above)
//   AI_COMPAT_EXTRA_BODY     JSON merged into every request, e.g. {"enable_thinking": false} for Qwen
const COMPAT_BASE_URL = (Deno.env.get("AI_COMPAT_BASE_URL") ?? "").replace(/\/+$/, "");
const COMPAT_API_KEY = Deno.env.get("AI_COMPAT_API_KEY") ?? "";
const COMPAT_TEXT_MODEL = Deno.env.get("AI_COMPAT_MODEL") ?? "";
const COMPAT_VISION_MODEL = Deno.env.get("AI_COMPAT_VISION_MODEL") || COMPAT_TEXT_MODEL;
const COMPAT_EXTRA_BODY: Record<string, unknown> = (() => {
  try {
    const parsed = JSON.parse(Deno.env.get("AI_COMPAT_EXTRA_BODY") || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    console.warn("[proxy] AI_COMPAT_EXTRA_BODY is not valid JSON — ignored");
    return {};
  }
})();
const COMPAT_READY = !!(COMPAT_BASE_URL && COMPAT_API_KEY && COMPAT_TEXT_MODEL);

// AI_PROVIDER = azure | compat | groq picks one explicitly; otherwise the first configured wins.
const PROVIDER: "azure" | "compat" | "groq" = (() => {
  const wanted = (Deno.env.get("AI_PROVIDER") ?? "").toLowerCase();
  if (wanted === "azure" && AZURE_READY) return "azure";
  if (wanted === "compat" && COMPAT_READY) return "compat";
  if (wanted === "groq") return "groq";
  if (AZURE_READY) return "azure";
  if (COMPAT_READY) return "compat";
  return "groq";
})();
const USE_AZURE = PROVIDER === "azure";

const VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const TEXT_MODEL = "llama-3.1-8b-instant";
const ALLOWED_MODELS = new Set([VISION_MODEL, TEXT_MODEL]);

type Upstream = {
  provider: "azure" | "compat" | "groq";
  url: string;
  headers: Record<string, string>;
  body: string;
  model: string;
};

/** Build the provider request. Only fields the app uses are forwarded. */
function buildUpstream(model: string, messages: unknown[], maxTokens: number, temperature: number): Upstream {
  if (USE_AZURE) {
    const deployment = model === VISION_MODEL ? AZURE_VISION_DEPLOYMENT : AZURE_TEXT_DEPLOYMENT;
    return {
      provider: "azure",
      url: `${AZURE_ENDPOINT}/openai/v1/chat/completions`,
      headers: { "Content-Type": "application/json", "api-key": AZURE_API_KEY },
      // GPT-5/6 models take max_completion_tokens and a reasoning effort, not
      // max_tokens/temperature (sampling settings aren't accepted on reasoning models).
      body: JSON.stringify({
        model: deployment,
        messages,
        max_completion_tokens: maxTokens,
        ...(AZURE_REASONING_EFFORT === "off" ? {} : { reasoning_effort: AZURE_REASONING_EFFORT }),
      }),
      model: deployment,
    };
  }
  if (PROVIDER === "compat") {
    const compatModel = model === VISION_MODEL ? COMPAT_VISION_MODEL : COMPAT_TEXT_MODEL;
    return {
      provider: "compat",
      url: `${COMPAT_BASE_URL}/chat/completions`,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${COMPAT_API_KEY}` },
      // Extra fields first, so they can never override the model, messages or caps.
      body: JSON.stringify({ ...COMPAT_EXTRA_BODY, model: compatModel, messages, max_tokens: maxTokens, temperature }),
      model: compatModel,
    };
  }
  return {
    provider: "groq",
    url: GROQ_CHAT_URL,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_API_KEY}` },
    body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature }),
    model,
  };
}

/** Token counts only — never prompt or reply text (it can hold users' health details). */
function logUsage(up: Upstream, feature: string, status: number, ms: number, responseText: string): void {
  let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined;
  try {
    usage = JSON.parse(responseText)?.usage;
  } catch {
    /* non-JSON error body */
  }
  console.log(
    JSON.stringify({
      event: "ai_call",
      feature,
      provider: up.provider,
      model: up.model,
      status,
      ms,
      prompt_tokens: usage?.prompt_tokens ?? null,
      completion_tokens: usage?.completion_tokens ?? null,
    }),
  );
}
const MAX_TOKENS_CAP = 4096;
const MAX_MESSAGES = 12;
/** Vision requests carry a base64 photo; a haul photo is the biggest the app sends. */
const MAX_BODY_BYTES = 8 * 1024 * 1024;
/** Longest the app waits on any call (haul photo read) plus headroom. */
const UPSTREAM_TIMEOUT_MS = 35_000;

// The current instant photo loop can read ~1 frame/second, so the per-minute
// caps leave room for it. Pre-signup IPs can be shared (carrier NAT), so they
// aren't set too low either. A heavy day (10 scans of ~4 calls plus a shopping
// trip of photo scans) is well under 300 calls, so the daily caps only stop
// runaway loops and abuse; 1,500 calls is roughly US$1–4 at Flash-Lite prices.
const LIMITS = {
  user: { perMinute: 90, perDay: 1500 },
  anon: { perMinute: 60, perDay: 600 },
} as const;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

/** Groq-shaped error so the app's existing `data.error.message` handling reads it. */
function errorResponse(message: string, status: number, code: string): Response {
  return jsonResponse({ error: { message, code } }, status);
}

function readJwtPayload(req: Request): { role?: string; sub?: string } | null {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Rate-limit bucket. IPs are hashed so raw addresses are never stored. */
async function resolveBucket(req: Request): Promise<{ bucket: string; kind: "user" | "anon" } | null> {
  const payload = readJwtPayload(req);
  if (payload?.role === "authenticated" && payload.sub) {
    return { bucket: `user:${payload.sub}`, kind: "user" };
  }
  if (payload?.role === "anon") {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    // Salted with a server-only value so the hashes can't be reversed by guessing IPs.
    return { bucket: `ip:${await sha256Hex(`${SUPABASE_SERVICE_ROLE_KEY}:${ip}`)}`, kind: "anon" };
  }
  return null;
}

/** true = allowed. Fails open: a counter error never blocks a scan. */
async function hitRateLimit(bucket: string, kind: "user" | "anon"): Promise<boolean> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return true;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/groq_rate_limit_hit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({
        p_bucket: bucket,
        p_per_minute: LIMITS[kind].perMinute,
        p_per_day: LIMITS[kind].perDay,
      }),
    });
    if (!res.ok) {
      console.warn("[groq-proxy] rate limit check failed", res.status, await res.text().catch(() => ""));
      return true;
    }
    return (await res.json()) !== false;
  } catch (err) {
    console.warn("[groq-proxy] rate limit check error", err);
    return true;
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Warm-up ping: boots the function and opens the app's connection before the first scan.
  if (req.method === "GET") return jsonResponse({ ok: true });
  if (req.method !== "POST") return errorResponse("Method not allowed", 405, "method_not_allowed");

  if (PROVIDER === "groq" && !GROQ_API_KEY) {
    return errorResponse("No AI provider is configured in Edge Function secrets.", 500, "not_configured");
  }

  const caller = await resolveBucket(req);
  if (!caller) return errorResponse("Unauthorized", 401, "unauthorized");

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) return errorResponse("Request too large", 413, "too_large");
  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY_BYTES) return errorResponse("Request too large", 413, "too_large");

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return errorResponse("Body must be JSON", 400, "bad_json");
  }

  const model = typeof body.model === "string" ? body.model : "";
  if (!ALLOWED_MODELS.has(model)) return errorResponse("Model not allowed", 400, "model_not_allowed");
  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return errorResponse("Invalid messages", 400, "bad_messages");
  }

  // Only the fields the app uses go upstream — nothing else from the client is forwarded.
  const up = buildUpstream(
    model,
    messages,
    Math.round(clampNumber(body.max_tokens, 1, MAX_TOKENS_CAP, 1024)),
    clampNumber(body.temperature, 0, 1, 0.2),
  );

  // Label for the logs. Old app builds don't send one.
  const feature = typeof body.feature === "string" && /^[a-z_]{1,32}$/.test(body.feature) ? body.feature : "unlabeled";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const startedAt = Date.now();
  // Start the provider call and the counter together; the counter (~tens of ms)
  // normally answers long before the model, so an over-limit call is cut off almost at once.
  const upstreamPromise = fetch(up.url, {
    method: "POST",
    headers: up.headers,
    body: up.body,
    signal: controller.signal,
  });
  // Keep a rejected upstream from becoming an unhandled rejection if we return early.
  upstreamPromise.catch(() => {});

  try {
    const allowed = await hitRateLimit(caller.bucket, caller.kind);
    if (!allowed) {
      controller.abort();
      return errorResponse("Too many AI requests. Try again in a minute.", 429, "rate_limited");
    }

    const upstream = await upstreamPromise;
    const text = await upstream.text();
    logUsage(up, feature, upstream.status, Date.now() - startedAt, text);
    return new Response(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    return errorResponse(aborted ? "AI provider timed out" : "AI provider request failed", aborted ? 504 : 502, "upstream_error");
  } finally {
    clearTimeout(timeout);
  }
});
