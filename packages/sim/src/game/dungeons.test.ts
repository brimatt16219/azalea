import { balance, columnOf, content, GROUND_Z, type DungeonDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { defs, HOME, LAWN, World } from "../testing/game";
import { blockAt } from "../world/grid";
import type { LinkEnd, TileEntity } from "../world/tileEntities";
import { roomAt, roomsOf } from "./dungeons";
import { createGameState, openDungeon } from "./step";
import type { Creature, DungeonState, GameEvent, ZoneState } from "./state";

/** Dungeons (docs/25-milestone-v0.4-spec.md, 6.9, acceptance tests 159, 160, 205, 207, D-113). */

const ZONE = "zone.meadow_shelf";
const PLANK = "te.gangplank";
const HOME_PLANK = [3, 1, 9] as const;
const DOCK_PLANK = [42, 27, 9] as const;
const FEET = 2 * GROUND_Z + 2;

function burrowDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.hollow_burrow");
  if (!found) throw new Error("no Hollow Burrow");
  return found;
}
const BURROW = burrowDef();
const ROOMS = roomsOf(BURROW, defs);
const BACK_HOME: LinkEnd = { zoneId: HOME, x: 4.5, y: 1.5, h: 18 };

const built = (): ZoneState => {
  const zone = openDungeon(createGameState({}), BURROW, { content, balance }, BACK_HOME).zones[
    ZONE
  ];
  if (!zone) throw new Error("not built");
  return zone;
};

/** Home with a gangplank to the Hollow Burrow, and Ada at its dock. */
function burrow(): World {
  const world = World.of([LAWN], [{ def: PLANK, at: HOME_PLANK }]);
  world.state = openDungeon(world.state, BURROW, { content, balance }, BACK_HOME);
  const home = world.zone;
  const key = HOME_PLANK.join(",");
  const plank = home.tileEntities.get(key);
  if (!plank) throw new Error("no plank");
  const tileEntities = new Map(home.tileEntities);
  const spawn = { zoneId: ZONE, x: 41.5, y: 27.5, h: FEET };
  tileEntities.set(key, { ...plank, state: { ...plank.state, link: { to: spawn } } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, tileEntities } },
  };
  world.join("ada", 2.5, 1.5);
  expect(world.act("ada", travel(HOME_PLANK))).toBeUndefined();
  return world;
}

const travel = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "interact", verb: "travel", seq: 1, x, y, z } as const;
};
const use = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "interact", verb: "activate", seq: 1, x, y, z } as const;
};

function zoneOf(world: World): ZoneState {
  const zone = world.state.zones[ZONE];
  if (!zone) throw new Error("no dungeon zone");
  return zone;
}

function dungeonOf(world: World): DungeonState {
  const dungeon = zoneOf(world).dungeon;
  if (!dungeon) throw new Error("no dungeon state");
  return dungeon;
}

function piece(world: World, at: readonly [number, number, number]): TileEntity {
  const found = zoneOf(world).tileEntities.get(at.join(","));
  if (!found) throw new Error(`nothing at ${at.join(",")}`);
  return found;
}

/** A cell of plain ground: solid underfoot, nothing standing in it. */
function open(zone: ZoneState, x: number, y: number): boolean {
  return (
    blockAt(zone.grid, x, y, GROUND_Z) !== 0 &&
    blockAt(zone.grid, x, y, GROUND_Z + 1) === 0 &&
    !zone.tileEntities.has(`${x},${y},${GROUND_Z + 1}`)
  );
}

/** Puts a player on plain ground next to a cell, in the same room. */
function beside(world: World, profileId: string, x: number, y: number): void {
  const zone = zoneOf(world);
  const room = roomAt(ROOMS, x, y);
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const) {
    const cx = x + dx;
    const cy = y + dy;
    if (open(zone, cx, cy) && roomAt(ROOMS, cx, cy) === room) {
      put(world, profileId, cx + 0.5, cy + 0.5);
      return;
    }
  }
  throw new Error(`no ground beside ${x},${y}`);
}

function put(world: World, profileId: string, x: number, y: number): void {
  world.patch(profileId, { body: { ...world.player(profileId).body, x, y, h: FEET } });
}

/** Steps a player into a room at one of its creature spawns, and lets a tick pass. */
function enter(world: World, profileId: string, room: string): void {
  const placed = ROOMS.find((one) => one.def.id === room);
  const [spawn] = placed?.def.spawns ?? [];
  if (!placed || !spawn) throw new Error(`no spawn in ${room}`);
  beside(world, profileId, placed.x + spawn.at[0], placed.y + spawn.at[1]);
  world.tick(1);
}

