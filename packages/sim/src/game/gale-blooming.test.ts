import { GROUND_Z, balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, World, defs, festivalDay, house } from "../testing/game";
import { breakTargetAt } from "./actions";
import { objectivesHold } from "./almanac";
import { weaponSlotsOpen } from "./combat";
import { Draft, ticks } from "./draft";
import { derbyCaught } from "./festivals";
import { plotGridSize, plotOrigin } from "./plots";
import type { GameEvent, ZoneState } from "./state";

/**
 * The Gale capstone, the third Blooming, the Gale festivals and the Gale
 * villagers (docs/26-milestone-v0.5-spec.md, call 33, 5.14, acceptance 250 to
 * 253, D-198).
 */

const { ticksPerHour, hoursPerDay, dayStartHour } = balance.time;
const DAY = hoursPerDay * ticksPerHour;
const AZALEA = { x: 2, y: 3, z: GROUND_Z + 1 } as const;
const DERBY_DAY = festivalDay("festival.fishing_derby");
const KITE_DAY = festivalDay("festival.kite_fair");

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);
const homeOf = (world: World): ZoneState => {
  const home = world.state.zones[HOME];
  if (!home) throw new Error("no home");
  return home;
};
const draftOf = (world: World) => new Draft(world.state, world.ctx, world.state.tick);

describe("the Gale capstone (test 250)", () => {
  test("Ready to Bloom waits for the Squall Matron and counts an unattended sieve line", () => {
    const quest = defs.quest("quest.gale.ready_to_bloom");
    expect(quest?.needs).toEqual(["quest.gale.the_squall_matron"]);
    expect(quest?.objectives).toContainEqual({
      count: "unattended_sieved:te.auto_sieve",
      atLeast: 200,
    });
    expect(defs.quest("quest.gale.third_petal")?.objectives).toEqual([{ flag: "bloom.3" }]);
    expect(content.blooms.find((one) => one.index === 3)?.capstone).toBe(
      "quest.gale.ready_to_bloom",
    );
  });
});

describe("the third Blooming (test 251)", () => {
  function bloomed(): { world: World; before: ZoneState } {
    const world = World.starter();
    world.join("ada", 2.5, 4.5);
    const grown = { ...homeOf(world), bounds: { minX: -34, minY: -34, maxX: 37, maxY: 37 } };
    world.state = {
      ...world.state,
      blooms: 2,
      flags: { ...world.state.flags, "bloom.1": true, "bloom.2": true },
      zones: { ...world.state.zones, [HOME]: grown },
      plots: {
        "3,2": { raised: true, feature: "plot.grove" },
        "0,4": { raised: false, offer: ["plot.pond"] },
      },
    };
    const before = homeOf(world);
    world.step({ type: "finishQuests", quests: ["quest.gale.ready_to_bloom"] });
    expect(world.act("ada", { type: "interact", verb: "bloom", ...AZALEA })).toBeUndefined();
    world.events = [];
    world.tick(ticks(balance.bloom.ritualSec) + 1);
    return { world, before };
  }

  test("it opens petal 3 and grows home to 96 by 96 with a 7 by 7 grid, every plot kept", () => {
    const { world, before } = bloomed();
    expect(world.state.blooms).toBe(3);
    expect(world.state.flags["bloom.3"]).toBe(true);
    const home = homeOf(world);
    expect(home.bounds).toEqual({ minX: -46, minY: -46, maxX: 49, maxY: 49 });
    expect(home.bounds.maxX - home.bounds.minX + 1).toBe(96);
    expect(plotGridSize(balance.plots, before.bounds)).toBe(5);
    expect(plotGridSize(balance.plots, home.bounds)).toBe(7);
    expect(of(world, "zoneGrew")).toEqual([
      { type: "zoneGrew", zoneId: HOME, bounds: home.bounds, shift: [1, 1] },
    ]);
    expect(world.state.plots["4,3"]).toEqual({ raised: true, feature: "plot.grove" });
    expect(world.state.plots["1,5"]).toEqual({ raised: false, offer: ["plot.pond"] });
    expect(plotOrigin(balance.plots, home.bounds, 4, 3)).toEqual(
      plotOrigin(balance.plots, before.bounds, 3, 2),
    );
    expect(home.tileEntities.get(`${AZALEA.x},${AZALEA.y},${AZALEA.z}`)?.def).toBe("te.azalea");
  });

  test("caps rise by Blooms, no third weapon slot opens, and the Kite and Cloud Fair waits for it", () => {
    const { world } = bloomed();
    expect(balance.plots.cap[3]).toBe(24);
    // Canopy's cap rose to 32 in v0.8 (D-277).
    expect(balance.villagers.cap[3]).toBe(32);
    expect(weaponSlotsOpen(draftOf(world))).toBe(2);
    expect(content.festivals.find((one) => one.id === "festival.kite_fair")?.opensWith).toBe(
      "bloom.3",
    );
  });

  test("the Calling Stones stand asleep on free ground near the Azalea and cannot be broken", () => {
    const { world } = bloomed();
    const stones = [...homeOf(world).tileEntities.values()].filter(
      (one) => one.def === "te.calling_stone",
    );
    expect(stones).toHaveLength(3);
    for (const stone of stones) {
      expect(stone.z).toBe(GROUND_Z + 1);
      expect(Math.hypot(stone.x - AZALEA.x, stone.y - AZALEA.y)).toBeLessThan(16);
    }
    const draft = draftOf(world);
    const home = draft.zone(HOME);
    if (!home) throw new Error("no home");
    for (const stone of stones) {
      expect(breakTargetAt(home, { x: stone.x, y: stone.y, z: stone.z }).ok).toBe(false);
    }
  });
});

