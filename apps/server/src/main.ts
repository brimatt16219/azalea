import { randomBytes } from "node:crypto";
import { balance } from "@azalea/content";
import { createAccessTokenVerifier, supabaseIssuer, supabaseKeys } from "./auth/accessToken";
import { createJoinTokens } from "./auth/joinToken";
import { loadConfig } from "./config";
import { createGameServer } from "./createServer";
import { startDailyJob } from "./jobs/dailyJob";
import { createSupabaseBugReportStore } from "./bugReports/supabaseStore";
import { createLogger } from "./log";
import { startMonitoring, stopMonitoring } from "./monitoring";
import { createSupabaseRepository } from "./worlds/supabaseRepository";

const config = loadConfig(process.env);
// Reporting starts before anything else, so a failure while starting is seen.
const log = startMonitoring(
  config,
  createLogger((line) => console.log(line)),
);
const nowMs = () => Date.now();

const repo = createSupabaseRepository(config.supabaseUrl, config.supabaseSecretKey);

const bugReports = createSupabaseBugReportStore(
  config.supabaseUrl,
  config.supabaseSecretKey,
  nowMs,
);

const server = createGameServer({
  repo,
  bugReports,
  verifyAccessToken: createAccessTokenVerifier({
    issuer: supabaseIssuer(config.supabaseUrl),
    keys: supabaseKeys(config.supabaseUrl),
  }),
  joinTokens: createJoinTokens(randomBytes(32), nowMs),
  clientOrigins: config.clientOrigins,
  nowMs,
  log,
  devTools: config.devTools,
});

// On SIGTERM Colyseus closes every room first, and each room saves its world
// and everyone in it as it closes.
server.onShutdown(async () => {
  log.info("server_stopped");
  await stopMonitoring();
});

startDailyJob(
  "cleanup_stale_guests",
  () => repo.cleanupStaleGuests(balance.accounts.guestCleanupDays),
  log,
);

// Reports and their screenshots are kept for a while, then removed (D-300).
startDailyJob(
  "cleanup_old_bug_reports",
  () => bugReports.cleanup(balance.bugReports.keepDays),
  log,
);

await server.listen(config.port, "0.0.0.0");
log.info("server_listening", { port: config.port });
