import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";

/** How long a join token works. Long enough to open a socket, too short to pass around. */
export const JOIN_TOKEN_TTL_SEC = 60;

const AUDIENCE = "azalea-world-room";

const ClaimsSchema = z.strictObject({
  profileId: z.uuid(),
  worldId: z.uuid(),
  name: z.string().min(1).max(32),
  isGuest: z.boolean(),
});
/** What the HTTP side has already checked: this player is a member of this world. */
export type JoinClaims = z.infer<typeof ClaimsSchema>;

export interface JoinTokens {
  sign(claims: JoinClaims): Promise<string>;
  /** The claims, or null if the token is forged, expired or malformed. */
  verify(token: string): Promise<JoinClaims | null>;
}

/**
 * Join tokens carry a membership check from the HTTP endpoint to the room.
 * The signing key is made fresh when the process starts and never leaves it:
 * there is one server process (D-037), so nothing else needs to read them.
 */
export function createJoinTokens(key: Uint8Array, nowMs: () => number): JoinTokens {
  return {
    sign(claims) {
      const nowSec = Math.floor(nowMs() / 1000);
      return new SignJWT({ ...claims })
        .setProtectedHeader({ alg: "HS256" })
        .setAudience(AUDIENCE)
        .setIssuedAt(nowSec)
        .setExpirationTime(nowSec + JOIN_TOKEN_TTL_SEC)
        .sign(key);
    },
    async verify(token) {
      try {
        const { payload } = await jwtVerify(token, key, {
          audience: AUDIENCE,
          algorithms: ["HS256"],
          currentDate: new Date(nowMs()),
        });
        const claims = ClaimsSchema.safeParse({
          profileId: payload["profileId"],
          worldId: payload["worldId"],
          name: payload["name"],
          isGuest: payload["isGuest"],
        });
        return claims.success ? claims.data : null;
      } catch {
        return null;
      }
    },
  };
}
