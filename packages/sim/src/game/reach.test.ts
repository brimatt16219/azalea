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
import { blockAt } from "../world/grid";
import type { ItemStack } from "../world/tileEntities";
import { roomsOf } from "./dungeons";
import { gameLookups } from "./lookups";
import { buildIslandZone } from "./sky";
import type { Creature, ZoneState } from "./state";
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

const fightOf = (world: World) => {
  const combat = zoneOf(world).combat;
  if (!combat) throw new Error("no fight");
  return combat;
};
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

/**
 * The Phial Sling (5.10, D-266): loaded at a well or a jar, it shoots an
 * aspect that opens locks (a compound's from its two parents within 4 s),
 * unravels the Unraveled's strands, cracks crystal mites, soothes thread
 * wisps and rings the Bookwyrm out of its bells. At home it spends a phial a
 * shot that did something. Acceptance 326 and 328.
 */
const PSLING = "item.phial_sling";
const loaded = (aspect: string): ItemStack => ({
  item: PSLING,
  count: 1,
  inst: { loaded: `aspect.${aspect}` },
});
const TICKS = 20;

/** Ada stands on a cell's middle facing a way, and shoots what is in her first slot. */
function shootFrom(world: World, x: number, y: number, dx: -1 | 0 | 1, dy: -1 | 0 | 1) {
  world.patch("ada", {
    body: { ...world.player("ada").body, x: x + 0.5, y: y + 0.5, h: FEET },
    aim: { dx, dy },
    selected: 0,
  });
  world.events = [];
  return world.act("ada", { type: "useItem", slot: 0 });
}
const lastHit = (world: World) => {
  const shots = world.events.filter((one) => one.type === "slung");
  const shot = shots[shots.length - 1];
  return shot?.type === "slung" ? shot.hit : undefined;
};

/** Puts a creature of the Reach somewhere in its zone, with fields set by hand. */
function creatureAt(
  world: World,
  id: string,
  x: number,
  y: number,
  patch: Partial<Creature> = {},
): Creature {
  world.step({ type: "spawnCreature", zoneId: TEMPLATE.id, creature: id, x, y, h: FEET });
  const made = fightOf(world).creatures.at(-1);
  if (!made) throw new Error(`no ${id}`);
  setCreature(world, { ...made, ...patch });
  return creature(world, made.id);
}
function setCreature(world: World, next: Creature): void {
  const zone = zoneOf(world);
  const combat = fightOf(world);
  const creatures = combat.creatures.map((one) => (one.id === next.id ? next : one));
  world.state = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [TEMPLATE.id]: { ...zone, combat: { ...combat, creatures } },
    },
  };
}
function creature(world: World, id: number): Creature {
  const found = fightOf(world).creatures.find((one) => one.id === id);
  if (!found) throw new Error(`no creature ${id}`);
  return found;
}
const strand = (aspect: string) => ({ aspect: `aspect.${aspect}`, undone: false });
const safe = (world: World) =>
  world.patch("ada", { combat: { ...world.player("ada").combat, safeUntilTick: 1e9 } });

describe("the Phial Sling's shots in the Study (5.10, acceptance 326)", () => {
  const geode = room("room.reach_geode_cut");
  const weave = room("room.knot_weave");

  test("326: unloaded it shoots nothing; held at a well it loads that aspect and takes no phial", () => {
    const well = first(geode, "s");
    const world = reach(...well);
    holding(world, { item: PSLING, count: 1 });
    expect(shootFrom(world, well[0], well[1] - 1, 0, -1)).toBe("missing");
    expect(activate(world, ...well)).toBeUndefined();
    expect(world.player("ada").inventory[0]?.inst).toEqual({ loaded: "aspect.stone" });
    expect(countOf(world, "item.phial_stone")).toBe(0);
    // The well still gives an empty hand its phial afterwards.
    holding(world, null);
    expect(activate(world, ...well)).toBeUndefined();
    expect(countOf(world, "item.phial_stone")).toBe(1);
  });

  test("326: a shot of a lock's own aspect opens it, any other leaves it shut, and nothing is spent", () => {
    const [a, b] = cellsOf(geode, "0") as [[number, number], [number, number]];
    const world = reach(a[0], a[1] + 3);
    holding(world, loaded("water"));
    expect(shootFrom(world, a[0], a[1] + 3, 0, -1)).toBeUndefined();
    expect(look(world, ...a)).toBeNull();
    holding(world, loaded("stone"));
    expect(shootFrom(world, a[0], a[1] + 3, 0, -1)).toBeUndefined();
    expect(lastHit(world)).toBe("lock");
    expect(look(world, ...a)).toBe("open");
    expect(world.player("ada").inventory[0]?.item).toBe(PSLING);
    expect(shootFrom(world, b[0], b[1] + 3, 0, -1)).toBeUndefined();
    expect(zoneOf(world).dungeon?.solved).toContain(geode.def.id);
  });

  test("326: a compound lock opens to its two parents shot within 4 s, in either order", () => {
    const growth = first(weave, "6");
    const change = first(weave, "9");
    const world = reach(growth[0], growth[1] + 4);
    // Growth is stone and water.
    holding(world, loaded("stone"));
    shootFrom(world, growth[0], growth[1] + 4, 0, -1);
    expect(lastHit(world)).toBe("lock");
    expect(look(world, ...growth)).toBeNull();
    world.tick(2 * TICKS);
    holding(world, loaded("water"));
    shootFrom(world, growth[0], growth[1] + 4, 0, -1);
    expect(look(world, ...growth)).toBe("open");
    expect(zoneOf(world).dungeon?.solved).not.toContain(weave.def.id);
    // Change is flame and air: a gap over 4 s does not count the first.
    holding(world, loaded("flame"));
    shootFrom(world, change[0], change[1] + 4, 0, -1);
    world.tick(balance.phialSling.partsSec * TICKS + 5);
    holding(world, loaded("air"));
    shootFrom(world, change[0], change[1] + 4, 0, -1);
    expect(look(world, ...change)).toBeNull();
    holding(world, loaded("flame"));
    shootFrom(world, change[0], change[1] + 4, 0, -1);
    expect(look(world, ...change)).toBe("open");
    expect(zoneOf(world).dungeon?.solved).toContain(weave.def.id);
  });
});

