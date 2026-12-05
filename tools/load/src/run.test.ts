import { describe, expect, test } from "vitest";
import { overBudget, runLoad } from "./run";

describe("the load script (14)", () => {
  test("bots really play: they break, place, and the world saves", async () => {
    // A clock that says every tick took a quarter of a millisecond, so the test is about the bots.
    let now = 0;
    const report = await runLoad({ bots: 8, seconds: 90, seed: 7, clock: () => (now += 0.125) });
    expect(report.ticks).toBe(1800);
    expect(report.broken).toBeGreaterThan(10);
    expect(report.placed).toBeGreaterThan(0);
    expect(report.saves).toBeGreaterThan(0);
    expect(report.tickMs.mean).toBeCloseTo(0.125, 5);
    // Nobody is thrown out for moving too fast or flooding.
    expect(Object.keys(report.refused).filter((key) => key.startsWith("closed"))).toEqual([]);
    expect(overBudget(report)).toEqual([]);
    // 1800 real ticks of a busy island: a few seconds here, more on a shared CI runner.
  }, 60_000);

  test("the same seed gives the same run", async () => {
    const run = () => runLoad({ bots: 3, seconds: 20, seed: 11, clock: () => 0 });
    const [a, b] = [await run(), await run()];
    expect(a).toEqual(b);
  }, 60_000);

  test("a slow or idle run is called out", () => {
    const report = {
      bots: 8,
      ticks: 100,
      tickMs: { mean: 2.5, p99: 9, worst: 12 },
      kbPerClientSecond: 25,
      broken: 0,
      placed: 3,
      refused: {},
      saves: 1,
      island: null,
      bankedHourMs: 250,
    };
    expect(overBudget(report)).toHaveLength(5);
  });
});
