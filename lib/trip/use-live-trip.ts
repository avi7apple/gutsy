import { supabase } from "@/lib/supabase";
import { getActiveTrip, subscribeToTrip } from "@/lib/trip/trip-store";
import type { Trip } from "@/lib/trip/types";
import { useSyncExternalStore } from "react";

// `useActiveTrip` reloads when its screen gets focus. The tab bar and the cart
// aren't screens, so they share this copy instead: read once, then kept current
// by the trip store and by sign-ins.
let trip: Trip | null | undefined;
let started = false;
let version = 0;
let userId: string | null | undefined;
const listeners = new Set<() => void>();

function publish(next: Trip | null): void {
  version += 1;
  trip = next;
  listeners.forEach((l) => l());
}

async function load(): Promise<void> {
  const asked = version;
  const saved = await getActiveTrip().catch(() => null);
  // Something was scanned while we were reading: that copy is newer.
  if (asked === version) publish(saved);
}

function start(): void {
  if (started) return;
  started = true;
  subscribeToTrip(publish);
  void load();
  supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user?.id ?? null;
    if (next === userId) return;
    userId = next;
    // Supabase holds its lock during this callback, so read the new user's trip after it.
    setTimeout(() => void load(), 0);
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

/** The open trip, outside a screen. `undefined` while loading, `null` when none is open. */
export function useLiveTrip(): Trip | null | undefined {
  return useSyncExternalStore(subscribe, () => trip, () => trip);
}