// The festivals (test 252): the derby and the kite course, solo and with four.

function fairWorld(players: number): World {
  const built = house();
  const world = World.of([BIG_LAWN, ...built.boxes], built.entities, { hour: 12 });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.join("ada", 2.5, 2.5);
  for (let i = 1; i < players; i++) world.join(`friend${i}`, 3.5 + i, 2.5);
  return world;
}

function reach(world: World, day: number, hour: number): void {
  const tickOfDay = (hour - dayStartHour) * ticksPerHour - 1;
  world.state =
    tickOfDay < 0
      ? { ...world.state, clock: { day: day - 1, tickOfDay: DAY - 1 } }
      : { ...world.state, clock: { day, tickOfDay } };
  world.tick();
}

function endGame(world: World): void {
  const hunt = world.state.festival?.hunt;
  if (!hunt) throw new Error("no game running");
  world.events = [];
  world.state = { ...world.state, tick: hunt.endsAtTick - 1 };
  world.tick();
}

describe("the Fishing Derby (test 252)", () => {
  function catches(world: World, who: string, size: number, stars: number): void {
    const draft = draftOf(world);
    derbyCaught(draft, who, size, stars);
    world.state = draft.finish();
  }

  test("solo: fish caught while it runs score their size and stars, and the best catch wins", () => {
    const world = fairWorld(1);
    reach(world, DERBY_DAY, 6);
    expect(world.state.festival?.id).toBe("festival.fishing_derby");
    // A fish before the derby starts counts for nothing.
    catches(world, "ada", 80, 3);
    reach(world, DERBY_DAY, 13);
    catches(world, "ada", 60, 2);
    catches(world, "ada", 50, 1);
    const perStar = balance.festival.derby.perStar;
    expect(world.state.festival?.hunt?.found["ada"]).toBe(60 + 50 + 3 * perStar);
    const pels = world.player("ada").pels;
    endGame(world);
    const [result] = of(world, "festivalResult");
    expect(result?.places[0]).toEqual({ profileId: "ada", score: 170, prize: 0 });
    expect(world.player("ada").pels).toBe(pels + 500);
    expect(world.has("ada", "item.cloud_bait")).toBe(10);
  });

  test("with four players the villagers fish harder, and a quiet player can still place", () => {
    const world = fairWorld(4);
    reach(world, DERBY_DAY, 6);
    reach(world, DERBY_DAY, 13);
    catches(world, "ada", 250, 3);
    catches(world, "friend1", 40, 0);
    endGame(world);
    const [result] = of(world, "festivalResult");
    const mul = Math.min(balance.festival.rivalMax, 1 + balance.festival.rivalPerPlayer * 3);
    const top = result?.places[0];
    expect(top).toEqual({ profileId: "ada", score: 310, prize: 0 });
    const rival = result?.places.find((one) => one.villager);
    if (rival) expect(rival.score).toBe(Math.round(balance.festival.derby.rivals[0] * mul));
    expect(result?.places.some((one) => one.profileId === "friend1")).toBe(true);
  });
});

