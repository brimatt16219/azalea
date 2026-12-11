import {
  balance,
  content,
  GROUND_Z,
  type DungeonDef,
  type IslandDef,
  type RoomDef,
  type ZoneTemplateDef,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, house, LAWN, World } from "../testing/game";
import { gameLookups } from "./lookups";
import { blockAt } from "../world/grid";
import { buildIslandZone, islandCompletion } from "./sky";
import { Draft } from "./draft";
import type { GameState, Villager, ZoneState } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * The sky (docs/26-milestone-v0.5-spec.md, 5.5 to 5.7, 6.5 and 6.7):
 * acceptance tests 229 to 234 and 237, on small islands made for the test.
 */

const FEET = 2 * GROUND_Z + 2;
const DOCK = [3, 1, 9] as const;
const BOAT = { item: "item.sky_boat", count: 1 };

const legend: RoomDef["legend"] = {
  D: { te: "te.sky_dock" },
  W: { te: "te.waystone" },
  C: { te: "te.burrow_chest" },
  P: { te: "te.pressure_plate" },
};
/** A trapped villager for the test, freed by a plate (D-152). */
const TANSY = "villager.test_tansy";
/** A champion leading a camp of its own (5.6). */
const CHAMPION = "creature.test_champion";
const row = (text = "") => text.padEnd(15, ".");

/** A small island of three rooms side by side: the dock, a secret room and a camp with its boss. */
function isle(name: string, region: string, chart: [number, number]) {
  const room = (id: string, extra: Partial<RoomDef>): RoomDef => ({
    id: `room.${name}_${id}`,
    name: "ui.ok",
    role: "field",
    screens: [1, 1],
    legend,
    rows: Array.from({ length: 11 }, () => row()),
    doors: [],
    ...extra,
  });
  const rooms = [
    room("dock", {
      rows: [row(), row("..D......W"), ...Array.from({ length: 9 }, () => row())],
      open: ["e"],
    }),
    room("secret", {
      rows: [
        ...Array.from({ length: 5 }, () => row()),
        row(".......C"),
        ...Array.from({ length: 5 }, () => row()),
      ],
      open: ["w", "e"],
      secret: true,
      chests: [{ at: [7, 5], items: [{ item: "item.feather_sash", count: 1 }] }],
    }),
    room("camp", {
      open: ["w"],
      camp: true,
      spawns: [{ creature: "creature.great_puffbun", at: [7, 5] }],
    }),
    room("cell", {
      rows: [
        ...Array.from({ length: 5 }, () => row()),
        row(".......P"),
        ...Array.from({ length: 5 }, () => row()),
      ],
      captive: { villager: TANSY as never },
      puzzle: { kind: "plates" },
    }),
    room("champ", { camp: true, spawns: [{ creature: CHAMPION as never, at: [7, 5] }] }),
  ];
  const template: ZoneTemplateDef = {
    id: `zone.${name}`,
    kind: "island",
    bounds: { minX: 0, minY: 0, maxX: 74, maxY: 10 },
    spawn: { x: 3.5, y: 3.5, h: FEET },
    fills: [],
    structures: [],
    tileEntities: [],
    gifts: [],
  };
  const burrow = content.dungeons[0];
  if (!burrow) throw new Error("no dungeon");
  const { dock, ...rest } = burrow;
  void dock;
  const dungeon: DungeonDef = {
    ...rest,
    id: `dungeon.${name}`,
    template: template.id,
    docksAfter: [],
    floors: [
      {
        id: "surface",
        name: "ui.ok",
        kind: "surface",
        ground: "block.grass",
        wall: "block.cobblestone",
        rooms: rooms.map((one, i) => ({ room: one.id, at: [i, 0] as [number, number] })),
      },
    ],
  };
  const island: IslandDef = {
    id: `island.${name}`,
    name: "ui.ok",
    text: "ui.ok",
    region,
    chart,
    dungeon: dungeon.id,
    outpost: { from: [10, 5], to: [14, 9] },
    seeded: [
      {
        id: "ore",
        cells: Array.from({ length: 12 }, (_, i) => [i + 1, 8] as [number, number]),
        count: 3,
        set: [
          { of: "block.copper_ore", weight: 1 },
          { of: "block.iron_ore", weight: 1 },
        ],
      },
    ],
    landmarks: [{ id: "stone", name: "ui.ok", at: [20, 3], radius: 2 }],
    relics: ["item.feather_sash"],
  };
  return { rooms, template, dungeon, island };
}

