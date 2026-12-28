import { finalizePostAuth } from "@/lib/auth";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

/** After this long, offer a retry instead of leaving people on a spinner. */
const SLOW_AFTER_MS = 12_000;

/**
 * The seconds between "Apple/Google said yes" and the next screen. While
 * `finishing` is true the screen must hide its sign-in buttons: a second
 * sign-in here could land on another account while the purchase is still being
 * attached to the first one.
 */
export function useFinishSignIn() {
  const router = useRouter();
  const [finishing, setFinishing] = useState(false);
  const [needsRetry, setNeedsRetry] = useState(false);
  const navigated = useRef(false);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSlowTimer = useCallback(() => {
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = null;
  }, []);
  useEffect(() => clearSlowTimer, [clearSlowTimer]);

  /**
   * Already signed in: attach the purchase and open the right screen. Also the
   * retry. Resolves true once the next screen has been opened.
   */
  const finish = useCallback(async () => {
    setFinishing(true);
    setNeedsRetry(false);
    clearSlowTimer();
    slowTimer.current = setTimeout(() => setNeedsRetry(true), SLOW_AFTER_MS);
    try {
      await finalizePostAuth({
        // A retry can overlap a slow first try; only one of them may navigate.
        replace: (...args) => {
          if (navigated.current) return;
          navigated.current = true;
          clearSlowTimer();
          setNeedsRetry(false);
          router.replace(...args);
        },
      });
    } catch (err) {
      console.warn("Finishing sign-in failed:", err);
      if (!navigated.current) {
        clearSlowTimer();
        setNeedsRetry(true);
      }
    }
    return navigated.current;
  }, [clearSlowTimer, router]);

  /** For a screen that can stay open after finishing. */
  const reset = useCallback(() => {
    clearSlowTimer();
    navigated.current = false;
    setFinishing(false);
    setNeedsRetry(false);
  }, [clearSlowTimer]);

  return { finishing, needsRetry, finish, reset };
}
