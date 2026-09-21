import { evaluateSubscriptionAccess } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";

/**
 * If the user is signed in and already has paid access, skip the anonymous
 * paywall funnel and route straight to the main app.
 */
export function usePaywallFunnelAccessGuard(): boolean {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          return;
        }

        const access = await evaluateSubscriptionAccess(user.id, {
          allowDemotion: false,
        });
        if (access.hasPaidAccess) {
          router.replace("/(tabs)");
          return;
        }
      } catch (err) {
        console.warn("paywall funnel access check failed:", err);
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return checking;
}
