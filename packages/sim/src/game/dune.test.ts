import { balance, content, GROUND_Z, type DungeonDef, type PlacedRoom } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import { ticks } from "./draft";
import { roomsOf } from "./dungeons";
import { openDungeon } from "./step";
import { blockAt } from "../world/grid";
import type { Creature, ZoneState } from "./state";

/**
 * Dune Atoll's rules (docs/26-milestone-v0.5-spec.md, 5.6, D-183): the Dune
 * Warden dives under the sand and comes up where her foe stood, dizzy when she
 * comes up beside a cracked mound, and shifting sand sinks and rises on a timer.
 */

const Z = GROUND_Z + 1;
const FEET = 2 * GROUND_Z + 2;
const WARDEN = "creature.dune_warden";

function observatoryDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.buried_observatory");
  if (!found) throw new Error("no Observatory");
  return found;
}
const OBSERVATORY = observatoryDef();
const ROOMS = roomsOf(OBSERVATORY, defs);
const ZONE = OBSERVATORY.template;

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
  if (!zone) throw new Error("no Atoll");
  return zone;
};
const look = (world: World, x: number, y: number) =>
  zoneOf(world).tileEntities.get(`${x},${y},${Z}`)?.state.fixture?.look ?? null;
const ground = (world: World, x: number, y: number) =>
  blockAt(zoneOf(world).grid, x, y, GROUND_Z) !== 0;

/** The Atoll opened, with Ada standing on it at a cell. */
function atoll(x: number, y: number): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, OBSERVATORY, { content, balance }, back);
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

const warden = (world: World): Creature => {
  const found = zoneOf(world).combat?.creatures.find((one) => one.def === WARDEN);
  if (!found) throw new Error("no Warden");
  return found;
};

/** Changes the Warden in place. */
function patchWarden(world: World, change: Partial<Creature>): void {
  const zone = zoneOf(world);
  const combat = zone.combat;
  if (!combat) throw new Error("no fight");
  const creatures = combat.creatures.map((one) =>
    one.def === WARDEN ? { ...one, ...change } : one,
  );
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...combat, creatures } } },
  };
}

const HEART = room("room.sunvault_heart");
const MOUNDS = cellsOf(HEART, "Q");
const DIVES = (() => {
  const def = content.creatures.find((one) => one.id === WARDEN);
  if (!def?.dives) throw new Error("the Warden does not dive");
  return def.dives;
})();

/** Ada in the Warden's room, and the Warden come out to meet her. */
function heart(): World {
  const world = atoll(HEART.x + 11, HEART.y + 5);
  world.tick(2);
  expect(warden(world).health).toBeGreaterThan(0);
  return world;
}

/** Ticks until the Warden is under the sand. */
function untilUnder(world: World): Creature {
  for (let n = 0; n < ticks(DIVES.everySec + 2); n++) {
    if (warden(world).diving) return warden(world);
    world.patch("ada", { health: 100 });
    world.tick(1);
  }
  throw new Error("she never dived");
}

/** Ticks until she is up again. */
function untilUp(world: World): Creature {
  for (let n = 0; n < ticks(DIVES.underSec + 1); n++) {
    if (!warden(world).diving) return warden(world);
    world.tick(1);
  }
  throw new Error("she never came up");
}