const HOLLOW = isle("test_hollow", "region.home_skies", [0.45, 0.52]);
const DUNES = isle("test_dunes", "region.trade_winds", [0.8, 0.4]);
const SHALLOW = isle("test_shallow", "region.shallows", [0.2, 0.3]);
const STORMY = isle("test_stormy", "region.storm_belt", [0.55, 0.9]);
const ISLES = [HOLLOW, DUNES, SHALLOW, STORMY];

const mite = content.creatures.find((one) => one.id === "creature.shellbug");
if (!mite) throw new Error("no shellbug");
const fern = content.villagers.find((one) => one.id === "villager.fern");
if (!fern) throw new Error("no fern");
const CONTENT = {
  ...content,
  creatures: [
    ...content.creatures,
    {
      ...mite,
      id: CHAMPION as never,
      champion: { gives: [{ item: "item.feather_sash" as const, count: 1 }] },
    },
  ],
  villagers: [
    ...content.villagers,
    { ...fern, id: TANSY as never, arrival: [{ flag: `freed.${TANSY}` }] },
  ],
  rooms: [...content.rooms, ...ISLES.flatMap((one) => one.rooms)],
  dungeons: [...content.dungeons, ...ISLES.map((one) => one.dungeon)],
  zoneTemplates: [...content.zoneTemplates, ...ISLES.map((one) => one.template)],
  islands: ISLES.map((one) => one.island),
};

const ISLAND_ZONE = HOLLOW.template.id;

/** Home with a dock and a boat in it, and Ada beside it. */
function docked(options: Parameters<typeof World.of>[2] = {}): World {
  const world = World.of([LAWN], [{ def: "te.sky_dock", at: DOCK }], {
    content: CONTENT,
    ...options,
  });
  world.join("ada", 2.5, 1.5, [BOAT]);
  expect(world.act("ada", place(DOCK))).toBeUndefined();
  return world;
}

const place = (at: readonly [number, number, number], slot = 0) => {
  const [x, y, z] = at;
  return { type: "place", seq: 1, slot, x, y, z } as const;
};
const board = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "boat", op: { op: "board", x, y, z } } as const;
};
const sail = (to: { kind: "home" } | { kind: "island" | "drift"; id: string }) =>
  ({ type: "boat", op: { op: "set", to } }) as const;

function zone(world: World, id: string): ZoneState {
  const found = world.state.zones[id];
  if (!found) throw new Error(`no zone ${id}`);
  return found;
}

/** Ticks until nobody named is still on a voyage. */
function landAll(world: World, ...riders: string[]): void {
  world.ticksUntil(
    () => riders.every((one) => !world.player(one).zoneId.startsWith("voyage:")),
    2000,
  );
}

