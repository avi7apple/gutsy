/**
 * Lets onboarding open the ingredient and additive pages before the user has an
 * account. Only the reveal scan and the user's own first scan turn this on (the
 * first sample scan keeps its ingredient list hidden), and a detail page skips the
 * paid-access check only when this is on AND the tap came from onboarding
 * (fromOnboarding=1). A deep link straight to a detail page never turns it on, so
 * it still hits the paywall.
 *
 * In memory only: it resets when the app restarts.
 */
let previewOn = false;

export function allowOnboardingDetailPreview(): void {
  previewOn = true;
}

export function isOnboardingDetailPreview(fromOnboarding: string | string[] | undefined): boolean {
  return previewOn && fromOnboarding === "1";
}