describe("the Phial Sling and the Reach's creatures (5.9, 5.10, acceptance 328)", () => {
  const arena = room("room.knot_unraveled");

  test("328: the Unraveled weaves its strands from its arena's wells and their compounds", () => {
    const world = reach(arena.x + 1, arena.y + 5);
    safe(world);
    stand(world, arena.x + 3, arena.y + 5);
    world.tick(2);
    const boss = fightOf(world).creatures.find((one) => one.def === "creature.unraveled");
    expect(boss?.strands).toHaveLength(3);
    const wells = ["stone", "water", "flame", "air", "light", "shade"].map(
      (one) => `aspect.${one}`,
    );
    const pool = new Set([
      ...wells,
      ...content.aspects
        .filter((one) => one.parents.length === 2 && one.parents.every((p) => wells.includes(p)))
        .map((one) => one.id),
    ]);
    for (const one of boss?.strands ?? []) expect(pool.has(one.aspect)).toBe(true);
  });

  test("328: shots unravel its strands (a compound by its parents), then it sits dizzy and weaves again", () => {
    const x = arena.x + 7;
    const y = arena.y + 3;
    const world = reach(x, y + 3);
    safe(world);
    const boss = creatureAt(world, "creature.unraveled", x + 0.5, y + 0.5, {
      strands: [strand("stone"), strand("water"), strand("change")],
    });
    holding(world, loaded("stone"));
    shootFrom(world, x, y + 3, 0, -1);
    expect(lastHit(world)).toBe("strand");
    holding(world, loaded("air"));
    shootFrom(world, x, y + 3, 0, -1);
    expect(lastHit(world)).toBeNull();
    holding(world, loaded("water"));
    shootFrom(world, x, y + 3, 0, -1);
    expect(creature(world, boss.id).strands?.map((one) => one.undone)).toEqual([true, true, false]);
    expect(creature(world, boss.id).dizzyUntilTick).toBeLessThanOrEqual(world.state.tick);
    // Flame with the air shot a moment ago is change.
    holding(world, loaded("flame"));
    shootFrom(world, x, y + 3, 0, -1);
    const dizzy = creature(world, boss.id);
    expect(dizzy.strands?.every((one) => one.undone)).toBe(true);
    expect(dizzy.dizzyUntilTick).toBeGreaterThan(world.state.tick);
    expect(dizzy.dizzyMul).toBe(1.5);
    expect(dizzy.health).toBe(dizzy.maxHealth);
    world.tick(6 * TICKS + 2);
    expect(creature(world, boss.id).strands?.some((one) => one.undone)).toBe(false);
  });

  test("328: a thread wisp is soothed by its one strand, and a crystal mite cracks open to any shot", () => {
    const x = arena.x + 7;
    const y = arena.y + 3;
    const world = reach(x, y + 3);
    safe(world);
    const wisp = creatureAt(world, "creature.thread_wisp", x + 0.5, y + 0.5, {
      strands: [strand("light")],
    });
    holding(world, loaded("light"));
    shootFrom(world, x, y + 3, 0, -1);
    expect(lastHit(world)).toBe("strand");
    expect(creature(world, wisp.id).health).toBe(0);
    expect(creature(world, wisp.id).lastHitBy).toBe("ada");

    const mite = creatureAt(world, "creature.crystal_mite", x + 1.5, y + 0.5);
    shootFrom(world, x + 1, y + 3, 0, -1);
    expect(lastHit(world)).toBe("cracked");
    expect(creature(world, mite.id).dizzyUntilTick).toBeGreaterThan(world.state.tick);
  });

  test("the Bookwyrm hiding in a shelf comes out where a bell is rung, dizzy if it was its own", () => {
    const hall = room("room.arc_bookwyrm");
    const world = reach(hall.x + 2, hall.y + 5);
    safe(world);
    stand(world, hall.x + 5, hall.y + 5);
    world.tick(2);
    const find = () => {
      const found = fightOf(world).creatures.find((one) => one.def === "creature.bookwyrm");
      if (!found) throw new Error("no Bookwyrm");
      return found;
    };
    world.ticksUntil(() => Boolean(find().hiding), 40 * TICKS);
    const cap = find().hiding?.cap;
    if (!cap) throw new Error("it never hid");
    holding(world, loaded("stone"));
    const south = cap.y - hall.y > 5;
    shootFrom(world, cap.x, south ? cap.y - 3 : cap.y + 3, 0, south ? 1 : -1);
    expect(lastHit(world)).toBe("bell");
    const out = find();
    expect(out.hiding).toBeNull();
    expect([out.x, out.y]).toEqual([cap.x + 0.5, cap.y + 0.5]);
    expect(out.dizzyUntilTick).toBeGreaterThan(world.state.tick);
  });
});