describe("the sky-boat (test 229)", () => {
  test("a boat is set at its dock, and four sit in it, the first at the helm", () => {
    const world = docked();
    expect(world.entity(...DOCK)?.state.dock?.boats).toEqual([
      { home: { zoneId: HOME, x: 3, y: 1, z: 9 } },
    ]);
    for (const one of ["bo", "cy", "di", "ed"]) world.join(one, 3.5, 2.5);
    for (const one of ["ada", "bo", "cy", "di"]) {
      expect(world.act(one, board(DOCK)), one).toBeUndefined();
      world.tick(1);
    }
    expect(world.act("ed", board(DOCK))).toBe("cart_full");
    // Only the helmsman sets the way.
    expect(world.act("bo", sail({ kind: "island", id: HOLLOW.island.id }))).toBe("not_allowed");
    expect(world.act("ed", sail({ kind: "island", id: HOLLOW.island.id }))).toBe("no_dock");
  });

  test("the Wayfarer's fair winds: the quickest rider sets a voyage's pace (5.1)", () => {
    const world = docked();
    world.patch("ada", {
      callings: { active: "calling.wayfarer", ranks: { "calling.wayfarer": { rank: 2, xp: 0 } } },
    });
    expect(world.act("ada", board(DOCK))).toBeUndefined();
    expect(world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }))).toBeUndefined();
    const voyage = zone(world, world.player("ada").zoneId).voyage;
    expect(voyage?.length).toBe(Math.round((20 * balance.sky.boatSpeed) / 1.1));
  });

  test("a voyage carries everyone aboard to an island, finds it, and drift goes to all", () => {
    const world = docked();
    for (const one of ["bo", "cy", "di"]) world.join(one, 3.5, 2.5);
    for (const one of ["ada", "bo", "cy", "di"])
      expect(world.act(one, board(DOCK))).toBeUndefined();
    expect(world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }))).toBeUndefined();

    const voyageId = world.player("ada").zoneId;
    expect(voyageId).toBe("voyage:1");
    expect(world.entity(...DOCK)?.state.dock?.boats).toEqual([]);
    const voyage = zone(world, voyageId).voyage;
    if (!voyage) throw new Error("no voyage");
    expect(voyage.riders).toEqual(["ada", "bo", "cy", "di"]);
    // As long as the way on the chart, held to 20 to 60 seconds.
    expect(voyage.length).toBe(20 * balance.sky.boatSpeed);
    // A pocket right on the boat's way.
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [voyageId]: {
          ...zone(world, voyageId),
          voyage: { ...voyage, pockets: [{ x: voyage.x, at: 30 }] },
        },
      },
    };
    const planks = (one: string) => world.has(one, "item.heartwood_planks");
    landAll(world, "ada", "bo", "cy", "di");

    for (const one of ["ada", "bo", "cy", "di"]) {
      expect(world.player(one).zoneId).toBe(ISLAND_ZONE);
      expect(planks(one), one).toBeGreaterThan(0);
    }
    expect(world.state.zones[voyageId]).toBeUndefined();
    expect(world.state.islands[HOLLOW.island.id]).toMatchObject({ waystone: false, found: [] });
    expect(world.state.counters["voyages"]).toBe(1);
    expect(world.state.counters["islands_found"]).toBe(1);
    expect(world.player("ada").skills["skill.exploration"]?.xp).toBeGreaterThan(0);
    // They stand on the island's dock, where the boat now waits to take them home.
    const island = zone(world, ISLAND_ZONE);
    const dock = [...island.tileEntities.values()].find((one) => one.def === "te.sky_dock");
    expect(dock?.state.dock?.boats).toEqual([{ home: { zoneId: HOME, x: 3, y: 1, z: 9 } }]);
    expect(world.player("ada").body).toMatchObject({ x: 2.5, y: 1.5, h: FEET });

    // And home again, to the dock the boat belongs to.
    if (!dock) throw new Error("no dock");
    const there = [dock.x, dock.y, dock.z] as const;
    expect(world.act("ada", board(there))).toBeUndefined();
    expect(world.act("ada", sail({ kind: "home" }))).toBeUndefined();
    landAll(world, "ada");
    expect(world.player("ada").zoneId).toBe(HOME);
    expect(world.entity(...DOCK)?.state.dock?.boats).toHaveLength(1);
    expect(world.state.counters["islands_found"]).toBe(1);
    expect(world.state.counters["voyages"]).toBe(2);
  });

  test("the helmsman steers, and nobody aboard walks", () => {
    const world = docked();
    world.act("ada", board(DOCK));
    // Sitting at the dock, the stick does nothing.
    const before = world.player("ada").body;
    world.act("ada", { type: "move", input: { dx: 1, dy: 0, leap: false, dtMs: 50 } });
    expect(world.player("ada").body).toEqual(before);
    world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }));
    const start = zone(world, "voyage:1").voyage?.x ?? 0;
    world.act("ada", { type: "move", input: { dx: 1, dy: 0, leap: false, dtMs: 50 } });
    world.tick(20);
    expect(zone(world, "voyage:1").voyage?.x).toBeCloseTo(start + balance.sky.steerSpeed, 0);
  });

  test("a voyage whose riders all leave the world lands at once, boat and all", () => {
    const world = docked();
    world.act("ada", board(DOCK));
    world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }));
    world.tick(5);
    world.step({ type: "leave", profileId: "ada" });
    expect(world.state.zones["voyage:1"]).toBeUndefined();
    const island = zone(world, ISLAND_ZONE);
    const dock = [...island.tileEntities.values()].find((one) => one.def === "te.sky_dock");
    expect(dock?.state.dock?.boats).toHaveLength(1);
    expect(world.state.counters["islands_found"]).toBe(1);
  });

  test("a chart of a region shows its islands; an island far off is refused", () => {
    const world = docked();
    world.act("ada", board(DOCK));
    // The Shallows are a neighbor, but nobody has charted them.
    expect(world.act("ada", sail({ kind: "island", id: SHALLOW.island.id }))).toBe(
      "not_discovered",
    );
    world.state = {
      ...world.state,
      flags: { ...world.state.flags, "charted.region.shallows": true },
    };
    expect(world.act("ada", sail({ kind: "island", id: SHALLOW.island.id }))).toBeUndefined();
  });

  test("an island a villager opens is off the chart until they live here (D-224)", () => {
    const volt = "villager.volt";
    const gated = { ...HOLLOW.island, opens: volt } as IslandDef;
    const world = docked({
      content: { ...CONTENT, islands: [gated, ...ISLES.slice(1).map((one) => one.island)] },
    });
    world.act("ada", board(DOCK));
    expect(world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }))).toBe("not_discovered");
    const villager: Villager = {
      arrivedOnDay: 1,
      home: null,
      pos: { x: 2.5, y: 2.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    world.state = { ...world.state, villagers: { ...world.state.villagers, [volt]: villager } };
    // Open, it is charted wherever home has sailed (D-229).
    const away = { ...world.state, sky: { ...world.state.sky, region: "region.trade_winds" } };
    const sailedAway = new World(away, {
      content: { ...CONTENT, islands: [gated, ...ISLES.slice(1).map((one) => one.island)] },
    });
    expect(sailedAway.act("ada", sail({ kind: "island", id: HOLLOW.island.id }))).toBeUndefined();
    expect(world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }))).toBeUndefined();
  });

  test("reading a chart sets its flag once", () => {
    const world = World.of([LAWN], [], { content: CONTENT });
    world.join("ada", 2.5, 1.5, [{ item: "item.chart_shallows", count: 1 }]);
    expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.state.flags["charted.region.shallows"]).toBe(true);
    expect(world.has("ada", "item.chart_shallows")).toBe(0);
  });
});

