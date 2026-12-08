import { GROUND_Z } from "@azalea/content";
import { describe, expect, test } from "vitest";
import {
  ZONE,
  beside,
  burrow,
  dungeonOf,
  enter,
  leaveAndReturn,
  of,
  piece,
  put,
  use,
  zoneOf,
} from "../testing/dungeon";
import { defs, LAWN, World, stacks } from "../testing/game";
import { blockAt, setBlocks } from "../world/grid";
import { createTileEntity } from "../world/tileEntities";

/**
 * Puzzles and the Seed Sling (docs/25-milestone-v0.4-spec.md, 5.12 and 6.9,
 * acceptance tests 160 and 206, D-114).
 */

const SLING = "item.seed_sling";
const FEET = 2 * GROUND_Z + 2;

/** Ada with the Seed Sling in her first slot, facing a way. */
function armed(world: World, dx: -1 | 0 | 1, dy: -1 | 0 | 1): World {
  const inventory = [...world.player("ada").inventory];
  const [sling] = stacks(SLING);
  inventory[0] = sling ?? null;
  return world.patch("ada", { inventory, aim: { dx, dy } });
}

const shoot = (world: World) => world.act("ada", { type: "useItem", slot: 0 });

const look = (world: World, at: readonly [number, number, number]) =>
  piece(world, at).state.fixture?.look ?? null;

const blockIdAt = (world: World, x: number, y: number, z: number) =>
  defs.blockTable.idOf(blockAt(zoneOf(world).grid, x, y, z));

/** Puts the first stack of an item in a player's hand. */
function hold(world: World, profileId: string, item: string): void {
  const slot = world.player(profileId).inventory.findIndex((one) => one?.item === item);
  if (slot < 0) throw new Error(`no ${item} in the bag`);
  world.patch(profileId, { selected: slot });
}

