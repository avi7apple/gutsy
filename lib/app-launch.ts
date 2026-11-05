import { useSyncExternalStore } from "react";

/**
 * Cold-start handshake between the splash overlay and the first route.
 * The index route marks launch ready once it knows where to send the user,
 * so the splash covers the auth/subscription check instead of a fixed timer.
 */
let launchReady = false;
const listeners = new Set<() => void>();

export function markLaunchReady(): void {
  if (launchReady) return;
  launchReady = true;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLaunchReady(): boolean {
  return useSyncExternalStore(subscribe, () => launchReady);
}
