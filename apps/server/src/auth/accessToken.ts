import { type JWTVerifyGetKey, createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";

/** Who a request comes from, as proven by their Supabase access token. */
export interface Identity {
  profileId: string;
  /** Guests are real accounts with no sign-in method linked yet. */
  isGuest: boolean;
}

export type AccessTokenVerifier = (token: string) => Promise<Identity | null>;

const ClaimsSchema = z.object({
  sub: z.uuid(),
  is_anonymous: z.boolean().optional(),
});

export interface AccessTokenVerifierOptions {
  /** `${SUPABASE_URL}/auth/v1` */
  issuer: string;
  /** Where the public keys come from. Tests pass a local key set. */
  keys: JWTVerifyGetKey;
}

/**
 * Checks a Supabase access token against the project's public signing keys
 * (D-036). Asymmetric algorithms only: a token signed with a shared secret is
 * refused. Returns null for anything that does not check out.
 */
export function createAccessTokenVerifier(
  options: AccessTokenVerifierOptions,
): AccessTokenVerifier {
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, options.keys, {
        issuer: options.issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
      });
      const claims = ClaimsSchema.safeParse(payload);
      if (!claims.success) return null;
      return { profileId: claims.data.sub, isGuest: claims.data.is_anonymous === true };
    } catch {
      return null;
    }
  };
}

export function supabaseIssuer(supabaseUrl: string): string {
  return `${supabaseUrl}/auth/v1`;
}

export function supabaseKeys(supabaseUrl: string): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(`${supabaseIssuer(supabaseUrl)}/.well-known/jwks.json`));
}