describe("the Seed Sling in the dungeon (test 206)", () => {
  test("it rings a bell across a gap and grows a pad in a socket that stays; together they open the gallery's gate", () => {
    const world = burrow();
    // The Sling Gallery: a bell across the gap, a socket on this side, a gate beyond.
    put(world, "ada", 155.5, 24.5);
    world.tick(1);
    armed(world, 1, 0);
    world.events = [];
    expect(shoot(world)).toBeUndefined();
    expect(look(world, [162, 24, 9])).toBe("rung");
    expect(of(world, "slung")[0]).toMatchObject({ profileId: "ada", hit: "bell" });
    // The bell alone is not the whole puzzle.
    expect(piece(world, [164, 27, 9]).state.door).toEqual({ open: false });

    put(world, "ada", 156.5, 27.5);
    world.events = [];
    expect(shoot(world)).toBeUndefined();
    expect(look(world, [158, 27, 9])).toBe("grown");
    for (const x of [159, 160, 161])
      expect(blockIdAt(world, x, 27, GROUND_Z)).toBe("block.leaf_pad");
    expect(blockIdAt(world, 162, 27, GROUND_Z)).toBe("block.root_floor");
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.archive_sling_gallery" },
    ]);
    expect(piece(world, [164, 27, 9]).state.door).toEqual({ open: true });

    // Pads, bells and the solved puzzle are still there after everyone leaves.
    leaveAndReturn(world, "ada");
    expect(blockIdAt(world, 160, 27, GROUND_Z)).toBe("block.leaf_pad");
    expect(look(world, [162, 24, 9])).toBe("rung");
    expect(dungeonOf(world).solved).toContain("room.archive_sling_gallery");
  });

  test("walls stop a seed, gaps do not, and it flies only as far as its range", () => {
    const world = burrow();
    // Ten tiles from the bell: out of range.
    put(world, "ada", 152.5, 24.5);
    armed(world, 1, 0);
    world.events = [];
    shoot(world);
    expect(look(world, [162, 24, 9])).toBeNull();
    expect(of(world, "slung")[0]?.hit).toBeNull();
    // Into a wall: it stops there.
    put(world, "ada", 151.5, 23.5);
    armed(world, -1, 0);
    world.events = [];
    shoot(world);
    expect(of(world, "slung")[0]?.tx).toBeGreaterThan(150);
  });

  test("a gate that waits for the dungeon's item opens to a seed", () => {
    const world = burrow();
    // The root gate from the Snapdragon Beds down to the Hidden Archive.
    beside(world, "ada", 127, 21);
    const { body } = world.player("ada");
    armed(world, Math.sign(127.5 - body.x) as -1 | 0 | 1, Math.sign(21.5 - body.y) as -1 | 0 | 1);
    expect(shoot(world)).toBeUndefined();
    expect(piece(world, [127, 21, 9]).state.door).toEqual({ open: true });
  });

  test("a seed plugs a wind vent and a second one unplugs it; the last vent open carries you over", () => {
    const world = burrow();
    // The Vent Crossing: three vents, a gap, a gate on the far side.
    put(world, "ada", 196.5, 2.5);
    armed(world, 1, 0);
    shoot(world);
    expect(look(world, [198, 2, 9])).toBe("plugged");
    shoot(world);
    expect(look(world, [198, 2, 9])).toBeNull();
    shoot(world);
    put(world, "ada", 196.5, 6.5);
    world.events = [];
    shoot(world);
    expect(look(world, [198, 6, 9])).toBe("plugged");
    expect(of(world, "puzzleSolved")).toHaveLength(1);
    expect(piece(world, [209, 5, 9]).state.door).toEqual({ open: true });

    // The middle vent, the only one open, blows her over the gap.
    put(world, "ada", 198.5, 4.5);
    world.events = [];
    world.tick(1);
    expect(of(world, "carried")).toHaveLength(1);
    expect(world.player("ada").body).toMatchObject({ x: 206.5, y: 4.5, h: FEET });
  });

  test("a puff pod pops", () => {
    const world = burrow();
    const def = defs.tileEntityDef("te.puff_pod");
    if (!def) throw new Error("no pod");
    const zone = zoneOf(world);
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.set("68,5,9", {
      ...createTileEntity(def, 68, 5, 9),
      state: { fixture: { look: null } },
    });
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [ZONE]: { ...zone, tileEntities } },
    };
    put(world, "ada", 65.5, 5.5);
    armed(world, 1, 0);
    shoot(world);
    expect(zoneOf(world).tileEntities.has("68,5,9")).toBe(false);
  });
});

describe("the Seed Sling at home (test 206)", () => {
  const field = () =>
    World.of([LAWN, { block: "block.farmland", from: [4, 2, 8], to: [5, 2, 8] }]).join(
      "ada",
      0.5,
      2.5,
      [null, ...stacks("item.turnip_seeds", 3)],
    );

  test("it plants the first seed in the bag on empty farmland in range, and only that seed is used", () => {
    const world = armed(field(), 1, 0);
    world.events = [];
    expect(shoot(world)).toBeUndefined();
    expect(world.entity(4, 2, 9)?.def).toBe("te.crop_turnip");
    expect(world.has("ada", "item.turnip_seeds")).toBe(2);
    expect(world.has("ada", SLING)).toBe(1);
    // The next one flies over the crop to the empty farmland behind it.
    shoot(world);
    expect(world.entity(5, 2, 9)?.def).toBe("te.crop_turnip");
    expect(of(world, "slung").map((one) => one.hit)).toEqual(["planted", "planted"]);
  });

  test("with no seed in the bag it only flies", () => {
    const world = World.of([
      LAWN,
      { block: "block.farmland", from: [4, 2, 8], to: [4, 2, 8] },
    ]).join("ada", 0.5, 2.5);
    armed(world, 1, 0);
    expect(shoot(world)).toBeUndefined();
    expect(world.entity(4, 2, 9)).toBeUndefined();
  });
});

