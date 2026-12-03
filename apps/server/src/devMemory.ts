/**
 * Local development without any secret: `pnpm --filter @azalea/server dev:memory`.
 *
 * Worlds, members and invites live in memory and vanish on restart. Nothing is
 * written to the database. This file is not part of the production build.
 *
 * Sign-in has two modes:
 *   - default: real Supabase sign-ins, checked against the project's public keys.
 *   - DEV_AUTH=local: the server hands out its own guest tokens at POST /dev/guest,
 *     so tests need no network and create no accounts. The smoke test uses this.
 */
import { randomBytes, randomUUID } from "node:crypto";
import {
  type AccessTokenVerifier,
  createAccessTokenVerifier,
  supabaseIssuer,
  supabaseKeys,
} from "./auth/accessToken";
import { createJoinTokens } from "./auth/joinToken";
import { createGameServer, type ServerDeps } from "./createServer";
import { createLogger } from "./log";
import { TEST_ISSUER, createTestAuth } from "./testing/tokens";
import { MemoryRepository } from "./worlds/memoryRepository";

const log = createLogger((line) => console.log(line));
const port = Number(process.env["PORT"] ?? 2567);
const nowMs = () => Date.now();
const repo = new MemoryRepository(nowMs);

let verify: AccessTokenVerifier;
let extraRoutes: ServerDeps["extraRoutes"];

if (process.env["DEV_AUTH"] === "local") {
  const auth = await createTestAuth();
  verify = createAccessTokenVerifier({ issuer: TEST_ISSUER, keys: auth.keys });
  extraRoutes = (app) => {
    app.post("/dev/guest", (_req, res) => {
      void auth.accessToken(randomUUID(), { isGuest: true }).then((token) => res.json({ token }));
    });
  };
} else {
  const supabaseUrl = (process.env["SUPABASE_URL"] ?? "").replace(/\/+$/, "");
  if (!supabaseUrl) throw new Error("SUPABASE_URL is not set (the public project URL).");
  verify = createAccessTokenVerifier({
    issuer: supabaseIssuer(supabaseUrl),
    keys: supabaseKeys(supabaseUrl),
  });
}

const server = createGameServer({
  repo,
  verifyAccessToken: async (token) => {
    const who = await verify(token);
    if (who) repo.ensureProfile(who.profileId);
    return who;
  },
  joinTokens: createJoinTokens(randomBytes(32), nowMs),
  clientOrigins: (
    process.env["CLIENT_ORIGINS"] ?? "http://localhost:5173,http://127.0.0.1:5173,http://[::1]:5173"
  ).split(","),
  nowMs,
  log,
  ...(extraRoutes ? { extraRoutes } : {}),
});

await server.listen(port, "0.0.0.0");
log.warn("memory_server_listening", {
  port,
  auth: extraRoutes ? "local test tokens" : "supabase",
  note: "nothing is saved",
});
