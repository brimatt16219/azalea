import { describe, expect, test } from "vitest";
import { passOverBudget, runPassChecks } from "./checks";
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
    // The v0.3 jobs (spec 8): every one of them was done.
    expect(report.jobs.shipped).toBeGreaterThan(0);
    expect(report.jobs.cooked).toBeGreaterThan(0);
    expect(report.jobs.eaten).toBeGreaterThan(0);
    expect(report.jobs.casts).toBeGreaterThan(0);
    expect(report.jobs.caught).toBeGreaterThan(0);
    expect(report.island).toMatchObject({ kitchen: 6, sprinklers: 4 });
    expect(overBudget(report)).toEqual([]);
    // 1800 real ticks of a busy island: a few seconds here, more on a shared CI runner.
  }, 60_000);

  test("the same seed gives the same run", async () => {
    const run = () => runLoad({ bots: 3, seconds: 20, seed: 11, clock: () => 0 });
    const [a, b] = [await run(), await run()];
    expect(a).toEqual(b);
  }, 60_000);

  test("the timed passes run whole, and a kitchen and a greenhouse are kept once found", () => {
    // Every clock read moves on by a tenth of a millisecond, so this is about what ran, not speed.
    let now = 0;
    const pass = runPassChecks(() => (now += 0.1));
    expect(pass.kitchenKept).toBe(true);
    expect(pass.greenhouseKept).toBe(true);
    expect(passOverBudget(pass)).toEqual([]);
    expect(
      passOverBudget({ ...pass, morningMs: 6, kitchenMs: 2, greenhouseKept: false }),
    ).toHaveLength(3);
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
      jobs: { shipped: 0, cooked: 0, eaten: 0, casts: 0, caught: 0 },
      island: null,
      bankedHourMs: 250,
    };
    expect(overBudget(report)).toHaveLength(5);
  });
});
