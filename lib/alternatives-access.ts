/**
 * Gate Better Alternatives taps — opening an alternative runs a full scan analysis (LLM).
 * Lock during onboarding and for users without paid access.
 */

export function shouldLockAlternatives(input: {
  fromOnboarding?: boolean;
  hasPaidAccess?: boolean;
  /** True while paid access is still being verified with no cached value.
   * Don't show the padlock during that brief window (taps are separately
   * no-op'd by the caller so free users can't slip through to the LLM path). */
  accessResolving?: boolean;
}): boolean {
  if (input.fromOnboarding) return true;
  if (input.accessResolving) return false;
  return input.hasPaidAccess !== true;
}
