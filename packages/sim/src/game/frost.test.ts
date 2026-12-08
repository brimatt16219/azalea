import { balance, content, GROUND_Z, type DungeonDef, type PlacedRoom } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import { ticks } from "./draft";
import { roomsOf } from "./dungeons";
import { openDungeon } from "./step";
import type { Creature, GameEvent, ZoneState } from "./state";

/**
 * Frost Spire's rules (docs/26-milestone-v0.5-spec.md, 5.6, D-187): old ice
 * slides a body cell to cell until something stops it, the Rime Stag King's
 * charge sticks him dizzy in a snow pillar, and warm light thaws ice pillars.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const KING = "creature.rime_stag_king";

function hallsDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.glacier_halls");
  if (!found) throw new Error("no Glacier Halls");
  return found;
}
const HALLS = hallsDef();
const ROOMS = roomsOf(HALLS, defs);
const ZONE = HALLS.template;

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
  if (!zone) throw new Error("no Spire");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;
const of = (world: World, type: GameEvent["type"]) =>
  world.events.filter((event) => event.type === type);

/** Frost Spire opened, with Ada standing on it at a cell. */
function spire(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, HALLS, { content, balance }, back);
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

const at = (world: World) => {
  const body = world.player("ada").body;
  return [body.x, body.y];
};

describe("ice (D-187)", () => {
  const glide = room("room.frost_glide");

  test("a step on ice slides north to the last cell before the wall", () => {
    const world = spire(glide.x + 2, glide.y + 5);
    world.walk("ada", 0, -1, 1);
    expect(world.player("ada").body.slide).toEqual({ dx: 0, dy: -1 });
    // The input stops mattering: the slide goes on by itself.
    world.walk("ada", 0, 0, 10);
    expect(at(world)).toEqual([glide.x + 2.5, glide.y + 1.5]);
    expect(world.player("ada").body.slide).toBeUndefined();
  });

  test("a slide stops before a stopper rock, and a diagonal goes along x", () => {
    const world = spire(glide.x + 6, glide.y + 5);
    world.walk("ada", -1, -1, 1);
    world.walk("ada", 0, 0, 10);
    // West of x 6 on row 5 is ice at 5, then rock at 4.
    expect(at(world)).toEqual([glide.x + 5.5, glide.y + 5.5]);
  });

  test("off the ice, walking is walking", () => {
    const world = spire(glide.x + 1, glide.y + 5);
    world.walk("ada", 0, 1, 1);
    expect(world.player("ada").body.slide).toBeUndefined();
  });
});

describe("the Rime Stag King's charge (D-187)", () => {
  const throne = room("room.heart_throne");

  function king(world: World): Creature {
    const found = zoneOf(world).combat?.creatures.find((one) => one.def === KING);
    if (!found) throw new Error("no King");
    return found;
  }

  function patchKing(world: World, change: Partial<Creature>): void {
    const zone = zoneOf(world);
    const combat = zone.combat;
    if (!combat) throw new Error("no fight");
    const creatures = combat.creatures.map((one) =>
      one.def === KING ? { ...one, ...change } : one,
    );
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...combat, creatures } } },
    };
  }

  /** The King out in his room, set to charge from a cell toward a spot. */
  function charging(from: [number, number], to: [number, number]): World {
    const world = spire(throne.x + 2, throne.y + 9);
    world.tick(2);
    expect(king(world).health).toBeGreaterThan(0);
    patchKing(world, {
      x: throne.x + from[0] + 0.5,
      y: throne.y + from[1] + 0.5,
      windup: {
        attack: 0,
        landsAtTick: world.state.tick + 1,
        x: throne.x + to[0] + 0.5,
        y: throne.y + to[1] + 0.5,
      },
    });
    world.events = [];
    world.tick(1);
    return world;
  }

  test("his room has snow pillars to charge into", () => {
    expect(cellsOf(throne, "k").length).toBeGreaterThanOrEqual(2);
  });

  test("charging into a snow pillar he sticks there, dizzy", () => {
    const world = charging([14, 3], [16, 3]);
    const after = king(world);
    expect(after.x).toBeLessThan(throne.x + 20);
    expect(after.x).toBeGreaterThan(throne.x + 18);
    expect(after.dizzyUntilTick).toBeGreaterThan(world.state.tick);
    expect(after.dizzyMul).toBe(1.5);
    expect(of(world, "dizzy")).toHaveLength(1);
  });

  test("charging into a wall with no pillar near, he only stops", () => {
    const world = charging([14, 3], [14, 2]);
    const after = king(world);
    expect(after.y).toBeLessThan(throne.y + 2);
    expect(after.dizzyUntilTick).toBeLessThanOrEqual(world.state.tick);
  });
});

describe("thaw pillars (D-187)", () => {
  const cell = room("room.heart_thaw_cell");
  const pillars = cellsOf(cell, "T");

  test("the Ember Lantern melts a pillar in one flame", () => {
    const [px, py] = pillars[0] ?? [0, 0];
    const world = spire(px - 2, py);
    holding(world, "item.ember_lantern");
    world.patch("ada", { aim: { dx: 1, dy: 0 } });
    world.events = [];
    expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(look(world, px, py)).toBe("melted");
    expect(of(world, "slung")[0]).toMatchObject({ tool: "lantern", hit: "pillar" });
  });

  test("a torch held close thaws a pillar after a while, and starts over when taken away", () => {
    const [px, py] = pillars[0] ?? [0, 0];
    const world = spire(px - 1, py);
    holding(world, "item.torch");
    world.tick(ticks(balance.dungeon.thawSec) - 2);
    expect(look(world, px, py)).not.toBe("melted");
    world.patch("ada", { selected: 1 });
    world.tick(2);
    world.patch("ada", { selected: 0 });
    world.tick(ticks(balance.dungeon.thawSec) - 2);
    expect(look(world, px, py)).not.toBe("melted");
    world.tick(3);
    expect(look(world, px, py)).toBe("melted");
  });

  test("with every pillar melted the cell's puzzle is solved, and Tansy is free (D-189)", () => {
    const world = spire(cell.x + 2, cell.y + 5);
    holding(world, "item.ember_lantern");
    world.events = [];
    for (const [px, py] of pillars) {
      world.patch("ada", {
        body: { ...world.player("ada").body, x: px - 1.5, y: py + 0.5, h: FEET },
        aim: { dx: 1, dy: 0 },
      });
      expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    }
    expect(of(world, "puzzleSolved")).toEqual([
      { type: "puzzleSolved", zoneId: ZONE, room: "room.heart_thaw_cell" },
    ]);
    expect(world.state.flags["freed.villager.tansy"]).toBe(true);
  });
});