const creaturesIn = (world: World, room: string): Creature[] =>
  (zoneOf(world).combat?.creatures ?? []).filter((one) => one.room === room);

/** Soothes every creature of a room at once. */
function soothe(world: World, room: string): void {
  const zone = zoneOf(world);
  if (!zone.combat) throw new Error("no fight");
  const creatures = zone.combat.creatures.map((one) =>
    one.room === room ? { ...one, health: 0 } : one,
  );
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...zone.combat, creatures } } },
  };
  world.tick(1);
}

/** Marks a room's puzzle solved (puzzles are row 7b). */
function solve(world: World, room: string): void {
  const zone = zoneOf(world);
  const dungeon = dungeonOf(world);
  world.state = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [ZONE]: { ...zone, dungeon: { ...dungeon, solved: [...dungeon.solved, room] } },
    },
  };
}

/** Back home by the dock's gangplank, and in again. */
function leaveAndReturn(world: World, profileId: string): void {
  beside(world, profileId, DOCK_PLANK[0], DOCK_PLANK[1]);
  expect(world.act(profileId, travel(DOCK_PLANK))).toBeUndefined();
  expect(world.player(profileId).zoneId).toBe(HOME);
  expect(zoneOf(world).pausedAt).toBeDefined();
  world.tick(20);
  expect(world.act(profileId, travel(HOME_PLANK))).toBeUndefined();
}

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

describe("building the island (test 159)", () => {
  test("every world gets the same island", () => {
    const first = built();
    const second = built();
    expect(second.grid).toEqual(first.grid);
    expect(second.tileEntities).toEqual(first.tileEntities);
    expect(first.dungeon).toEqual({
      id: BURROW.id,
      cleared: [],
      solved: [],
      keys: {},
      keeperKey: false,
      shortcuts: [],
      murals: [],
      rests: {},
      entries: {},
    });
  });

  test("each cell is what its room's map says: ground, a wall two high, or a chasm", () => {
    const zone = built();
    const idAt = (x: number, y: number, z: number) =>
      defs.blockTable.idOf(blockAt(zone.grid, x, y, z));
    for (const room of ROOMS) {
      const floor = BURROW.floors[room.floorIndex];
      if (!floor) throw new Error("no floor");
      room.def.rows.forEach((row, ry) => {
        [...row].forEach((char, rx) => {
          const x = room.x + rx;
          const y = room.y + ry;
          const column = columnOf(room.def, char);
          if (column === "chasm") {
            expect(blockAt(zone.grid, x, y, GROUND_Z)).toBe(0);
          } else if (column === "wall") {
            expect([idAt(x, y, GROUND_Z + 1), idAt(x, y, GROUND_Z + 2)]).toEqual([
              floor.wall,
              floor.wall,
            ]);
          } else if (column === "ground") {
            expect(idAt(x, y, GROUND_Z)).toBe(floor.ground);
            expect(blockAt(zone.grid, x, y, GROUND_Z + 1)).toBe(0);
          } else if (column.te) {
            expect(zone.tileEntities.get(`${x},${y},${GROUND_Z + 1}`)?.def).toBe(column.te);
          }
        });
      });
    }
  });

  test("links lead to their pair, the gangplank leads home, and doors start shut", () => {
    const zone = built();
    const links = [...zone.tileEntities.values()].filter((one) => one.state.link);
    expect(links.length).toBeGreaterThan(5);
    for (const link of links) {
      const to = link.state.link?.to;
      const pair = link.state.fixture?.pair;
      if (link.def === PLANK) {
        expect(to).toEqual(BACK_HOME);
        continue;
      }
      if (!to) continue;
      const there = zone.tileEntities.get(
        `${Math.floor(to.x)},${Math.floor(to.y)},${GROUND_Z + 1}`,
      );
      expect(there?.state.fixture?.pair).toBe(pair);
      expect(there).not.toBe(link);
    }
    // The stump's stairs go both ways.
    expect(zone.tileEntities.get("36,15,9")?.state.link?.to).toMatchObject({ x: 63.5, y: 2.5 });
    expect(zone.tileEntities.get("63,2,9")?.state.link?.to).toMatchObject({ x: 36.5, y: 15.5 });
    // A key door and a clear gate, shut.
    expect(zone.tileEntities.get("82,21,9")?.state).toMatchObject({
      door: { open: false },
      fixture: { lock: "key" },
    });
    expect(zone.tileEntities.get("89,5,9")?.state).toMatchObject({
      door: { open: false },
      fixture: { lock: "clear" },
    });
    // It waits, frozen, for the first player.
    expect(zone.pausedAt).toBe(0);
  });
});

