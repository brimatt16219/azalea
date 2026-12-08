import { GROUND_Z, balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import {
  BURROW,
  HOME_PLANK,
  ZONE,
  beside,
  burrow,
  creaturesIn,
  dungeonOf,
  of,
  piece,
  put,
  soothe,
  travel,
  use,
  zoneOf,
} from "../testing/dungeon";
import { HOME, World, defs, stacks } from "../testing/game";
import { blockAt } from "../world/grid";
import type { DungeonState } from "./state";

/**
 * Old Prickle, the Great Puffbun, brambles, the trial, the heart lift, the
 * island's mornings and docking (docs/25-milestone-v0.4-spec.md, 5.12, 6.9,
 * acceptance tests 164 and 208, D-115).
 */

const DEN = "room.archive_prickles_den";
const HEART = "room.vault_hollow_heart";
const TRIAL = "room.vault_thicket_trial";
const PRICKLE = "creature.old_prickle";
const PUFFBUN = "creature.great_puffbun";
const TOTEM = [232, 5, 9] as const;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;

/** Nothing hurts Ada for the length of a test. */
function safe(world: World, profileId = "ada"): void {
  const player = world.player(profileId);
  world.patch(profileId, { combat: { ...player.combat, safeUntilTick: 1e9 } });
}

function patchDungeon(world: World, change: Partial<DungeonState>): void {
  const zone = zoneOf(world);
  const dungeon = { ...dungeonOf(world), ...change };
  world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: { ...zone, dungeon } } };
}

/** Bo comes in from home by the gangplank, as Ada did. */
function boComesIn(world: World): void {
  world.join("bo", 2.5, 1.5);
  expect(world.act("bo", travel(HOME_PLANK))).toBeUndefined();
  safe(world, "bo");
}

const blockIdAt = (
  zone: { grid: Parameters<typeof blockAt>[0] },
  x: number,
  y: number,
  z: number,
) => defs.blockTable.idOf(blockAt(zone.grid, x, y, z));

describe("Old Prickle and his brambles (5.12)", () => {
  test("soothed, he leaves the Seed Sling to everyone there, and to a friend who comes to his den later", () => {
    const world = burrow();
    safe(world);
    put(world, "ada", 142.5, 31.5);
    world.tick(1);
    expect(creaturesIn(world, DEN).map((one) => one.def)).toEqual([PRICKLE]);
    world.events = [];
    soothe(world, DEN);
    expect(world.has("ada", "item.seed_sling")).toBe(1);
    expect(of(world, "gave")).toEqual([
      expect.objectContaining({ profileId: "ada", creature: PRICKLE }),
    ]);
    expect(dungeonOf(world).soothed).toEqual([PRICKLE]);
    expect(world.state.counters[`soothed:${PRICKLE}`]).toBe(1);

    // He left in a sulk: walking back in brings nobody out, and Ada gets nothing twice.
    put(world, "ada", 120.5, 27.5);
    world.tick(1);
    put(world, "ada", 142.5, 31.5);
    world.tick(1);
    expect(creaturesIn(world, DEN)).toEqual([]);
    expect(world.has("ada", "item.seed_sling")).toBe(1);

    // Bo was not there, and finds the sling in the den.
    boComesIn(world);
    expect(world.has("bo", "item.seed_sling")).toBe(0);
    put(world, "bo", 142.5, 31.5);
    world.tick(1);
    expect(world.has("bo", "item.seed_sling")).toBe(1);
  });

  test("a bramble wall falls to three hits of any weapon, lets a player through, and grows back after 8 s", () => {
    const world = burrow();
    safe(world);
    patchDungeon(world, { soothed: [PRICKLE], cleared: [DEN] });
    put(world, "ada", 141.5, 30.5);
    world.tick(1);
    const thorns = () =>
      (zoneOf(world).combat?.creatures ?? []).find(
        (one) =>
          one.def === "creature.bramble" && Math.floor(one.x) === 141 && Math.floor(one.y) === 29,
      );
    expect(thorns()?.health).toBe(3);
    expect(piece(world, [141, 29, 9]).state.door).toEqual({ open: false });
    const [blade] = stacks("item.twig_blade");
    world.patch("ada", { weapons: [blade ?? null, null, null], aim: { dx: 0, dy: -1 } });
    world.tick(1);
    expect(thorns()?.health).toBe(2);

    for (let i = 0; i < 200 && thorns(); i++) world.tick(1);
    expect(thorns()).toBeUndefined();
    expect(piece(world, [141, 29, 9]).state).toMatchObject({
      door: { open: true },
      fixture: { look: "cut" },
    });
    // Cutting thorns gives no XP and counts nothing.
    expect(world.state.counters["soothed:creature.bramble"]).toBeUndefined();

    // Not while someone stands in it, then 8 s on it is back.
    put(world, "ada", 141.5, 29.5);
    world.tick(8 * 20 + 5);
    expect(piece(world, [141, 29, 9]).state.door).toEqual({ open: true });
    put(world, "ada", 141.5, 31.5);
    world.patch("ada", { weapons: [null, null, null] });
    world.tick(1);
    expect(piece(world, [141, 29, 9]).state).toMatchObject({
      door: { open: false },
      fixture: { look: null },
    });
    expect(thorns()?.health).toBe(3);
  });
});

