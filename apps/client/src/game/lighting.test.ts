import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { EMPTY_GRID, setBlocks, type Grid } from "@azalea/sim";
import {
  FRONT_SHADE,
  faceTint,
  ambientAt,
  blockLightsIn,
  darkness,
  depthTint,
  floodLight,
  hexOf,
  lightOf,
  shadowAt,
  stopsLight,
  unlitRects,
} from "./lighting";

const at = (hour: number, raining = false) => ambientAt((hour - 6) * 60, raining);

describe("the tint of the hour (11.2)", () => {
  test("the day is untouched, from 8:00 to 15:30", () => {
    for (const hour of [8, 12, 15.5]) expect(hexOf(at(hour))).toBe(0xffffff);
  });

  test("dawn and dusk are warm, the night is blue, and nothing is ever dark", () => {
    expect(at(6).r).toBeGreaterThan(at(6).b);
    expect(at(17).r).toBeGreaterThan(at(17).b);
    expect(at(23).b).toBeGreaterThan(at(23).r);
    for (let hour = 6; hour <= 28; hour += 0.25) {
      // Never dark enough to hide the island.
      expect(darkness(at(hour))).toBeLessThan(0.6);
    }
  });

  test("the color flows: no jump between one game minute and the next", () => {
    for (let minute = 0; minute < 22 * 60; minute++) {
      const a = ambientAt(minute, false);
      const b = ambientAt(minute + 1, false);
      expect(Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)).toBeLessThan(0.02);
    }
  });

  test("rain cools the day a little", () => {
    expect(at(12, true).r).toBeLessThan(at(12, true).b);
    expect(darkness(at(12, true))).toBeLessThan(0.2);
  });
});

describe("lights", () => {
  const def = (id: string) => {
    const found = lookups.tileEntityDef(id);
    if (!found) throw new Error(id);
    return found;
  };

  test("a cauldron glows while stirred and an altar while its ritual runs (v0.7, 10.4)", () => {
    expect(lightOf(def("te.cauldron"), {})).toBeNull();
    expect(lightOf(def("te.cauldron"), { brew: { stirs: 2 } })).not.toBeNull();
    expect(lightOf(def("te.ritual_altar"), {})).toBeNull();
    expect(
      lightOf(def("te.ritual_altar"), {
        ritual: { recipe: "recipe.ritual_blossoming", left: 5, paused: true },
      }),
    ).not.toBeNull();
  });

  test("a lamp lights only while its signal is on (v0.6, 5.5)", () => {
    expect(lightOf(def("te.lamp"), {})).toBeNull();
    expect(lightOf(def("te.lamp"), { signal: 15 })).toEqual({ value: 4, color: "warm" });
  });

  test("a torch always glows, a kiln only while it fires", () => {
    expect(lightOf(def("te.torch"), {})).toEqual({ value: 3, color: "warm" });
    expect(lightOf(def("te.bed"), {})).toBeNull();
    const idle = { processor: { working: false, hasOutput: false } };
    const firing = { processor: { working: true, hasOutput: false } };
    expect(lightOf(def("te.kiln"), idle)).toBeNull();
    expect(lightOf(def("te.kiln"), firing)).not.toBeNull();
  });
});

describe("glowing blocks (v0.7, 10.1, test 334)", () => {
  test("glow moss and a geode light their cell, unless a block lies over them", () => {
    const n = (id: string) => lookups.blockTable.numberOf(id);
    const grid = setBlocks(EMPTY_GRID, [
      { x: 3, y: 4, z: 8, block: n("block.glow_moss_patch") },
      { x: -2, y: 1, z: 8, block: n("block.geode") },
      { x: 5, y: 5, z: 8, block: n("block.geode") },
      { x: 5, y: 5, z: 9, block: n("block.dirt") },
      { x: 6, y: 6, z: 8, block: n("block.dirt") },
    ]);
    expect(blockLightsIn(grid, lookups.blockTable, 0, 0)).toEqual([
      { x: 3, y: 4, z: 8, value: 2, color: "glow" },
    ]);
    expect(blockLightsIn(grid, lookups.blockTable, -1, 0)).toEqual([
      { x: -2, y: 1, z: 8, value: 1, color: "sky" },
    ]);
    expect(blockLightsIn(grid, lookups.blockTable, 4, 4)).toEqual([]);
  });
});

describe("depth shading", () => {
  test("each layer above the ground is lighter, to full color two layers up (D-067)", () => {
    const level = depthTint(8, 8) & 0xff;
    const one = depthTint(9, 8) & 0xff;
    expect(level).toBeLessThan(one);
    expect(one).toBeLessThan(0xff);
    expect(depthTint(10, 8)).toBe(0xffffff);
    expect(depthTint(14, 8)).toBe(0xffffff);
  });

  test("each layer down is dimmer and cooler, to a floor", () => {
    const shades = [7, 6, 5, 4, 3, 2].map((z) => depthTint(z, 8));
    for (let i = 1; i < shades.length; i++) {
      expect((shades[i] ?? 0) & 0xff).toBeLessThan((shades[i - 1] ?? 0) & 0xff);
    }
    const blue = depthTint(5, 8) & 0xff;
    const red = depthTint(5, 8) >> 16;
    expect(blue).toBeGreaterThan(red);
    expect(depthTint(0, 8)).toBe(depthTint(2, 8));
  });

  test("fog of depth: far below, the red goes faster than it did near the top", () => {
    const red = (z: number) => depthTint(z, 8) >> 16;
    const near = red(6) / red(7);
    const far = red(3) / red(4);
    expect(far).toBeLessThan(near - 0.03);
  });
});

