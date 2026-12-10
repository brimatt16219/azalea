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
import type { GameEvent, ZoneState } from "./state";
import { ruleEvents } from "./tick";

/**
 * The Overgrown Ark's pieces (docs/29-milestone-v0.8-spec.md, 5.15, D-312):
 * pollen locks opened by the Bellows (acceptance 361), the Hive Mother's comb
 * wards quieted by smoke (362), honey doors, and the cross that frees Hollis.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const TICKS = 20;
const BELLOWS = "item.bellows";

function islandDef(): IslandDef {
  const found = content.islands.find((one) => one.id === "island.overgrown_ark");
  if (!found) throw new Error("no Overgrown Ark");
  return found;
}
const ISLAND = islandDef();
function holdDef(): { dungeon: DungeonDef; template: ZoneTemplateDef } {
  const dungeon = content.dungeons.find((one) => one.id === ISLAND.dungeon);
  const template = content.zoneTemplates.find((one) => one.id === dungeon?.template);
  if (!dungeon || !template) throw new Error("no Ark's Hold");
  return { dungeon, template };
}
const { dungeon: DUNGEON, template: TEMPLATE } = holdDef();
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
  if (!zone) throw new Error("no Ark");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;

/** The Ark built, with Ada beside a cell of it. */
function ark(x: number, y: number): World {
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

/** Ada stands on a cell's middle facing a way, and puffs what is in her first slot. */
function puff(world: World, x: number, y: number, dx: -1 | 0 | 1, dy: -1 | 0 | 1) {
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
const loaded = (world: World) => {
  const inst = world.player("ada").inventory[0]?.inst;
  return inst && "loaded" in inst ? inst.loaded : undefined;
};
const countOf = (world: World, item: string) =>
  world.player("ada").inventory.reduce((n, one) => n + (one?.item === item ? one.count : 0), 0);

describe("pollen locks (5.15, acceptance 361)", () => {
  const vault = room("room.sv_pollen");
  const turnip = first(vault, "t");
  const potato = first(vault, "p");
  const radishLock = first(vault, "1");
  const potatoLock = first(vault, "3");

  test("361: a bloom loads the Bellows in hand, and nothing else", () => {
    const world = ark(...turnip);
    holding(world, { item: "item.cobblestone", count: 1 });
    expect(activate(world, ...turnip)).toBe("wrong_target");
    holding(world, { item: BELLOWS, count: 1 });
    expect(activate(world, ...turnip)).toBeUndefined();
    expect(loaded(world)).toBe("species.turnip");
  });

  test("361: a cross's lock opens to both its parents' pollen, in either order, and the room is solved", () => {
    const world = ark(...turnip);
    holding(world, { item: BELLOWS, count: 1 });
    // Unloaded, a puff does nothing to a lock.
    puff(world, radishLock[0] - 3, radishLock[1], 1, 0);
    expect(look(world, ...radishLock)).toBeNull();
    // Potato pollen opens the potato lock at once, and counts toward the radish.
    activate(world, ...potato);
    puff(world, potatoLock[0] - 3, potatoLock[1], 1, 0);
    expect(lastHit(world)).toBe("pollen");
    expect(look(world, ...potatoLock)).toBe("open");
    puff(world, radishLock[0] - 3, radishLock[1], 1, 0);
    expect(lastHit(world)).toBe("pollen");
    expect(look(world, ...radishLock)).toBeNull();
    expect(zoneOf(world).dungeon?.solved).not.toContain(vault.def.id);
    // Long after, the turnip's pollen still meets the potato's: nobody is hurried.
    world.tick(30 * TICKS);
    activate(world, ...turnip);
    puff(world, radishLock[0] - 3, radishLock[1], 1, 0);
    expect(look(world, ...radishLock)).toBe("open");
    expect(zoneOf(world).dungeon?.solved).toContain(vault.def.id);
  });

  test("361: at home the Bellows is a plain seed sling, whatever it carries", () => {
    const world = ark(...turnip);
    holding(world, { item: BELLOWS, count: 1, inst: { loaded: "species.turnip" } });
    world.patch("ada", { zoneId: "zone.home" });
    world.events = [];
    world.act("ada", { type: "useItem", slot: 0 });
    expect(world.events.filter((one) => one.type === "slung" && one.load !== undefined)).toEqual(
      [],
    );
  });
});

describe("the Hive Mother's comb wards (5.15, acceptance 362)", () => {
  const court = room("room.comb_mother");
  const smoker = first(court, "l");
  const wards = cellsOf(court, "m");
  const hitsOn = (events: readonly GameEvent[]) =>
    events.flatMap((event) =>
      event.type === "hit" && event.target.kind === "creature" ? [event.amount] : [],
    );

  test("362: smoke quiets a ward for its time, then it wakes", () => {
    const world = ark(...smoker);
    holding(world, { item: BELLOWS, count: 1 });
    expect(activate(world, ...smoker)).toBeUndefined();
    expect(loaded(world)).toBe("smoke");
    const [nw] = wards as [[number, number]];
    puff(world, nw[0], nw[1] + 3, 0, -1);
    expect(lastHit(world)).toBe("smoke");
    expect(look(world, ...nw)).toBe("off");
    world.tick(balance.ark.wardSec * TICKS + 2);
    expect(look(world, ...nw)).toBeNull();
  });

  test("362: no hit lands on her until three of the four wards are quiet", () => {
    const world = ark(...smoker);
    holding(world, { item: BELLOWS, count: 1, inst: { loaded: "smoke" } });
    world.patch("ada", { weapons: [{ item: "item.gale_longbow", count: 1 }, null, null] });
    world.tick(1);
    const boss = zoneOf(world).combat?.creatures.find((one) => one.def === "creature.hive_mother");
    if (!boss) throw new Error("no Hive Mother");
    const health = () =>
      zoneOf(world).combat?.creatures.find((one) => one.id === boss.id)?.health ?? 0;
    const full = health();
    const near = () => {
      const now = zoneOf(world).combat?.creatures.find((one) => one.id === boss.id);
      world.patch("ada", {
        body: { ...world.player("ada").body, x: (now?.x ?? 0) - 4, y: now?.y ?? 0, h: FEET },
        aim: { dx: 1, dy: 0 },
      });
    };
    near();
    world.events = [];
    world.tick(TICKS);
    expect(hitsOn(world.events)).toEqual([]);
    expect(health()).toBe(full);
    const [nw, ne, sw] = wards as [[number, number], [number, number], [number, number]];
    puff(world, nw[0], nw[1] + 3, 0, -1);
    puff(world, ne[0], ne[1] + 3, 0, -1);
    puff(world, sw[0], sw[1] - 3, 0, 1);
    expect(wards.filter((one) => look(world, ...one) === "off")).toHaveLength(3);
    near();
    world.events = [];
    world.tick(2 * TICKS);
    expect(health()).toBeLessThan(full);
  });
});

describe("honey doors (5.15)", () => {
  const seal = room("room.sv_honey");
  const tap = first(seal, "K");
  const doors = cellsOf(seal, "V");

  test("a tap gives one honey a character, and honey in hand opens every door, kept", () => {
    const world = ark(...tap);
    const [a, b] = doors as [[number, number], [number, number]];
    holding(world, null);
    expect(activate(world, ...a)).toBe("wrong_target");
    expect(activate(world, ...tap)).toBeUndefined();
    expect(countOf(world, "item.honey")).toBe(1);
    expect(activate(world, ...tap)).toBe("already_claimed");
    const slot = world.player("ada").inventory.findIndex((one) => one?.item === "item.honey");
    world.patch("ada", { selected: slot });
    expect(activate(world, ...a)).toBeUndefined();
    expect(activate(world, ...b)).toBeUndefined();
    expect(look(world, ...a)).toBe("open");
    expect(zoneOf(world).tileEntities.get(`${b[0]},${b[1]},${Z}`)?.state.door?.open).toBe(true);
    expect(countOf(world, "item.honey")).toBe(1);
    expect(zoneOf(world).dungeon?.solved).toContain(seal.def.id);
  });
});

describe("Hollis's pod (5.15, call 23)", () => {
  const pod = room("room.hive_pod");
  const sticks = first(pod, "Q");
  const carrot = first(pod, "u");
  const beet = first(pod, "v");

  test("a seed of each parent in the crop sticks sprouts the cross, which frees Hollis", () => {
    const world = ark(...sticks);
    holding(world, { item: "item.turnip_seeds", count: 1 });
    expect(activate(world, ...sticks)).toBe("wrong_target");
    holding(world, null);
    expect(activate(world, ...carrot)).toBeUndefined();
    world.patch("ada", {
      selected: world.player("ada").inventory.findIndex((one) => one?.item === "item.carrot_seeds"),
    });
    activate(world, ...sticks);
    expect(look(world, ...sticks)).toBeNull();
    holding(world, null);
    expect(activate(world, ...beet)).toBeUndefined();
    world.patch("ada", {
      selected: world
        .player("ada")
        .inventory.findIndex((one) => one?.item === "item.sugar_beet_seeds"),
    });
    activate(world, ...sticks);
    expect(look(world, ...sticks)).toBe("growing");
    expect(world.state.flags["freed.villager.hollis"]).toBeUndefined();
    world.tick(balance.ark.crossSec * TICKS + 2);
    expect(look(world, ...sticks)).toBe("sprouted");
    expect(world.state.flags["freed.villager.hollis"]).toBe(true);
    expect(content.villagers.find((one) => one.id === "villager.hollis")?.arrival).toEqual([
      { flag: "freed.villager.hollis" },
    ]);
  });
});
