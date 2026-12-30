import {
  clearPaidAccessCache,
  getPrimedPaidAccess,
  writePaidAccessCache,
} from "@/lib/paid-access-cache";
import { evaluateSubscriptionAccess, hasPaidAccess } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/**
 * Paid-access state seeded from the on-device cache so cold starts render the
 * last-known value instantly instead of flashing "locked" at paying users.
 * Every focus still runs the full verification in the background and corrects
 * the value (and the cache) if the subscription lapsed.
 *
 * `isLoading` is true only when there is no cached value at all (first launch
 * ever, or cache expired) — consumers should avoid showing a padlock during
 * that window.
 */
export function usePaidAccess() {
  const [hasAccess, setHasAccess] = useState<boolean>(() => getPrimedPaidAccess() ?? false);
  const [isLoading, setIsLoading] = useState<boolean>(() => getPrimedPaidAccess() === null);

  const refresh = useCallback(async () => {
    try {
      // Local session read first — instant. Only fall back to the network
      // getUser() validation when no session is persisted.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      let user = session?.user ?? null;
      if (!user) {
        const {
          data: { user: fetchedUser },
        } = await supabase.auth.getUser();
        user = fetchedUser;
      }

      if (!user) {
        setHasAccess(false);
        await clearPaidAccessCache();
        return;
      }

      const access = await evaluateSubscriptionAccess(user.id);
      const verified = access.hasPaidAccess || hasPaidAccess(access.profile);
      setHasAccess(verified);
      // Offline this is the cached answer itself: saving it again would keep it from expiring.
      if (!access.offline) await writePaidAccessCache(user.id, verified);
    } catch {
      // Transient failure (offline, timeout): keep the last-known value.
      // Never lock a paying user because a network call failed.
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return { hasPaidAccess: hasAccess, isLoading, refresh };
}
