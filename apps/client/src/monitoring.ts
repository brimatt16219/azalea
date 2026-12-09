import * as Sentry from "@sentry/react";

declare const __RELEASE__: string;

/**
 * Error reporting. Off unless the build has a DSN, so local development and
 * tests send nothing. Reports carry no names, emails or addresses, and there
 * is no session recording.
 */
export function startMonitoring(env: Record<string, string | boolean | undefined>): boolean {
  const dsn = env["VITE_SENTRY_DSN"];
  if (typeof dsn !== "string" || dsn.length === 0) return false;
  Sentry.init({
    dsn,
    release: __RELEASE__,
    environment: typeof env["MODE"] === "string" ? env["MODE"] : "production",
    // Collect as little as possible: no user details, cookies, headers, bodies or query strings.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // Errors only for now. Performance tracing can be turned on when it is needed.
    tracesSampleRate: 0,
  });
  return true;
}

/** The id of the last error sent to Sentry, for a bug report to point at (D-300). */
export function lastSentryEventId(): string | undefined {
  return Sentry.lastEventId();
}

const report = Sentry.reactErrorHandler();
type ReportInfo = Parameters<typeof report>[1];
const onReactError = (error: unknown, info: { componentStack?: string | undefined }) =>
  report(error, info as ReportInfo);

/** Passed to React so errors inside components are reported too. */
export const reactErrorOptions = {
  onUncaughtError: onReactError,
  onCaughtError: onReactError,
  onRecoverableError: onReactError,
};