describe("the Phial Sling at home (5.10, D-266)", () => {
  const field = (bag: (ItemStack | null)[]) =>
    World.of([LAWN, { block: "block.farmland", from: [4, 2, 8], to: [5, 3, 8] }]).join(
      "ada",
      0.5,
      2.5,
      bag,
    );
  const shootHome = (world: World) => {
    world.patch("ada", { aim: { dx: 1, dy: 0 }, selected: 0 });
    world.events = [];
    return world.act("ada", { type: "useItem", slot: 0 });
  };

  test("unloaded, it takes the first phial's aspect: water wets the farmland round where it lands and spends one", () => {
    const world = field([
      { item: PSLING, count: 1 },
      { item: "item.phial_water", count: 2 },
    ]);
    expect(shootHome(world)).toBeUndefined();
    expect(lastHit(world)).toBe("watered");
    expect(defs.blockTable.idOf(blockAt(world.zone.grid, 4, 2, 8))).toBe("block.farmland_wet");
    expect(defs.blockTable.idOf(blockAt(world.zone.grid, 5, 3, 8))).toBe("block.farmland_wet");
    expect(countOf(world, "item.phial_water")).toBe(1);
  });

  test("growth grows a crop a stage once a day, and a shot that does nothing spends nothing", () => {
    const world = field([
      loaded("growth"),
      { item: "item.phial_growth", count: 3 },
      { item: "item.turnip_seeds", count: 1 },
    ]);
    expect(world.act("ada", { type: "place", slot: 2, x: 4, y: 2, z: 9 })).toBeUndefined();
    const stage = () => world.entity(4, 2, 9)?.state.growable?.stage;
    const before = stage() ?? 0;
    shootHome(world);
    expect(lastHit(world)).toBe("grew");
    expect(stage()).toBe(before + 1);
    expect(countOf(world, "item.phial_growth")).toBe(2);
    shootHome(world);
    expect(lastHit(world)).toBeNull();
    expect(stage()).toBe(before + 1);
    expect(countOf(world, "item.phial_growth")).toBe(2);
  });

  test("loaded with an aspect it has no phial of, it shoots nothing", () => {
    const world = field([loaded("flame"), { item: "item.phial_water", count: 1 }]);
    expect(shootHome(world)).toBe("missing");
  });

  test("held at a jar of phials it loads the jar's aspect and leaves the phials in it", () => {
    const world = World.of([LAWN], [{ def: "te.aspect_jar", at: [2, 2, 9] }]).join(
      "ada",
      1.5,
      2.5,
      [{ item: PSLING, count: 1 }],
    );
    const jarAt = world.entity(2, 2, 9);
    if (!jarAt) throw new Error("no jar");
    const tileEntities = new Map(world.zone.tileEntities);
    tileEntities.set("2,2,9", {
      ...jarAt,
      state: { ...jarAt.state, jar: { aspect: "aspect.water", count: 5 } },
    });
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
    };
    world.patch("ada", { selected: 0 });
    expect(world.act("ada", { type: "interact", verb: "take", x: 2, y: 2, z: 9 })).toBeUndefined();
    expect(world.player("ada").inventory[0]?.inst).toEqual({ loaded: "aspect.water" });
    expect(world.entity(2, 2, 9)?.state.jar?.count).toBe(5);
    expect(countOf(world, "item.phial_water")).toBe(0);
  });
});

