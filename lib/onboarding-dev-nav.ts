/**
 * Dev-only onboarding step jumper — remove when onboarding is finalized:
 * 1. Set ONBOARDING_DEV_NAV_ENABLED to false, or
 * 2. Delete this file, components/onboarding/OnboardingDevNav.tsx, and the import in app/onboarding/_layout.tsx
 */
export const ONBOARDING_DEV_NAV_ENABLED = __DEV__;

/** Scan-first onboarding order (update here if the flow changes). */
export const ONBOARDING_DEV_ROUTE_ORDER = [
  "/onboarding/welcome",
  "/onboarding/problem-hook",
  "/onboarding/scan",
  "/onboarding/personalize-intro",
  "/onboarding/goal",
  "/onboarding/triggers",
  "/onboarding/energy-mood",
  "/onboarding/bloating",
  "/onboarding/digestion",
  "/onboarding/processed-food",
  "/onboarding/building-profile",
  "/onboarding/profile-ready",
  "/onboarding/gut-score",
  "/onboarding/social-proof",
] as const;

export type OnboardingDevRoute = (typeof ONBOARDING_DEV_ROUTE_ORDER)[number];

export function getOnboardingDevRouteIndex(pathname: string | null): number {
  if (!pathname) return -1;
  return ONBOARDING_DEV_ROUTE_ORDER.indexOf(pathname as OnboardingDevRoute);
}

export function getOnboardingDevPrevRoute(pathname: string | null): string | null {
  const index = getOnboardingDevRouteIndex(pathname);
  if (index <= 0) return null;
  return ONBOARDING_DEV_ROUTE_ORDER[index - 1];
}

export function getOnboardingDevNextRoute(pathname: string | null): string | null {
  const index = getOnboardingDevRouteIndex(pathname);
  if (index < 0 || index >= ONBOARDING_DEV_ROUTE_ORDER.length - 1) return null;
  return ONBOARDING_DEV_ROUTE_ORDER[index + 1];
}
