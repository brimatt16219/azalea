import { describe, expect, test } from "vitest";
import {
  BIG_LAWN,
  defs,
  HOME,
  house,
  World,
  type House,
  type HouseOptions,
  type WorldOptions,
} from "../testing/game";
import { Draft } from "./draft";
import { findRoom } from "./rooms";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/** Villagers and their homes (docs/23-milestone-v0.2-spec.md, 6.11). */

const FERN = "villager.fern";

function roomOf(options: HouseOptions = {}) {
  const home = house(options);
  const world = World.of([BIG_LAWN, ...home.boxes], home.entities);
  const draft = new Draft(world.state, world.ctx, 0);
  const zone = draft.zone(HOME);
  if (!zone) throw new Error("no zone");
  const [x, y, z] = home.bed;
  return findRoom(draft, zone, { x, y, z });
}

function townOf(homes: House[], options: WorldOptions = {}): World {
  return World.of(
    [BIG_LAWN, ...homes.flatMap((home) => home.boxes)],
    homes.flatMap((home) => home.entities),
    options,
  );
}

/** The world after its first Blooming. */
function bloomed(world: World): World {
  world.state = { ...world.state, blooms: 1, flags: { ...world.state.flags, "bloom.1": true } };
  return world;
}

/** Puts a villager in the world as if they had arrived on day 1. */
function settle(world: World, id: string, home: House | null, at = { x: 0.5, y: 0.5, h: 18 }) {
  const villager: Villager = {
    arrivedOnDay: 1,
    home: home ? { x: home.bed[0], y: home.bed[1], z: home.bed[2] } : null,
    pos: at,
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { ...world.state.villagers, [id]: villager } };
}

function villager(world: World, id = FERN): Villager {
  const found = world.state.villagers[id];
  if (!found) throw new Error(`no ${id}`);
  return found;
}

const cellOf = (v: Villager) => [Math.floor(v.pos.x), Math.floor(v.pos.y), v.pos.h] as const;
const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** True when there is something under the villager's feet. */
function standing(world: World, v: Villager): boolean {
  const [x, y, h] = cellOf(v);
  return world.block(x, y, Math.ceil(h / 2) - 1) !== undefined;
}

describe("findRoom (6.11, acceptance 75)", () => {
  test("a closed room of 12 tiles with a door, a roof, a bed, a torch and a stool is a home", () => {
    expect(roomOf()).toEqual({ valid: true, tiles: 12, missing: [] });
    expect(roomOf({ raised: true })).toEqual({ valid: true, tiles: 12, missing: [] });
  });

  test("names what is missing for each thing taken away", () => {
    expect(roomOf({ without: ["door"] }).missing).toEqual(["no_door"]);
    expect(roomOf({ without: ["roof"] }).missing).toEqual(["no_roof"]);
    expect(roomOf({ without: ["torch"] }).missing).toEqual(["no_light"]);
    expect(roomOf({ without: ["stool"] }).missing).toEqual(["no_comfort"]);
    expect(roomOf({ without: ["torch", "stool"] }).missing).toEqual(["no_light", "no_comfort"]);
    expect(roomOf({ width: 2 }).missing).toEqual(["too_small"]);
  });

  test("a gap in the walls lets the fill out onto the lawn: the room is open", () => {
    const room = roomOf({ without: ["wall"] });
    expect(room.valid).toBe(false);
    expect(room.missing).toEqual(["open"]);
  });

  test("a raised room with a gap is open where the floor ends", () => {
    expect(roomOf({ raised: true, without: ["wall"] }).missing).toEqual(["open"]);
  });
});

