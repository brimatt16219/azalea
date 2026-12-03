import * as Sentry from "@sentry/node";
import type { ServerConfig } from "./config";
import type { LogFields, Logger } from "./log";

/**
 * Error reporting. Off unless SENTRY_DSN is set, so local runs and tests send
 * nothing. Returns a logger that also reports every `error` line: the code
 * already logs what matters (failed saves, failed requests), so there is one
 * place to look. Log fields never hold tokens or keys (see log.ts).
 */
export function startMonitoring(config: ServerConfig, log: Logger): Logger {
  if (!config.sentryDsn) return log;

  Sentry.init({
    dsn: config.sentryDsn,
    release: config.release,
    environment: "production",
    // Collect as little as possible: no user details, cookies, headers, bodies or query strings.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
  });
  // One line per start: shows that reporting works, and marks each release.
  Sentry.captureMessage("Azalea server started", "info");

  return {
    info: log.info,
    warn: log.warn,
    error(event: string, fields?: LogFields) {
      log.error(event, fields);
      Sentry.captureMessage(event, { level: "error", extra: fields ?? {} });
    },
  };
}

/** Sends anything still waiting before the process exits. */
export async function stopMonitoring(): Promise<void> {
  // flush, not close: worlds are still saving as the server stops, and a failed save must be reported.
  await Sentry.flush(2000);
}