describe("the Storm Belt (test 230)", () => {
  test("a sky-boat never sails into the storms, charted or not", () => {
    const world = docked();
    world.act("ada", board(DOCK));
    world.state = {
      ...world.state,
      flags: { ...world.state.flags, "charted.region.storm_belt": true },
    };
    expect(world.act("ada", sail({ kind: "island", id: STORMY.island.id }))).toBe("too_far");
    expect(world.player("ada").zoneId).toBe(HOME);
  });
});

describe("building an island (test 231)", () => {
  const build = (seed: number) =>
    buildIslandZone(HOLLOW.island, HOLLOW.dungeon, HOLLOW.template, gameLookups(CONTENT), seed, 0);
  const ores = (built: Omit<ZoneState, "events">) =>
    Array.from({ length: 12 }, (_, i) => blockAt(built.grid, i + 1, 8, GROUND_Z + 1));

  test("the same seed picks the same spots, another seed others", () => {
    const one = build(7);
    expect(build(7).grid).toEqual(one.grid);
    expect(ores(one).filter((block) => block !== 0)).toHaveLength(3);
    const seeds = [8, 9, 10, 11].map((seed) => ores(build(seed)).join());
    expect(seeds.some((other) => other !== ores(one).join())).toBe(true);
    // It is the island's map, with its dock and waystone, frozen until someone lands.
    expect(one.island).toBe(HOLLOW.island.id);
    expect(one.tileEntities.get("2,1,9")?.def).toBe("te.sky_dock");
    expect(one.tileEntities.get("9,1,9")?.def).toBe("te.waystone");
    expect(one.pausedAt).toBe(0);
  });

  test("Mushroom Hollow is built from its map: its dock, its waystone and six ore spots (5.6)", () => {
    const island = content.islands.find((one) => one.id === "island.mushroom_hollow");
    const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
    const template = content.zoneTemplates.find((one) => one.id === dungeon?.template);
    if (!island || !dungeon || !template) throw new Error("no Mushroom Hollow");
    const lookups = gameLookups(content);
    const built = buildIslandZone(island, dungeon, template, lookups, 42, 0);
    expect(built.tileEntities.get(`22,39,${GROUND_Z + 1}`)?.def).toBe("te.sky_dock");
    expect(built.tileEntities.get(`19,36,${GROUND_Z + 1}`)?.def).toBe("te.waystone");
    const ore = new Set(["block.copper_ore", "block.iron_ore"].map(lookups.blockTable.numberOf));
    const cells = island.seeded.flatMap((group) => group.cells);
    expect(cells.filter(([x, y]) => ore.has(blockAt(built.grid, x, y, GROUND_Z + 1)))).toHaveLength(
      6,
    );
    // Where a boat's riders and a downed player come back is open ground beside the dock.
    expect(
      blockAt(built.grid, Math.floor(template.spawn.x), Math.floor(template.spawn.y), GROUND_Z),
    ).not.toBe(0);
    expect(
      blockAt(built.grid, Math.floor(template.spawn.x), Math.floor(template.spawn.y), GROUND_Z + 1),
    ).toBe(0);
  });
});

/** Sails Ada to the hollow and back, and returns the island's zone. */
function visit(world: World): void {
  world.act("ada", board(DOCK));
  world.act("ada", sail({ kind: "island", id: HOLLOW.island.id }));
  landAll(world, "ada");
}

