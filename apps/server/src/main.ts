import { randomBytes } from "node:crypto";
import { createAccessTokenVerifier, supabaseIssuer, supabaseKeys } from "./auth/accessToken";
import { createJoinTokens } from "./auth/joinToken";
import { loadConfig } from "./config";
import { createGameServer } from "./createServer";
import { createLogger } from "./log";
import { createSupabaseRepository } from "./worlds/supabaseRepository";

const log = createLogger((line) => console.log(line));
const config = loadConfig(process.env);
const nowMs = () => Date.now();

const server = createGameServer({
  repo: createSupabaseRepository(config.supabaseUrl, config.supabaseSecretKey),
  verifyAccessToken: createAccessTokenVerifier({
    issuer: supabaseIssuer(config.supabaseUrl),
    keys: supabaseKeys(config.supabaseUrl),
  }),
  joinTokens: createJoinTokens(randomBytes(32), nowMs),
  clientOrigins: config.clientOrigins,
  nowMs,
  log,
});

// On SIGTERM Colyseus closes every room first, and each room saves as it closes.
server.onShutdown(() => log.info("server_stopped"));

await server.listen(config.port, "0.0.0.0");
log.info("server_listening", { port: config.port });
