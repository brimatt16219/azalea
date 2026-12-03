import { EMPTY_GRID, setBlocks, type Grid } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import {
  buildStrip,
  entityDepth,
  stripDepth,
  stripsTouchedBy,
  worldToPixel,
  zoomFor,
} from "./strips";

const table = lookups.blockTable;
const grid = (cells: readonly (readonly [number, number, number, string])[]): Grid =>
  setBlocks(
    EMPTY_GRID,
    cells.map(([x, y, z, id]) => ({ x, y, z, block: table.numberOf(id) })),
  );

describe("terrain strips (D-043)", () => {
  test("a block alone shows its front, then its top one tile higher", () => {
    const faces = buildStrip(grid([[1, 2, 0, "block.dirt"]]), table, 0, 2);
    expect(faces.map((face) => [face.kind, face.px, face.py, face.height])).toEqual([
      ["front", 16, 32, 16],
      ["top", 16, 16, 16],
    ]);
  });

  test("one layer up is one tile up the screen", () => {
    const [front, top] = buildStrip(grid([[0, 5, 3, "block.dirt"]]), table, 0, 5);
    expect(front?.py).toBe((5 - 3) * 16);
    expect(top?.py).toBe((5 - 3 - 1) * 16);
  });

  test("a top is hidden under a block, a front behind a full block to the south", () => {
    const stacked = grid([
      [0, 0, 0, "block.dirt"],
      [0, 0, 1, "block.dirt"],
      [0, 1, 0, "block.dirt"],
    ]);
    const faces = buildStrip(stacked, table, 0, 0).map((face) => `${face.kind}@${face.z}`);
    // Layer 0: covered above and in front. Layer 1: both sides show.
    expect(faces).toEqual(["front@1", "top@1"]);
  });

  test("a slab is half as tall, and does not hide the front behind it", () => {
    const withSlab = grid([
      [0, 0, 0, "block.dirt"],
      [0, 1, 0, "block.plank_slab"],
    ]);
    expect(buildStrip(withSlab, table, 0, 0).map((face) => face.kind)).toEqual(["front", "top"]);
    const [front, top] = buildStrip(withSlab, table, 0, 1);
    expect(front).toMatchObject({ kind: "front", py: 24, height: 8 });
    expect(top).toMatchObject({ kind: "top", py: 8 });
  });

  test("a strip only holds its own chunk and row", () => {
    const wide = grid([
      [15, 0, 0, "block.dirt"],
      [16, 0, 0, "block.dirt"],
      [15, 1, 0, "block.dirt"],
    ]);
    expect(buildStrip(wide, table, 0, 0).every((face) => face.x === 15 && face.y === 0)).toBe(true);
    expect(buildStrip(wide, table, 1, 0).every((face) => face.x === 16)).toBe(true);
  });

  test("grass picks among its looks, the same way every time", () => {
    const { grid: home } = homeMirror();
    const first = buildStrip(home, table, 0, 4).map((face) => face.frame);
    expect(buildStrip(home, table, 0, 4).map((face) => face.frame)).toEqual(first);
    const tops = first.filter((frame) => frame.startsWith("block.grass.top"));
    expect(tops).toHaveLength(5);
    // The south row of the starter island: 5 grass tops, and grass and dirt fronts under them.
    expect(first).toHaveLength(15);
  });

  test("a changed block rebuilds its own row and the row north of it", () => {
    expect(stripsTouchedBy([{ x: 17, y: 3 }])).toEqual(new Set(["1,3", "1,2"]));
    expect(stripsTouchedBy([{ x: -1, y: 0 }])).toEqual(new Set(["-1,0", "-1,-1"]));
  });

  test("whoever stands in a row is drawn after its strip and before the next", () => {
    for (const y of [4, 4.5, 4.999]) {
      expect(entityDepth(y, 18)).toBeGreaterThan(stripDepth(4));
      expect(entityDepth(y, 18)).toBeLessThan(stripDepth(5));
    }
    expect(entityDepth(4.6, 18)).toBeGreaterThan(entityDepth(4.4, 18));
    expect(entityDepth(-0.5, 18)).toBeGreaterThan(stripDepth(-1));
    expect(entityDepth(-0.5, 18)).toBeLessThan(stripDepth(0));
  });

  test("feet stand on the top face they are on", () => {
    // The spawn: on the grass of layer 8, whose top is h = 18.
    expect(worldToPixel(2.5, 4.5, 18)).toEqual({ px: 40, py: (4.5 - 9) * 16 });
  });

  test("zoom is a whole number between 2 and 6", () => {
    expect(zoomFor(360, 640)).toBe(2);
    expect(zoomFor(1920, 1080)).toBe(6);
    expect(zoomFor(3840, 2160)).toBe(6);
    expect(zoomFor(200, 200)).toBe(2);
    expect(zoomFor(1280, 720)).toBe(4);
  });
});