function goHome(world: World): void {
  const island = zone(world, ISLAND_ZONE);
  const dock = [...island.tileEntities.values()].find((one) => one.def === "te.sky_dock");
  if (!dock) throw new Error("no dock");
  world.patch("ada", { body: { ...world.player("ada").body, x: dock.x + 1.5, y: dock.y + 0.5 } });
  expect(world.act("ada", board([dock.x, dock.y, dock.z]))).toBeUndefined();
  expect(world.act("ada", sail({ kind: "home" }))).toBeUndefined();
  landAll(world, "ada");
}

describe("an island catches up (test 232)", () => {
  /** Hours pass with nobody on the island (the world's ticks run on; only home lives). */
  const frozenFor = (world: World, ticks: number) => {
    world.state = { ...world.state, tick: world.state.tick + ticks };
  };
  const plant = (world: World) => {
    world.patch("ada", {
      body: { ...world.player("ada").body, x: 11.5, y: 6.5, h: FEET },
      inventory: world
        .player("ada")
        .inventory.map((slot, i) => (i === 1 ? { item: "item.sapling", count: 1 } : slot)),
    });
    expect(world.act("ada", place([12, 6, GROUND_Z + 1], 1))).toBeUndefined();
  };
  const sapling = (world: World) =>
    zone(world, ISLAND_ZONE).tileEntities.get(`12,6,${GROUND_Z + 1}`)?.def;
  // Five real hours: banked time is counted in real seconds.
  const fiveHours = 5 * 60 * 60 * 20;

  test("a sapling planted on the island has grown when someone comes back hours later", () => {
    const world = docked();
    visit(world);
    plant(world);
    goHome(world);
    expect(sapling(world)).toBe("te.sapling");
    frozenFor(world, fiveHours);
    visit(world);
    expect(sapling(world)).toBeUndefined();
    expect(zone(world, ISLAND_ZONE).pausedAt).toBeUndefined();
  });

  test("capped as banked time: with a cap shorter than its growth, it is still a sapling", () => {
    const short = { ...balance, bankedTime: { ...balance.bankedTime, baseCapSec: 60 } };
    const world = docked({ balance: short });
    visit(world);
    plant(world);
    goHome(world);
    frozenFor(world, fiveHours);
    visit(world);
    expect(sapling(world)).toBe("te.sapling");
  });
});

describe("outposts (test 233)", () => {
  test("building on an island only inside its outpost", () => {
    const world = docked();
    visit(world);
    const dirt = { item: "item.dirt", count: 5 };
    world.patch("ada", {
      body: { ...world.player("ada").body, x: 9.5, y: 5.5, h: FEET },
      inventory: world.player("ada").inventory.map((slot, i) => (i === 1 ? dirt : slot)),
    });
    expect(world.act("ada", place([9, 6, GROUND_Z + 1], 1))).toBe("outpost");
    expect(world.act("ada", place([10, 6, GROUND_Z + 1], 1))).toBeUndefined();
    expect(world.state.counters["outpost_placed"]).toBe(1);
  });
});

