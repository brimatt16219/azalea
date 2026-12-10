import {
  balance,
  content,
  GROUND_Z,
  type DungeonDef,
  type IslandDef,
  type PlacedRoom,
  type ZoneTemplateDef,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World, defs } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { roomsOf } from "./dungeons";
import { gameLookups } from "./lookups";
import { buildIslandZone } from "./sky";
import type { ZoneState } from "./state";
import { ruleEvents } from "./tick";

/**
 * Wisteria Reach's pieces (docs/28-milestone-v0.7-spec.md, 5.10, D-265):
 * aspect wells, aspect locks and the brew room where Wick dozes. Acceptance
 * 326 (by hand; the Phial Sling's shots come with row 11b) and 327.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;

function islandDef(): IslandDef {
  const found = content.islands.find((one) => one.id === "island.wisteria_reach");
  if (!found) throw new Error("no Wisteria Reach");
  return found;
}
const ISLAND = islandDef();
function studyDef(): { dungeon: DungeonDef; template: ZoneTemplateDef } {
  const dungeon = content.dungeons.find((one) => one.id === ISLAND.dungeon);
  const template = content.zoneTemplates.find((one) => one.id === dungeon?.template);
  if (!dungeon || !template) throw new Error("no Tender's Study");
  return { dungeon, template };
}
const { dungeon: DUNGEON, template: TEMPLATE } = studyDef();
const ROOMS = roomsOf(DUNGEON, defs);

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

function first(placed: PlacedRoom, char: string): [number, number] {
  const [cell] = cellsOf(placed, char);
  if (!cell) throw new Error(`no ${char} in ${placed.def.id}`);
  return cell;
}

const zoneOf = (world: World): ZoneState => {
  const zone = world.state.zones[TEMPLATE.id];
  if (!zone) throw new Error("no Reach");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;

/** Wisteria Reach built, with Ada beside a cell of it. */
function reach(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const built = buildIslandZone(ISLAND, DUNGEON, TEMPLATE, gameLookups(content), 1, 0);
  const zone: ZoneState = { ...built, events: ruleEvents(0, balance.rules) };
  delete (zone as { pausedAt?: number }).pausedAt;
  world.state = { ...world.state, zones: { ...world.state.zones, [TEMPLATE.id]: zone } };
  world.join("ada", 0.5, 0.5);
  stand(world, x, y);
  return world;
}

/** Ada stands just west of a cell. */
function stand(world: World, x: number, y: number): void {
  world.patch("ada", {
    zoneId: TEMPLATE.id,
    body: { ...world.player("ada").body, x: x - 0.5, y: y + 0.5, h: FEET },
  });
}

function holding(world: World, stack: ItemStack | null): void {
  const inventory = [...world.player("ada").inventory];
  inventory[0] = stack;
  world.patch("ada", { inventory, selected: 0 });
}

const activate = (world: World, x: number, y: number) => {
  stand(world, x, y);
  return world.act("ada", { type: "interact", verb: "activate", x, y, z: Z });
};
const countOf = (world: World, item: string) =>
  world.player("ada").inventory.reduce((n, one) => n + (one?.item === item ? one.count : 0), 0);

describe("aspect wells and locks (5.10, acceptance 326)", () => {
  const geode = room("room.reach_geode_cut");
  const well = first(geode, "s");
  const locks = cellsOf(geode, "0");

  test("326: a well gives an empty hand one phial of its aspect, once a character", () => {
    const world = reach(...well);
    holding(world, { item: "item.cobblestone", count: 1 });
    expect(activate(world, ...well)).toBe("wrong_target");
    holding(world, null);
    expect(activate(world, ...well)).toBeUndefined();
    expect(countOf(world, "item.phial_stone")).toBe(1);
    holding(world, null);
    expect(activate(world, ...well)).toBe("already_claimed");
  });

  test("326: a lock opens to a phial of its aspect, takes nothing, and all open solves the room", () => {
    const world = reach(...well);
    expect(locks.length).toBe(2);
    holding(world, { item: "item.phial_water", count: 1 });
    const [a, b] = locks as [[number, number], [number, number]];
    expect(activate(world, ...a)).toBe("wrong_target");
    expect(look(world, ...a)).toBeNull();
    holding(world, { item: "item.phial_stone", count: 1 });
    expect(activate(world, ...a)).toBeUndefined();
    expect(look(world, ...a)).toBe("open");
    expect(countOf(world, "item.phial_stone")).toBe(1);
    expect(zoneOf(world).dungeon?.solved).not.toContain(geode.def.id);
    expect(activate(world, ...a)).toBe("not_allowed");
    expect(activate(world, ...b)).toBeUndefined();
    expect(zoneOf(world).dungeon?.solved).toContain(geode.def.id);
    expect(world.events.some((one) => one.type === "puzzleSolved")).toBe(true);
  });
});

