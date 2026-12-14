import {
  balance,
  constellationDef,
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
import { Draft } from "./draft";
import { roomsOf } from "./dungeons";
import { statOf } from "./skills";
import { gameLookups } from "./lookups";
import { buildIslandZone } from "./sky";
import type { ZoneState } from "./state";
import { ruleEvents } from "./tick";

/**
 * Starwatch's pieces (docs/30-milestone-v0.9-spec.md, 5.8, D-368): star
 * sockets charged by the Starbeam Lens, stalled golems wound by hand, sap
 * valves and the root bridge they grow, and trace plates (acceptance 397).
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const TICKS = 20;
const LENS = "item.starbeam_lens";

function islandDef(): IslandDef {
  const found = content.islands.find((one) => one.id === "island.starwatch");
  if (!found) throw new Error("no Starwatch");
  return found;
}
const ISLAND = islandDef();
function deepDef(): { dungeon: DungeonDef; template: ZoneTemplateDef } {
  const dungeon = content.dungeons.find((one) => one.id === ISLAND.dungeon);
  const template = content.zoneTemplates.find((one) => one.id === dungeon?.template);
  if (!dungeon || !template) throw new Error("no deep");
  return { dungeon, template };
}
const { dungeon: DUNGEON, template: TEMPLATE } = deepDef();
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
  if (!zone) throw new Error("no Starwatch");
  return zone;
};
const fixtureAt = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture;
const look = (world: World, x: number, y: number) => fixtureAt(world, x, y)?.look ?? null;
const solved = (world: World, id: string) => zoneOf(world).dungeon?.solved.includes(id) ?? false;

/** Starwatch built, with Ada beside a cell of it. */
function starwatch(x: number, y: number): World {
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

/** Ada stands on a cell's middle facing a way, and uses what is in her first slot. */
function shoot(world: World, x: number, y: number, dx: -1 | 0 | 1, dy: -1 | 0 | 1) {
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

/** Every line of a constellation, as pairs of its own stars. */
function linesOf(id: string): [number, number][] {
  const def = constellationDef(id);
  if (!def) throw new Error(`no ${id}`);
  return def.lines.map(([a, b]) => [a, b]);
}

describe("star sockets (5.8, acceptance 397)", () => {
  const gallery = room("room.roots_sockets");
  const sockets = cellsOf(gallery, "o");

  test("397: the Starbeam Lens charges a socket for its time, then it goes dark", () => {
    const [nw] = sockets as [[number, number]];
    const world = starwatch(...nw);
    holding(world, { item: LENS, count: 1 });
    shoot(world, nw[0], nw[1] + 3, 0, -1);
    expect(lastHit(world)).toBe("star");
    expect(look(world, ...nw)).toBe("charged");
    world.tick(balance.starwatch.socketSec * TICKS + 2);
    expect(look(world, ...nw)).toBeNull();
  });

  test("397: every socket charged at once solves the room, and they stay charged", () => {
    const [a, b, c] = sockets as [[number, number], [number, number], [number, number]];
    const world = starwatch(...a);
    holding(world, { item: LENS, count: 1 });
    // Two charged, then the first goes dark before the third: not yet.
    shoot(world, a[0], a[1] + 3, 0, -1);
    shoot(world, b[0], b[1] + 3, 0, -1);
    world.tick(balance.starwatch.socketSec * TICKS + 2);
    shoot(world, c[0], c[1] - 3, 0, 1);
    world.tick(2);
    expect(solved(world, gallery.def.id)).toBe(false);
    // All three inside the time.
    shoot(world, a[0], a[1] + 3, 0, -1);
    shoot(world, b[0], b[1] + 3, 0, -1);
    world.tick(2);
    expect(solved(world, gallery.def.id)).toBe(true);
    world.tick(balance.starwatch.socketSec * 2 * TICKS);
    for (const cell of sockets) expect(look(world, ...cell)).toBe("charged");
  });

  test("397: a plain seed sling does nothing to a socket", () => {
    const [nw] = sockets as [[number, number]];
    const world = starwatch(...nw);
    holding(world, { item: "item.seed_sling", count: 1 });
    shoot(world, nw[0], nw[1] + 3, 0, -1);
    expect(look(world, ...nw)).toBeNull();
  });
});

describe("the mirror gallery (5.8, D-184)", () => {
  const gallery = room("room.roots_mirrors");
  const mirrors = cellsOf(gallery, "O");

  test("397: the lens turns a mirror to face the way its holder faces, and the beam follows", () => {
    const [west, east] = mirrors as [[number, number], [number, number]];
    const world = starwatch(...west);
    holding(world, { item: LENS, count: 1 });
    // From below the west mirror, facing up: it faces north... so aim east from its west side.
    shoot(world, west[0] - 2, west[1], 1, 0);
    expect(lastHit(world)).toBe("mirror");
    expect(look(world, ...west)).toBe("e");
    shoot(world, east[0], east[1] + 2, 0, -1);
    expect(lastHit(world)).toBe("mirror");
    expect(look(world, ...east)).toBeNull();
    world.tick(2);
    expect(solved(world, gallery.def.id)).toBe(true);
  });
});

describe("stalled golems (5.8, acceptance 397)", () => {
  const yard = room("room.clock_winding");
  const golem = first(yard, "G");
  const plates = cellsOf(yard, "P");

  test("397: wound, it walks its path and sets its block on the plate; one foot on the other solves it", () => {
    const world = starwatch(...golem);
    expect(activate(world, ...golem)).toBeUndefined();
    // It walked down onto the plate's north side and pressed it for good.
    const reached = plates.find(([x]) => x === golem[0]) as [number, number];
    expect(fixtureAt(world, ...reached)?.block).toBeDefined();
    expect(look(world, ...reached)).toBe("pressed");
    expect(look(world, reached[0], reached[1] - 1)).toBe("done");
    expect(zoneOf(world).tileEntities.get(`${golem[0]},${golem[1]},${Z}`)).toBeUndefined();
    // Ada stands on the other plate.
    const other = plates.find(([x]) => x !== golem[0]) as [number, number];
    world.patch("ada", {
      body: { ...world.player("ada").body, x: other[0] + 0.5, y: other[1] + 0.5, h: FEET },
    });
    world.tick(2);
    expect(solved(world, yard.def.id)).toBe(true);
  });

  test("397: someone in its way holds it up, and a golem walks once", () => {
    const world = starwatch(...golem);
    world.join("bo", 0.5, 0.5);
    world.patch("bo", {
      zoneId: TEMPLATE.id,
      body: { ...world.player("bo").body, x: golem[0] + 0.5, y: golem[1] + 2.5, h: FEET },
    });
    expect(activate(world, ...golem)).toBe("blocked");
    world.patch("bo", { body: { ...world.player("bo").body, x: golem[0] - 3.5 } });
    expect(activate(world, ...golem)).toBeUndefined();
  });
});

describe("sap valves and the root bridge (5.8, acceptance 397)", () => {
  const channel = room("room.roots_channel");
  const bridge = first(channel, "U");
  const feeds = cellsOf(channel, "V");
  const leak = first(channel, "v");

  test("397: the bridge grows once every feeding valve is open and the leak shut, and stays", () => {
    const world = starwatch(...bridge);
    const [a, b] = feeds as [[number, number], [number, number]];
    expect(activate(world, ...a)).toBeUndefined();
    expect(look(world, ...a)).toBe("open");
    // The leak open too: sap spills, nothing grows.
    activate(world, ...leak);
    activate(world, ...b);
    expect(look(world, ...bridge)).toBeNull();
    expect(solved(world, channel.def.id)).toBe(false);
    // Shut the leak: the root grows over the gap.
    activate(world, ...leak);
    expect(look(world, ...bridge)).toBe("grown");
    expect(zoneOf(world).tileEntities.size).toBeGreaterThan(0);
    expect(solved(world, channel.def.id)).toBe(true);
    // Turning a valve afterwards takes nothing away.
    activate(world, ...a);
    expect(look(world, ...bridge)).toBe("grown");
  });

  test("397: a sap spring fills an empty bucket in hand with sap", () => {
    const spring = first(room("room.sw_sap_spring"), "F");
    const world = starwatch(...spring);
    holding(world, { item: "item.wood_bucket", count: 1 });
    expect(activate(world, ...spring)).toBeUndefined();
    expect(world.player("ada").inventory[0]?.item).toBe("item.wood_bucket_sap");
    holding(world, { item: "item.cobblestone", count: 1 });
    expect(activate(world, ...spring)).toBe("wrong_target");
  });
});

describe("trace plates (5.8, acceptance 397)", () => {
  const painted = room("room.starvault_plates");
  const plough = first(painted, "Q");
  const shield = first(painted, "k");

  const trace = (world: World, cell: [number, number], id: string, pairs: [number, number][]) => {
    stand(world, ...cell);
    return world.act("ada", {
      type: "trace",
      constellation: id,
      pairs,
      x: cell[0],
      y: cell[1],
      z: Z,
    });
  };

  test("397: a plate opens to its own constellation traced at it, by day as well", () => {
    const world = starwatch(...plough);
    // A new world starts at 6:00, by day: the vault's sky is painted.
    expect(trace(world, plough, "constellation.shield", linesOf("constellation.shield"))).toBe(
      "wrong_trace",
    );
    expect(
      trace(world, plough, "constellation.plough", linesOf("constellation.plough").slice(1)),
    ).toBe("wrong_trace");
    expect(
      trace(world, plough, "constellation.plough", linesOf("constellation.plough")),
    ).toBeUndefined();
    expect(look(world, ...plough)).toBe("traced");
    expect(solved(world, painted.def.id)).toBe(false);
    expect(
      trace(world, shield, "constellation.shield", linesOf("constellation.shield")),
    ).toBeUndefined();
    expect(solved(world, painted.def.id)).toBe(true);
  });
});

describe("the clock tower (5.8, acceptance 398)", () => {
  const tower = room("room.clock_tower");

  test("398: Otis is freed when the four gears show the painted hour", () => {
    const gears = [...cellsOf(tower, "1"), ...cellsOf(tower, "2"), ...cellsOf(tower, "3")];
    const turns: Record<string, number> = { "1": 1, "2": 2, "3": 3 };
    const world = starwatch(...(gears[0] as [number, number]));
    for (const char of ["1", "2", "3"]) {
      for (const cell of cellsOf(tower, char)) {
        for (let i = 0; i < (turns[char] ?? 0); i++) {
          expect(world.state.flags["freed.villager.otis"]).toBeUndefined();
          expect(activate(world, ...cell)).toBeUndefined();
        }
      }
    }
    expect(solved(world, tower.def.id)).toBe(true);
    expect(world.state.flags["freed.villager.otis"]).toBe(true);
  });
});

describe("Starwatch's accessories (5.9)", () => {
  test("the moon earring and the stardust pin count only at night", () => {
    const world = starwatch(5, 5);
    const accessories = [...world.player("ada").accessories];
    accessories[0] = { item: "item.moon_earring", count: 1 };
    accessories[1] = { item: "item.stardust_pin", count: 1 };
    world.patch("ada", { accessories });
    const light = () => {
      const draft = new Draft(world.state, world.ctx, world.state.tick);
      const player = draft.players.get("ada");
      if (!player) throw new Error("no ada");
      return statOf(draft, player, ["light", "luck"]).add;
    };
    const day = light();
    const { dayStartHour, ticksPerHour } = balance.time;
    const night = (20 - dayStartHour) * ticksPerHour;
    world.state = { ...world.state, clock: { ...world.state.clock, tickOfDay: night } };
    expect(light()).toBe(day + 2);
  });
});
