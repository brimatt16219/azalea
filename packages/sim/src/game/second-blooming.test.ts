import { GROUND_Z, balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import { blockAt } from "../world/grid";
import { Draft, ticks } from "./draft";
import { weaponSlotsOpen } from "./combat";
import { plotGridSize, plotOrigin } from "./plots";
import type { GameEvent, ZoneState } from "./state";

/**
 * The Hearth capstone and the second Blooming (docs/25-milestone-v0.4-spec.md,
 * 5.13 and call 35, acceptance tests 191 and 192, D-143).
 */

const MOSSWOOD = "zone.mosswood";
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const AZALEA = { x: 2, y: 3, z: GROUND_Z + 1 } as const;
const of = (world: World, type: GameEvent["type"]) =>
  world.events.filter((event) => event.type === type);
const homeOf = (world: World): ZoneState => {
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  return home;
};

function rootcellar() {
  const found = content.dungeons.find((one) => one.id === "dungeon.rootcellar");
  if (!found) throw new Error("no Rootcellar");
  return found;
}

describe("the Rootcellar docks (test 191)", () => {
  test("it drifts in at the next 6:00 once the town holds, east of the island, and Old Mossback opens the way", () => {
    const world = World.starter();
    world.join("ada", 2.5, 4.5);
    world.state = { ...world.state, blooms: 1, flags: { ...world.state.flags, "bloom.1": true } };
    world.step({ type: "finishQuests", quests: ["quest.hearth.island_drifts"] });
    expect(world.state.zones[MOSSWOOD]).toBeUndefined();
    world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
    world.events = [];
    world.tick(1);
    expect(of(world, "docked")).toContainEqual({
      type: "docked",
      dungeon: "dungeon.rootcellar",
      zoneId: MOSSWOOD,
    });
    // A pier runs west from the dock toward the island, and the gangplank leads over.
    const [x, y] = rootcellar().dock.at;
    const home = homeOf(world);
    expect(defs.blockTable.idOf(blockAt(home.grid, x - 1, y, GROUND_Z))).toBe(
      "block.heartwood_planks",
    );
    expect(home.tileEntities.get(`${x},${y},${GROUND_Z + 1}`)?.state.link?.to?.zoneId).toBe(
      MOSSWOOD,
    );

    // The Blooming waits for Old Mossback, and comes once he is soothed.
    expect(defs.quest("quest.hearth.ready_to_bloom")?.needs).toEqual(["quest.hearth.old_mossback"]);
    expect(world.state.quests["quest.hearth.old_mossback"]).toBeUndefined();
    world.step({ type: "finishQuests", quests: ["quest.hearth.ember_lantern"] });
    world.state = {
      ...world.state,
      counters: { ...world.state.counters, "soothed:creature.old_mossback": 1 },
    };
    world.step({ type: "finishQuests", quests: [] });
    expect(world.state.quests["quest.hearth.old_mossback"]).toBeDefined();
  });
});

describe("the second Blooming (test 192)", () => {
  function bloomed(): { world: World; before: ZoneState } {
    const world = World.starter();
    world.join("ada", 2.5, 4.5);
    world.step({ type: "finishQuests", quests: ["quest.sprout.second_petal"] });
    world.state = {
      ...world.state,
      blooms: 1,
      flags: { ...world.state.flags, "bloom.1": true },
      plots: {
        "2,1": { raised: true, feature: "plot.grove" },
        "1,0": { raised: false, offer: ["plot.pond"] },
      },
    };
    const before = homeOf(world);
    world.step({ type: "finishQuests", quests: ["quest.hearth.ready_to_bloom"] });
    expect(world.act("ada", { type: "interact", verb: "bloom", ...AZALEA })).toBeUndefined();
    world.events = [];
    world.tick(ticks(balance.bloom.ritualSec) + 1);
    return { world, before };
  }

  test("it opens petal 2 and grows home to 72 by 72 with a 5 by 5 grid, every plot kept where it lies", () => {
    const { world, before } = bloomed();
    expect(world.state.blooms).toBe(2);
    expect(world.state.flags["bloom.2"]).toBe(true);
    const home = homeOf(world);
    expect(home.bounds).toEqual({ minX: -34, minY: -34, maxX: 37, maxY: 37 });
    expect(home.bounds.maxX - home.bounds.minX + 1).toBe(72);
    expect(plotGridSize(balance.plots, before.bounds)).toBe(3);
    expect(plotGridSize(balance.plots, home.bounds)).toBe(5);
    expect(of(world, "zoneGrew")).toEqual([
      { type: "zoneGrew", zoneId: HOME, bounds: home.bounds, shift: [1, 1] },
    ]);
    // The raised plot and the offer moved in the grid, not on the ground.
    expect(world.state.plots["3,2"]).toEqual({ raised: true, feature: "plot.grove" });
    expect(world.state.plots["2,1"]).toEqual({ raised: false, offer: ["plot.pond"] });
    expect(plotOrigin(balance.plots, home.bounds, 3, 2)).toEqual(
      plotOrigin(balance.plots, before.bounds, 2, 1),
    );
    // The starter island is the middle of the new grid, and the island itself is untouched.
    expect(plotOrigin(balance.plots, home.bounds, 2, 2)).toEqual(
      plotOrigin(balance.plots, before.bounds, 1, 1),
    );
    expect(home.tileEntities.get(`${AZALEA.x},${AZALEA.y},${AZALEA.z}`)?.def).toBe("te.azalea");
  });

  test("the cap is 14 plots, a plot of the new ring can be raised, and the second weapon slot opens", () => {
    const { world } = bloomed();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(weaponSlotsOpen(draft)).toBe(2);
    expect(balance.plots.cap[2]).toBe(14);
    // A plot on the new ring beside the raised one can be looked at.
    world.events = [];
    expect(world.step({ type: "plotLook", profileId: "ada", px: 4, py: 2 })).toBeUndefined();
    expect(of(world, "plotOffer")).toHaveLength(1);
    expect(world.step({ type: "plotLook", profileId: "ada", px: 5, py: 2 })).toBe("not_allowed");
  });

  test("the four neighbors of the Blooming, the Harvest Fair and the permits wait for its flag", () => {
    for (const id of ["basil", "thatch", "mabel", "thimble"]) {
      expect(defs.villager(`villager.${id}`)?.arrival).toEqual([{ flag: "bloom.2" }]);
    }
    expect(content.festivals.find((one) => one.id === "festival.harvest_fair")?.opensWith).toBe(
      "bloom.2",
    );
  });
});