describe("the brew room and Wick (5.10, acceptance 327)", () => {
  const wick = room("room.dis_wick");
  const cauldron = first(wick, "Q");
  const shelf = (char: string) => first(wick, char);

  /** The room's shelves give their reagents into the cauldron's slots. */
  function fill(world: World, order: string[]): void {
    const slots: (ItemStack | null)[] = [null, null, null, null, null, null, null];
    for (const [at, char] of order.entries()) {
      holding(world, null);
      expect(activate(world, ...shelf(char))).toBeUndefined();
      const got = world.player("ada").inventory[0];
      if (!got) throw new Error(`shelf ${char} gave nothing`);
      slots[at] = got;
    }
    holding(world, null);
    for (let i = 0; i < balance.brewing.bottles; i++) {
      expect(activate(world, ...shelf("b"))).toBeUndefined();
    }
    expect(countOf(world, "item.bottle")).toBe(balance.brewing.bottles);
    slots[5] = { item: "item.bottle", count: balance.brewing.bottles };
    const key = `${cauldron[0]},${cauldron[1]},${Z}`;
    const zone = zoneOf(world);
    const entity = zone.tileEntities.get(key);
    if (!entity) throw new Error("no cauldron");
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.set(key, { ...entity, state: { ...entity.state, container: { slots } } });
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [TEMPLATE.id]: { ...zone, tileEntities } },
    };
  }

  const stir = (world: World) => {
    stand(world, ...cauldron);
    return world.act("ada", {
      type: "interact",
      verb: "work",
      x: cauldron[0],
      y: cauldron[1],
      z: Z,
    });
  };

  test("327: the room's own recipe, brewed in its cauldron, solves it and frees Wick", () => {
    const world = reach(...cauldron);
    // The waking draught: a bucket of water, glow moss, sugar, then ash, stirred twice.
    fill(world, ["u", "y", "z", "x"]);
    expect(stir(world)).toBeUndefined();
    expect(stir(world)).toBeUndefined();
    world.tick(balance.brewing.settleSec * 20 + 1);
    expect(zoneOf(world).dungeon?.solved).toContain(wick.def.id);
    expect(look(world, ...cauldron)).toBe("brewed");
    expect(world.state.flags["freed.villager.wick"]).toBe(true);
    expect(world.events.some((one) => one.type === "freed")).toBe(true);
    // Wick comes home like any newcomer, on that flag (D-176).
    const villager = content.villagers.find((one) => one.id === "villager.wick");
    expect(villager?.arrival).toEqual([{ flag: "freed.villager.wick" }]);
  });

  test("327: a cloudy brew in the cauldron leaves the room as it was", () => {
    const world = reach(...cauldron);
    fill(world, ["u", "z", "y", "x"]);
    expect(stir(world)).toBeUndefined();
    world.tick(balance.brewing.settleSec * 20 + 1);
    expect(zoneOf(world).dungeon?.solved).not.toContain(wick.def.id);
    expect(world.state.flags["freed.villager.wick"]).toBeUndefined();
  });

  test("327: a shelf gives one of its reagent every time, and never runs out", () => {
    const world = reach(...cauldron);
    holding(world, null);
    for (let i = 0; i < 3; i++) expect(activate(world, ...shelf("z"))).toBeUndefined();
    expect(countOf(world, "item.sugar")).toBe(3);
  });
});