describe("the Great Puffbun (test 208)", () => {
  test("a seed in her mouth while she yawns leaves her dizzy, taking double damage", () => {
    const world = burrow();
    safe(world);
    put(world, "ada", 204.5, 32.5);
    world.tick(1);
    const her = () => {
      const found = creaturesIn(world, HEART).find((one) => one.def === PUFFBUN);
      if (!found) throw new Error("no Great Puffbun");
      return found;
    };
    // Into her second phase, and still: she yawns.
    const zone = zoneOf(world);
    const combat = zone.combat;
    if (!combat) throw new Error("no fight");
    const creatures = combat.creatures.map((one) =>
      one.def === PUFFBUN ? { ...one, health: Math.round(one.maxHealth * 0.5) } : one,
    );
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...combat, creatures } } },
    };
    for (let i = 0; i < 400 && !her().opening; i++) {
      put(world, "ada", 204.5, 32.5);
      world.tick(1);
    }
    expect(her().opening).not.toBeNull();

    const [sling] = stacks("item.seed_sling");
    const inventory = [...world.player("ada").inventory];
    inventory[0] = sling ?? null;
    const body = world.player("ada").body;
    const length = Math.hypot(her().x - body.x, her().y - body.y);
    world.patch("ada", {
      inventory,
      selected: 0,
      aim: { dx: (her().x - body.x) / length, dy: (her().y - body.y) / length },
    });
    world.events = [];
    expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(of(world, "slung")[0]?.hit).toBe("creature");
    expect(of(world, "dizzy")).toHaveLength(1);
    expect(her().dizzyMul).toBe(2);
    expect(her().dizzyUntilTick).toBeGreaterThan(world.state.tick);
  });

  test("soothed, she gives the Keystone Seed, the last fragment and the rest, stays in the Hollow Heart, and the lift up opens", () => {
    const world = burrow();
    safe(world);
    // The lift beside her door waits for her.
    beside(world, "ada", 183, 30);
    expect(world.act("ada", travel([183, 30, GROUND_Z + 1]))).toBe("shut");

    put(world, "ada", 204.5, 32.5);
    world.tick(1);
    world.events = [];
    soothe(world, HEART);
    for (const item of ["item.sprout_keystone", "item.sprout_staff", "item.great_puffbun_trophy"]) {
      expect(world.has("ada", item), item).toBe(1);
    }
    expect(dungeonOf(world).murals).toContain(5);
    expect(of(world, "mural")).toEqual([expect.objectContaining({ fragment: 5 })]);
    expect(dungeonOf(world).soothed).toEqual([PUFFBUN]);
    expect(world.state.counters[`soothed:${PUFFBUN}`]).toBe(1);

    // She stays calm where she is: no fight comes back in her room.
    put(world, "ada", 190.5, 27.5);
    world.tick(1);
    put(world, "ada", 204.5, 32.5);
    world.tick(1);
    expect(creaturesIn(world, HEART)).toEqual([]);

    beside(world, "ada", 183, 30);
    expect(world.act("ada", travel([183, 30, GROUND_Z + 1]))).toBeUndefined();
    expect(world.player("ada").body).toMatchObject({ x: 32.5, y: 19.5 });
  });

  test("once she is soothed, the island's creatures come back each morning, and the bosses never do (D-095)", () => {
    const world = burrow();
    safe(world);
    const day = world.state.clock.day;
    patchDungeon(world, {
      soothed: [PRICKLE, PUFFBUN],
      cleared: ["room.warren_soft_tunnels", DEN, HEART],
      restockDay: day,
    });
    world.tick(1);
    expect(dungeonOf(world).cleared).toHaveLength(3);
    world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
    world.tick(2);
    expect(dungeonOf(world).cleared).toEqual([DEN, HEART]);
    expect(dungeonOf(world).restockDay).toBe(day + 1);
    put(world, "ada", 82.5, 5.5);
    world.tick(1);
    expect(creaturesIn(world, "room.warren_soft_tunnels").length).toBeGreaterThan(0);
  });
});

