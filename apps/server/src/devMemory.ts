/**
 * Local development without any secret: `pnpm --filter @azalea/server dev:memory`.
 *
 * Sign-ins are still real and still checked against the project's public keys,
 * but worlds, members and invites live in memory and vanish on restart. Nothing
 * is written to the database. This file is not part of the production build.
 */
import { randomBytes } from "node:crypto";
import { createAccessTokenVerifier, supabaseIssuer, supabaseKeys } from "./auth/accessToken";
import { createJoinTokens } from "./auth/joinToken";
import { createGameServer } from "./createServer";
import { createLogger } from "./log";
import { MemoryRepository } from "./worlds/memoryRepository";

const log = createLogger((line) => console.log(line));
const supabaseUrl = (process.env["SUPABASE_URL"] ?? "").replace(/\/+$/, "");
if (!supabaseUrl) throw new Error("SUPABASE_URL is not set (the public project URL).");
const port = Number(process.env["PORT"] ?? 2567);
const nowMs = () => Date.now();

const repo = new MemoryRepository(nowMs);
const verify = createAccessTokenVerifier({
  issuer: supabaseIssuer(supabaseUrl),
  keys: supabaseKeys(supabaseUrl),
});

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
});

await server.listen(port, "0.0.0.0");
log.warn("memory_server_listening", { port, note: "nothing is saved" });
