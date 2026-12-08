import { balance, content, GROUND_Z, type DungeonDef, type PlacedRoom } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import { roomsOf } from "./dungeons";
import { openDungeon } from "./step";
import type { ZoneState } from "./state";

/**
 * The Gale Roost as built from content (docs/26-milestone-v0.5-spec.md, 5.12,
 * D-196): a gust room is solved by turning its vane until every fan's wind
 * reaches a door, and the Squall Matron, soothed, gives the Gale Keystone.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;

function roostDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.gale_roost");
  if (!found) throw new Error("no Gale Roost");
  return found;
}
const ROOST = roostDef();
const ROOMS = roomsOf(ROOST, defs);
const ZONE = ROOST.template;

function room(id: string): PlacedRoom {
  const found = ROOMS.find((one) => one.def.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

function cellOf(placed: PlacedRoom, char: string): [number, number] {
  for (const [y, row] of placed.def.rows.entries()) {
    const x = row.indexOf(char);
    if (x >= 0) return [placed.x + x, placed.y + y];
  }
  throw new Error(`no ${char} in ${placed.def.id}`);
}

const zoneOf = (world: World): ZoneState => {
  const zone = world.state.zones[ZONE];
  if (!zone) throw new Error("no Storm Reef");
  return zone;
};

/** The Storm Reef opened, with Ada standing at a cell of it. */
function reef(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, ROOST, { content, balance }, back);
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

describe("the Gale Roost (5.12, D-196)", () => {
  test("a quarter turn of the vane sends the fan's wind to the gust door, and the room is solved", () => {
    const vaneRoom = room("room.lower_vane_room");
    const [vx, vy] = cellOf(vaneRoom, "J");
    const [dx, dy] = cellOf(vaneRoom, "Z");
    const world = reef(vx, vy + 1);
    world.tick(1);
    const door = () => zoneOf(world).tileEntities.get(`${dx},${dy},${Z}`)?.state.fixture?.look;
    expect(door()).not.toBe("open");
    expect(
      world.act("ada", { type: "interact", verb: "activate", x: vx, y: vy, z: Z }),
    ).toBeUndefined();
    world.tick(1);
    expect(door()).toBe("open");
    expect(zoneOf(world).dungeon?.solved).toContain("room.lower_vane_room");
  });

  test("soothed, the Squall Matron gives the Gale Keystone and her trophy", () => {
    const nest = room("room.crown_nest");
    const world = reef(nest.x + 14, nest.y + 13);
    world.tick(1);
    const zone = zoneOf(world);
    const combat = zone.combat;
    if (!combat) throw new Error("no fight");
    expect(combat.creatures.some((one) => one.def === "creature.squall_matron")).toBe(true);
    const creatures = combat.creatures.map((one) =>
      one.room === "room.crown_nest" ? { ...one, health: 0 } : one,
    );
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...combat, creatures } } },
    };
    world.tick(1);
    expect(world.has("ada", "item.gale_keystone")).toBe(1);
    expect(world.has("ada", "item.squall_matron_trophy")).toBe(1);
    expect(world.state.counters["soothed:creature.squall_matron"]).toBe(1);
  });
});
