import * as Sentry from "@sentry/react-native";

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? "";

/**
 * Crash/error reporting. No-ops if EXPO_PUBLIC_SENTRY_DSN isn't set (e.g. a
 * fresh clone, or intentionally disabled), so this is always safe to call.
 * Get a DSN from a free Sentry project: Settings -> Client Keys (DSN).
 */
export function initSentry(): void {
  if (!SENTRY_DSN) {
    if (__DEV__) {
      console.log("[Sentry] EXPO_PUBLIC_SENTRY_DSN not set — crash reporting disabled.");
    }
    return;
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    // Crash reporting is the priority here, not full performance tracing —
    // keep the trace sample rate low to avoid unnecessary event volume/cost.
    tracesSampleRate: __DEV__ ? 1.0 : 0.2,
    enableAutoSessionTracking: true,
    debug: __DEV__,
    environment: __DEV__ ? "development" : "production",
  });
}

export function isSentryEnabled(): boolean {
  return Boolean(SENTRY_DSN);
}

export function captureException(error: unknown, context?: Record<string, unknown>): void {
  if (!isSentryEnabled()) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}

export { Sentry };
