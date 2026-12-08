import { balance, type Facing } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { burrow } from "../testing/dungeon";
import { HOME, LAWN, World } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { Draft } from "./draft";
import { befriend } from "./friendship";
import { petAnimal } from "./ranch";
import type { Animal, GameEvent } from "./state";

/**
 * v0.5 stage A, Torque (docs/26-milestone-v0.5-spec.md, 6.1, 6.2 and 6.10):
 * acceptance 212 to 219. Pieces stand on the lawn at layer 9.
 */

const Z = 9;
const SIEVE_TICKS = balance.sieve.workSec * 20;
const one = (item: string, count = 1): ItemStack => ({ item, count });
const work = (x: number, y: number) => ({ type: "interact", verb: "work", x, y, z: Z }) as const;

/** Changes what a tile entity holds directly, to set up what would take long to make. */
function setState(world: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const entity = world.entity(x, y, Z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

const facing = (world: World, x: number, y: number, way: Facing) =>
  setState(world, x, y, { facing: way });

/** The lawn with some pieces, after the second Blooming, every network solved. */
function works(
  pieces: [string, number, number][],
  options: { boxes?: (typeof LAWN)[] } = {},
): World {
  const world = World.of(
    [LAWN, ...(options.boxes ?? [])],
    pieces.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 8 },
  );
  world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
  return world;
}

const refresh = (world: World) => world.step({ type: "refresh" });
const proc = (world: World, x: number, y: number) => {
  const state = world.entity(x, y, Z)?.state.processor;
  if (!state) throw new Error("no machine");
  return state;
};
const share = (world: World, x: number, y: number) => world.entity(x, y, Z)?.state.torque?.share;
const loadSieve = (world: World, x: number, y: number, dirt = 10) =>
  setState(world, x, y, {
    processor: { ...proc(world, x, y), in: [one("item.dirt", dirt), one("item.string_mesh")] },
  });

describe("Torque (6.1)", () => {
  test("212: a crank of 4 TU runs an 8 TU auto-sieve at half speed, two cranks at full, and the finish moves", () => {
    const world = works([
      ["te.hand_crank", 1, 1],
      ["te.auto_sieve", 2, 1],
      ["te.hand_crank", 3, 1],
    ]).join("a", 2.5, 2.5);
    loadSieve(world, 2, 1);
    refresh(world);
    // It holds its inputs and waits: nothing turns.
    expect(proc(world, 2, 1)).toMatchObject({
      recipe: "recipe.sieve_dirt_string",
      doneAtTick: null,
    });
    expect(share(world, 2, 1)).toBe(0);

    expect(world.act("a", work(1, 1))).toBeUndefined();
    expect(share(world, 2, 1)).toBe(0.5);
    const start = world.state.tick;
    expect(proc(world, 2, 1).doneAtTick).toBe(start + 2 * SIEVE_TICKS);

    // Ten ticks at half share, then a second crank: the rest goes at full speed.
    world.tick(10);
    expect(world.act("a", work(3, 1))).toBeUndefined();
    expect(share(world, 2, 1)).toBe(1);
    // 50 ticks were left at half share: 25 at full.
    expect(proc(world, 2, 1).doneAtTick).toBe(world.state.tick + (2 * SIEVE_TICKS - 10) / 2);
    world.ticksUntil(() => (world.state.counters["torque_runs"] ?? 0) >= 1, 100);
  });

  test("213: a windmill gives 2 a sail, times the wind and its height, and changes only when the sails or the weather do", () => {
    const sailsAt = (count: number, wind: "calm" | "breeze" | "gale", raised = false) => {
      const z = raised ? 13 : Z;
      const high = { ...LAWN, from: [0, 0, z - 1], to: [6, 4, z - 1] } as typeof LAWN;
      const pieces: [string, number, number][] = [
        ["te.windmill_bearing", 2, 1],
        ["te.auto_sieve", 3, 1],
        ...(
          [
            [1, 1],
            [2, 2],
            [1, 2],
            [1, 0],
          ] as const
        )
          .slice(0, count)
          .map(([x, y]) => ["te.sail", x, y] as [string, number, number]),
      ];
      const world = World.of(
        [raised ? high : LAWN],
        pieces.map(([def, x, y]) => ({ def, at: [x, y, z] as const })),
        { hour: 8 },
      );
      world.state = {
        ...world.state,
        flags: { "bloom.1": true, "bloom.2": true },
        weather: { ...world.state.weather, wind },
      };
      const sieve = world.zone.tileEntities.get(`3,1,${z}`);
      if (!sieve?.state.processor) throw new Error("no sieve");
      const tileEntities = new Map(world.zone.tileEntities);
      tileEntities.set(`3,1,${z}`, {
        ...sieve,
        state: {
          ...sieve.state,
          processor: {
            ...sieve.state.processor,
            in: [one("item.dirt", 10), one("item.string_mesh")],
          },
        },
      });
      world.state = {
        ...world.state,
        zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
      };
      refresh(world);
      return world.zone.tileEntities.get(`3,1,${z}`)?.state.torque?.share;
    };
    // An auto-sieve draws 8: four sails on a breeze are exactly that.
    expect(sailsAt(4, "breeze")).toBe(1);
    expect(sailsAt(2, "breeze")).toBe(0.5);
    expect(sailsAt(2, "calm")).toBe(0.25);
    expect(sailsAt(2, "gale")).toBe(1);
    // Four layers above the ground is 20 percent more.
    expect(sailsAt(2, "breeze", true)).toBeCloseTo(0.6);

    // The wind changing in the state solves nothing until a change comes.
    const world = works([
      ["te.windmill_bearing", 2, 1],
      ["te.auto_sieve", 3, 1],
      ["te.sail", 1, 1],
    ]).join("a", 2.5, 3.5, [one("item.sail")]);
    loadSieve(world, 3, 1);
    world.state = { ...world.state, weather: { ...world.state.weather, wind: "breeze" } };
    refresh(world);
    expect(share(world, 3, 1)).toBe(0.25);
    world.state = { ...world.state, weather: { ...world.state.weather, wind: "gale" } };
    world.tick(5);
    expect(share(world, 3, 1)).toBe(0.25);
    // A sail set down is a change: the network looks again, with today's wind.
    expect(world.act("a", { type: "place", slot: 0, x: 2, y: 2, z: Z })).toBeUndefined();
    expect(share(world, 3, 1)).toBe(1);
  });

  test("214: a flywheel fills from a surplus and keeps a machine at full share for its stored time", () => {
    const world = works([
      ["te.hand_crank", 1, 1],
      ["te.flywheel", 2, 1],
      ["te.auto_sieve", 3, 1],
    ]).join("a", 2.5, 2.5);
    refresh(world);
    expect(world.act("a", work(1, 1))).toBeUndefined();
    // Nothing runs: the crank's 4 TU fill the flywheel for its 4 seconds.
    world.tick(balance.torque.crankSec * 20 + 1);
    expect(world.entity(2, 1, Z)?.state.store?.stored).toBeCloseTo(4 * balance.torque.crankSec);

    // 16 TU-seconds keep an 8 TU sieve at full share for 2 seconds, then it stops.
    loadSieve(world, 3, 1);
    refresh(world);
    expect(share(world, 3, 1)).toBe(1);
    const held = (4 * balance.torque.crankSec) / 8;
    world.tick(held * 20 - 1);
    expect(share(world, 3, 1)).toBe(1);
    world.tick(2);
    expect(share(world, 3, 1)).toBe(0);
    expect(world.entity(2, 1, Z)?.state.store).toMatchObject({ stored: 0, rate: 0 });
  });

  test("215: the solver runs only on a change, so a quiet tick touches no Torque piece", () => {
    const world = works([
      ["te.hand_crank", 1, 1],
      ["te.auto_sieve", 2, 1],
    ]).join("a", 2.5, 2.5);
    loadSieve(world, 2, 1);
    refresh(world);
    world.act("a", work(1, 1));
    world.events = [];
    const before = world.zone;
    world.tick();
    const touched = world.events.filter((event: GameEvent) => event.type === "tileEntity");
    expect(touched).toEqual([]);
    expect(world.zone.tileEntities).toBe(before.tileEntities);
  });
});

describe("belts and funnels (6.2)", () => {
  /** A crank, two belts east, a funnel east into a chest. */
  function line(): World {
    const world = works([
      ["te.hand_crank", 1, 1],
      ["te.belt", 1, 2],
      ["te.belt", 2, 2],
      ["te.funnel", 3, 2],
      ["te.wood_chest", 4, 2],
    ]);
    for (const x of [1, 2, 3]) facing(world, x, 2, "e");
    return world;
  }
  const chest = (world: World) => world.entity(4, 2, Z)?.state.container?.slots ?? [];

  test("216: a belt carries items into a funnel and a chest, stops when the chest is full, and carries a player", () => {
    const world = line().join("a", 1.5, 3.5);
    setState(world, 1, 2, { belt: { items: [one("item.dirt", 5)] } });
    refresh(world);
    world.act("a", work(1, 1));
    // Two hops at 1.5 tiles a second, then into the chest.
    world.ticksUntil(() => chest(world).some((stack) => stack?.item === "item.dirt"), 100);
    expect(world.entity(1, 2, Z)?.state.belt?.items).toEqual([]);

    // A full chest stops the line: what is on the belt waits there.
    const full = line().join("a", 1.5, 3.5);
    setState(full, 4, 2, {
      container: { slots: chest(full).map(() => one("item.cobblestone", 99)) },
    });
    setState(full, 2, 2, { belt: { items: [one("item.dirt", 5)] } });
    refresh(full);
    full.act("a", work(1, 1));
    full.tick(60);
    expect(full.entity(2, 2, Z)?.state.belt?.items).toEqual([one("item.dirt", 5)]);

    // A player standing on a moving belt rides it.
    const ride = line().join("a", 1.5, 2.5);
    refresh(ride);
    ride.act("a", work(1, 1));
    const x = ride.player("a").body.x;
    for (let i = 0; i < 3; i++) {
      ride.act("a", { type: "move", input: { dx: 0, dy: 0, leap: false, dtMs: 100 } });
    }
    expect(ride.player("a").body.x).toBeCloseTo(x + 3 * 0.1 * balance.belts.speed);
  });

  test("217: an auto-sieve fed by a belt runs through banked time and gives the sieve's own table", () => {
    const water = { block: "block.water", from: [0, 1, Z], to: [0, 1, Z] } as typeof LAWN;
    const water2 = { block: "block.water", from: [1, 0, Z], to: [1, 0, Z] } as typeof LAWN;
    const world = works(
      [
        ["te.waterwheel", 1, 1],
        ["te.auto_sieve", 2, 1],
        ["te.funnel", 3, 1],
        ["te.belt", 4, 1],
      ],
      { boxes: [water, water2] },
    );
    facing(world, 3, 1, "w");
    facing(world, 4, 1, "w");
    setState(world, 2, 1, {
      processor: { ...proc(world, 2, 1), in: [null, one("item.string_mesh")] },
    });
    setState(world, 4, 1, { belt: { items: [one("item.dirt", 6), one("item.dirt", 6)] } });
    refresh(world);
    expect(share(world, 2, 1)).toBe(1);

    world.catchUp(20 * 60);
    const machine = proc(world, 2, 1);
    expect(world.entity(4, 1, Z)?.state.belt?.items).toEqual([]);
    expect(world.state.counters["torque_runs:te.auto_sieve"]).toBeGreaterThanOrEqual(8);
    // Everything made is from the string mesh's dirt table.
    const table = new Set(
      (
        world.ctx.content.recipes.find((one) => one.id === "recipe.sieve_dirt_string")?.loot
          ?.rolls ?? []
      ).map((roll) => roll.item),
    );
    for (const stack of machine.out) if (stack) expect(table).toContain(stack.item);
  });
});

describe("the four skills of Gale and the weather vane (6.10, 5.2)", () => {
  const xp = (world: World, skill: string) => {
    const held = world.player("a").skills[skill];
    return (held?.xp ?? 0) + (held?.level ?? 1) * 1000;
  };

  test("218: Engineering, Exploration, Husbandry and Friendship grow from their actions", () => {
    const world = works([]).join("a", 2.5, 2.5, [one("item.hand_crank")]);
    const engineering = xp(world, "skill.engineering");
    expect(world.act("a", { type: "place", slot: 0, x: 1, y: 1, z: Z })).toBeUndefined();
    expect(xp(world, "skill.engineering")).toBeGreaterThan(engineering);
    const placed = xp(world, "skill.engineering");
    expect(world.act("a", work(1, 1))).toBeUndefined();
    expect(xp(world, "skill.engineering")).toBeGreaterThan(placed);

    const friendship = xp(world, "skill.friendship");
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    befriend(draft, "a", "villager.fern", 100);
    // An animal by the player, petted.
    const animal: Animal = {
      id: "animal.1",
      def: "animal.clucker",
      zoneId: HOME,
      barn: { x: 4, y: 3, z: Z },
      pos: { x: 3.5, y: 2.5, h: 18 },
      affection: 0,
      fedDay: 0,
      pettedDay: 0,
      madeDay: 1,
      ready: null,
      moveAt: 1e9,
      out: null,
    };
    draft.animals = { [animal.id]: animal };
    const zone = draft.zone(HOME);
    const player = draft.player("a");
    if (!zone || !player) throw new Error("no zone");
    expect(petAnimal(draft, player, zone, { x: 3, y: 2, z: Z })).toBeUndefined();
    const husbandry = xp(world, "skill.husbandry");
    world.state = draft.finish();
    expect(xp(world, "skill.friendship")).toBeGreaterThan(friendship);
    expect(xp(world, "skill.husbandry")).toBeGreaterThan(husbandry);

    // Walking into a dungeon room nobody had seen is Exploration.
    const delve = burrow();
    delve.events = [];
    delve.tick();
    expect(delve.player("ada").skills["skill.exploration"]?.xp ?? 0).toBeGreaterThan(0);
    // A room nobody had entered is news, for the map (issue #180), only the first time.
    const found = delve.events.filter((event) => event.type === "roomFound");
    expect(found).toHaveLength(1);
    delve.events = [];
    delve.tick(5);
    expect(delve.events.filter((event) => event.type === "roomFound")).toHaveLength(0);
  });

  test("219: a weather vane tells three days ahead, and the next 6:00 follows it", () => {
    const world = World.of([LAWN], [], { hour: 25.9 }).join("a", 2.5, 2.5, [
      one("item.weather_vane"),
    ]);
    expect(world.state.weather.forecast).toBeUndefined();
    expect(world.act("a", { type: "place", slot: 0, x: 1, y: 1, z: Z })).toBeUndefined();
    const told = world.state.weather.forecast ?? [];
    expect(told).toHaveLength(balance.forecast.days);

    const day = world.state.clock.day;
    world.ticksUntil(() => world.state.clock.day === day + 1, 20 * 60 * 10);
    expect(world.state.weather.today).toBe(told[0]?.weather);
    expect(world.state.weather.wind).toBe(told[0]?.wind);
    expect(world.state.weather.forecast?.slice(0, 2)).toEqual(told.slice(1));
    expect(world.state.weather.forecast).toHaveLength(balance.forecast.days);
  });
});

describe("the unattended sieve line (5.13, test 250, D-195)", () => {
  const run = (awayTo: number) => {
    const world = works([
      ["te.hand_crank", 1, 1],
      ["te.auto_sieve", 2, 1],
      ["te.hand_crank", 3, 1],
    ]).join("a", 2.5, 2.5);
    loadSieve(world, 2, 1);
    refresh(world);
    expect(world.act("a", work(1, 1))).toBeUndefined();
    expect(world.act("a", work(3, 1))).toBeUndefined();
    world.patch("a", { body: { ...world.player("a").body, x: awayTo } });
    world.ticksUntil(() => (world.state.counters["torque_runs"] ?? 0) >= 1, 100);
    return world.state.counters["unattended_sieved"] ?? 0;
  };

  test("a sieve on Torque that finishes with nobody within 16 tiles counts what it made", () => {
    expect(run(2.5 + 17)).toBeGreaterThan(0);
  });

  test("with someone near, it does not", () => {
    expect(run(2.5 + 15)).toBe(0);
  });
});