describe("the Thicket Trial (5.12)", () => {
  test("the totem calls three waves one after another; the last soothed opens its chests", () => {
    const world = burrow();
    safe(world);
    beside(world, "ada", 228, 2);
    expect(world.act("ada", use([228, 2, 9]))).toBe("shut");

    beside(world, "ada", TOTEM[0], TOTEM[1]);
    world.events = [];
    expect(world.act("ada", use(TOTEM))).toBeUndefined();
    expect(piece(world, TOTEM).state.fixture).toMatchObject({ look: "lit", wave: 0 });
    expect(creaturesIn(world, TRIAL)).toHaveLength(3);
    expect(world.act("ada", use(TOTEM))).toBe("not_allowed");
    soothe(world, TRIAL);
    expect(creaturesIn(world, TRIAL)).toHaveLength(4);
    soothe(world, TRIAL);
    expect(creaturesIn(world, TRIAL)).toHaveLength(5);
    soothe(world, TRIAL);
    expect(of(world, "trialWave").map((one) => one.wave)).toEqual([0, 1, 2]);
    expect(piece(world, TOTEM).state.fixture?.look).toBe("done");
    expect(dungeonOf(world).solved).toContain(TRIAL);
    beside(world, "ada", 228, 2);
    expect(world.act("ada", use([228, 2, 9]))).toBeUndefined();
    expect(world.has("ada", "item.thistle_ring")).toBe(1);
  });

  test("leaving mid-trial puts the totem out and sends the wave home, with nothing lost", () => {
    const world = burrow();
    safe(world);
    beside(world, "ada", TOTEM[0], TOTEM[1]);
    expect(world.act("ada", use(TOTEM))).toBeUndefined();
    soothe(world, TRIAL);
    put(world, "ada", 212.5, 5.5);
    world.tick(1);
    expect(piece(world, TOTEM).state.fixture?.look).toBeNull();
    expect(creaturesIn(world, TRIAL)).toEqual([]);
    beside(world, "ada", TOTEM[0], TOTEM[1]);
    expect(world.act("ada", use(TOTEM))).toBeUndefined();
    expect(piece(world, TOTEM).state.fixture?.wave).toBe(0);
  });
});

describe("docking (test 164)", () => {
  test("the Meadow Shelf docks at the next 6:00 once the rest of the capstone is done, and the Blooming waits for the Great Puffbun", () => {
    const world = World.starter();
    world.join("ada", 2.5, 2.5);
    world.step({ type: "finishQuests", quests: ["quest.sprout.island_drifts"] });
    expect(world.state.zones[ZONE]).toBeUndefined();
    const day = world.state.clock.day;
    world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
    world.events = [];
    world.tick(1);
    expect(of(world, "docked")).toEqual([{ type: "docked", dungeon: BURROW.id, zoneId: ZONE }]);
    expect(zoneOf(world).pausedAt).toBeDefined();

    // A pier of planks from the west edge to the island, the gangplank at its end.
    const home = world.state.zones[HOME];
    if (!home || !BURROW.dock) throw new Error("no home");
    const [x, y] = BURROW.dock.at;
    for (let cx = x; cx < 0; cx++) {
      expect(blockIdAt(home, cx, y, GROUND_Z), `${cx}`).toBe("block.heartwood_planks");
    }
    const plank = home.tileEntities.get(`${x},${y},${GROUND_Z + 1}`);
    expect(plank?.state.link?.to).toEqual({ zoneId: ZONE, x: 41.5, y: 27.5, h: 18 });
    // The island's gangplank leads back to the pier.
    expect(zoneOf(world).tileEntities.get("42,27,9")?.state.link?.to).toEqual({
      zoneId: HOME,
      x: x + 1.5,
      y: y + 0.5,
      h: 18,
    });
    world.patch("ada", { body: { ...world.player("ada").body, x: x + 1.5, y: y + 0.5, h: 18 } });
    expect(world.act("ada", travel([x, y, GROUND_Z + 1]))).toBeUndefined();
    expect(world.player("ada").zoneId).toBe(ZONE);

    // A second morning does not dock it again.
    world.events = [];
    world.step({ type: "setClock", day: day + 1, tickOfDay: DAY - 1 });
    world.tick(1);
    expect(of(world, "docked")).toEqual([]);

    // The capstone waits for her.
    expect(defs.quest("quest.sprout.ready_to_bloom")?.needs).toEqual([
      "quest.sprout.great_puffbun",
    ]);
    expect(world.state.quests["quest.sprout.ready_to_bloom"]).toBeUndefined();
  });

  test("nothing built is under the pier: it stops at the first ground or thing in its way", () => {
    const world = World.starter();
    world.join("ada", 2.5, 2.5);
    const home = world.state.zones[HOME];
    if (!home) throw new Error("no home");
    // Someone already laid a block out west.
    world.step({ type: "finishQuests", quests: ["quest.sprout.island_drifts"] });
    world.patch("ada", { body: { ...world.player("ada").body, x: 0.5, y: 2.5 } });
    const [dirt] = stacks("item.dirt");
    const inventory = [...world.player("ada").inventory];
    inventory[0] = dirt ?? null;
    world.patch("ada", { inventory, selected: 0 });
    expect(world.act("ada", { type: "place", slot: 0, x: -1, y: 2, z: GROUND_Z })).toBeUndefined();
    world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
    world.tick(1);
    const after = world.state.zones[HOME];
    if (!after) throw new Error("no home");
    expect(blockIdAt(after, -1, 2, GROUND_Z)).toBe("block.dirt");
    expect(blockIdAt(after, -2, 2, GROUND_Z)).toBe("block.heartwood_planks");
  });
});
