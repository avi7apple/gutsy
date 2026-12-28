// Removes Gutsy from the person's Apple Account when they delete their account.
//
// Apple asks for this (TN3194, "Offering account deletion in your app"). It only
// revokes tokens, and we keep none, so the app gets a fresh one-time code from
// Apple's sheet; here it is swapped for a token, and that token is revoked.
//
// Nothing in here throws or blocks the deletion: every outcome is a return value.

const APPLE = "https://appleid.apple.com";
const TIMEOUT_MS = 8000;

export interface AppleKey {
  teamId: string;
  keyId: string;
  /** Contents of the .p8 file. */
  privateKey: string;
  /** The app's bundle ID: codes from the native sheet belong to it. */
  clientId: string;
}

export type AppleRevocation = "revoked" | "not_revoked" | "not_apple";

interface UserWithIdentities {
  identities?: { provider: string; id: string; identity_data?: Record<string, unknown> }[] | null;
}

/** Apple's own ID for this person, or null when the account doesn't use Apple. */
export function appleSubject(user: UserWithIdentities): string | null {
  const apple = user.identities?.find((identity) => identity.provider === "apple");
  if (!apple) return null;
  const sub = apple.identity_data?.sub;
  return typeof sub === "string" && sub ? sub : apple.id;
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** The signed "client secret" Apple wants in place of a password. Lives five minutes. */
export async function createClientSecret(key: AppleKey, now = Date.now()): Promise<string> {
  // Secrets set through a dashboard can lose their line breaks or turn them into "\n".
  const der = fromBase64(key.privateKey.replace(/-----[^-]+-----/g, "").replace(/\\n|\s/g, ""));
  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const issuedAt = Math.floor(now / 1000);
  const encode = (value: unknown) => base64Url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${encode({ alg: "ES256", kid: key.keyId })}.${encode({
    iss: key.teamId,
    iat: issuedAt,
    exp: issuedAt + 300,
    aud: APPLE,
    sub: key.clientId,
  })}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signingKey,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}

function post(path: string, fields: Record<string, string>): Promise<Response> {
  return fetch(`${APPLE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** Apple's short error code ("invalid_grant"), safe to log: never a token or a secret. */
async function errorCode(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  return `${response.status} ${typeof body?.error === "string" ? body.error : "no error code"}`;
}

export async function revokeAppleAccess(
  user: UserWithIdentities,
  authorizationCode: string | null,
  key: AppleKey,
): Promise<AppleRevocation> {
  const subject = appleSubject(user);
  if (!subject) return "not_apple";
  // The person closed Apple's sheet, or an older app version that doesn't ask.
  if (!authorizationCode) return "not_revoked";
  if (!key.teamId || !key.keyId || !key.privateKey) {
    console.error("[delete-account] Apple revocation skipped: APPLE_TEAM_ID, APPLE_KEY_ID or APPLE_PRIVATE_KEY is not set");
    return "not_revoked";
  }

  try {
    const client = { client_id: key.clientId, client_secret: await createClientSecret(key) };

    const exchanged = await post("/auth/token", {
      ...client,
      code: authorizationCode,
      grant_type: "authorization_code",
    });
    if (!exchanged.ok) {
      console.error("[delete-account] Apple refused the code:", await errorCode(exchanged));
      return "not_revoked";
    }
    const tokens = await exchanged.json();

    // Straight from Apple over HTTPS, so the token needs no signature check. It must
    // name the person whose account this is: a code can come from any Apple Account.
    const claims = JSON.parse(new TextDecoder().decode(fromBase64(tokens.id_token.split(".")[1])));
    if (claims.sub !== subject) {
      console.error("[delete-account] Apple code belongs to someone else; nothing revoked");
      return "not_revoked";
    }

    const revoke = () =>
      post("/auth/revoke", {
        ...client,
        token: tokens.refresh_token,
        token_type_hint: "refresh_token",
      });
    // One more try: the code is spent and the account is gone, so nobody can redo this later.
    let revoked = await revoke().catch(() => null);
    if (!revoked || revoked.status >= 500) revoked = await revoke();
    if (!revoked.ok) {
      console.error("[delete-account] Apple refused to revoke:", await errorCode(revoked));
      return "not_revoked";
    }
    return "revoked";
  } catch (error) {
    // Only the name: a message could quote part of the key or a token.
    console.error("[delete-account] Apple revocation failed:", error instanceof Error ? error.name : "unknown");
    return "not_revoked";
  }
}
