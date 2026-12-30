import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type Session } from "@supabase/supabase-js";
import "react-native-url-polyfill/auto";
import {
  isInvalidRefreshTokenError,
  isRecoverableAuthNetworkError,
} from "./auth-errors";
import { isNetworkRequestFailure } from "./network-errors";
import { logOutRevenueCatUser } from "./revenuecat";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

let clearingStaleSession = false;

async function clearStaleAuthSessionLocal(): Promise<void> {
  if (clearingStaleSession) return;
  clearingStaleSession = true;

  try {
    await Promise.allSettled([
      supabase.auth.signOut({ scope: "local" }),
      logOutRevenueCatUser(),
    ]);
  } finally {
    clearingStaleSession = false;
  }
}

/**
 * Resolves once renewing the sign-in fails for lack of a connection. auth-js keeps
 * retrying for about 25 seconds and makes every session read wait for it; the reads
 * below use the sign-in saved on the phone instead.
 */
function waitForFailedRenewal() {
  let fail = () => {};
  const failed = new Promise<void>((resolve) => {
    fail = resolve;
  });
  return { failed, fail };
}
let renewal = waitForFailedRenewal();
const RENEWAL_WAIT_MS = 6000;

/**
 * Wraps the global fetch so that network-transport errors (no connectivity,
 * DNS failures, timeouts, etc.) are turned into a synthetic JSON error response
 * instead of throwing.  This prevents Supabase auth-js internal requests
 * from surfacing unhandled "Network request failed" errors that trigger the
 * React-Native LogBox.
 *
 * The status matters: auth-js signs the person out when renewing the sign-in is
 * answered with anything but a 5xx, so its requests get 503. The rest get 408,
 * which isn't retried.
 */
let didWarnNetworkFetch = false;
const networkSafeFetch: typeof globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const isAuth = url.includes("/auth/v1/");
  const isRenewal = isAuth && url.includes("grant_type=refresh_token");
  const slow = isRenewal ? setTimeout(() => renewal.fail(), RENEWAL_WAIT_MS) : undefined;
  try {
    const response = await fetch(input, init);
    clearTimeout(slow);
    if (isAuth) renewal = waitForFailedRenewal();
    return response;
  } catch (error) {
    clearTimeout(slow);
    if (isRenewal) renewal.fail();
    if (isNetworkRequestFailure(error)) {
      if (!didWarnNetworkFetch) {
        didWarnNetworkFetch = true;
        console.warn(
          "[supabase] Network request failed – returning a synthetic error so auth-js handles it gracefully.",
        );
      }
      return new Response(
        JSON.stringify({
          error: "request_timeout",
          error_description: "Network request failed",
          message: "Network request failed",
        }),
        {
          status: isAuth ? 503 : 408,
          statusText: isAuth ? "Service Unavailable" : "Request Timeout",
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    throw error;
  }
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: {
    fetch: networkSafeFetch,
  },
});

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    "[supabase] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. Create a .env file from .env.example and restart Expo with `npx expo start -c`.",
  );
}

async function readSavedSession(): Promise<Session | null> {
  try {
    const { storageKey } = supabase as unknown as { storageKey: string };
    const session = JSON.parse((await AsyncStorage.getItem(storageKey)) ?? "null") as Session | null;
    return session?.user && session.refresh_token ? session : null;
  } catch {
    return null;
  }
}

/**
 * getSession() that keeps people signed in without a connection. An access token lasts
 * an hour; past that, auth-js reports no session until it can renew it. Only the server
 * refusing the renewal means signed out, so until it answers, use the saved session.
 */
const _origGetSession = supabase.auth.getSession.bind(supabase.auth);
supabase.auth.getSession = (async () => {
  const live = _origGetSession();
  const result = await Promise.race([live, renewal.failed]);
  if (result && (result.data.session || !isRecoverableAuthNetworkError(result.error))) return result;

  const session = await readSavedSession();
  return session ? { data: { session }, error: null } : live;
}) as typeof supabase.auth.getSession;

/**
 * signOut() that always takes the sign-in off this phone. auth-js renews an old one
 * first, and without a connection it gives up there and leaves the person signed in.
 */
const _origSignOut = supabase.auth.signOut.bind(supabase.auth);
supabase.auth.signOut = (async (options) => {
  const live = _origSignOut(options);
  const result = await Promise.race([live, renewal.failed]);
  if (options?.scope !== "others" && (await readSavedSession())) {
    await (supabase.auth as unknown as { _removeSession(): Promise<void> })._removeSession();
  }
  return result ?? { error: null };
}) as typeof supabase.auth.signOut;

/**
 * Safe wrapper around getUser() that:
 *  1. Always returns { data: { user }, error } – never null `data`.
 *  2. Clears ghost sessions when the refresh token is invalid server-side.
 *  3. Falls back to the cached session only on network/timeout failures.
 */
const _origGetUser = supabase.auth.getUser.bind(supabase.auth);
supabase.auth.getUser = (async (jwt?: string) => {
  try {
    const result = await Promise.race([
      _origGetUser(jwt),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("getUser timeout")), 5000),
      ),
      renewal.failed.then((): never => {
        throw new Error("Network request failed");
      }),
    ]);

    // Handled below, like a timeout.
    if (isRecoverableAuthNetworkError(result?.error)) throw result.error;

    if (result?.error && isInvalidRefreshTokenError(result.error)) {
      await clearStaleAuthSessionLocal();
      return {
        data: { user: null },
        error: result.error,
      };
    }

    return {
      data: { user: result?.data?.user ?? null },
      error: result?.error ?? null,
    };
  } catch (error) {
    if (isInvalidRefreshTokenError(error)) {
      await clearStaleAuthSessionLocal();
      return {
        data: { user: null },
        error: error as import("@supabase/supabase-js").AuthError,
      };
    }

    if (isRecoverableAuthNetworkError(error)) {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError && isInvalidRefreshTokenError(sessionError)) {
        await clearStaleAuthSessionLocal();
        return { data: { user: null }, error: sessionError };
      }
      return {
        data: { user: data.session?.user ?? null },
        error: null,
      };
    }

    return {
      data: { user: null },
      error: error as import("@supabase/supabase-js").AuthError,
    };
  }
}) as typeof supabase.auth.getUser;