describe("a shot of Light and the phial belt at home (5.10, D-268)", () => {
  const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
  const lawn = (bag: (ItemStack | null)[]) => World.of([LAWN]).join("ada", 0.5, 2.5, bag);
  const shoot = (world: World) => {
    world.patch("ada", { aim: { dx: 1, dy: 0 }, selected: 0 });
    world.events = [];
    return world.act("ada", { type: "useItem", slot: 0 });
  };

  test("Light leaves a lamp of 4 where it lands, spends a phial, and the lamp goes out at 6:00", () => {
    const world = lawn([loaded("light"), { item: "item.phial_light", count: 2 }]);
    expect(shoot(world)).toBeUndefined();
    expect(lastHit(world)).toBe("lamp");
    const lamps = [...world.zone.tileEntities.values()].filter(
      (one) => one.def === "te.phial_lamp",
    );
    expect(lamps).toHaveLength(1);
    expect(defs.tileEntityDef("te.phial_lamp")?.components).toContainEqual({
      kind: "light",
      value: 4,
      color: "glow",
    });
    expect(countOf(world, "item.phial_light")).toBe(1);
    const day = world.state.clock.day;
    world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
    world.tick(1);
    expect([...world.zone.tileEntities.values()].some((one) => one.def === "te.phial_lamp")).toBe(
      false,
    );
  });

  test("with the phial belt worn, a shot draws from the nearest jar of its aspect", () => {
    const world = World.of(
      [LAWN, { block: "block.farmland", from: [4, 2, 8], to: [5, 3, 8] }],
      [{ def: "te.aspect_jar", at: [1, 4, 9] }],
    ).join("ada", 0.5, 2.5, [loaded("water"), { item: "item.phial_water", count: 1 }]);
    const jarAt = world.entity(1, 4, 9);
    if (!jarAt) throw new Error("no jar");
    const tileEntities = new Map(world.zone.tileEntities);
    tileEntities.set("1,4,9", {
      ...jarAt,
      state: { ...jarAt.state, jar: { aspect: "aspect.water", count: 3 } },
    });
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
    };
    world.patch("ada", { accessories: [{ item: "item.phial_belt", count: 1 }, null, null] });
    shoot(world);
    expect(lastHit(world)).toBe("watered");
    expect(world.entity(1, 4, 9)?.state.jar?.count).toBe(2);
    expect(countOf(world, "item.phial_water")).toBe(1);
  });

  test("with the belt and no phial in the bag, a jar in reach still lets it shoot; out of reach it does not", () => {
    const setup = (jarX: number) => {
      const world = World.of([LAWN], [{ def: "te.aspect_jar", at: [jarX, 2, 9] }]).join(
        "ada",
        0.5,
        2.5,
        [loaded("light")],
      );
      const jarAt = world.entity(jarX, 2, 9);
      if (!jarAt) throw new Error("no jar");
      const tileEntities = new Map(world.zone.tileEntities);
      tileEntities.set(`${jarX},2,9`, {
        ...jarAt,
        state: { ...jarAt.state, jar: { aspect: "aspect.light", count: 1 } },
      });
      world.state = {
        ...world.state,
        zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
      };
      world.patch("ada", { accessories: [{ item: "item.phial_belt", count: 1 }, null, null] });
      return world;
    };
    const near = setup(0);
    near.patch("ada", { aim: { dx: 0, dy: 1 }, selected: 0 });
    near.events = [];
    expect(near.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(lastHit(near)).toBe("lamp");
    expect(near.entity(0, 2, 9)?.state.jar?.count).toBe(0);
    const far = setup(12);
    expect(shoot(far)).toBe("missing");
  });
});

describe("a room lays its own ground (10.2, D-269)", () => {
  test("the fairy wood is moonmoss, the spire geode floor and the garden the floor's turf", () => {
    const world = reach(0, 0);
    const grid = zoneOf(world).grid;
    const groundOf = (id: string) => {
      const [x, y] = first(room(id), ".");
      return defs.blockTable.idOf(blockAt(grid, x, y, GROUND_Z));
    };
    expect(groundOf("room.reach_lantern_grove")).toBe("block.reach_moss");
    expect(groundOf("room.reach_shard_fields")).toBe("block.reach_geode");
    expect(groundOf("room.reach_arrival_lawn")).toBe("block.reach_turf");
    // A wall's foot is the room's ground too.
    const wall = cellsOf(room("room.reach_lantern_grove"), "#")[0];
    if (wall)
      expect(defs.blockTable.idOf(blockAt(grid, wall[0], wall[1], GROUND_Z))).toBe(
        "block.reach_moss",
      );
  });
});
