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
export function usePremiumAccessGuard() {
  const router = useRouter();
  const { hasPaidAccess, isLoading } = usePaidAccess();

  useEffect(() => {
    // Don't redirect while still checking (avoid flickering redirects)
    if (isLoading) return;

    // Redirect immediately if access is revoked
    if (!hasPaidAccess) {
      router.replace("/paywall" as any);
    }
  }, [hasPaidAccess, isLoading, router]);

  // Return whether access is granted (useful for conditional rendering)
  return hasPaidAccess && !isLoading;
}