describe("drifting islands (test 234)", () => {
  const always = {
    ...balance,
    sky: { ...balance.sky, driftChance: { calm: 1, breeze: 1, windy: 1, gale: 1 } },
  };
  const dawn = (world: World) => {
    const dayTicks = balance.time.hoursPerDay * balance.time.ticksPerHour;
    world.state = { ...world.state, clock: { ...world.state.clock, tickOfDay: dayTicks - 1 } };
    world.tick(1);
  };

  test("none comes on a calm day", () => {
    const world = docked();
    world.state = { ...world.state, weather: { ...world.state.weather, wind: "calm" } };
    dawn(world);
    expect(world.state.drifting).toEqual([]);
  });

  test("one comes by its chance, is visited, never built on, and leaves after its days", () => {
    const world = World.of(
      [LAWN],
      [
        { def: "te.sky_dock", at: DOCK },
        { def: "te.azalea", at: [5, 3, 9] },
      ],
      { content: CONTENT, balance: always },
    );
    world.join("ada", 2.5, 1.5, [BOAT, { item: "item.dirt", count: 5 }]);
    world.act("ada", place(DOCK));
    dawn(world);
    const [drift] = world.state.drifting;
    if (!drift) throw new Error("no drift");
    expect(drift.region).toBe("region.home_skies");
    expect(drift.leavesDay - world.state.clock.day).toBeGreaterThanOrEqual(2);
    expect(drift.leavesDay - world.state.clock.day).toBeLessThanOrEqual(4);
    // Only one at a time in a region.
    dawn(world);
    expect(world.state.drifting).toHaveLength(1);

    world.act("ada", board(DOCK));
    expect(world.act("ada", sail({ kind: "drift", id: drift.id }))).toBeUndefined();
    landAll(world, "ada");
    const zoneId = `drift:${drift.id}`;
    expect(world.player("ada").zoneId).toBe(zoneId);
    expect(world.state.counters["drift_visits"]).toBe(1);
    const here = world.player("ada").body;
    expect(
      world.act("ada", place([Math.floor(here.x) + 1, Math.floor(here.y), GROUND_Z + 1], 1)),
    ).toBe("outpost");

    // Something left lying there goes to the lost and found when it leaves.
    const driftZone = zone(world, zoneId);
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [zoneId]: {
          ...driftZone,
          drops: [
            {
              id: 1,
              stack: { item: "item.rope", count: 2 },
              x: here.x,
              y: here.y,
              h: here.h,
              despawnAtTick: 1e9,
            } as never,
          ],
          nextDropId: 2,
        },
      },
    };
    while (world.state.clock.day < drift.leavesDay) dawn(world);
    expect(world.state.drifting.some((one) => one.id === drift.id)).toBe(false);
    expect(world.state.zones[zoneId]).toBeUndefined();
    expect(world.player("ada").zoneId).toBe(HOME);
    const basket = world.entity(5, 3, 9)?.state.container?.slots ?? [];
    expect(basket.some((slot) => slot?.item === "item.rope")).toBe(true);
    // The boat went home to its dock.
    expect(world.entity(...DOCK)?.state.dock?.boats).toHaveLength(1);
  });
});

describe("an island's completion (test 237)", () => {
  const completion = (world: World) => {
    const draft = new Draft(world.state as GameState, world.ctx, world.state.tick);
    return islandCompletion(draft, HOLLOW.island.id);
  };

  test("landmarks, chests, secrets, camps, relics and the boss count for the world", () => {
    const world = docked();
    expect(completion(world)).toEqual({
      landmarks: { done: 0, of: 1 },
      chests: { done: 0, of: 1 },
      secrets: { done: 0, of: 1 },
      camps: { done: 0, of: 2 },
      relics: { done: 0, of: 1 },
      boss: { done: 0, of: 1 },
    });
    visit(world);
    // The waystone wakes once.
    const activate = (x: number, y: number) =>
      ({ type: "interact", verb: "activate", seq: 1, x, y, z: GROUND_Z + 1 }) as const;
    world.patch("ada", { body: { ...world.player("ada").body, x: 8.5, y: 1.5, h: FEET } });
    expect(world.act("ada", activate(9, 1))).toBeUndefined();
    expect(world.act("ada", activate(9, 1))).toBe("not_allowed");
    expect(world.state.islands[HOLLOW.island.id]?.waystone).toBe(true);
    expect(world.state.counters["waystones"]).toBe(1);

    // The secret room, its chest (with the relic in it), the landmark beside it.
    world.patch("ada", { body: { ...world.player("ada").body, x: 21.5, y: 5.5, h: FEET } });
    world.tick(20);
    expect(world.act("ada", activate(22, 5))).toBeUndefined();
    world.patch("ada", { body: { ...world.player("ada").body, x: 20.5, y: 3.5, h: FEET } });
    world.tick(20);
    // The camp, and its boss soothed.
    world.patch("ada", { body: { ...world.player("ada").body, x: 34.5, y: 5.5, h: FEET } });
    world.tick(2);
    const island = zone(world, ISLAND_ZONE);
    const fight = island.combat;
    if (!fight) throw new Error("no fight");
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [ISLAND_ZONE]: {
          ...island,
          combat: {
            ...fight,
            creatures: fight.creatures.map((one) => ({ ...one, health: 0 })),
          },
        },
      },
    };
    world.tick(20);
    expect(completion(world)).toEqual({
      landmarks: { done: 1, of: 1 },
      chests: { done: 1, of: 1 },
      secrets: { done: 1, of: 1 },
      camps: { done: 1, of: 2 },
      relics: { done: 1, of: 1 },
      boss: { done: 1, of: 1 },
    });
    // The first time an island's Keeper is soothed counts for Greta and the Far Islands (5.1).
    expect(world.state.counters["biome_bosses"]).toBe(1);
    // Atlas's survey reads the island's landmarks and relics as counters (5.6).
    expect(world.state.counters["landmark:island.test_hollow"]).toBe(1);
    expect(world.state.counters["relic:island.test_hollow"]).toBe(1);
  });
});