describe("the Dune Warden (5.6, D-183)", () => {
  test("her room has four cracked mounds", () => {
    expect(MOUNDS).toHaveLength(4);
  });

  test("she dives under the sand, telegraphed where Ada stands, and cannot be hit there", () => {
    const world = heart();
    world.events = [];
    const under = untilUnder(world);
    const ada = world.player("ada").body;
    expect(under.diving?.at).toEqual({ x: ada.x, y: ada.y });
    expect(world.events.some((one) => one.type === "telegraph")).toBe(true);
    world.patch("ada", { weapons: [{ item: "item.twig_blade", count: 1 }, null, null] });
    const health = warden(world).health;
    world.tick(ticks(1));
    expect(warden(world).health).toBe(health);
  });

  test("she comes up where Ada stood, and the sand bursts there", () => {
    const world = heart();
    const under = untilUnder(world);
    const before = world.player("ada").health;
    const up = untilUp(world);
    expect(up.x).toBe(under.diving?.at.x);
    expect(up.y).toBe(under.diving?.at.y);
    expect(world.player("ada").health).toBeLessThan(before);
    // Away from every mound she is not dizzy.
    expect(up.dizzyUntilTick).toBeLessThanOrEqual(world.state.tick);
  });

  test("coming up beside a cracked mound, she bumps her head and sits dizzy", () => {
    const world = heart();
    const [mx, my] = MOUNDS[0] ?? [0, 0];
    // Ada stands just east of a mound, and the Warden is near and ready to dive.
    world.patch("ada", {
      body: { ...world.player("ada").body, x: mx + 1.6, y: my + 0.5, h: FEET },
    });
    patchWarden(world, { x: mx + 3.5, y: my + 0.5, diveAtTick: world.state.tick, windup: null });
    const under = untilUnder(world);
    expect(under.diving?.at.x).toBeCloseTo(mx + 1.6);
    const up = untilUp(world);
    expect(up.dizzyUntilTick).toBeGreaterThan(world.state.tick);
  });
});

describe("shifting sand (5.6, D-183)", () => {
  const PATH = room("room.dune_shifting_path");
  const SAND = cellsOf(PATH, "T");
  const up = ticks(balance.dungeon.shiftUpSec);
  const period = up + ticks(balance.dungeon.shiftDownSec);

  /** Ticks until the world's tick is at a phase of the cycle. */
  function toPhase(world: World, phase: number): void {
    const now = world.state.tick % period;
    world.tick((phase - now + period) % period || period);
  }

  test("the ground under it is there, then gone, then back, all together", () => {
    expect(SAND.length).toBeGreaterThan(4);
    const world = atoll(PATH.x + 2, PATH.y + 2);
    toPhase(world, 1);
    for (const [x, y] of SAND) expect(ground(world, x, y)).toBe(true);
    toPhase(world, up - 1);
    const [sx, sy] = SAND[0] ?? [0, 0];
    expect(look(world, sx, sy)).toBe("sinking");
    toPhase(world, up + 1);
    for (const [x, y] of SAND) expect(ground(world, x, y)).toBe(false);
    expect(look(world, sx, sy)).toBe("low");
    toPhase(world, 1);
    for (const [x, y] of SAND) expect(ground(world, x, y)).toBe(true);
    expect(look(world, sx, sy)).toBe(null);
  });

  test("whoever stands on it as it sinks falls, and is set back with no harm", () => {
    const world = atoll(PATH.x + 2, PATH.y + 5);
    // The room's skitter already soothed, so only the fall could hurt.
    const zone = zoneOf(world);
    const dungeon = zone.dungeon;
    if (!dungeon) throw new Error("no dungeon state");
    const calm = { ...zone, dungeon: { ...dungeon, cleared: [PATH.def.id] } };
    world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: calm } };
    world.tick(1);
    const [sx, sy] = SAND.find(([, y]) => y === PATH.y + 5) ?? [0, 0];
    toPhase(world, 1);
    world.patch("ada", { body: { ...world.player("ada").body, x: sx + 0.5, y: sy + 0.5 } });
    const health = world.player("ada").health;
    toPhase(world, up + 1);
    expect(world.player("ada").body.fallMs).toBeGreaterThan(0);
    for (let i = 0; i < 100 && world.player("ada").body.fallMs > 0; i++) {
      world.act("ada", { type: "move", input: { dx: 0, dy: 0, leap: false, dtMs: 100 } });
    }
    const body = world.player("ada").body;
    expect(body.fallMs).toBe(0);
    expect(Math.floor(body.x)).toBe(PATH.x + 2);
    expect(world.player("ada").health).toBe(health);
  });
});