describe("the Kite and Cloud Fair (test 252)", () => {
  test("no fair before the third petal", () => {
    const world = fairWorld(1);
    world.state = { ...world.state, flags: { "bloom.1": true, "bloom.2": true } };
    reach(world, KITE_DAY, 6);
    expect(world.state.festival).toBeNull();
  });

  test("solo: rings lie round the plaza, a glider is loaned for the course, and rings flown through win", () => {
    const world = fairWorld(1);
    reach(world, KITE_DAY, 6);
    expect(world.state.festival?.id).toBe("festival.kite_fair");
    reach(world, KITE_DAY, 14);
    const { kite } = balance.festival;
    const rings = world.zone.drops.filter((drop) => drop.stack.item === "item.cloud_ring");
    expect(rings).toHaveLength(kite.rings);
    const spawn = world.zone.spawn;
    for (const ring of rings) {
      expect(
        Math.hypot(ring.x - 0.5 - Math.floor(spawn.x), ring.y - 0.5 - Math.floor(spawn.y)),
      ).toBeLessThanOrEqual(kite.radius);
    }
    expect(world.player("ada").modifiers.map((one) => one.id)).toContain("modifier.kite_glider");
    for (const ring of rings.slice(0, 5)) {
      world.patch("ada", {
        body: { ...world.player("ada").body, x: ring.x, y: ring.y, h: ring.h },
      });
      world.tick(2);
    }
    expect(world.state.counters["kite_rings"]).toBe(5);
    endGame(world);
    const [result] = of(world, "festivalResult");
    expect(result?.places[0]).toEqual({ profileId: "ada", score: 5, prize: 0 });
    expect(world.has("ada", "item.glider")).toBe(1);
    expect(world.zone.drops.some((drop) => drop.stack.item === "item.cloud_ring")).toBe(false);
    // The loan ends with the course.
    world.tick(2);
    expect(world.player("ada").modifiers.map((one) => one.id)).not.toContain(
      "modifier.kite_glider",
    );
  });

  test("with four players every one is loaned a glider and the villagers' shares are split", () => {
    const world = fairWorld(4);
    reach(world, KITE_DAY, 6);
    reach(world, KITE_DAY, 14);
    for (const id of ["ada", "friend1", "friend2", "friend3"]) {
      expect(world.player(id).modifiers.map((one) => one.id)).toContain("modifier.kite_glider");
    }
    const [ring] = world.zone.drops.filter((drop) => drop.stack.item === "item.cloud_ring");
    if (!ring) throw new Error("no ring");
    world.patch("friend2", {
      body: { ...world.player("friend2").body, x: ring.x, y: ring.y, h: ring.h },
    });
    world.tick(2);
    endGame(world);
    const [result] = of(world, "festivalResult");
    expect(result?.places[0]).toMatchObject({ profileId: "friend2", score: 1 });
    for (const rival of result?.places.filter((one) => one.villager) ?? []) {
      expect(rival.score).toBeLessThanOrEqual(1);
    }
  });
});

describe("the Gale villagers (test 253)", () => {
  const ARRIVE = {
    "villager.ember": { counters: { torque_runs: 1 } },
    "villager.atlas": { counters: { islands_found: 1 } },
    "villager.greta": { counters: { biome_bosses: 1 } },
  } as const;

  test("each waits for the second petal and for what they teach", () => {
    for (const [id, given] of Object.entries(ARRIVE)) {
      const def = defs.villager(id);
      if (!def) throw new Error(`no ${id}`);
      const world = World.starter();
      world.state = { ...world.state, flags: { "bloom.1": true, "bloom.2": true } };
      expect(objectivesHold(draftOf(world), def.arrival)).toBe(false);
      world.state = { ...world.state, counters: { ...world.state.counters, ...given.counters } };
      expect(objectivesHold(draftOf(world), def.arrival)).toBe(true);
      world.state = { ...world.state, flags: { "bloom.1": true } };
      expect(objectivesHold(draftOf(world), def.arrival)).toBe(false);
    }
  });

  test("Marlow waits for the Helm to stand", () => {
    const def = defs.villager("villager.marlow");
    if (!def) throw new Error("no Marlow");
    const world = World.of([BIG_LAWN], [{ def: "te.helm", at: [3, 3, 9] }]);
    world.state = { ...world.state, flags: { "bloom.1": true, "bloom.2": true } };
    expect(objectivesHold(draftOf(world), def.arrival)).toBe(true);
    const bare = World.of([BIG_LAWN], []);
    bare.state = { ...bare.state, flags: { "bloom.1": true, "bloom.2": true } };
    expect(objectivesHold(draftOf(bare), def.arrival)).toBe(false);
  });
});
