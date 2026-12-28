import { listHauls, subscribeToHauls, syncHauls } from "@/lib/haul/haul-store";
import type { Haul } from "@/lib/haul/types";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Saved hauls, newest first; `null` until first read. Follows every save, deletion
 * and sync, so a finished trip is there before the screen is looked at again.
 */
export function useHauls(): { hauls: Haul[] | null; refresh: () => Promise<void> } {
  const [hauls, setHauls] = useState<Haul[] | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    const list = await listHauls();
    if (request === latest.current) setHauls(list);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToHauls(() => void reload());
    return () => {
      unsubscribe();
      latest.current += 1;
    };
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      void reload();
      // Hauls saved on another phone (or before a reinstall) come from the account.
      void syncHauls();
    }, [reload]),
  );

  const refresh = useCallback(async () => {
    await syncHauls({ force: true });
    await reload();
  }, [reload]);

  return { hauls, refresh };
}