describe("rooms that stay as they were left (test 160)", () => {
  test("cleared rooms, opened gates and looted chests survive leaving; other creatures come back whole", () => {
    const world = burrow();
    // Into the Soft Tunnels: its creatures come out, once.
    enter(world, "ada", "room.warren_soft_tunnels");
    expect(creaturesIn(world, "room.warren_soft_tunnels")).toHaveLength(3);
    world.tick(5);
    expect(creaturesIn(world, "room.warren_soft_tunnels")).toHaveLength(3);
    world.patch("ada", { combat: { ...world.player("ada").combat, safeUntilTick: 1e9 } });
    world.events = [];
    soothe(world, "room.warren_soft_tunnels");
    expect(of(world, "roomCleared")).toEqual([
      { type: "roomCleared", zoneId: ZONE, room: "room.warren_soft_tunnels" },
    ]);
    expect(piece(world, [89, 5, 9]).state.door).toEqual({ open: true });

    // The Clover Run's chest holds a small key; one of its creatures is hurt.
    enter(world, "ada", "room.warren_clover_run");
    expect(creaturesIn(world, "room.warren_clover_run")).toHaveLength(4);
    beside(world, "ada", 101, 19);
    expect(world.act("ada", use([101, 19, 9]))).toBeUndefined();
    expect(of(world, "chestOpened")).toEqual([
      expect.objectContaining({ by: "ada", key: "small", x: 101, y: 19 }),
    ]);
    expect(world.act("ada", use([101, 19, 9]))).toBe("not_allowed");
    const [hurt] = creaturesIn(world, "room.warren_clover_run");
    if (!hurt) throw new Error("no creature");
    const zone = zoneOf(world);
    if (!zone.combat) throw new Error("no fight");
    const creatures = zone.combat.creatures.map((one) =>
      one.id === hurt.id ? { ...one, health: 1 } : one,
    );
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...zone.combat, creatures } } },
    };

    leaveAndReturn(world, "ada");

    expect(dungeonOf(world)).toMatchObject({
      cleared: ["room.warren_soft_tunnels"],
      keys: { warren: 1 },
    });
    expect(piece(world, [89, 5, 9]).state.door).toEqual({ open: true });
    expect(piece(world, [101, 19, 9]).state.fixture?.look).toBe("open");
    // The Clover Run's creatures are back, whole, and no more of them.
    const back = creaturesIn(world, "room.warren_clover_run");
    expect(back).toHaveLength(4);
    expect(back.find((one) => one.id === hurt.id)?.health).toBe(hurt.maxHealth);
    enter(world, "ada", "room.warren_clover_run");
    expect(creaturesIn(world, "room.warren_clover_run")).toHaveLength(4);
    // A cleared room stays empty.
    enter(world, "ada", "room.warren_soft_tunnels");
    expect(creaturesIn(world, "room.warren_soft_tunnels")).toEqual([]);
  });
});

describe("rest rooms and falls (test 205, call 47)", () => {
  test("a player down and not revived wakes at the last rest they touched", () => {
    const world = burrow();
    // With no rest touched: the dock.
    const downNow = () =>
      world.patch("ada", {
        combat: {
          ...world.player("ada").combat,
          down: { untilTick: world.state.tick + 100, revive: 0 },
        },
      });
    put(world, "ada", 80.5, 26.5);
    downNow();
    world.tick(1);
    expect(world.player("ada").body).toMatchObject({ x: 41.5, y: 27.5 });

    beside(world, "ada", 78, 24);
    const bench = world.player("ada").body;
    world.events = [];
    expect(world.act("ada", use([78, 24, 9]))).toBeUndefined();
    expect(of(world, "rested")).toEqual([
      { type: "rested", zoneId: ZONE, profileId: "ada", x: 78, y: 24, z: 9 },
    ]);
    put(world, "ada", 100.5, 26.5);
    downNow();
    world.tick(1);
    expect(world.player("ada").body).toMatchObject({ x: bench.x, y: bench.y, h: FEET });
  });

  test("a fall into a chasm puts the player back where they came into the room, unhurt", () => {
    const world = burrow();
    const zone = zoneOf(world);
    // The first chasm in the map with plain ground two steps west of it.
    let found: { x: number; y: number } | undefined;
    for (const room of ROOMS) {
      room.def.rows.forEach((row, ry) => {
        [...row].forEach((char, rx) => {
          const x = room.x + rx;
          const y = room.y + ry;
          if (found || columnOf(room.def, char) !== "chasm") return;
          if (open(zone, x - 1, y) && open(zone, x - 2, y) && roomAt(ROOMS, x - 2, y) === room) {
            found = { x, y };
          }
        });
      });
    }
    if (!found) throw new Error("no chasm to fall in");
    put(world, "ada", found.x - 1.5, found.y + 0.5);
    world.tick(1);
    const entry = world.player("ada").body;
    const health = world.player("ada").health;
    let fell = false;
    for (let i = 0; i < 200; i++) {
      // Over the edge on purpose: the edge guard stops a walk, not a leap.
      world.act("ada", {
        type: "move",
        input: { dx: fell ? 0 : 1, dy: 0, leap: !fell, dtMs: 100 },
      });
      const body = world.player("ada").body;
      if (body.fallMs > 0) fell = true;
      else if (fell) break;
    }
    expect(fell).toBe(true);
    expect(world.player("ada").body).toMatchObject({ x: entry.x, y: entry.y, h: FEET, fallMs: 0 });
    expect(world.player("ada").health).toBe(health);
  });
});

