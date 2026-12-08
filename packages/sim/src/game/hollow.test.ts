import { balance, content, GROUND_Z, type DungeonDef, type PlacedRoom } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import { Draft, ticks } from "./draft";
import { fishHere } from "./fishing";
import { roomsOf } from "./dungeons";
import { openDungeon } from "./step";
import type { Creature, GameEvent, ZoneState } from "./state";

/**
 * Mushroom Hollow's rules (docs/26-milestone-v0.5-spec.md, 5.6, D-182): the
 * Mycelial Mother hides in one of her five spore caps while the others puff,
 * and the Ember Lantern burns a cap's spores or brings her out dizzy. A bounce
 * cap throws a player across a gap (acceptance test 239).
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const MOTHER = "creature.mycelial_mother";

function rootwebDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.rootweb");
  if (!found) throw new Error("no Rootweb");
  return found;
}
const ROOTWEB = rootwebDef();
const ROOMS = roomsOf(ROOTWEB, defs);
const ZONE = ROOTWEB.template;

function room(id: string): PlacedRoom {
  const found = ROOMS.find((one) => one.def.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

/** Every cell of a room drawn with a character, in zone cells. */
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
  if (!zone) throw new Error("no Hollow");
  return zone;
};
const of = (world: World, type: GameEvent["type"]) =>
  world.events.filter((event) => event.type === type);
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;

/** The Hollow opened, with Ada standing in it at a cell. */
function hollow(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, ROOTWEB, { content, balance }, back);
  world.join("ada", 0.5, 0.5);
  world.patch("ada", {
    zoneId: ZONE,
    body: { ...world.player("ada").body, x: x + 0.5, y: y + 0.5, h: FEET },
  });
  // Walked in: the island's zone runs while someone is there (D-110).
  const awake = { ...zoneOf(world) };
  delete awake.pausedAt;
  world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: awake } };
  return world;
}

function put(world: World, x: number, y: number, aim: { dx: number; dy: number }): void {
  world.patch("ada", { body: { ...world.player("ada").body, x, y, h: FEET }, aim });
}

function holding(world: World, item: string): void {
  const inventory = [...world.player("ada").inventory];
  inventory[0] = { item, count: 1 };
  world.patch("ada", { inventory, selected: 0 });
}

const mother = (world: World): Creature => {
  const found = zoneOf(world).combat?.creatures.find((one) => one.def === MOTHER);
  if (!found) throw new Error("no Mother");
  return found;
};

const HEART = room("room.mycel_heart");
const CAPS = cellsOf(HEART, "Q");
const HIDES = (() => {
  const def = content.creatures.find((one) => one.id === MOTHER);
  if (!def?.hides) throw new Error("the Mother does not hide");
  return def.hides;
})();

/** Ada in the Mother's room, and the Mother come out to meet her. */
function heart(): World {
  const world = hollow(HEART.x + 11, HEART.y + 5);
  world.tick(2);
  expect(mother(world).health).toBeGreaterThan(0);
  return world;
}

/** Ticks until the Mother is in a cap. */
function untilHidden(world: World): NonNullable<Creature["hiding"]> {
  for (let n = 0; n < ticks(HIDES.everySec + 2); n++) {
    const hiding = mother(world).hiding;
    if (hiding) return hiding;
    world.tick(1);
  }
  throw new Error("she never hid");
}

/** Sends the Lantern's flame into a cap from the cell west of it. */
function flame(world: World, x: number, y: number): void {
  put(world, x - 0.5, y + 0.5, { dx: 1, dy: 0 });
  holding(world, "item.ember_lantern");
  expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
}