const table = lookups.blockTable;
const grid = (cells: readonly (readonly [number, number, number, string])[]): Grid =>
  setBlocks(
    EMPTY_GRID,
    cells.map(([x, y, z, id]) => ({ x, y, z, block: table.numberOf(id) })),
  );
/** A floor of dirt from (0,0) to (10,10) on layer 0, with whatever stands on it. */
const yard = (...on: (readonly [number, number, number, string])[]) => {
  const cells: [number, number, number, string][] = [];
  for (let x = 0; x <= 10; x++) for (let y = 0; y <= 10; y++) cells.push([x, y, 0, "block.dirt"]);
  return grid([...cells, ...on]);
};
const wallAt = (x: number) =>
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((y) =>
    [1, 2, 3, 4, 5].map((z) => [x, y, z, "block.cobblestone"] as const),
  );

describe("walls stop light (11.2)", () => {
  const torch = { x: 3, y: 5, z: 1, value: 3 };
  const flood = (world: Grid) => floodLight((x, y, z) => stopsLight(world, table, x, y, z), torch);

  test("in the open, light reaches everything its pool covers", () => {
    const reached = flood(yard());
    expect(reached.has("3,5,1")).toBe(true);
    expect(reached.has("6,5,1")).toBe(true);
    expect(reached.has("3,2,1")).toBe(true);
    // Not through the ground, and not past its reach.
    expect(reached.has("3,5,0")).toBe(false);
    expect(reached.has("9,5,1")).toBe(false);
    expect(unlitRects(yard(), table, [torch])).toEqual([]);
  });

  test("no reach leaves a dark patch inside its own pool on open ground", () => {
    for (const value of [1, 2, 3, 4, 5]) {
      expect(unlitRects(yard(), table, [{ x: 5, y: 5, z: 1, value }])).toEqual([]);
    }
  });

  test("a wall keeps the far side dark, and the picture there goes back to the hour", () => {
    const world = yard(...wallAt(5));
    const reached = flood(world);
    expect(reached.has("4,5,1")).toBe(true);
    expect(reached.has("6,5,1")).toBe(false);
    const rects = unlitRects(world, table, [torch]);
    expect(rects.length).toBeGreaterThan(0);
    // Everything shaded lies east of the lit side of the wall.
    for (const rect of rects) expect(rect.px).toBeGreaterThanOrEqual(5 * 16);
    // The ground just behind the wall, at (6,5), is one of them.
    const covers = (px: number, py: number) =>
      rects.some(
        (rect) =>
          px >= rect.px && px < rect.px + rect.width && py >= rect.py && py < rect.py + rect.height,
      );
    expect(covers(6 * 16 + 8, 4 * 16 + 8)).toBe(true);
    expect(covers(4 * 16 + 8, 4 * 16 + 8)).toBe(false);
  });

  test("a gap lets it through, and light bends around a post", () => {
    const gap = wallAt(5).filter(([, y, z]) => !(y === 5 && z === 1));
    expect(flood(yard(...gap)).has("6,5,1")).toBe(true);
    const post = [1, 2, 3].map((z) => [5, 5, z, "block.cobblestone"] as const);
    expect(flood(yard(...post)).has("6,5,1")).toBe(true);
  });

  test("a second light on the far side lights it again", () => {
    const world = yard(...wallAt(5));
    const both = unlitRects(world, table, [torch, { x: 7, y: 5, z: 1, value: 3 }]);
    expect(both.some((rect) => rect.px === 6 * 16 && rect.py === 4 * 16)).toBe(false);
  });

  test("only a full block stops it: a slab, a fence and glass do not", () => {
    expect(stopsLight(grid([[0, 0, 0, "block.glass"]]), table, 0, 0, 0)).toBe(false);
    expect(stopsLight(grid([[0, 0, 0, "block.plank_slab"]]), table, 0, 0, 0)).toBe(false);
    expect(stopsLight(grid([[0, 0, 0, "block.dirt"]]), table, 0, 0, 0)).toBe(true);
    expect(stopsLight(grid([[0, 0, 0, "block.plank_fence"]]), table, 0, 0, 0)).toBe(false);
    expect(stopsLight(grid([]), table, 0, 0, 0)).toBe(false);
  });
});

describe("shadows under things (11.2)", () => {
  const at = (hour: number) => shadowAt((hour - 6) * 60);

  test("short at noon, long at dawn and at dusk", () => {
    expect(at(12).stretch).toBe(1);
    expect(at(6).stretch).toBeGreaterThan(1.3);
    expect(at(18.5).stretch).toBeGreaterThan(1.3);
  });

  test("fainter at night, never gone", () => {
    expect(at(23).alpha).toBeLessThan(at(12).alpha);
    expect(at(23).alpha).toBeGreaterThan(0.1);
    expect(at(23).stretch).toBe(1);
  });
});

describe("tops and fronts (issue 167)", () => {
  test("a front is a step darker than a top, with lighting full or not", () => {
    for (const shaded of [true, false]) {
      const top = faceTint({ kind: "top", z: 9 }, 8, shaded) >> 16;
      const front = faceTint({ kind: "front", z: 9 }, 8, shaded) >> 16;
      expect(front).toBe(Math.round((top / 255) * FRONT_SHADE * 255));
    }
    expect(faceTint({ kind: "top", z: 9 }, 8, false)).toBe(0xffffff);
  });
});
