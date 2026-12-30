/**
 * Pull a searchable text blob out of an error of unknown shape. Handles plain
 * strings, Error instances, and SDK error objects (e.g. RevenueCat's
 * PurchasesError) that hide the useful detail in nested fields.
 */
function extractErrorText(error: unknown): string {
  if (error == null) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object") {
    const e = error as Record<string, unknown>;
    return [
      e.message,
      e.underlyingErrorMessage,
      e.readableErrorCode,
      e.code,
      e.localizedDescription,
    ]
      .filter((v): v is string => typeof v === "string")
      .join(" ");
  }
  return String(error);
}

export function isNetworkRequestFailure(error: unknown): boolean {
  const message = extractErrorText(error);
  return /network request failed|fetch failed|failed to fetch|network\s?error|the network connection was lost|timed out|timeout|request timeout|aborted|econnrefused|enotfound|eai_again|offline/i.test(
    message,
  );
}

/** Give up waiting after `ms`, as a network failure. A weak signal can leave a request hanging for a minute. */
export function withTimeLimit<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Request timed out")), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

/**
 * RevenueCat surfaces transient connectivity failures as a generic
 * `RevenueCat.BackendError error 0` whose message lacks network wording, so we
 * scope detection to RevenueCat errors that are either clearly network-related
 * or the generic backend wrapper that the SDK retries on its own.
 */
export function isRevenueCatNetworkError(error: unknown): boolean {
  const text = extractErrorText(error).toLowerCase();
  if (!text.includes("revenuecat")) return false;
  return (
    isNetworkRequestFailure(error) ||
    /backenderror|the operation couldn.?t be completed|status code 502|status code 503|status code 504/.test(text)
  );
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isNetworkRequestFailure(error)) {
    return false;
  }

  return failureCount < 2;
}
