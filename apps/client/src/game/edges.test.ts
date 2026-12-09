import { describe, expect, test } from "vitest";
import {
  cornerPiece,
  frontCuts,
  frontSource,
  pieceFrame,
  quarterCuts,
  stairLevels,
  subFrame,
  topPiece,
  topPieces,
  topSource,
} from "./edges";

describe("edges where the ground ends (D-067)", () => {
  test("a quarter is a corner, an edge, an inner corner or plain ground", () => {
    expect(topPiece({ vertical: false, horizontal: false, across: false })).toBe("outer");
    expect(topPiece({ vertical: false, horizontal: true, across: true })).toBe("north");
    expect(topPiece({ vertical: true, horizontal: false, across: true })).toBe("side");
    expect(topPiece({ vertical: true, horizontal: true, across: false })).toBe("inner");
    expect(topPiece({ vertical: true, horizontal: true, across: true })).toBe("center");
  });

  test("a block alone has rounded corners at the back and plain sides down to its front", () => {
    expect(topPieces(() => false)).toEqual({ nw: "outer", ne: "outer", sw: "side", se: "side" });
  });

  test("ground all round is plain, and a missing corner is an inner corner", () => {
    expect(topPieces(() => true)).toEqual({
      nw: "center",
      ne: "center",
      sw: "center",
      se: "center",
    });
    const noNorthWest = (dx: number, dy: number) => !(dx === -1 && dy === -1);
    expect(topPieces(noNorthWest).nw).toBe("inner");
    // Toward the south it is an inner corner only when ground goes on to the south.
    const noSouthWest = (dx: number, dy: number) => !(dx === -1 && dy === 1);
    expect(topPieces(noSouthWest).sw).toBe("inner");
    const cliffSouth = (dx: number, dy: number) => dy !== 1;
    expect(topPieces(cliffSouth)).toEqual({
      nw: "center",
      ne: "center",
      sw: "center",
      se: "center",
    });
  });

  test("every piece that can happen is somewhere in the template, and the south never has a corner or a back edge", () => {
    for (const quarter of ["nw", "ne"] as const) {
      for (const piece of ["outer", "north", "side", "inner", "center"] as const) {
        expect(topSource(quarter, piece), `${quarter} ${piece}`).toBeDefined();
      }
    }
    for (const quarter of ["sw", "se"] as const) {
      expect(topSource(quarter, "outer")).toBeUndefined();
      expect(topSource(quarter, "north")).toBeUndefined();
    }
    // The inner corners are the corners of the hole at tile (4, 1).
    expect(topSource("nw", "inner")).toEqual([80, 32]);
    expect(topSource("se", "inner")).toEqual([56, 8]);
  });

  test("a front's halves are its ends or its middle, over nothing or standing on something", () => {
    expect(frontSource("left", true, true)).toEqual([0, 0]);
    expect(frontSource("right", true, false)).toEqual([40, 12]);
    expect(frontSource("left", false, false)).toEqual([16, 12]);
    expect(frontSource("right", false, true)).toEqual([24, 0]);
  });

  test("a piece's frame name carries its rectangle", () => {
    const name = pieceFrame("block.grass.edge.top#1", 40, 16, 8, 8);
    expect(name).toBe("block.grass.edge.top#1@40,16,8,8");
    expect(subFrame(name)).toEqual({
      frame: "block.grass.edge.top#1",
      x: 40,
      y: 16,
      width: 8,
      height: 8,
    });
    expect(subFrame("block.grass.top")).toBeNull();
    expect(subFrame("odd@1,2")).toBeNull();
  });
});

describe("edges of stairs (issue #244)", () => {
  test("stairs stand high on the half they climb toward and low on the other", () => {
    expect(stairLevels("n")).toEqual({ nw: 2, ne: 2, sw: 1, se: 1 });
    expect(stairLevels("s")).toEqual({ nw: 1, ne: 1, sw: 2, se: 2 });
    expect(stairLevels("e")).toEqual({ nw: 1, ne: 2, sw: 1, se: 2 });
    expect(stairLevels("w")).toEqual({ nw: 2, ne: 1, sw: 2, se: 1 });
  });

  test("a corner of a quarter reads the quarters beside it, and the south never has an edge", () => {
    const none = () => false;
    expect(cornerPiece(none, "nw")).toBe("outer");
    expect(cornerPiece(none, "se")).toBe("side");
    const onlySouthMissing = (_dx: number, dy: number) => dy !== 1;
    expect(cornerPiece(onlySouthMissing, "sw")).toBe("center");
  });

  test("a quarter among neighbors all of a kind is one piece, as before", () => {
    // A block alone: only the quarters of its own cell join. Its north-west quarter is the island's corner.
    const alone = (dx: number, dy: number) => dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1;
    expect(quarterCuts("nw", alone)).toEqual([
      { sx: 0, sy: 0, dx: 0, dy: 0, width: 8, height: 8, plain: false },
    ]);
    expect(quarterCuts("se", () => true)).toEqual([
      { sx: 0, sy: 0, dx: 0, dy: 0, width: 8, height: 8, plain: true },
    ]);
    // Open to the north, the north-east quarter is the north edge.
    const noNorth = (_dx: number, dy: number) => dy !== -1;
    expect(quarterCuts("ne", noNorth)).toEqual([
      { sx: 24, sy: 0, dx: 0, dy: 0, width: 8, height: 8, plain: false },
    ]);
  });

  test("a quarter with an edge inside its cell is four pieces, one per corner", () => {
    // A tread's south-west quarter under a stair's back (north), open ground to the west and south.
    const tread = (dx: number, dy: number) => dx === 1 && dy === 0;
    const cuts = quarterCuts("sw", tread);
    expect(cuts.map((cut) => [cut.dx, cut.dy, cut.width, cut.plain])).toEqual([
      [0, 0, 4, false],
      [4, 0, 4, false],
      [0, 4, 4, false],
      [4, 4, 4, true],
    ]);
    // Its north-west corner is the island's corner, its north-east the north edge running on.
    expect(cuts[0]).toMatchObject({ sx: 0, sy: 0 });
    expect(cuts[1]).toMatchObject({ sx: 28, sy: 0 });
  });

  test("a half of a front is one piece with its own side's end, or two of 4 for any other ends", () => {
    expect(frontCuts("left", 12, true, { left: true, right: false })).toEqual([
      { sx: 0, sy: 0, dx: 0, dy: 0, width: 8, height: 12, plain: false },
    ]);
    expect(frontCuts("right", 6, false, { left: false, right: false })).toEqual([
      { sx: 24, sy: 18, dx: 0, dy: 0, width: 8, height: 6, plain: true },
    ]);
    // A stair's high back ends on its inner side, where its tread is lower.
    expect(frontCuts("right", 12, false, { left: true, right: false })).toEqual([
      { sx: 0, sy: 12, dx: 0, dy: 0, width: 4, height: 12, plain: false },
      { sx: 28, sy: 12, dx: 4, dy: 0, width: 4, height: 12, plain: false },
    ]);
    expect(frontCuts("left", 6, true, { left: true, right: true })).toEqual([
      { sx: 0, sy: 6, dx: 0, dy: 0, width: 4, height: 6, plain: false },
      { sx: 44, sy: 6, dx: 4, dy: 0, width: 4, height: 6, plain: false },
    ]);
  });
});