describe("shortcuts and keys (test 207)", () => {
  test("a shortcut opens only from its far side, once its room's puzzle is solved, then stays open for everyone", () => {
    const world = burrow();
    world.join("bo", 2.5, 2.5);
    expect(world.act("bo", travel(HOME_PLANK))).toBeUndefined();
    // From above: shut.
    beside(world, "ada", 86, 24);
    expect(world.act("ada", travel([86, 24, 9]))).toBe("shut");
    // From below, before the Root Chute's bell is rung: shut too.
    beside(world, "ada", 168, 24);
    expect(world.act("ada", travel([168, 24, 9]))).toBe("shut");
    expect(world.player("ada").body.x).toBeGreaterThan(160);
    solve(world, "room.archive_root_chute");
    world.events = [];
    expect(world.act("ada", travel([168, 24, 9]))).toBeUndefined();
    expect(world.player("ada").body).toMatchObject({ x: 86.5, y: 24.5 });
    expect(of(world, "shortcutOpened")).toEqual([
      { type: "shortcutOpened", zoneId: ZONE, pair: "root_chute" },
    ]);
    expect(dungeonOf(world).shortcuts).toEqual(["root_chute"]);
    expect(piece(world, [86, 24, 9]).state.fixture?.look).toBe("open");
    expect(piece(world, [168, 24, 9]).state.fixture?.look).toBe("open");
    // Bo takes it as well, with nothing more opened.
    beside(world, "bo", 168, 24);
    world.events = [];
    expect(world.act("bo", travel([168, 24, 9]))).toBeUndefined();
    expect(of(world, "shortcutOpened")).toEqual([]);
    expect(world.player("bo").body).toMatchObject({ x: 86.5, y: 24.5 });
    // It only ever goes up.
    expect(world.act("bo", travel([86, 24, 9]))).toBe("not_allowed");
  });

  test("a small key one player found opens a door for another", () => {
    const world = burrow();
    world.join("bo", 2.5, 2.5);
    expect(world.act("bo", travel(HOME_PLANK))).toBeUndefined();
    // Bo at the Plate Hall's key door: no key yet.
    beside(world, "bo", 82, 21);
    expect(world.act("bo", use([82, 21, 9]))).toBe("shut");
    // Ada opens the Clover Run's chest; the key is the group's.
    beside(world, "ada", 101, 19);
    expect(world.act("ada", use([101, 19, 9]))).toBeUndefined();
    expect(dungeonOf(world).keys).toEqual({ warren: 1 });
    world.events = [];
    expect(world.act("bo", use([82, 21, 9]))).toBeUndefined();
    expect(of(world, "unlocked")).toEqual([
      { type: "unlocked", zoneId: ZONE, x: 82, y: 21, z: 9, by: "bo" },
    ]);
    expect(piece(world, [82, 21, 9]).state.door).toEqual({ open: true });
    expect(dungeonOf(world).keys).toEqual({ warren: 0 });
    expect(world.act("bo", use([82, 21, 9]))).toBe("not_allowed");
    // A door on the Archive floor wants an Archive key.
    beside(world, "ada", 161, 10);
    expect(world.act("ada", use([161, 10, 9]))).toBe("shut");
  });

  test("the Keeper's door wants the Keeper's key, and a mural stone is found once", () => {
    const world = burrow();
    beside(world, "ada", 194, 27);
    expect(world.act("ada", use([194, 27, 9]))).toBe("shut");
    beside(world, "ada", 37, 5);
    world.events = [];
    expect(world.act("ada", use([37, 5, 9]))).toBeUndefined();
    expect(of(world, "mural")).toHaveLength(1);
    expect(dungeonOf(world).murals).toHaveLength(1);
    expect(piece(world, [37, 5, 9]).state.fixture?.look).toBe("found");
    expect(world.act("ada", use([37, 5, 9]))).toBe("not_allowed");
  });
});