/** Six in the morning of the next day. */
function dawn(world: World): void {
  const dayTicks = balance.time.hoursPerDay * balance.time.ticksPerHour;
  world.state = { ...world.state, clock: { ...world.state.clock, tickOfDay: dayTicks - 1 } };
  world.tick(1);
}

/** Soothes every creature up in a zone at once. */
function sootheAll(world: World, zoneId: string): void {
  const here = zone(world, zoneId);
  const fight = here.combat;
  if (!fight) throw new Error("no fight");
  world.state = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [zoneId]: {
        ...here,
        combat: { ...fight, creatures: fight.creatures.map((one) => ({ ...one, health: 0 })) },
      },
    },
  };
  world.tick(1);
}

describe("the grappling hook (test 235)", () => {
  const HOOK = { item: "item.grappling_hook", count: 1 };
  /** A lawn, a gap, and a far ledge from x 10 to 14. */
  const gap = (
    extra: { block: string; from: [number, number, number]; to: [number, number, number] }[] = [],
  ) => {
    const world = World.of(
      [LAWN, { block: "block.grass", from: [10, 0, 8], to: [14, 4, 8] }, ...extra],
      [],
      { content: CONTENT },
    );
    world.join("ada", 2.5, 2.5, [HOOK]);
    return world;
  };
  const hook = (x: number, y: number, z = 8) =>
    ({ type: "interact", verb: "grapple", seq: 1, x, y, z }) as const;

  test("it pulls across a gap to a block 8 tiles away, not 9", () => {
    const world = gap();
    expect(world.act("ada", hook(11, 2))).toBe("too_far");
    expect(world.act("ada", hook(10, 2))).toBeUndefined();
    world.ticksUntil(() => !world.player("ada").riding, 200);
    expect(world.player("ada").body).toMatchObject({ x: 10.5, y: 2.5, h: FEET });
    expect(world.player("ada").body.fallMs).toBe(0);
    expect(world.state.counters["grapples"]).toBe(1);
  });

  test("only with the hook in hand, at something solid, along a clear line", () => {
    const world = gap([{ block: "block.cobblestone", from: [5, 2, 9], to: [5, 2, 9] }]);
    expect(world.act("ada", hook(10, 2, 9))).toBe("wrong_target");
    expect(world.act("ada", hook(10, 2))).toBe("no_line");
    // Around the wall, the way is clear.
    expect(world.act("ada", hook(10, 0))).toBeUndefined();
    const empty = World.of([LAWN, { block: "block.grass", from: [10, 0, 8], to: [14, 4, 8] }], [], {
      content: CONTENT,
    });
    empty.join("ada", 2.5, 2.5);
    expect(empty.act("ada", hook(10, 2))).toBe("not_allowed");
  });
});

describe("champions (test 240)", () => {
  const champRoom = { x: 4 * 15 + 7.5, y: 5.5 };
  // Lying where it was soothed, or already picked up.
  const sashes = (world: World) =>
    zone(world, ISLAND_ZONE).drops.filter((one) => one.stack.item === "item.feather_sash").length +
    world.has("ada", "item.feather_sash");

  test("a champion's rare item drops once per character; its camp fills again each morning", () => {
    const world = docked();
    visit(world);
    world.patch("ada", { body: { ...world.player("ada").body, ...champRoom, h: FEET } });
    world.tick(2);
    expect(zone(world, ISLAND_ZONE).combat?.creatures.map((one) => one.def)).toEqual([CHAMPION]);
    sootheAll(world, ISLAND_ZONE);
    expect(sashes(world)).toBe(1);
    expect(world.state.counters[`champion:${CHAMPION}:ada`]).toBe(1);
    expect(world.state.counters[`camp:${HOLLOW.rooms[4]?.id}`]).toBe(1);
    expect(zone(world, ISLAND_ZONE).combat?.creatures).toEqual([]);

    // The next morning it is back, and soothed again it gives no second sash.
    dawn(world);
    world.tick(2);
    expect(zone(world, ISLAND_ZONE).combat?.creatures.map((one) => one.def)).toEqual([CHAMPION]);
    sootheAll(world, ISLAND_ZONE);
    expect(sashes(world)).toBe(1);
    expect(world.state.counters[`champion:${CHAMPION}:ada`]).toBe(1);
  });
});

