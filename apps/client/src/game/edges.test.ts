import { describe, expect, test } from "vitest";
import { frontSource, pieceFrame, subFrame, topPiece, topPieces, topSource } from "./edges";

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
