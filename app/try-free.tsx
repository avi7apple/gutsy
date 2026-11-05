import { Redirect } from "expo-router";

/** Retired step: saved funnel state and access guards can still route here. */
export default function TryFreeRedirect() {
  return <Redirect href="/reminder-promise" />;
}
