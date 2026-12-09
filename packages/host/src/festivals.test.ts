import { balance, content } from "@azalea/content";
import { BIG_LAWN, World, festivalDay } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * The sky caravan and the festivals over real messages
 * (docs/25-milestone-v0.4-spec.md, 5.4, 5.14 and 6.12), acceptance 193. The
 * rules are tested in packages/sim.
 */
const Z = 9;
const DOCK = { x: 2, y: 6, z: Z } as const;
const { ticksPerHour, hoursPerDay, dayStartHour } = balance.time;
const DAY = hoursPerDay * ticksPerHour;

async function island(day: number, tickOfDay: number) {
  const world = World.of([BIG_LAWN], [{ def: "te.caravan_dock", at: [DOCK.x, DOCK.y, DOCK.z] }]);
  return Rig.ofGame(
    {
      ...world.state,
      blooms: 1,
      flags: { "bloom.1": true },
      clock: { day, tickOfDay },
    },
    { a: { at: [2.5, 4.5], more: { pels: 500 } } },
  );
}

describe("the sky caravan over messages (acceptance 193)", () => {
  test("it docks on its day, everyone hears, and its stock follows the rating's tier", async () => {
    const rig = await island(2, DAY - 3);
    const a = await rig.join("a");
    expect(a.got("welcome")[0]?.caravan).toBeNull();
    rig.run(5);
    const [docked] = a.got("caravan").slice(-1);
    expect(docked?.caravan?.trades).toHaveLength(balance.caravan.stock);
    // A new island is only tidy, well under two stars: every trade is from the first tier.
    expect(a.got("rating").slice(-1)[0]?.stars).toBeLessThan(2);
    // Home lies in Home Skies, whose own wares come too (D-190).
    const firstTier = content.recipes.filter(
      (one) =>
        one.station === "station.caravan" &&
        (!one.requires ||
          ("region" in one.requires && one.requires.region === "region.home_skies")),
    );
    for (const id of docked?.caravan?.trades ?? []) {
      expect(firstTier.some((one) => one.id === id)).toBe(true);
    }

    // At 9:00 it trades at its dock.
    rig.patchGame((game) => ({
      ...game,
      clock: { ...game.clock, tickOfDay: (9 - dayStartHour) * ticksPerHour },
    }));
    const trade = docked?.caravan?.trades[0];
    if (!trade) throw new Error("no trade");
    expect(a.send("craft", { recipeId: trade, count: 1, ...DOCK })).toBeUndefined();
    rig.run();
    const wallet = a.got("walletDelta").slice(-1)[0];
    expect(wallet?.pels).toBeLessThan(500);
    expect(wallet?.reason).toBe("trade");
  });

  test("the caravan and the rating are kept across a restart", async () => {
    const rig = await island(2, DAY - 3);
    await rig.join("a");
    await rig.runSaving(5);
    await rig.restart();
    const again = await rig.join("a");
    const welcome = again.got("welcome").slice(-1)[0];
    expect(welcome?.caravan?.trades).toHaveLength(balance.caravan.stock);
    expect(welcome?.rating.parts.tidiness).toBeGreaterThan(0);
  });
});

describe("a festival over messages (6.12)", () => {
  test("Sprout Day begins at 6:00 for everyone and the hunt's pods count as they are found", async () => {
    // The evening before Sprout Day.
    const rig = await island(festivalDay("festival.sprout_day") - 1, DAY - 3);
    const a = await rig.join("a");
    rig.run(5);
    expect(a.got("festival").slice(-1)[0]?.festival?.id).toBe("festival.sprout_day");
    rig.patchGame((game) => ({
      ...game,
      clock: { ...game.clock, tickOfDay: (12 - dayStartHour) * ticksPerHour - 2 },
    }));
    rig.run(3);
    const hunt = a.got("festival").slice(-1)[0]?.festival?.hunt;
    expect(hunt).toMatchObject({ game: 0, found: {} });
    expect(rig.onGround("item.hunt_pod")).toBe(balance.festival.seedPods);
  });
});
