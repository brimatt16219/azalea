import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from "jose";

export const TEST_ISSUER = "https://test.supabase.invalid/auth/v1";

export interface TestTokenOptions {
  isGuest?: boolean;
  issuer?: string;
  audience?: string;
  /** Seconds from now. Negative for an expired token. */
  expiresInSec?: number;
}

/** A stand-in for Supabase Auth: a signing key pair, and tokens shaped like the real ones. */
export async function createTestAuth(): Promise<{
  keys: JWTVerifyGetKey;
  accessToken(profileId: string, options?: TestTokenOptions): Promise<string>;
}> {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "ES256", use: "sig" };
  return {
    keys: createLocalJWKSet({ keys: [jwk] }),
    accessToken(profileId, options = {}) {
      const nowSec = Math.floor(Date.now() / 1000);
      return new SignJWT({ is_anonymous: options.isGuest ?? false, role: "authenticated" })
        .setProtectedHeader({ alg: "ES256", kid: "test-key" })
        .setSubject(profileId)
        .setIssuer(options.issuer ?? TEST_ISSUER)
        .setAudience(options.audience ?? "authenticated")
        .setIssuedAt(nowSec)
        .setExpirationTime(nowSec + (options.expiresInSec ?? 3600))
        .sign(privateKey);
    },
  };
}