describe("arrivals (6.11)", () => {
  test("nobody comes before the first Blooming, however many homes stand", () => {
    const world = townOf([house()], { hour: 27.99 });
    world.ticksUntil(() => of(world, "morning").length > 0);
    expect(world.state.villagers).toEqual({});
  });

  test("the next morning each villager with a free home moves in, in bed order, and appears at the Azalea", () => {
    const first = house({ at: [6, 0] });
    const second = house({ at: [6, 6] });
    const world = bloomed(townOf([second, first], { hour: 27.99 }));
    world.ticksUntil(() => of(world, "morning").length > 0);
    expect(of(world, "arrived").map((event) => event.villager)).toEqual([
      "villager.fern",
      "villager.bram",
    ]);
    expect(villager(world, "villager.fern").home).toEqual({ x: 7, y: 1, z: 9 });
    expect(villager(world, "villager.bram").home).toEqual({ x: 7, y: 7, z: 9 });
    // They appear at the Azalea and set off home at once.
    const { pos } = villager(world, "villager.fern");
    expect(Math.hypot(pos.x - 0.5, pos.y - 0.5)).toBeLessThanOrEqual(1);
    // Pip waits for a home, and Wren for a grown resource tree too.
    expect(world.state.villagers["villager.pip"]).toBeUndefined();
  });

  test("a bed that is not a home, or that a player sleeps in, is not offered", () => {
    const broken = house({ at: [6, 0], without: ["torch"] });
    const players = house({ at: [6, 6] });
    const world = bloomed(townOf([broken, players], { hour: 27.99 }));
    world.join("ada", 1, 1);
    world.patch("ada", { bed: { x: 7, y: 7, z: 9 } });
    world.ticksUntil(() => of(world, "morning").length > 0);
    expect(world.state.villagers).toEqual({});
  });

  test("a villager whose bed is gone waits at the plaza and takes a free home the next morning", () => {
    const home = house();
    const world = bloomed(townOf([home], { hour: 7 }));
    settle(world, FERN, home);
    const zone = world.zone;
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.delete(home.bed.join(","));
    world.state = { ...world.state, zones: { [HOME]: { ...zone, tileEntities } } };
    world.tick(4);
    expect(villager(world).home).toBeNull();
    // A new bed in the same room: the morning gives it to her.
    tileEntities.set(home.bed.join(","), zone.tileEntities.get(home.bed.join(",")) as never);
    world.state = {
      ...world.state,
      zones: { [HOME]: { ...world.zone, tileEntities } },
      clock: { ...world.state.clock, tickOfDay: 23_990 },
    };
    world.ticksUntil(() => of(world, "morning").length > 0);
    expect(villager(world).home).toEqual({ x: 7, y: 1, z: 9 });
    expect(of(world, "arrived")).toEqual([]);
  });
});

describe("walking (6.11, acceptance 79)", () => {
  test("walks home from the Azalea through the door, and stands on something all the way", () => {
    const home = house();
    const world = bloomed(townOf([home], { hour: 7 }));
    settle(world, FERN, home);
    const seen = new Set<string>();
    world.ticksUntil(() => {
      const v = villager(world);
      expect(standing(world, v)).toBe(true);
      seen.add(cellOf(v).slice(0, 2).join(","));
      return v.path?.length === 0;
    });
    expect(cellOf(villager(world))).toEqual([7, 2, 18]);
    expect(seen.has(home.door.slice(0, 2).join(","))).toBe(true);
    expect(of(world, "puff")).toEqual([]);
  });

  test("climbs a slab step onto a raised floor", () => {
    const home = house({ raised: true });
    const world = bloomed(townOf([home], { hour: 7 }));
    settle(world, FERN, home);
    const heights = new Set<number>();
    world.ticksUntil(() => {
      const v = villager(world);
      expect(standing(world, v)).toBe(true);
      heights.add(v.pos.h);
      return v.path?.length === 0;
    });
    expect(cellOf(villager(world))).toEqual([7, 2, 20]);
    expect([...heights].sort()).toEqual([18, 19, 20]);
    expect(of(world, "puff")).toEqual([]);
  });

  test("with the way walled off they take a shortcut and are home at once", () => {
    const home = house({ without: ["door"] });
    const world = bloomed(townOf([home], { hour: 7 }));
    settle(world, FERN, home);
    world.tick(4);
    expect(of(world, "puff")).toEqual([{ type: "puff", villager: FERN, x: 7.5, y: 2.5 }]);
    expect(cellOf(villager(world))).toEqual([7, 2, 18]);
  });

  test("never stands in the void: with no floor under them they puff to where they were going", () => {
    const home = house();
    const world = bloomed(townOf([home], { hour: 7 }));
    settle(world, FERN, home, { x: -12.5, y: -12.5, h: 18 });
    world.tick(4);
    expect(of(world, "puff")).toHaveLength(1);
    expect(standing(world, villager(world))).toBe(true);
  });

  test("goes out to the plaza at 8:00 and into bed at 21:00", () => {
    const home = house();
    const world = bloomed(townOf([home], { hour: 7.99 }));
    settle(world, FERN, home, { x: 7.5, y: 2.5, h: 18 });
    world.ticksUntil(() => villager(world).goal === "plaza" && villager(world).path?.length === 0);
    const [x, y] = cellOf(villager(world));
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(5);

    world.state = { ...world.state, clock: { ...world.state.clock, tickOfDay: 18_000 } };
    world.ticksUntil(() => villager(world).asleep);
    expect(villager(world).pos).toEqual({ x: 7.5, y: 1.5, h: 18 });
    // At 6:00 the next day they stand up beside the bed.
    world.ticksUntil(() => !villager(world).asleep);
    expect(cellOf(villager(world))).toEqual([7, 2, 18]);
    expect(of(world, "puff")).toEqual([]);
  });

  test("a plaza cell nobody can walk up to is never their spot (v0.2 spec, 14)", () => {
    // Four blocks set round the Azalea's cell: their tops are a full step up from the lawn.
    const home = house();
    const pillars = [
      [0, -1],
      [-1, 0],
      [1, 0],
      [0, 1],
    ].map(([x = 0, y = 0]) => ({ block: "block.heartwood_planks", from: [x, y, 9] as const }));
    const world = bloomed(
      World.of([BIG_LAWN, ...home.boxes, ...pillars], home.entities, { hour: 7.99 }),
    );
    settle(world, FERN, home, { x: 7.5, y: 2.5, h: 18 });
    world.ticksUntil(() => villager(world).goal === "plaza" && villager(world).path?.length === 0);
    const [x, y, h] = cellOf(villager(world));
    expect(h).toBe(18);
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(5);
    expect(of(world, "puff")).toEqual([]);
  });

  test("one seed and one day give the same walk", () => {
    const run = () => {
      const home = house();
      const world = bloomed(townOf([home], { hour: 7, seed: 3 }));
      settle(world, FERN, home);
      settle(world, "villager.bram", null, { x: 1.5, y: 2.5, h: 18 });
      world.tick(16_000);
      return { villagers: world.state.villagers, events: world.events };
    };
    expect(run()).toEqual(run());
  });
});

