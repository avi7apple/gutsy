/**
 * Every Groq chat completion goes through the `groq-proxy` Supabase Edge
 * Function, which holds the Groq key server-side. The app never has the key.
 *
 * The proxy returns Groq's response unchanged, so callers parse it exactly as
 * before (`data.choices[0].message.content`, `data.error.message`).
 */

export const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
export const GROQ_TEXT_MODEL = "llama-3.1-8b-instant";

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
const PROXY_URL = SUPABASE_URL ? `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/groq-proxy` : "";

export type GroqChatBody = {
  model: string;
  messages: unknown[];
  max_tokens: number;
  temperature: number;
  /** Which part of the app made the call (proxy logs only), e.g. "scan_explain". */
  feature?: AiFeature;
};

export type AiFeature =
  | "scan_explain"
  | "ingredients"
  | "ingredients_translate"
  | "product_summary"
  | "scan_summary"
  | "ingredient_details"
  | "consumed_guidance"
  | "photo_frame"
  | "photo_text"
  | "photo_front"
  | "photo_ingredients"
  | "photo_nutrition"
  | "photo_check"
  | "haul_read";

/** False when the build has no Supabase config — callers fall back to rule-based output. */
export function isGroqAvailable(): boolean {
  return !!PROXY_URL && !!SUPABASE_ANON_KEY;
}

/**
 * Signed-in users send their own token (per-account limits); before sign-up the
 * public anon key is sent instead. Loaded lazily so plain `tsx` test scripts
 * that import scoring code don't pull in React Native storage.
 */
async function currentAccessToken(): Promise<string | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { supabase } = require("@/lib/supabase") as typeof import("@/lib/supabase");
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

function postToProxy(body: string, token: string, signal?: AbortSignal): Promise<Response> {
  return fetch(PROXY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    body,
    signal,
  });
}

/** POST a chat completion through the proxy. Same Response shape Groq returns. */
export async function fetchGroqChat(body: GroqChatBody, signal?: AbortSignal): Promise<Response> {
  if (!isGroqAvailable()) {
    throw new Error("AI is not configured: EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are missing.");
  }
  const json = JSON.stringify(body);
  const userToken = await currentAccessToken();
  const res = await postToProxy(json, userToken ?? SUPABASE_ANON_KEY, signal);
  // A session token that expired mid-flight is rejected by the gateway — retry as pre-signup.
  if (res.status === 401 && userToken) return postToProxy(json, SUPABASE_ANON_KEY, signal);
  return res;
}

/** Boots the proxy and opens the connection before the first scan needs it. */
export function warmUpGroqProxy(): void {
  if (!PROXY_URL) return;
  fetch(PROXY_URL, { method: "GET", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }).catch(
    () => {},
  );
}
