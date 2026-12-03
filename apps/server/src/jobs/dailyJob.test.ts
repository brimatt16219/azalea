import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createLogger } from "../log";
import { startDailyJob } from "./dailyJob";

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(task: () => Promise<number>) {
  const lines: Record<string, unknown>[] = [];
  const log = createLogger((line) => lines.push(JSON.parse(line) as Record<string, unknown>));
  const stop = startDailyJob("cleanup", task, log, 1000);
  return { lines, stop };
}

test("runs once soon after start, then once a day", async () => {
  const task = vi.fn(() => Promise.resolve(3));
  const { lines, stop } = setup(task);
  expect(task).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  expect(task).toHaveBeenCalledTimes(1);
  expect(lines.at(-1)).toMatchObject({ event: "job_done", job: "cleanup", count: 3 });
  await vi.advanceTimersByTimeAsync(DAY_MS);
  expect(task).toHaveBeenCalledTimes(2);
  stop();
});

test("a failed run is logged and the next day still runs", async () => {
  const task = vi
    .fn<() => Promise<number>>()
    .mockRejectedValueOnce(new Error("database is napping"))
    .mockResolvedValue(0);
  const { lines, stop } = setup(task);
  await vi.advanceTimersByTimeAsync(1000);
  expect(lines.at(-1)).toMatchObject({ event: "job_failed", level: "error" });
  await vi.advanceTimersByTimeAsync(DAY_MS);
  expect(lines.at(-1)).toMatchObject({ event: "job_done", count: 0 });
  stop();
});

test("stopping it stops it", async () => {
  const task = vi.fn(() => Promise.resolve(0));
  const { stop } = setup(task);
  stop();
  await vi.advanceTimersByTimeAsync(2 * DAY_MS);
  expect(task).not.toHaveBeenCalled();
});
