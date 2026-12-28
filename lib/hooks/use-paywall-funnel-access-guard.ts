import { syncAnswersToAccount } from "@/lib/auth";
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
          // Skipping the paywall also skips its copy of the answers to the account;
          // without them the next phone can't tell onboarding was finished.
          await syncAnswersToAccount();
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
