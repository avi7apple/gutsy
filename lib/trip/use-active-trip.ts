import { getActiveTrip, subscribeToTrip } from "@/lib/trip/trip-store";
import type { Trip } from "@/lib/trip/types";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

/** `undefined` while loading, `null` when no trip is open. */
export function useActiveTrip(): Trip | null | undefined {
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);

  useEffect(() => subscribeToTrip(setTrip), []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getActiveTrip().then((t) => {
        if (!cancelled) setTrip(t);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return trip;
}
