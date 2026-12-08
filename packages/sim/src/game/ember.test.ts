import { balance, content, GROUND_Z, type DungeonDef, type PlacedRoom } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import { ticks } from "./draft";
import { roomsOf } from "./dungeons";
import { openDungeon } from "./step";
import type { GameEvent, ZoneState } from "./state";

/**
 * Ember Crag's rules (docs/26-milestone-v0.5-spec.md, 5.6, D-193): a water
 * bucket cools a lava vent to stone for a while, a room's `cool` puzzle wants
 * every vent cooled at once, and Old Smolder's hide turns hits aside unless he
 * stands on a cooled vent.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const BUCKET = "item.wood_bucket_water";

function deepDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.cinder_deep");
  if (!found) throw new Error("no Cinder Deep");
  return found;
}
const DEEP = deepDef();
const ROOMS = roomsOf(DEEP, defs);
const ZONE = DEEP.template;

function room(id: string): PlacedRoom {
  const found = ROOMS.find((one) => one.def.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

function cellsOf(placed: PlacedRoom, char: string): [number, number][] {
  const out: [number, number][] = [];
  placed.def.rows.forEach((row, y) =>
    [...row].forEach((one, x) => {
      if (one === char) out.push([placed.x + x, placed.y + y]);
    }),
  );
  return out;
}

const zoneOf = (world: World): ZoneState => {
  const zone = world.state.zones[ZONE];
  if (!zone) throw new Error("no Crag");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;
const of = (world: World, type: GameEvent["type"]) =>
  world.events.filter((event) => event.type === type);

/** Ember Crag opened, with Ada standing on it at a cell. */
function crag(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, DEEP, { content, balance }, back);
  world.join("ada", 0.5, 0.5);
  world.patch("ada", {
    zoneId: ZONE,
    body: { ...world.player("ada").body, x: x + 0.5, y: y + 0.5, h: FEET },
  });
  const awake = { ...zoneOf(world) };
  delete awake.pausedAt;
  world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: awake } };
  return world;
}

function holding(world: World, item: string): void {
  const inventory = [...world.player("ada").inventory];
  inventory[0] = { item, count: 1 };
  world.patch("ada", { inventory, selected: 0 });
}

const cool = (world: World, x: number, y: number) => {
  world.patch("ada", { body: { ...world.player("ada").body, x: x - 0.5, y: y + 0.5, h: FEET } });
  return world.act("ada", { type: "interact", verb: "activate", x, y, z: Z });
};

describe("cooling vents (5.6, D-193)", () => {
  const hall = room("room.deep_cool_hall");
  const vents = cellsOf(hall, "K");

  test("a water bucket cools a vent to stone, and the bucket stays full", () => {
    const [vx, vy] = vents[0] ?? [0, 0];
    const world = crag(vx - 1, vy);
    holding(world, BUCKET);
    expect(cool(world, vx, vy)).toBeUndefined();
    expect(look(world, vx, vy)).toBe("cooled");
    expect(world.player("ada").inventory[0]).toEqual({ item: BUCKET, count: 1 });
  });

  test("without water in hand nothing happens", () => {
    const [vx, vy] = vents[0] ?? [0, 0];
    const world = crag(vx - 1, vy);
    holding(world, "item.wood_bucket");
    expect(cool(world, vx, vy)).toBe("wrong_target");
    expect(look(world, vx, vy)).toBeNull();
  });

  test("a cooled vent warms again when its time is up", () => {
    const [vx, vy] = vents[0] ?? [0, 0];
    const world = crag(vx - 1, vy);
    holding(world, BUCKET);
    cool(world, vx, vy);
    world.tick(ticks(balance.dungeon.coolSec) - 2);
    expect(look(world, vx, vy)).toBe("cooled");
    world.tick(3);
    expect(look(world, vx, vy)).toBeNull();
  });

  test("the hall hands a bucket to whoever first comes in", () => {
    const world = crag(hall.x + 7, hall.y + 5);
    world.tick(1);
    expect(world.player("ada").inventory.some((one) => one?.item === BUCKET)).toBe(true);
  });

  test("every vent cooled at once solves the room for good, and its vents stay stone", () => {
    const world = crag(hall.x + 7, hall.y + 5);
    holding(world, BUCKET);
    world.events = [];
    for (const [vx, vy] of vents) expect(cool(world, vx, vy)).toBeUndefined();
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.deep_cool_hall" },
    ]);
    world.tick(ticks(balance.dungeon.coolSec) + 5);
    for (const [vx, vy] of vents) expect(look(world, vx, vy)).toBe("cooled");
  });

  test("vents cooled one by one too slowly never solve it", () => {
    const world = crag(hall.x + 7, hall.y + 5);
    holding(world, BUCKET);
    world.events = [];
    for (const [vx, vy] of vents) {
      cool(world, vx, vy);
      world.tick(ticks(balance.dungeon.coolSec) + 1);
    }
    expect(of(world, "puzzleSolved")).toHaveLength(0);
  });
});

describe("Old Smolder (5.6, D-193)", () => {
  const hall = room("room.forge_hall");

  test("his hide turns hits aside unless he stands on a cooled vent", () => {
    const def = content.creatures.find((one) => one.id === "creature.old_smolder");
    expect(def?.armor).toEqual({ mul: 0.2, unlessOn: "cool_vent" });
    expect(def?.health).toBe(700);
  });

  test("his hall has vents to cool, and its vents are no puzzle", () => {
    expect(cellsOf(hall, "K").length).toBeGreaterThanOrEqual(4);
    expect(hall.def.puzzle).toBeUndefined();
  });
});