describe("the Mycelial Mother (5.6, acceptance test 239)", () => {
  test("her room has five spore caps", () => {
    expect(CAPS).toHaveLength(5);
  });

  test("she hides in one of her caps, and cannot be hit there", () => {
    const world = heart();
    const hiding = untilHidden(world);
    expect(CAPS).toContainEqual([hiding.cap.x, hiding.cap.y]);
    expect(mother(world).x).toBe(hiding.cap.x + 0.5);
    // A blade beside her finds nothing to swing at.
    world.patch("ada", { weapons: [{ item: "item.twig_blade", count: 1 }, null, null] });
    put(world, hiding.cap.x - 0.5, hiding.cap.y + 0.5, { dx: 1, dy: 0 });
    const health = mother(world).health;
    world.events = [];
    world.tick(ticks(2));
    expect(mother(world).health).toBe(health);
  });

  test("while she hides the other caps puff, one after another", () => {
    const world = heart();
    const hiding = untilHidden(world);
    world.events = [];
    world.tick(ticks(HIDES.puff.cooldownSec * 4));
    const spots = of(world, "telegraph").map((event) =>
      event.type === "telegraph" ? `${Math.floor(event.x)},${Math.floor(event.y)}` : "",
    );
    expect(spots.length).toBeGreaterThanOrEqual(3);
    expect(spots).not.toContain(`${hiding.cap.x},${hiding.cap.y}`);
    expect(new Set(spots).size).toBeGreaterThan(1);
  });

  test("the Lantern burns another cap's spores, and that cap stops puffing", () => {
    const world = heart();
    const hiding = untilHidden(world);
    const decoy = CAPS.find(([x, y]) => x !== hiding.cap.x || y !== hiding.cap.y);
    if (!decoy) throw new Error("no other cap");
    flame(world, decoy[0], decoy[1]);
    expect(look(world, decoy[0], decoy[1])).toBe("burnt");
    expect(mother(world).hiding?.burnt).toEqual([`${decoy[0]},${decoy[1]}`]);
    world.events = [];
    world.tick(ticks(HIDES.puff.cooldownSec * 6));
    const spots = of(world, "telegraph").map((event) =>
      event.type === "telegraph" ? `${Math.floor(event.x)},${Math.floor(event.y)}` : "",
    );
    expect(spots).not.toContain(`${decoy[0]},${decoy[1]}`);
  });

  test("the Lantern on her own cap brings her out dizzy, where hits count more", () => {
    const world = heart();
    const hiding = untilHidden(world);
    flame(world, hiding.cap.x, hiding.cap.y);
    const out = mother(world);
    expect(out.hiding).toBeNull();
    expect(out.x).toBe(hiding.from.x);
    expect(out.dizzyUntilTick).toBeGreaterThan(world.state.tick);
    expect(out.dizzyMul).toBe(HIDES.dizzyMul);
    expect(of(world, "dizzy")).toHaveLength(1);
  });

  test("without the Lantern she comes out by herself, and every cap looks as it did", () => {
    const world = heart();
    const hiding = untilHidden(world);
    const decoy = CAPS.find(([x, y]) => x !== hiding.cap.x || y !== hiding.cap.y);
    if (!decoy) throw new Error("no other cap");
    flame(world, decoy[0], decoy[1]);
    world.tick(ticks(HIDES.forSec + 1));
    expect(mother(world).hiding).toBeNull();
    expect(CAPS.map(([x, y]) => look(world, x, y))).toEqual(CAPS.map(() => null));
  });
});

describe("bounce caps (5.6)", () => {
  const FALLS = room("room.hollow_spore_falls");
  const [cap] = cellsOf(FALLS, "E");
  if (!cap) throw new Error("no bounce cap");
  const [cx, cy] = cap;

  test("used from beside it, a bounce cap throws the player three tiles the way they face", () => {
    const world = hollow(cx - 1, cy);
    put(world, cx - 0.5, cy + 0.5, { dx: 1, dy: 0 });
    expect(world.act("ada", { type: "interact", verb: "activate", x: cx, y: cy, z: Z })).toBe(
      undefined,
    );
    world.tick(ticks(2));
    const body = world.player("ada").body;
    expect(Math.floor(body.x)).toBe(cx + balance.traversal.bounceTiles);
    expect(Math.floor(body.y)).toBe(cy);
    expect(world.state.counters["bounces"]).toBe(1);
  });

  test("with nowhere to land, it refuses", () => {
    // The cap back from the ledge, faced the wrong way: over the island's edge.
    const back = cellsOf(FALLS, "E")[1];
    if (!back) throw new Error("no cap back");
    const [bx, by] = back;
    const world = hollow(bx + 1, by);
    put(world, bx + 1.5, by + 0.5, { dx: 1, dy: 0 });
    expect(world.act("ada", { type: "interact", verb: "activate", x: bx, y: by, z: Z })).toBe(
      "blocked",
    );
  });
});

describe("the Hollow's fish (5.6)", () => {
  test("its cap carp bites only off the island, and the sky's fish bite there too", () => {
    const world = hollow(0, 0);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const home = fishHere(draft, "cloud").map((one) => one.id);
    const island = fishHere(draft, "cloud", "island.mushroom_hollow").map((one) => one.id);
    expect(home).not.toContain("fish.cap_carp");
    expect(island).toContain("fish.cap_carp");
    for (const id of home) expect(island).toContain(id);
  });
});
