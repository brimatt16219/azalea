import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { describe, expect, test } from "vitest";
import { TEST_ISSUER, createTestAuth } from "../testing/tokens";
import { createAccessTokenVerifier } from "./accessToken";
import { JOIN_TOKEN_TTL_SEC, createJoinTokens, type JoinClaims } from "./joinToken";

describe("access tokens", async () => {
  const auth = await createTestAuth();
  const verify = createAccessTokenVerifier({ issuer: TEST_ISSUER, keys: auth.keys });
  const profileId = randomUUID();

  test("a token signed by the project is accepted", async () => {
    expect(await verify(await auth.accessToken(profileId))).toEqual({ profileId, isGuest: false });
  });

  test("a guest token is accepted and marked as a guest", async () => {
    const token = await auth.accessToken(profileId, { isGuest: true });
    expect(await verify(token)).toEqual({ profileId, isGuest: true });
  });

  test("an expired token is refused", async () => {
    expect(await verify(await auth.accessToken(profileId, { expiresInSec: -60 }))).toBeNull();
  });

  test("a token from another project is refused", async () => {
    const other = await createTestAuth();
    expect(await verify(await other.accessToken(profileId))).toBeNull();
    const wrongIssuer = await auth.accessToken(profileId, {
      issuer: "https://evil.invalid/auth/v1",
    });
    expect(await verify(wrongIssuer)).toBeNull();
  });

  test("a signed-out (anon) audience is refused", async () => {
    expect(await verify(await auth.accessToken(profileId, { audience: "anon" }))).toBeNull();
  });

  test("a token signed with a shared secret is refused", async () => {
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(profileId)
      .setIssuer(TEST_ISSUER)
      .setAudience("authenticated")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("guessable-secret-guessable-secret"));
    expect(await verify(forged)).toBeNull();
  });

  test("junk is refused", async () => {
    expect(await verify("not.a.token")).toBeNull();
    expect(await verify("")).toBeNull();
  });
});

describe("join tokens", () => {
  const key = new Uint8Array(32).fill(7);
  const claims: JoinClaims = {
    profileId: randomUUID(),
    worldId: randomUUID(),
    name: "Ada",
    isGuest: true,
  };

  test("a fresh token gives back its claims", async () => {
    const tokens = createJoinTokens(key, () => 1_000_000);
    expect(await tokens.verify(await tokens.sign(claims))).toEqual(claims);
  });

  test("a token stops working after its short life", async () => {
    let now = 1_000_000;
    const tokens = createJoinTokens(key, () => now);
    const token = await tokens.sign(claims);
    now += (JOIN_TOKEN_TTL_SEC - 1) * 1000;
    expect(await tokens.verify(token)).toEqual(claims);
    now += 2000;
    expect(await tokens.verify(token)).toBeNull();
  });

  test("a token from another server process is refused", async () => {
    const mine = createJoinTokens(key, () => 1_000_000);
    const theirs = createJoinTokens(new Uint8Array(32).fill(8), () => 1_000_000);
    expect(await mine.verify(await theirs.sign(claims))).toBeNull();
  });

  test("an access token cannot be used as a join token", async () => {
    const auth = await createTestAuth();
    const tokens = createJoinTokens(key, () => Date.now());
    expect(await tokens.verify(await auth.accessToken(claims.profileId))).toBeNull();
  });
});
