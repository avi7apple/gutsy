import { trackScreen } from "@/lib/analytics";
import { useSegments } from "expo-router";
import { useEffect, useRef } from "react";

/**
 * Turns route segments into a stable screen name: route groups like "(tabs)"
 * are dropped and dynamic segments stay as written ("discover/category/[id]"),
 * so every category page counts as one screen, not one per id.
 */
export function screenNameFromSegments(segments: string[]): string {
  const parts = segments.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
  if (parts.length === 0 || (parts.length === 1 && parts[0] === "index")) return "home";
  return parts.join("/");
}

/**
 * Records one `$screen` view per route change across the whole app. Mounted
 * once in the root layout. Onboarding screens still get their own funnel
 * events from use-funnel-analytics; this is the app-wide picture.
 */
export function useScreenAnalytics(): void {
  const segments = useSegments() as string[];
  const name = screenNameFromSegments(segments);
  const lastName = useRef<string | null>(null);

  useEffect(() => {
    if (lastName.current === name) return;
    lastName.current = name;
    trackScreen(name);
  }, [name]);
}