describe("plates, cracked walls and what a room gives (5.12)", () => {
  test("two blocks and a foot press the Plate Hall's three plates: it is solved for good, and its chest opens", () => {
    const world = burrow();
    enter(world, "ada", "room.warren_soft_tunnels");
    // Walking in hands over the room's three blocks, once.
    put(world, "ada", 80.5, 15.5);
    world.tick(1);
    expect(world.has("ada", "item.dirt")).toBe(3);
    put(world, "ada", 80.5, 16.5);
    world.tick(1);
    expect(world.has("ada", "item.dirt")).toBe(3);

    // The chest waits for the puzzle.
    beside(world, "ada", 82, 15);
    expect(world.act("ada", use([82, 15, 9]))).toBe("shut");

    hold(world, "ada", "item.dirt");
    beside(world, "ada", 78, 13);
    expect(world.act("ada", use([78, 13, 9]))).toBeUndefined();
    expect(piece(world, [78, 13, 9]).state.fixture).toMatchObject({
      block: "item.dirt",
      look: "pressed",
    });
    expect(world.act("ada", use([78, 13, 9]))).toBe("not_allowed");
    hold(world, "ada", "item.dirt");
    beside(world, "ada", 86, 13);
    expect(world.act("ada", use([86, 13, 9]))).toBeUndefined();
    expect(world.has("ada", "item.dirt")).toBe(1);
    expect(dungeonOf(world).solved).toEqual([]);

    world.events = [];
    put(world, "ada", 82.5, 18.5);
    world.tick(1);
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.warren_plate_hall" },
    ]);
    // Off the plate it rises, and the puzzle stays solved.
    put(world, "ada", 82.5, 16.5);
    world.tick(1);
    expect(look(world, [82, 18, 9])).toBeNull();
    expect(dungeonOf(world).solved).toEqual(["room.warren_plate_hall"]);
    beside(world, "ada", 82, 15);
    expect(world.act("ada", use([82, 15, 9]))).toBeUndefined();
    expect(world.has("ada", "item.burrow_map")).toBe(1);
    // The map is the group's once found (issue #180), and this room was found when first entered.
    expect(world.state.counters["mapFound:dungeon.hollow_burrow"]).toBe(1);
    expect(world.state.counters["entered:room.warren_plate_hall"]).toBeGreaterThan(0);
  });

  test("in the Sorting Room a plate a foot left stays down for 10 s, long enough to reach the other", () => {
    const quick = burrow();
    quick.patch("ada", { combat: { ...quick.player("ada").combat, safeUntilTick: 1e9 } });
    put(quick, "ada", 138.5, 13.5);
    quick.tick(1);
    expect(look(quick, [138, 13, 9])).toBe("pressed");
    put(quick, "ada", 142.5, 13.5);
    quick.tick(100);
    expect(look(quick, [138, 13, 9])).toBe("pressed");
    put(quick, "ada", 146.5, 13.5);
    quick.tick(1);
    expect(dungeonOf(quick).solved).toEqual(["room.archive_sorting_room"]);

    const slow = burrow();
    slow.patch("ada", { combat: { ...slow.player("ada").combat, safeUntilTick: 1e9 } });
    put(slow, "ada", 138.5, 13.5);
    slow.tick(1);
    put(slow, "ada", 142.5, 13.5);
    slow.tick(220);
    expect(look(slow, [138, 13, 9])).toBeNull();
    put(slow, "ada", 146.5, 13.5);
    slow.tick(1);
    expect(dungeonOf(slow).solved).toEqual([]);
  });

  test("the Kit Burrow is solved once its cracked wall is gone", () => {
    const world = burrow();
    world.patch("ada", { combat: { ...world.player("ada").combat, safeUntilTick: 1e9 } });
    put(world, "ada", 96.5, 5.5);
    world.tick(1);
    expect(dungeonOf(world).solved).toEqual([]);
    const zone = zoneOf(world);
    const grid = setBlocks(zone.grid, [
      { x: 103, y: 5, z: 9, block: 0 },
      { x: 103, y: 5, z: 10, block: 0 },
    ]);
    world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: { ...zone, grid } } };
    world.tick(1);
    expect(dungeonOf(world).solved).toEqual(["room.warren_kit_burrow"]);
  });
});
