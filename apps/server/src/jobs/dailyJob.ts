import type { Logger } from "../log";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Runs a housekeeping task once shortly after start, then once a day. A failed
 * run is logged and tried again the next day: housekeeping never takes the
 * server down. Returns a function that stops it.
 */
export function startDailyJob(
  name: string,
  task: () => Promise<number>,
  log: Logger,
  firstDelayMs = 60_000,
): () => void {
  const run = () => {
    task().then(
      (count) => log.info("job_done", { job: name, count }),
      (error: unknown) => log.error("job_failed", { job: name, message: String(error) }),
    );
  };
  const first = setTimeout(run, firstDelayMs);
  const daily = setInterval(run, DAY_MS);
  // Housekeeping should not keep a stopping server alive.
  first.unref();
  daily.unref();
  return () => {
    clearTimeout(first);
    clearInterval(daily);
  };
}
