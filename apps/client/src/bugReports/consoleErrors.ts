import { balance } from "@azalea/content";

/** One line for any thrown value, short enough to send. */
export function describeError(value: unknown): string {
  if (value instanceof Error) {
    const where = value.stack?.split("\n")[1]?.trim();
    return where ? `${value.name}: ${value.message} (${where})` : `${value.name}: ${value.message}`;
  }
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * The last few errors, newest last, for a bug report to carry (issue 241).
 * Only errors: never ordinary console lines, which could hold chat.
 */
export class ErrorLog {
  private readonly lines: string[] = [];

  constructor(private readonly keep: number = balance.bugReports.consoleErrors) {}

  add(value: unknown): void {
    this.lines.push(describeError(value).slice(0, 500));
    while (this.lines.length > this.keep) this.lines.shift();
  }

  recent(): string[] {
    return [...this.lines];
  }
}

/** The app's own log, filled once `watchErrors` runs. */
export const errorLog = new ErrorLog();

/**
 * Listens for uncaught errors, refused promises and console.error. Returns a
 * function that stops listening.
 */
export function watchErrors(scope: Window = window, log: ErrorLog = errorLog): () => void {
  const onError = (event: ErrorEvent) => log.add(event.error ?? event.message);
  const onRejection = (event: PromiseRejectionEvent) => log.add(event.reason);
  scope.addEventListener("error", onError);
  scope.addEventListener("unhandledrejection", onRejection);
  const original = console.error;
  console.error = (...args: unknown[]) => {
    log.add(args.map(describeError).join(" "));
    original.apply(console, args);
  };
  return () => {
    scope.removeEventListener("error", onError);
    scope.removeEventListener("unhandledrejection", onRejection);
    console.error = original;
  };
}
