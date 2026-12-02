import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import { useRouter } from "expo-router";
import { useEffect } from "react";

/**
 * Hook that blocks access to premium screens if user doesn't have paid access.
 * Automatically redirects to paywall if access is revoked.
 *
 * Use this in any screen that requires paid access:
 * ```
 * export default function MyPremiumScreen() {
 *   usePremiumAccessGuard();
 *   // Component renders only if access verified
 * }
 * ```
 */
export function usePremiumAccessGuard(options?: { preview?: boolean }) {
  const preview = Boolean(options?.preview);
  const router = useRouter();
  const { hasPaidAccess, isLoading } = usePaidAccess();

  useEffect(() => {
    // Onboarding preview (see lib/onboarding-preview.ts): open without an account.
    if (preview) return;
    // Don't redirect while still checking (avoid flickering redirects)
    if (isLoading) return;

    // Redirect immediately if access is revoked
    if (!hasPaidAccess) {
      router.replace("/paywall" as any);
    }
  }, [hasPaidAccess, isLoading, preview, router]);

  // Return whether access is granted (useful for conditional rendering)
  return preview || (hasPaidAccess && !isLoading);
}
