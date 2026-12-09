import { blocks } from "@azalea/content";
import { EMPTY_GRID, createBlockTable, setBlocks, type Grid } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import {
  LAYER,
  SHADE_ALPHA,
  WATER_DROP,
  buildStrip,
  effectDepth,
  entityDepth,
  overDepth,
  overhead,
  faceAt,
  stripDepth,
  stripsTouchedBy,
  topPy,
  worldToPixel,
  zoomFor,
} from "./strips";

/** The blocks as shipped, with their edges (D-067). */
const shipped = lookups.blockTable;
/** The same blocks with no edges, for the shape of the picture alone. Numbers match `shipped`. */
const table = createBlockTable(blocks.map((block) => ({ ...block, edges: "none" as const })));
const grid = (cells: readonly (readonly [number, number, number, string])[]): Grid =>
  setBlocks(
    EMPTY_GRID,
    cells.map(([x, y, z, id]) => ({ x, y, z, block: table.numberOf(id) })),
  );

describe("terrain strips (D-043)", () => {
  test("a roof or a canopy with room under it is overhead, a wall or a trunk on the ground is not (issue #188)", () => {
    const world = grid([
      [1, 1, 0, "block.dirt"],
      [1, 1, 1, "block.dirt"],
      [1, 1, 2, "block.dirt"],
      [1, 1, 3, "block.dirt"],
      [2, 1, 0, "block.dirt"],
      [2, 1, 3, "block.dirt"],
      [2, 1, 4, "block.dirt"],
      [3, 1, 0, "block.dirt"],
      [3, 1, 2, "block.dirt"],
    ]);
    // A wall standing on the ground, all the way up.
    expect(overhead(world, 1, 1, 3)).toBe(false);
    // A roof with two empty layers under it, and the block stacked on it.
    expect(overhead(world, 2, 1, 3)).toBe(true);
    expect(overhead(world, 2, 1, 4)).toBe(true);
    // One empty layer is no room to stand.
    expect(overhead(world, 3, 1, 2)).toBe(false);
    // Ground over open sky with no floor under it (an islet, a pier) is not a roof.
    const islet = grid([
      [4, 1, 6, "block.dirt"],
      [4, 1, 7, "block.dirt"],
      [4, 1, 8, "block.dirt"],
    ]);
    expect(overhead(islet, 4, 1, 8)).toBe(false);
    const faces = buildStrip(world, table, 0, 1);
    expect(faces.filter((face) => face.over).every((face) => face.x === 2 && face.z >= 3)).toBe(
      true,
    );
    expect(faces.some((face) => face.over)).toBe(true);
  });

  test("overhead faces come after everything standing in their row, effects just over what stands there", () => {
    for (const y of [-3, 0, 5]) {
      expect(overDepth(y)).toBeGreaterThan(entityDepth(y + 0.999, 31));
      expect(overDepth(y)).toBeLessThan(stripDepth(y + 1));
      expect(effectDepth(y + 0.999, 31)).toBeLessThan(overDepth(y));
      expect(effectDepth(y + 0.5, 4)).toBeGreaterThan(entityDepth(y + 0.5, 4));
    }
  });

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
        const found = faceAt(cells, table, face.px + face.width / 2, face.py + face.height / 2);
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

  test("stairs show a low tread and a high back on the side they climb toward (issue #244)", () => {
    // The top of a full block in row 2 is at 20, a slab's at 26; a full front starts at 36.
    const planks = "block.heartwood_planks";
    expect(drawn([[1, 2, 0, "block.plank_stairs@n"]], 2)).toEqual([
      // The tread's front, half a layer, and the riser of the back over the tread.
      [`${planks}.front@0,6,16,6`, 16, 42, 6],
      [`${planks}.front@0,6,8,6`, 16, 28, 6],
      [`${planks}.front@8,6,8,6`, 24, 28, 6],
      [`${planks}.top@0,0,8,8`, 16, 20, 8],
      [`${planks}.top@8,0,8,8`, 24, 20, 8],
      [`${planks}.top@0,8,8,8`, 16, 34, 8],
      [`${planks}.top@8,8,8,8`, 24, 34, 8],
    ]);
    expect(drawn([[1, 2, 0, "block.plank_stairs@e"]], 2)).toEqual([
      [`${planks}.front@0,6,8,6`, 16, 42, 6],
      [`${planks}.front@8,0,8,12`, 24, 36, 12],
      [`${planks}.top@0,0,8,8`, 16, 26, 8],
      [`${planks}.top@8,0,8,8`, 24, 20, 8],
      [`${planks}.top@0,8,8,8`, 16, 34, 8],
      [`${planks}.top@8,8,8,8`, 24, 28, 8],
    ]);
    // Climbing south, the back stands in front and hides most of the tread behind it.
    expect(drawn([[1, 2, 0, "block.plank_stairs@s"]], 2)).toEqual([
      [`${planks}.front`, 16, 36, 12],
      [`${planks}.top@0,0,8,8`, 16, 26, 8],
      [`${planks}.top@8,0,8,8`, 24, 26, 8],
      [`${planks}.top@0,8,8,8`, 16, 28, 8],
      [`${planks}.top@8,8,8,8`, 24, 28, 8],
    ]);
    expect(drawn([[1, 2, 0, "block.plank_stairs@w"]], 2)).toEqual([
      [`${planks}.front@0,0,8,12`, 16, 36, 12],
      [`${planks}.front@8,6,8,6`, 24, 42, 6],
      [`${planks}.top@0,0,8,8`, 16, 20, 8],
      [`${planks}.top@8,0,8,8`, 24, 26, 8],
      [`${planks}.top@0,8,8,8`, 16, 28, 8],
      [`${planks}.top@8,8,8,8`, 24, 34, 8],
    ]);
    // A block with no facing in its id faces south.
    expect(drawn([[1, 2, 0, "block.plank_stairs"]], 2)).toEqual(
      drawn([[1, 2, 0, "block.plank_stairs@s"]], 2),
    );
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

describe("edges where the ground ends (D-067)", () => {
  /** An edge set has looks (its frames); which one a quarter takes is checked on its own below. */
  const look = (frame: string) => frame.replace(/#\d+@/, "@");
  const drawn = (cells: Parameters<typeof grid>[0], y: number) =>
    buildStrip(grid(cells), shipped, 0, y).map((face) => [
      face.kind,
      look(face.frame),
      face.px,
      face.py,
    ]);

  test("a ground block alone: its front in two ends over nothing, its top in four quarters", () => {
    expect(drawn([[1, 2, 0, "block.dirt"]], 2)).toEqual([
      ["front", "block.dirt.edge.front@0,0,8,12", 16, 36],
      ["front", "block.dirt.edge.front@40,0,8,12", 24, 36],
      ["top", "block.dirt.edge.top@0,0,8,8", 16, 20],
      ["top", "block.dirt.edge.top@40,0,8,8", 24, 20],
      ["top", "block.dirt.edge.top@0,24,8,8", 16, 28],
      ["top", "block.dirt.edge.top@40,24,8,8", 24, 28],
    ]);
  });

  test("ground all round is drawn whole, and a row of ground has ends only at its ends", () => {
    const field = [];
    for (let x = 0; x < 3; x++)
      for (let y = 0; y < 3; y++) field.push([x, y, 1, "block.dirt"] as const);
    const under = [0, 1, 2].map((x) => [x, 2, 0, "block.dirt"] as const);
    const middle = buildStrip(grid([...field, ...under]), shipped, 0, 1).filter(
      (face) => face.x === 1,
    );
    expect(middle.map((face) => [face.kind, face.frame, face.width])).toEqual([
      ["top", "block.dirt.top", 16],
    ]);
    // The south row stands on the row under it: plain in the middle, an end at each side.
    const south = buildStrip(grid([...field, ...under]), shipped, 0, 2).filter(
      (face) => face.z === 1 && face.kind === "front",
    );
    expect(south.map((face) => face.frame)).toEqual([
      "block.dirt.edge.front@0,12,8,12",
      "block.dirt.edge.front@24,12,8,12",
      "block.dirt.front",
      "block.dirt.edge.front@16,12,8,12",
      "block.dirt.edge.front@40,12,8,12",
    ]);
  });

  test("water level with the ground carries it on, so a pond has no cliff around it", () => {
    const faces = buildStrip(
      grid([
        [0, 0, 0, "block.dirt"],
        [1, 0, 0, "block.water"],
      ]),
      shipped,
      0,
      0,
    ).filter((face) => face.x === 0 && face.kind === "top");
    expect(faces.map((face) => look(face.frame))).toEqual([
      "block.dirt.edge.top@0,0,8,8",
      "block.dirt.edge.top@24,0,8,8",
      "block.dirt.edge.top@0,24,8,8",
      "block.dirt.top@8,8,8,8",
    ]);
  });

  test("the quarters of a long edge take both looks of the edge set, the same each time", () => {
    const row = Array.from({ length: 12 }, (_, x) => [x, 0, 0, "block.grass"] as const);
    const frames = () =>
      buildStrip(grid([...row]), shipped, 0, 0)
        .filter((face) => face.kind === "top" && face.frame.includes(".edge."))
        .map((face) => face.frame);
    const first = frames();
    expect(new Set(first.map((frame) => frame.match(/#(\d+)@/)?.[1]))).toEqual(new Set(["0", "1"]));
    expect(frames()).toEqual(first);
  });

  test("every full block has an edge set: a built one is straight, with one look (D-068)", () => {
    const faces = buildStrip(grid([[1, 2, 0, "block.bricks"]]), shipped, 0, 2);
    expect(faces.map((face) => [face.kind, face.frame])).toEqual([
      ["front", "block.bricks.edge.front@0,0,8,12"],
      ["front", "block.bricks.edge.front@40,0,8,12"],
      ["top", "block.bricks.edge.top@0,0,8,8"],
      ["top", "block.bricks.edge.top@40,0,8,8"],
      ["top", "block.bricks.edge.top@0,24,8,8"],
      ["top", "block.bricks.edge.top@40,24,8,8"],
    ]);
    expect(faceAt(grid([[1, 2, 0, "block.bricks"]]), shipped, 17, 21)?.frame).toBe(
      "block.bricks.edge.top@0,0,8,8",
    );
  });

  test("leaves have an edge too, a rough one (D-068)", () => {
    const faces = buildStrip(grid([[1, 2, 0, "block.heartwood_leaves"]]), shipped, 0, 2);
    expect(faces.map((face) => look(face.frame))).toEqual([
      "block.heartwood_leaves.edge.front@0,0,8,12",
      "block.heartwood_leaves.edge.front@40,0,8,12",
      "block.heartwood_leaves.edge.top@0,0,8,8",
      "block.heartwood_leaves.edge.top@40,0,8,8",
      "block.heartwood_leaves.edge.top@0,24,8,8",
      "block.heartwood_leaves.edge.top@40,24,8,8",
    ]);
  });
});

describe("stair edges follow the steps (issue #244)", () => {
  const look = (frame: string) => frame.replace(/#\d+@/, "@");
  const stairs = (facing: string) => `block.plank_stairs@${facing}`;
  const top = "block.heartwood_planks.edge.top";
  const front = "block.heartwood_planks.edge.front";
  const plain = "block.heartwood_planks.top";
  type Cells = Parameters<typeof grid>[0];
  const facesOf = (cells: Cells, y: number) => buildStrip(grid(cells), shipped, 0, y);
  /** The frame of the face of a kind whose top left corner is at a pixel. */
  const at = (cells: Cells, y: number, kind: "top" | "front", px: number, py: number) => {
    const found = facesOf(cells, y).filter(
      (face) => face.kind === kind && face.px === px && face.py === py,
    );
    return found.map((face) => look(face.frame));
  };

  test("climbing north: the riser hangs over the tread, and both end where nothing stands beside them", () => {
    const one: Cells = [[1, 2, 0, stairs("n")]];
    // The back's quarters at full height have their usual corners.
    expect(at(one, 2, "top", 16, 20)).toEqual([`${top}@0,0,8,8`]);
    // The tread's quarter at slab height has only its side edge: the riser's
    // front covers the line along its back, so no corner is cut into the step.
    expect(at(one, 2, "top", 16, 34)).toEqual([`${top}@0,24,8,8`]);
    expect(at(one, 2, "top", 24, 34)).toEqual([`${top}@40,24,8,8`]);
    // The riser stands on the tread, with an end at each side.
    expect(at(one, 2, "front", 16, 28)).toEqual([`${front}@0,18,8,6`]);
    expect(at(one, 2, "front", 24, 28)).toEqual([`${front}@40,18,8,6`]);
    // The tread's front hangs over nothing, half a layer.
    expect(at(one, 2, "front", 16, 42)).toEqual([`${front}@0,6,8,6`]);
  });

  test("climbing south: the back is edged where it drops to the tread behind it", () => {
    const one: Cells = [[1, 2, 0, stairs("s")]];
    expect(at(one, 2, "top", 16, 26)).toEqual([`${top}@0,0,8,8`]);
    expect(at(one, 2, "top", 16, 28)).toEqual([`${top}@0,0,4,4`]);
    expect(at(one, 2, "top", 20, 28)).toEqual([`${top}@28,0,4,4`]);
    // No riser shows: it faces away. The front is a full block's.
    expect(at(one, 2, "front", 16, 36)).toEqual([`${front}@0,0,8,12`]);
    expect(facesOf(one, 2).filter((face) => face.kind === "front")).toHaveLength(2);
  });

  test("climbing east or west: each step is edged on both of its sides, and so is each half of the front", () => {
    const east: Cells = [[1, 2, 0, stairs("e")]];
    // The tread ends toward the back, and the back drops toward the tread.
    expect(at(east, 2, "top", 20, 26)).toEqual([`${top}@44,0,4,4`]);
    expect(at(east, 2, "top", 24, 20)).toEqual([`${top}@0,0,4,4`]);
    expect(at(east, 2, "front", 24, 36)).toEqual([`${front}@0,0,4,12`]);
    expect(at(east, 2, "front", 20, 42)).toEqual([`${front}@44,6,4,6`]);
    const west: Cells = [[1, 2, 0, stairs("w")]];
    expect(at(west, 2, "top", 24, 26)).toEqual([`${top}@0,0,4,4`]);
    expect(at(west, 2, "top", 20, 20)).toEqual([`${top}@44,0,4,4`]);
    expect(at(west, 2, "front", 20, 36)).toEqual([`${front}@44,0,4,12`]);
    expect(at(west, 2, "front", 24, 42)).toEqual([`${front}@0,6,4,6`]);
  });

  test("a straight run joins along its length: no edge and no end between two stairs", () => {
    const run: Cells = [
      [1, 2, 0, stairs("n")],
      [2, 2, 0, stairs("n")],
    ];
    expect(at(run, 2, "top", 24, 20)).toEqual([`${top}@24,0,8,8`]);
    expect(at(run, 2, "top", 32, 20)).toEqual([`${top}@16,0,8,8`]);
    // The treads go on into each other.
    expect(at(run, 2, "top", 24, 34)).toEqual([`${plain}@8,8,8,8`]);
    expect(at(run, 2, "top", 32, 34)).toEqual([`${plain}@0,8,8,8`]);
    expect(at(run, 2, "front", 24, 42)).toEqual([`${front}@24,6,8,6`]);
    expect(at(run, 2, "front", 24, 28)).toEqual([`${front}@24,18,8,6`]);
    expect(at(run, 2, "front", 32, 28)).toEqual([`${front}@16,18,8,6`]);
  });

  test("at a corner the treads join and the back ends where it meets a tread", () => {
    const corner: Cells = [
      [1, 2, 0, stairs("n")],
      [2, 2, 0, stairs("e")],
    ];
    // The first stair's back meets the second's tread: an edge.
    expect(at(corner, 2, "top", 24, 20)).toEqual([`${top}@40,0,8,8`]);
    expect(at(corner, 2, "top", 32, 26)).toEqual([`${top}@0,0,4,4`]);
    // Their treads meet at the same height: plain.
    expect(at(corner, 2, "top", 24, 34)).toEqual([`${plain}@8,8,8,8`]);
    expect(at(corner, 2, "front", 24, 42)).toEqual([`${front}@24,6,8,6`]);
  });

  test("a staircase: the back joins the block behind it, and the stair above stands on that block", () => {
    const staircase: Cells = [
      [1, 3, 0, stairs("n")],
      [1, 2, 0, "block.heartwood_planks"],
      [1, 2, 1, stairs("n")],
    ];
    // Row 3's back meets the full block to its north: only its side edge.
    expect(at(staircase, 3, "top", 16, topPy(3, 0))).toEqual([`${top}@0,16,8,8`]);
    // The stair a layer up stands on something: its fronts take the standing row.
    expect(at(staircase, 2, "front", 16, 42 - LAYER)).toEqual([`${front}@0,18,8,6`]);
  });

  test("beside a slab the treads join, and the back and the slab each end where they meet", () => {
    const cells: Cells = [
      [0, 2, 0, "block.plank_slab"],
      [1, 2, 0, stairs("n")],
    ];
    // The slab ends at the back, which stands half a layer higher, and goes on into the tread.
    const slab = facesOf(cells, 2).filter((face) => face.x === 0 && face.kind === "top");
    const slabAt = (px: number, py: number) =>
      slab.filter((face) => face.px === px && face.py === py).map((face) => look(face.frame));
    expect(slabAt(8, 26)[0]).toMatch(/\.edge\.top@40,0,8,8$/);
    expect(slabAt(8, 34)[0]).toMatch(/\.top@8,8,8,8$/);
    expect(slabAt(8, 34)[0]).not.toMatch(/edge/);
    expect(at(cells, 2, "top", 16, 34)).toEqual([`${plain}@0,8,8,8`]);
    // The riser ends at the slab, the tread's front goes on into the slab's.
    expect(at(cells, 2, "front", 16, 28)).toEqual([`${front}@0,18,8,6`]);
    expect(at(cells, 2, "front", 16, 42)).toEqual([`${front}@16,6,8,6`]);
  });

  test("beside a full block the back joins it, and the tread ends at it", () => {
    const cells: Cells = [
      [1, 2, 0, stairs("e")],
      [2, 2, 0, "block.heartwood_planks"],
    ];
    expect(at(cells, 2, "top", 24, 20)).toEqual([`${top}@0,0,4,4`]);
    expect(at(cells, 2, "top", 28, 20)).toEqual([`${top}@28,0,4,4`]);
    expect(at(cells, 2, "front", 24, 36)).toEqual([`${front}@0,0,4,12`]);
    expect(at(cells, 2, "front", 28, 36)).toEqual([`${front}@28,0,4,12`]);
    // The full block goes on into the back with no edge or end.
    expect(at(cells, 2, "top", 32, 20)).toEqual([`${top}@16,0,8,8`]);
    expect(at(cells, 2, "front", 32, 36)).toEqual([`${front}@16,0,8,12`]);
    // A full block west of stairs climbing west meets their back the same way.
    const west: Cells = [
      [0, 2, 0, "block.heartwood_planks"],
      [1, 2, 0, stairs("w")],
    ];
    expect(at(west, 2, "top", 8, 20)).toEqual([`${top}@24,0,8,8`]);
    // A tread beside a full block ends, as a slab does (D-174).
    const tread: Cells = [
      [0, 2, 0, "block.heartwood_planks"],
      [1, 2, 0, stairs("e")],
    ];
    expect(at(tread, 2, "top", 16, 26)).toEqual([`${top}@0,0,4,4`]);
    expect(at(tread, 2, "front", 16, 42)).toEqual([`${front}@0,6,4,6`]);
  });
});

describe("leaves with holes, and see-through water (D-068)", () => {
  const kinds = (cells: Parameters<typeof grid>[0], y: number, x: number, z: number) =>
    buildStrip(grid(cells), table, 0, y)
      .filter((face) => face.x === x && face.z === z)
      .map((face) => face.kind);

  test("leaves are drawn solid and sway, and the trunk under them shows through their holes", () => {
    const cells = [
      [1, 2, 0, "block.heartwood_log"],
      [1, 2, 1, "block.heartwood_leaves"],
    ] as const;
    expect(kinds([...cells], 2, 1, 0)).toContain("top");
    const leaves = buildStrip(grid([...cells]), table, 0, 2).filter((face) => face.z === 1);
    for (const face of leaves) {
      expect(face.alpha).toBeUndefined();
      expect(face.sway).toBe(true);
    }
  });

  test("leaves hide nothing, not even leaves, so a canopy shows its depth", () => {
    const cells = [
      [1, 2, 0, "block.heartwood_leaves"],
      [1, 2, 1, "block.heartwood_leaves"],
      [1, 3, 0, "block.heartwood_leaves"],
    ] as const;
    expect(kinds([...cells], 2, 1, 0)).toEqual(["front", "top"]);
    // A solid block still hides the leaves behind it.
    expect(
      kinds(
        [
          [1, 2, 0, "block.heartwood_leaves"],
          [1, 3, 0, "block.dirt"],
        ],
        2,
        1,
        0,
      ),
    ).toEqual(["top"]);
  });

  test("water sits lower, its front is cut short, and the bed and the bank show through it", () => {
    const pond = [
      [1, 1, 0, "block.dirt"],
      [1, 2, 0, "block.water"],
    ] as const;
    const water = buildStrip(grid([[1, 2, 1, "block.water"]]), table, 0, 2).filter(
      (face) => face.z === 1,
    );
    expect(water.map((face) => [face.kind, face.frame, face.py, face.height])).toEqual([
      [
        "front",
        `block.water.front@0,0,16,${LAYER - WATER_DROP}`,
        topPy(2, 1) + WATER_DROP + 16,
        LAYER - WATER_DROP,
      ],
      ["top", "block.water.top#0", topPy(2, 1) + WATER_DROP, 16],
    ]);
    // The bed under the water.
    expect(
      kinds(
        [
          [1, 2, 0, "block.dirt"],
          [1, 2, 1, "block.water"],
        ],
        2,
        1,
        0,
      ),
    ).toContain("top");
    // The bank's front, behind the water to its south.
    expect(kinds([...pond], 1, 1, 0)).toContain("front");
  });

  test("foam moves with the water", () => {
    const foam = buildStrip(grid([[1, 2, 0, "block.water"]]), shipped, 0, 2).filter(
      (face) => face.kind === "top",
    );
    expect(foam).toHaveLength(4);
    for (const face of foam) expect(face.anim).toBe("block.water.edge.top");
  });

  test("a slab has edges: it joins slabs, not the full block beside it, and its front is the lower half (issue 167)", () => {
    const slab = "block.cobble_slab";
    const world = grid([
      [0, 0, 0, slab],
      [1, 0, 0, slab],
      [2, 0, 0, "block.dirt"],
    ]);
    const faces = buildStrip(world, shipped, 0, 0).filter((face) => face.x < 2);
    // Over nothing, each half of each front is a 6 pixel piece of the slab's own edge set.
    const fronts = faces.filter((face) => face.kind === "front");
    expect(fronts).toHaveLength(4);
    for (const face of fronts) {
      expect(face.frame.startsWith("block.cobble_slab.edge.front@")).toBe(true);
      expect(face.frame.endsWith(`,8,${LAYER / 2}`)).toBe(true);
      expect(face.height).toBe(LAYER / 2);
    }
    // The tops are cut in quarters. In a field of slabs the tops go on where
    // two slabs meet, and end at the dirt, which stands half a layer higher.
    const field = grid(
      [0, 1, 2].flatMap((y) => [
        [0, y, 0, slab] as const,
        [1, y, 0, slab] as const,
        [2, y, 0, "block.dirt"] as const,
      ]),
    );
    const tops = buildStrip(field, shipped, 0, 1).filter(
      (face) => face.kind === "top" && face.x < 2,
    );
    for (const face of tops) expect(face.py).toBeGreaterThanOrEqual(topPy(1, 0) + LAYER / 2);
    const quarter = (px: number) => tops.filter((face) => face.px === px).map((face) => face.frame);
    expect(quarter(8).every((frame) => frame.startsWith("block.cobblestone.top"))).toBe(true);
    expect(quarter(16).every((frame) => frame.startsWith("block.cobblestone.top"))).toBe(true);
    expect(quarter(24).some((frame) => frame.startsWith("block.cobblestone.edge.top"))).toBe(true);
    // A rope bridge stays as drawn.
    const bridge = buildStrip(grid([[0, 0, 0, "block.rope_bridge"]]), shipped, 0, 0);
    expect(bridge.map((face) => face.frame)).toEqual([
      "block.rope_bridge.front",
      "block.rope_bridge.top",
    ]);
  });
});
