import { EMPTY_GRID, setBlocks, type Grid } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import {
  LAYER,
  SHADE_ALPHA,
  buildStrip,
  entityDepth,
  faceAt,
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
  test("a block alone shows its front, 12 pixels high, then its top, 16 pixels deep, above it (D-066)", () => {
    const faces = buildStrip(grid([[1, 2, 0, "block.dirt"]]), table, 0, 2);
    expect(faces.map((face) => [face.kind, face.px, face.py, face.height])).toEqual([
      ["front", 16, 36, 12],
      ["top", 16, 20, 16],
    ]);
  });

  test("a block one layer up to the north or the west throws a shadow on a top (11.2)", () => {
    const floor = [2, 2, 0, "block.dirt"] as const;
    const shade = (...walls: (readonly [number, number])[]) =>
      buildStrip(
        grid([floor, ...walls.map(([x, y]) => [x, y, 1, "block.dirt"] as const)]),
        table,
        0,
        2,
      )
        .filter((face) => face.kind === "shade" && face.x === 2)
        .map((face) => [face.frame, face.px, face.py, face.alpha]);
    expect(shade()).toEqual([]);
    expect(shade([2, 1])).toEqual([["ui.shade.n", 32, 20, SHADE_ALPHA]]);
    expect(shade([1, 2])).toEqual([["ui.shade.w", 32, 20, SHADE_ALPHA]]);
    expect(shade([2, 1], [1, 2])).toEqual([["ui.shade.nw", 32, 20, SHADE_ALPHA]]);
    expect(shade([1, 1])).toEqual([["ui.shade.corner", 32, 20, SHADE_ALPHA]]);
    // The light comes from the top left: nothing to the south or the east throws one.
    expect(shade([2, 3], [3, 2])).toEqual([]);
  });

  test("a shadow is drawn, never picked", () => {
    const cells = grid([
      [2, 2, 0, "block.dirt"],
      [2, 1, 1, "block.dirt"],
    ]);
    expect(faceAt(cells, table, 2 * 16 + 4, 20 + 2)?.kind).toBe("top");
    // Just above it is the front of the block that throws the shadow.
    expect(faceAt(cells, table, 2 * 16 + 4, 20 - 2)).toMatchObject({ kind: "front", y: 1, z: 1 });
  });

  test("one layer up is one front (12 pixels) up the screen", () => {
    const [front, top] = buildStrip(grid([[0, 5, 3, "block.dirt"]]), table, 0, 5);
    expect(LAYER).toBe(12);
    expect(top?.py).toBe(5 * 16 - 4 * LAYER);
    expect(front?.py).toBe(5 * 16 - 4 * LAYER + 16);
  });

  test("every face is found where it is drawn, the highest and most southern first", () => {
    const cells = grid([
      [0, 3, 0, "block.dirt"],
      [0, 2, 1, "block.dirt"],
      [0, 5, 0, "block.plank_slab"],
    ]);
    for (let y = 1; y <= 6; y++) {
      for (const face of buildStrip(cells, table, 0, y)) {
        if (face.kind === "shade") continue;
        // Nothing here covers another face's middle, so each is found at its own.
        const found = faceAt(cells, table, face.px + 8, face.py + face.height / 2);
        expect(found, `${face.kind} ${face.y},${face.z}`).toMatchObject({
          kind: face.kind,
          y: face.y,
          z: face.z,
        });
      }
    }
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
    expect(front).toMatchObject({ kind: "front", py: 26, height: 6 });
    expect(top).toMatchObject({ kind: "top", py: 10 });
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

  test("a changed block rebuilds its own row and the rows beside it, and the next chunk over from an edge", () => {
    expect(stripsTouchedBy([{ x: 17, y: 3 }])).toEqual(new Set(["1,2", "1,3", "1,4"]));
    expect(stripsTouchedBy([{ x: -1, y: 0 }])).toEqual(
      new Set(["-1,-1", "-1,0", "-1,1", "0,-1", "0,0", "0,1"]),
    );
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
    expect(worldToPixel(2.5, 4.5, 18)).toEqual({ px: 40, py: 4.5 * 16 - 9 * LAYER });
  });

  test("zoom is a whole number between 2 and 6", () => {
    expect(zoomFor(360, 640)).toBe(2);
    expect(zoomFor(1920, 1080)).toBe(6);
    expect(zoomFor(3840, 2160)).toBe(6);
    expect(zoomFor(200, 200)).toBe(2);
    expect(zoomFor(1280, 720)).toBe(4);
  });
});

describe("the shapes of v0.2 (docs/23-milestone-v0.2-spec.md, 6.2)", () => {
  const drawn = (cells: Parameters<typeof grid>[0], y: number) =>
    buildStrip(grid(cells), table, 0, y).map((face) => [face.frame, face.px, face.py, face.height]);

  test("stairs stand half as high and show the way they climb", () => {
    expect(drawn([[1, 2, 0, "block.plank_stairs@e"]], 2)).toEqual([
      ["block.plank_stairs.front.e", 16, 42, 6],
      ["block.heartwood_planks.top", 16, 26, 16],
    ]);
    // A block with no facing in its id faces south.
    expect(drawn([[1, 2, 0, "block.plank_stairs"]], 2)[0]?.[0]).toBe("block.plank_stairs.front.s");
  });

  test("a ladder lies against the wall it hangs on, and hides nothing under it", () => {
    const wall = [1, 1, 1, "block.dirt"] as const;
    const floor = [1, 2, 0, "block.dirt"] as const;
    const faces = drawn([wall, floor, [1, 2, 1, "block.ladder@n"]], 2);
    expect(faces).toEqual([
      ["block.dirt.front", 16, 36, 12],
      ["block.dirt.top", 16, 20, 16],
      // The wall to the north stands a layer higher and throws its shadow on the floor.
      ["ui.shade.n", 16, 20, 16],
      // On the wall to the north, right over that wall's front (8 to 20).
      ["shape.ladder.n", 16, 8, 12],
    ]);
    expect(drawn([[1, 2, 1, "block.ladder@e"]], 2)).toEqual([["shape.ladder.e", 16, 16, 12]]);
    expect(drawn([[1, 2, 1, "block.ladder@s"]], 2)).toEqual([["shape.ladder.s", 16, 24, 12]]);
  });

  test("a fence is a post with an arm toward each fence and each full block beside it", () => {
    const parts = (cells: Parameters<typeof grid>[0]) =>
      drawn(cells, 2).flatMap(([frame]) =>
        String(frame).startsWith("shape.plank_fence") ? [String(frame).slice(18)] : [],
      );
    const fence = [1, 2, 0, "block.plank_fence"] as const;
    expect(parts([fence])).toEqual(["post"]);
    expect(
      parts([
        fence,
        [2, 2, 0, "block.plank_fence"],
        [1, 1, 0, "block.dirt"],
        [1, 3, 0, "block.plank_slab"],
      ]),
    ).toEqual(["arm.n", "arm.e", "post", "arm.w", "post"]);
    // Far arm first, near arm last, so the post stands in front of one and behind the other.
    expect(parts([fence, [1, 3, 0, "block.plank_fence"], [0, 2, 0, "block.dirt"]])).toEqual([
      "arm.w",
      "post",
      "arm.s",
    ]);
    expect(drawn([fence], 2)[0]).toEqual(["shape.plank_fence.post", 16, 32, 16]);
  });

  test("water moves, and a front shows through anything that is not a full block", () => {
    const [front, top] = buildStrip(grid([[0, 0, 0, "block.water"]]), table, 0, 0);
    expect(front?.anim).toBeUndefined();
    expect(top).toMatchObject({ frame: "block.water.top#0", anim: "block.water.top" });
    for (const south of ["block.plank_stairs", "block.plank_fence", "block.ladder"]) {
      const faces = drawn(
        [
          [0, 0, 0, "block.dirt"],
          [0, 1, 0, south],
        ],
        0,
      );
      expect(faces[0]?.[0], south).toBe("block.dirt.front");
    }
    const under = drawn(
      [
        [0, 0, 0, "block.dirt"],
        [0, 0, 1, "block.plank_fence"],
      ],
      0,
    );
    expect(under.map(([frame]) => frame)).toContain("block.dirt.top");
  });
});
