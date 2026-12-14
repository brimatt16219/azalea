import { describe, expect, test } from "vitest";
import { balance } from "@azalea/content";
import { passOverBudget, runPassChecks } from "./checks";
import { fastestOf, overBudget, runLoad } from "./run";
import { runV04Checks, v04OverBudget } from "./v04";
import { runV05Checks, v05OverBudget } from "./v05";
import { runV06Checks, v06OverBudget } from "./v06";
import { runV07Checks, v07OverBudget } from "./v07";
import { V08_SCENES, runV08Checks, v08OverBudget } from "./v08";
import { V09_SCENES, runV09Checks, v09OverBudget } from "./v09";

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
    expect(report.island).toMatchObject({ kitchen: 6, sprinklers: 4, torque: 40, trains: 2 });
    // The v0.6 Spark base (spec 14): its machines make, its ducts carry, its trains stop.
    expect(report.island).toMatchObject({ spark: 20, extractors: 10, signals: 60, scheduled: 2 });
    expect(report.sparkBase?.made).toBeGreaterThan(0);
    expect(report.sparkBase?.ducted).toBeGreaterThan(0);
    expect(report.sparkBase?.stops).toBeGreaterThan(0);
    expect(report.sparkBase?.lit).toBe(balance.signals.max);
    // The v0.7 flower farm and circle (spec 14): the daisies harvest and an infusion runs each hour.
    expect(report.island).toMatchObject({
      magicFlowers: 40,
      spreaders: 8,
      functional: 6,
      altars: 1,
    });
    expect(report.magic?.share).toBe(1);
    expect(report.magic?.harvests).toBeGreaterThan(0);
    expect(report.magic?.infusions).toBe(2);
    // The two trains go round their loop the whole run, kept going by its boosters.
    expect(report.trainTiles).toBeGreaterThan(8 * 4 * 60);
    // The v0.4 dungeon (spec 14): four bots fight a full zone of creatures all run.
    expect(report.creatures.peak).toBe(balance.combat.creaturesPerZone);
    expect(report.creatures.mean).toBeGreaterThan(balance.combat.creaturesPerZone - 2);
    expect(overBudget(report)).toEqual([]);
    // 1800 real ticks of a busy island: a few seconds here, more on a shared CI runner.
  }, 60_000);

  test("the same seed gives the same run", async () => {
    const run = () => runLoad({ bots: 3, seconds: 20, seed: 11, clock: () => 0 });
    const [a, b] = [await run(), await run()];
    expect(a).toEqual(b);
  }, 60_000);

  test("runs of one seed are taken tick by tick at their fastest", async () => {
    let now = 0;
    const slow = await runLoad({ bots: 2, seconds: 5, seed: 3, clock: () => (now += 1) });
    let then = 0;
    const fast = await runLoad({ bots: 2, seconds: 5, seed: 3, clock: () => (then += 0.5) });
    // A busy moment in one run only: tick 50 of the fast run took 30 ms.
    fast.times[50] = 30;
    const both = fastestOf([slow, fast]);
    expect(both.tickMs.worst).toBeLessThanOrEqual(1);
    expect(both.times[50]).toBe(slow.times[50]);
  }, 60_000);

  test("the v0.4 scenes run whole and each does its work", () => {
    let now = 0;
    const v04 = runV04Checks(() => (now += 0.01));
    expect(v04.did.harvested).toBeGreaterThan(0);
    expect(v04.did.served).toBeGreaterThan(0);
    expect(v04.did.pods).toBeGreaterThan(0);
    expect(v04.did.moves).toBeGreaterThan(10);
    expect(v04.dungeonRooms).toBeGreaterThanOrEqual(10);
    expect(v04OverBudget(v04)).toEqual([]);
    expect(
      v04OverBudget({
        ...v04,
        festival: { meanMs: 3, worstMs: 12 },
        dungeonMs: 6,
        draughtsMs: 6,
      }),
    ).toHaveLength(4);
  }, 120_000);

  test("the v0.5 scenes run whole and each does its work", () => {
    let now = 0;
    const v05 = runV05Checks(() => (now += 0.01));
    expect(v05.did.tiles).toBeGreaterThan(0);
    expect(v05.did.moved).toBeGreaterThan(0);
    expect(v05.did.creatures).toBeGreaterThan(10);
    expect(v05.islandRooms).toBeGreaterThanOrEqual(20);
    expect(v05OverBudget(v05)).toEqual([]);
    expect(
      v05OverBudget({ ...v05, torqueMs: 2, cartKBs: 3, eddy: { meanMs: 3, worstMs: 12 } }),
    ).toHaveLength(4);
  }, 120_000);

  test("the v0.6 scenes run whole and each does its work", () => {
    let now = 0;
    const v06 = runV06Checks(() => (now += 0.01));
    expect(v06.did.share).toBeGreaterThan(0);
    expect(v06.did.lit).toBeGreaterThan(0);
    expect(v06.did.ducted).toBeGreaterThan(0);
    expect(v06.did.tiles).toBeGreaterThan(0);
    expect(v06.did.riders).toBe(8);
    expect(v06.foundryRooms).toBeGreaterThanOrEqual(50);
    expect(v06OverBudget(v06)).toEqual([]);
    expect(
      v06OverBudget({ ...v06, sparkMs: 2, signalMs: 2, ducts: { meanMs: 3, worstMs: 12 } }),
    ).toHaveLength(4);
  }, 120_000);

  test("the v0.7 scenes run whole and each does its work", () => {
    let now = 0;
    const v07 = runV07Checks(() => (now += 0.01));
    expect(v07.did.share).toBe(1);
    expect(v07.did.harvested).toBeGreaterThan(0);
    expect(v07.did.solved).toBe(true);
    expect(v07.did.offers).toBe(balance.lectern.offers);
    expect(v07.did.wobbles).toBeGreaterThan(0);
    expect(v07.did.infused).toBe(3);
    expect(v07.reachRooms).toBeGreaterThanOrEqual(50);
    expect(v07OverBudget(v07)).toEqual([]);
    expect(
      v07OverBudget({ ...v07, nectarMs: 2, puzzleMs: 1, infusionMs: 1, reachMs: 12 }),
    ).toHaveLength(4);
  }, 120_000);

  test("the v0.8 scenes run whole and each does its work", () => {
    let now = 0;
    const v08 = runV08Checks(() => (now += 0.001));
    expect(v08.did.queens).toBe(V08_SCENES.APIARIES);
    expect(v08.did.cycles).toBeGreaterThan(0);
    expect(v08.did.bugsSeen).toBeGreaterThan(0);
    expect(v08.did.mostBugs).toBeLessThanOrEqual(balance.bugs.perPlayer);
    expect(v08.did.points).toBeGreaterThanOrEqual(400);
    expect(v08.did.made).toBeGreaterThan(0);
    expect(v08OverBudget(v08)).toEqual([]);
    expect(v08OverBudget({ ...v08, districtsMs: 2, hivesBankedMs: 300 })).toHaveLength(2);
  }, 240_000);

  test("the v0.9 scenes run whole and each does its work", () => {
    let now = 0;
    const v09 = runV09Checks(() => (now += 0.001));
    expect(v09.did.golems).toBe(V09_SCENES.GOLEMS);
    expect(v09.did.jobs).toBeGreaterThan(0);
    expect(v09.did.starlight).toBeGreaterThan(0);
    expect(v09.did.casts).toBeGreaterThan(0);
    expect(v09OverBudget(v09)).toEqual([]);
    expect(v09OverBudget({ ...v09, starlightMs: 2, golemsBankedMs: 300 })).toHaveLength(2);
  }, 400_000);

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
      tickMs: { mean: 2.5, p99: 9, worst: 12, firstSecondWorst: 14 },
      kbPerClientSecond: 25,
      broken: 0,
      placed: 3,
      refused: {},
      saves: 1,
      jobs: { shipped: 0, cooked: 0, eaten: 0, casts: 0, caught: 0 },
      island: null,
      creatures: { peak: 0, mean: 0 },
      bankedHourMs: 250,
      trainTiles: 0,
      sparkBase: null,
      magic: null,
      life: null,
      deep: null,
      times: new Float64Array(100),
    };
    expect(overBudget(report)).toHaveLength(5);
  });
});
