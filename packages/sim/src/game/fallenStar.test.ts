import {
  balance,
  constellationDef,
  content,
  GROUND_Z,
  type DungeonDef,
  type PlacedRoom,
} from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import { ticks } from "./draft";
import { roomsOf } from "./dungeons";
import { openDungeon } from "./step";
import type { Creature, ZoneState } from "./state";

/**
 * Starwatch's Keeper and Otis's services (docs/30-milestone-v0.9-spec.md,
 * 5.7 and 5.8, D-370): the Fallen Star shifts between four constellations,
 * opens each in the sky and sits dizzy when it is traced (acceptance 398);
 * Otis winds a golem and tunes its core into another body.
 */

const FEET = 2 * GROUND_Z + 2;
const STAR = "creature.fallen_star";

function deepDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.starwatch_deep");
  if (!found) throw new Error("no deep");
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

const zoneOf = (world: World): ZoneState => {
  const zone = world.state.zones[ZONE];
  if (!zone) throw new Error("no Starwatch");
  return zone;
};

const SHIFTS = (() => {
  const def = content.creatures.find((one) => one.id === STAR);
  if (!def || !("shifts" in def) || !def.shifts) throw new Error("the star does not shift");
  return def.shifts;
})();

/** Starwatch opened, with Ada in the Fallen Star's dome, and the star come out to meet her. */
function dome(): World {
  const world = World.of([LAWN], []);
  const back = { zoneId: HOME, x: 0.5, y: 0.5, h: FEET };
  world.state = openDungeon(world.state, DEEP, { content, balance }, back);
  world.join("ada", 0.5, 0.5);
  const heart = room("room.starvault_dome");
  world.patch("ada", {
    zoneId: ZONE,
    body: {
      ...world.player("ada").body,
      x: heart.x + Math.floor((heart.def.rows[0]?.length ?? 0) / 2) + 0.5,
      y: heart.y + heart.def.rows.length - 4 + 0.5,
      h: FEET,
    },
  });
  const awake = { ...zoneOf(world) };
  delete awake.pausedAt;
  world.state = { ...world.state, zones: { ...world.state.zones, [ZONE]: awake } };
  world.tick(2);
  // Ada steps up within its sight.
  const found = zoneOf(world).combat?.creatures.find((one) => one.def === STAR);
  if (!found) throw new Error("no star");
  world.patch("ada", { body: { ...world.player("ada").body, x: found.x, y: found.y + 3 } });
  return world;
}

const star = (world: World): Creature => {
  const found = zoneOf(world).combat?.creatures.find((one) => one.def === STAR);
  if (!found) throw new Error("no star");
  return found;
};

/** Ticks until the star has shifted, keeping Ada well. */
function untilShift(world: World): Creature {
  const from = star(world).shift;
  for (let n = 0; n < ticks(SHIFTS.everySec + 4); n++) {
    if (star(world).open && star(world).shift !== from) return star(world);
    // Ada keeps well and keeps near it, wherever a charge took it.
    const now = star(world);
    const ada = world.player("ada");
    world.patch("ada", {
      health: 100,
      combat: { ...ada.combat, down: null },
      body: { ...ada.body, x: now.x, y: now.y + 3 },
    });
    world.tick(1);
  }
  throw new Error("it never shifted");
}

function linesOf(id: string): [number, number][] {
  const def = constellationDef(id);
  if (!def) throw new Error(`no ${id}`);
  return def.lines.map(([a, b]) => [a, b]);
}

const traceAt = (world: World, constellation: string, pairs: [number, number][]) =>
  world.act("ada", { type: "trace", constellation, pairs, creature: star(world).id });

describe("the Fallen Star (5.8, acceptance 398)", () => {
  test("398: it shifts between its four constellations in turn, each opening in the sky", () => {
    const world = dome();
    const seen: string[] = [];
    for (let n = 0; n < 4; n++) {
      const shifted = untilShift(world);
      const set = SHIFTS.sets[shifted.shift ?? 0]?.constellation;
      seen.push(set ?? "");
      expect(shifted.open?.constellation).toBe(set);
    }
    expect(new Set(seen).size).toBe(4);
  });

  test("398: traced while open it sits dizzy with hits counting more; a wrong or late trace does nothing", () => {
    const world = dome();
    const shifted = untilShift(world);
    const open = shifted.open?.constellation ?? "";
    const other = SHIFTS.sets.find((one) => one.constellation !== open)?.constellation ?? "";
    expect(traceAt(world, other, linesOf(other))).toBe("wrong_trace");
    expect(traceAt(world, open, linesOf(open).slice(1))).toBe("wrong_trace");
    expect(traceAt(world, open, linesOf(open))).toBeUndefined();
    expect(star(world).dizzyUntilTick).toBeGreaterThan(world.state.tick);
    expect(star(world).dizzyMul).toBe(SHIFTS.dizzyMul);
    expect(star(world).open).toBeNull();
    // Closed now: tracing again is too late.
    expect(traceAt(world, open, linesOf(open))).toBe("not_ready");
  });

  test("398: the opening closes after its time", () => {
    const world = dome();
    untilShift(world);
    world.tick(ticks(SHIFTS.openSec) + 2);
    expect(star(world).open ?? null).toBeNull();
  });
});

describe("the Shield's shell (5.8, D-370)", () => {
  /** Changes the star in place. */
  function patchStar(world: World, change: Partial<Creature>): void {
    const zone = zoneOf(world);
    const combat = zone.combat;
    if (!combat) throw new Error("no fight");
    const creatures = combat.creatures.map((one) =>
      one.def === STAR ? { ...one, ...change } : one,
    );
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...combat, creatures } } },
    };
  }

  /** Ticks with a bow, Ada kept well, until the star is shot at; how much it lost and Ada took. */
  function shoot(world: World, change: Partial<Creature>): { lost: number; took: number } {
    world.patch("ada", { weapons: [{ item: "item.reed_bow", count: 1 }, null, null] });
    const health = star(world).health;
    let took = 0;
    for (let n = 0; n < ticks(3); n++) {
      patchStar(world, { ...change, ready: [world.state.tick + 1000], windup: null });
      world.patch("ada", { health: 100 });
      world.events = [];
      world.tick(1);
      took += 100 - world.player("ada").health;
    }
    return { lost: health - star(world).health, took };
  }

  test("in the Shield a shot is sent back at its shooter; dizzy, the shell is down", () => {
    const shielded = dome();
    const back = shoot(shielded, { shift: 0, dizzyUntilTick: 0 });
    expect(back.lost).toBe(0);
    expect(back.took).toBeGreaterThan(0);
    const dizzy = dome();
    const hit = shoot(dizzy, { shift: 0, dizzyUntilTick: dizzy.state.tick + 1000, dizzyMul: 1.5 });
    expect(hit.lost).toBeGreaterThan(0);
    // In another set, shots land as ever.
    const kiln = dome();
    expect(shoot(kiln, { shift: 1, dizzyUntilTick: 0 }).lost).toBeGreaterThan(0);
  });
});