describe("a trapped villager (test 236)", () => {
  const plate = { x: 3 * 15 + 7.5, y: 5.5 };
  const rescued = (fill: number) => {
    const home = house();
    const filled = (
      [
        [12, 0],
        [0, 6],
        [6, 6],
        [12, 6],
      ] as const
    )
      .slice(0, fill)
      .map((at) => house({ at }));
    const world = World.of(
      [BIG_LAWN, ...[home, ...filled].flatMap((one) => one.boxes)],
      [{ def: "te.sky_dock", at: DOCK }, ...[home, ...filled].flatMap((one) => one.entities)],
      {
        content: CONTENT,
      },
    );
    world.join("ada", 2.5, 1.5, [BOAT]);
    world.act("ada", place(DOCK));
    // Villagers already living here, in homes of their own.
    const others = content.villagers.slice(0, fill);
    world.state = {
      ...world.state,
      villagers: Object.fromEntries(
        others.map((one, i) => [
          one.id,
          {
            arrivedOnDay: 1,
            home: {
              x: filled[i]?.bed[0] ?? 0,
              y: filled[i]?.bed[1] ?? 0,
              z: filled[i]?.bed[2] ?? 0,
            },
            pos: { x: 0.5, y: 0.5, h: FEET },
            goal: "home",
            facing: "down",
            path: null,
            asleep: false,
            ...VILLAGER_MOOD,
          },
        ]),
      ) as GameState["villagers"],
    };
    visit(world);
    world.patch("ada", { body: { ...world.player("ada").body, ...plate, h: FEET } });
    world.tick(2);
    return { world, home };
  };

  test("the room's puzzle frees them, for good, and they take a free home at 6:00", () => {
    const { world, home } = rescued(0);
    expect(world.state.flags[`freed.${TANSY}`]).toBe(true);
    expect(world.state.counters[`freed:${TANSY}`]).toBe(1);
    expect(world.state.villagers[TANSY as never]).toBeUndefined();
    goHome(world);
    dawn(world);
    const tansy = world.state.villagers[TANSY as never];
    expect(tansy?.home).toEqual({ x: home.bed[0], y: home.bed[1], z: home.bed[2] });
  });

  test("while the cap is full they wait, and come once there is room", () => {
    const cap = balance.villagers.cap[0] ?? 4;
    const { world } = rescued(cap);
    goHome(world);
    dawn(world);
    expect(world.state.villagers[TANSY as never]).toBeUndefined();
    // One moves away, and there is room.
    const [leaving] = Object.keys(world.state.villagers);
    const rest = Object.fromEntries(
      Object.entries(world.state.villagers).filter(([id]) => id !== leaving),
    ) as GameState["villagers"];
    world.state = { ...world.state, villagers: rest };
    dawn(world);
    expect(world.state.villagers[TANSY as never]).toBeDefined();
    expect(world.state.flags[`freed.${TANSY}`]).toBe(true);
  });
});

describe("the Wayfarer's compass (D-247)", () => {
  const at = (world: World, x: number, y: number) =>
    world.patch("ada", { body: { ...world.player("ada").body, x, y, h: FEET } });
  const told = (world: World) =>
    world.events.flatMap((one) => (one.type === "compass" ? [one.target] : []));

  test("points to the nearest thing on the island not yet found, and tells only when it moves", () => {
    const world = docked();
    visit(world);
    at(world, 3.5, 3.5);
    world.tick(20);
    // Without it in the bag it points nowhere and says nothing.
    expect(world.player("ada").compass).toBeUndefined();
    expect(told(world)).toEqual([]);

    const inventory = [...world.player("ada").inventory];
    inventory[5] = { item: "item.compass", count: 1 };
    world.patch("ada", { inventory });
    world.tick(20);
    // The landmark is nearer than the chest and the camps.
    expect(world.player("ada").compass).toEqual({ x: 20.5, y: 3.5 });
    world.tick(40);
    expect(told(world)).toEqual([{ x: 20.5, y: 3.5 }]);

    // Reached, it turns to the chest she has not opened.
    at(world, 20.5, 3.5);
    world.tick(20);
    expect(world.player("ada").compass).toEqual({ x: 22.5, y: 5.5 });
    // Opened, to the first camp.
    at(world, 21.5, 5.5);
    expect(
      world.act("ada", {
        type: "interact",
        verb: "activate",
        x: 22,
        y: 5,
        z: GROUND_Z + 1,
      }),
    ).toBeUndefined();
    world.tick(20);
    expect(world.player("ada").compass).toEqual({ x: 37.5, y: 5.5 });

    // At home there is nothing left to find.
    goHome(world);
    world.tick(20);
    expect(world.player("ada").compass).toBeUndefined();
    expect(told(world).at(-1)).toBeNull();
  });
});
