import { blockAt, cellKey, setBlocks } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { buildStrip } from "./strips";
import {
  boundsToView,
  cellToView,
  cellToWorld,
  gridToView,
  pointToView,
  pointToWorld,
  turnBy,
  turnCompass,
  turnFacingCode,
  turnValue,
  valueToWorld,
  type Turn,
} from "./view";

const TURNS: Turn[] = [0, 1, 2, 3];
const table = lookups.blockTable;

describe("turning the view (issue #233)", () => {
  test("a turn goes round both ways", () => {
    expect(turnBy(0, 1)).toBe(1);
    expect(turnBy(3, 1)).toBe(0);
    expect(turnBy(0, -1)).toBe(3);
  });

  test("north is east on the screen after one turn right, as a structure turns", () => {
    expect(pointToView(0, -1, 1)).toEqual([1, 0]);
    expect(turnCompass("n", 1)).toBe("e");
    expect(turnCompass("w", 1)).toBe("n");
    expect(turnCompass("s", 2)).toBe("n");
  });

  test("a cell lands on a cell, and comes back", () => {
    for (const turn of TURNS) {
      for (const [x, y] of [
        [0, 0],
        [5, -3],
        [-16, 15],
        [-1, -1],
      ] as const) {
        const [vx, vy] = cellToView(x, y, turn);
        expect(Number.isInteger(vx) && Number.isInteger(vy)).toBe(true);
        expect(cellToWorld(vx, vy, turn)).toEqual([x, y]);
        // The middle of the cell turns into the middle of the cell it lands on.
        const [mx, my] = pointToView(x + 0.5, y + 0.5, turn);
        expect([mx - 0.5, my - 0.5]).toEqual([vx, vy]);
      }
    }
  });

  test("points come back where they were", () => {
    for (const turn of TURNS) {
      const [vx, vy] = pointToView(3.25, -7.5, turn);
      const [x, y] = pointToWorld(vx, vy, turn);
      expect(x).toBeCloseTo(3.25);
      expect(y).toBeCloseTo(-7.5);
    }
  });

  test("a character's facing code turns like its compass way", () => {
    // FACINGS: down, up, left, right.
    expect(turnFacingCode(0, 1)).toBe(2); // south becomes west
    expect(turnFacingCode(3, 1)).toBe(0); // east becomes south
    for (const turn of TURNS) {
      for (const code of [0, 1, 2, 3]) {
        const back = ((4 - turn) % 4) as Turn;
        expect(turnFacingCode(turnFacingCode(code, turn), back)).toBe(code);
      }
    }
  });

  test("messages turn into view space and back, field by field", () => {
    const message = {
      type: "place",
      payload: { seq: 1, slot: 0, x: 4, y: -2, z: 9, facing: "n" as const },
    };
    const sent = {
      type: "buildLine",
      payload: { from: { x: 1, y: 2, z: 3 }, to: { x: -5, y: 0, z: 3 }, facing: "e" as const },
    };
    const input = { type: "input", payload: { dx: 1, dy: 0, aim: { dx: 0.6, dy: -0.8 } } };
    const kit = { type: "kitPlace", payload: { x: 0, y: 0, z: 8, rotation: 3 } };
    for (const turn of TURNS) {
      for (const value of [message, sent, input, kit]) {
        const back = valueToWorld(turnValue(value, turn), turn);
        expect(JSON.stringify(back)).toBe(JSON.stringify(value));
      }
    }
    expect(turnValue(message, 1).payload).toMatchObject({ x: 1, y: 4, facing: "e" });
    expect(turnValue(kit, 1).payload.rotation).toBe(0);
    expect(turnValue(input, 1).payload).toMatchObject({ dx: 0, dy: 1 });
  });

  test("a player in a snapshot turns as a point, with its facing", () => {
    const player = { x: 2.5, y: 1.25, h: 18, facing: 0, petX: 3, petY: 1 };
    expect(turnValue(player, 1)).toMatchObject({
      x: -1.25,
      y: 2.5,
      h: 18,
      facing: 2,
      petX: -1,
      petY: 3,
    });
  });

  test("bounds stay a box", () => {
    const bounds = { minX: -24, minY: -10, maxX: 23, maxY: 37 };
    expect(boundsToView(bounds, 1)).toEqual({ minX: -38, minY: -24, maxX: 9, maxY: 23 });
    expect(boundsToView(bounds, 0)).toBe(bounds);
  });

  test("the grid turns chunk by chunk, with turned stairs, and is the same grid each time", () => {
    const stone = table.numberOf("block.dirt");
    const stairs = table.numberOf("block.plank_stairs@n");
    const grid = setBlocks({ chunks: new Map() }, [
      { x: 3, y: -2, z: 9, block: stone },
      { x: -20, y: 17, z: 4, block: stone },
      { x: 7, y: 7, z: 9, block: stairs },
    ]);
    for (const turn of TURNS) {
      const view = gridToView(grid, table, turn);
      expect(gridToView(grid, table, turn)).toBe(view);
      for (const [x, y, z] of [
        [3, -2, 9],
        [-20, 17, 4],
      ] as const) {
        const [vx, vy] = cellToView(x, y, turn);
        expect(blockAt(view, vx, vy, z)).toBe(stone);
      }
      {
        const [vx, vy] = cellToView(7, 7, turn);
        expect(table.facingOf(blockAt(view, vx, vy, 9))).toBe(turnCompass("n", turn));
      }
    }
    // The renderer draws a turned grid like any other.
    const view = gridToView(grid, table, 1);
    const [vx, vy] = cellToView(3, -2, 1);
    const faces = buildStrip(view, table, Math.floor(vx / 16), vy);
    expect(faces.some((face) => face.x === vx && face.y === vy && face.kind === "top")).toBe(true);
    expect(cellKey(vx, vy, 9)).toBe("1,3,9");
  });
});
