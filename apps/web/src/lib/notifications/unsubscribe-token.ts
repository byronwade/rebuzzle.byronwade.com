import { hkdfSync } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";

const audience = "rebuzzle:email-unsubscribe";

// A reminder can only turn off delivery to its own address. Keep the address
// out of browser history and use a key separate from sign-in and game tokens.
function unsubscribeKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret?.trim()) throw new Error("AUTH_SECRET is required for reminder links");
  return new Uint8Array(hkdfSync("sha256", secret, "", audience, 32));
}

export function createUnsubscribeToken(email: string) {
  return new EncryptJWT({})
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setAudience(audience)
    .setSubject(email.trim().toLowerCase())
    .setIssuedAt()
    .setExpirationTime("90d")
    .encrypt(unsubscribeKey());
}

export async function unsubscribeRecipient(token: string) {
  if (!token || token.length > 2048) return null;
  const key = unsubscribeKey();
  try {
    const { payload } = await jwtDecrypt(token, key, {
      audience,
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
      requiredClaims: ["sub", "iat", "exp"],
    });
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