describe("talking (6.11)", () => {
  test("a line for the hour, and what a broken home lacks", () => {
    const home = house({ without: ["stool"] });
    const world = bloomed(townOf([home], { hour: 7 }));
    settle(world, FERN, home, { x: 2.5, y: 0.5, h: 18 });
    world.join("ada", 1.5, 0.5);
    expect(world.act("ada", { type: "interact", verb: "talk", x: 2, y: 0, z: 9 })).toBeUndefined();
    const [said] = of(world, "talk");
    expect(said?.villager).toBe(FERN);
    expect(said?.line).toMatch(/^villager\.fern\.home_broken\.\d$/);
    expect(said?.missing).toEqual(["no_comfort"]);
    expect(said?.trades.find((t) => t.recipeId === "recipe.trade.fern.bone_meal")?.left).toBe(10);
  });

  test("nobody there is the wrong target", () => {
    const world = bloomed(townOf([house()], { hour: 7 }));
    world.join("ada", 1.5, 0.5);
    expect(world.act("ada", { type: "interact", verb: "talk", x: 2, y: 0, z: 9 })).toBe(
      "wrong_target",
    );
  });
});

describe("the Blooming (6.12)", () => {
  const CAPSTONE = "quest.sprout.ready_to_bloom";

  test("a prepared island: finishing the capstone finishes every quest it needs, and sets their flags", () => {
    const world = World.of([BIG_LAWN], []);
    world.step({ type: "finishQuests", quests: [CAPSTONE, "quest.nobody"] });
    expect(world.state.quests[CAPSTONE]).toBeDefined();
    const quest = defs.quest(CAPSTONE);
    const done = of(world, "quests").flatMap((event) => event.done);
    // Each quest is done before the ones that need it.
    for (const need of quest?.needs ?? []) {
      expect(world.state.quests[need]).toBeDefined();
      expect(done.indexOf(need)).toBeGreaterThanOrEqual(0);
      expect(done.indexOf(need)).toBeLessThan(done.indexOf(CAPSTONE));
    }
    const flags = of(world, "flags").flatMap((event) => event.set);
    for (const flag of flags) expect(world.state.flags[flag]).toBe(true);
    // Done is done: nothing is finished twice.
    world.events.length = 0;
    world.step({ type: "finishQuests", quests: [CAPSTONE] });
    expect(of(world, "quests")).toEqual([]);
  });

  test("the ritual tells everyone it began, where, and for how long", () => {
    const world = World.of([BIG_LAWN], [{ def: "te.azalea", at: [3, 1, 9] }]).join("a", 1.5, 1.5);
    world.step({ type: "finishQuests", quests: [CAPSTONE] });
    expect(world.act("a", { type: "interact", verb: "bloom", x: 3, y: 1, z: 9 })).toBeUndefined();
    expect(of(world, "ritual")).toEqual([
      { type: "ritual", seconds: world.ctx.balance.bloom.ritualSec, x: 3, y: 1, z: 9 },
    ]);
    expect(of(world, "bloom")).toEqual([]);
  });
});
