import { getPrimedLastUserId, readLastUserId } from "@/lib/last-user-cache";
import { supabase } from "@/lib/supabase";

/**
 * Who is signed in, as this phone knows it: never waits for the server. For things
 * kept on the phone per account (the open trip, hauls, the shopping list), where a
 * weak signal in a store must not hold up a tap. Use resolveAuthenticatedUser()
 * when the server has to agree.
 */
export async function getLocalUserId(): Promise<string | null> {
  // Set on every sign-in and cleared on sign-out (initAuthSessionRecovery).
  const known = getPrimedLastUserId() ?? (await readLastUserId());
  if (known) return known;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}
