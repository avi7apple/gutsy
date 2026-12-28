import * as AppleAuthentication from "expo-apple-authentication";
import type { User } from "@supabase/supabase-js";
import { Alert, Platform } from "react-native";
import { supabase } from "@/lib/supabase";

export function usesAppleSignIn(user: User | null | undefined): boolean {
  return Boolean(user?.identities?.some((identity) => identity.provider === "apple"));
}

/**
 * Apple wants an app to remove itself from the person's Apple Account when they
 * delete their account. The server can only do that with a fresh one-time code,
 * and only Apple's own sheet hands one out.
 *
 * "no_code" means Apple gave us nothing to use, so the person has to decide.
 */
async function getAppleCode(user: User): Promise<{ code: string | null } | "no_code" | "other_account"> {
  const apple = user.identities?.find((identity) => identity.provider === "apple");
  if (!apple) return { code: null };
  if (Platform.OS !== "ios") return { code: null };

  try {
    if (!(await AppleAuthentication.isAvailableAsync())) return { code: null };
    const credential = await AppleAuthentication.signInAsync();
    if (credential.user !== (apple.identity_data?.sub ?? apple.id)) return "other_account";
    return credential.authorizationCode ? { code: credential.authorizationCode } : "no_code";
  } catch {
    // Closed the sheet, or Apple couldn't be reached.
    return "no_code";
  }
}

function askDeleteWithoutApple(reason: "no_code" | "other_account"): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      reason === "other_account" ? "Different Apple Account" : "Apple didn't confirm",
      (reason === "other_account"
        ? "This iPhone uses a different Apple Account from the one you use for Gutsy. "
        : "") +
        "You can still delete your account. You'd then remove Gutsy from your Apple Account yourself, and we'll show you how.",
      [
        { text: "Go back", style: "cancel", onPress: () => resolve(false) },
        { text: "Delete anyway", style: "destructive", onPress: () => resolve(true) },
      ],
    );
  });
}

/**
 * Deletes the signed-in person's account for good. Throws if the server didn't.
 *
 * - "kept": they backed out at Apple's step; nothing was deleted.
 * - "deleted_apple_linked": deleted, but Gutsy is still listed in their Apple Account.
 */
export async function deleteAccount(): Promise<"kept" | "deleted" | "deleted_apple_linked"> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No user found");

  const apple = await getAppleCode(user);
  if (typeof apple === "string" && !(await askDeleteWithoutApple(apple))) return "kept";
  const code = typeof apple === "string" ? null : apple.code;

  // The `delete-account` Edge Function holds the service-role key needed to
  // delete the auth.users row (the anon key cannot). FK cascades wipe the rest.
  const { data, error } = await supabase.functions.invoke("delete-account", {
    method: "POST",
    body: code ? { apple_authorization_code: code } : {},
  });
  if (error || data?.error) throw new Error(error?.message ?? data.error);

  return usesAppleSignIn(user) && data?.apple !== "revoked" ? "deleted_apple_linked" : "deleted";
}

/** For when Apple couldn't be told: the last step only they can do. */
export function showRemoveFromAppleSteps(): void {
  Alert.alert(
    "Your account is deleted",
    "One last step: Gutsy is still listed in your Apple Account. To remove it, open iPhone Settings, tap your name, then Sign in with Apple, choose Gutsy and tap Delete.",
  );
}
