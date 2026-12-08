import type { PublicTileEntity } from "@azalea/protocol";
import { cellKey, setBlocks } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import { pickAt, pickInFront, type AimWorld } from "./aim";
import { cutOf, cutawayAt } from "./cutaway";

const COBBLE = lookups.blockTable.numberOf("block.cobblestone");
const CHEST: PublicTileEntity = { def: "te.wood_chest", x: 3, y: 3, z: 9, state: {} };

/** The home island with a two-high wall at (3, 4), and a chest behind it when asked. */
function walled(chest: boolean, extra: { x: number; y: number; z: number }[] = []): AimWorld {
  const mirror = homeMirror();
  const tileEntities = new Map(mirror.tileEntities);
  if (chest) tileEntities.set(cellKey(CHEST.x, CHEST.y, CHEST.z), CHEST);
  const cells = [{ x: 3, y: 4, z: 9 }, { x: 3, y: 4, z: 10 }, ...extra];
  return {
    grid: setBlocks(
      mirror.grid,
      cells.map((cell) => ({ ...cell, block: COBBLE })),
    ),
    bounds: mirror.bounds,
    tileEntities,
  };
}

// Where the wall's upper front covers the ground the chest stands on, in world pixels.
const OVER_CHEST = { px: 3 * 16 + 8, py: -50 };

describe("the cutaway around the player (issue 164)", () => {
  test("a wall just south of us or of a cell beside us is thinned, the ground is not", () => {
    const cut = cutawayAt(walled(false).grid, 4, 3, 8);
    expect(cutOf(cut, 3, 4, 9)).toBe("thin");
    expect(cutOf(cut, 3, 4, 10)).toBe("thin");
    expect(cutOf(cut, 3, 4, 8)).toBeNull();
    expect(cutOf(cut, 1, 4, 9)).toBeNull();
    expect(cutOf(cut, 4, 7, 9)).toBeNull();
  });

  test("the use aim looks through the thinned wall at a chest behind it", () => {
    const w = walled(true);
    const cut = cutawayAt(w.grid, 4, 3, 8);
    // With no cutaway the wall is in the way.
    expect(pickAt(w, lookups, OVER_CHEST.px, OVER_CHEST.py)).toEqual({
      kind: "front",
      x: 3,
      y: 4,
      z: 10,
    });
    expect(pickAt(w, lookups, OVER_CHEST.px, OVER_CHEST.py, cut)).toEqual({
      kind: "top",
      x: 3,
      y: 3,
      z: 8,
    });
  });

  test("the break aim still takes the thinned wall, so it can be broken", () => {
    const w = walled(true);
    const cut = cutawayAt(w.grid, 4, 3, 8);
    expect(pickAt(w, lookups, OVER_CHEST.px, OVER_CHEST.py, cut, "break")).toEqual({
      kind: "front",
      x: 3,
      y: 4,
      z: 10,
    });
  });

  test("a roof over our head is hidden with what joins it, never another roof", () => {
    const w = walled(false, [
      { x: 4, y: 3, z: 11 },
      { x: 5, y: 3, z: 11 },
      { x: 5, y: 3, z: 12 },
      { x: 9, y: 3, z: 11 },
    ]);
    const cut = cutawayAt(w.grid, 4, 3, 8);
    expect(cutOf(cut, 4, 3, 11)).toBe("hide");
    expect(cutOf(cut, 5, 3, 12)).toBe("hide");
    expect(cutOf(cut, 9, 3, 11)).toBeNull();
    // Under open sky nothing is hidden.
    expect(cutawayAt(w.grid, 2, 4, 8).roof.size).toBe(0);
  });

  test("a hidden roof is never picked: the mouse reaches the floor under it", () => {
    // A roof three rows deep: its southern part is drawn over the floor we stand on.
    const roof = [4, 5, 6].map((y) => ({ x: 2, y, z: 11 }));
    const w = walled(false, roof);
    const cut = cutawayAt(w.grid, 2, 4, 8);
    const floor = { px: 2 * 16 + 8, py: 4 * 16 - 9 * 12 + 4 };
    expect(pickAt(w, lookups, floor.px, floor.py)).toMatchObject({ z: 11 });
    expect(pickAt(w, lookups, floor.px, floor.py, cut)).toEqual({
      kind: "top",
      x: 2,
      y: 4,
      z: 8,
    });
  });

  test("the facing aim does not care where the mouse rests", () => {
    // E uses pickInFront (issue 164): the cell beside us, whatever the pointer picks.
    const w = walled(true);
    expect(pickInFront(w, { x: 4.5, y: 3.5, h: 18 }, "left")).toEqual({
      kind: "top",
      x: 3,
      y: 3,
      z: 8,
    });
  });
});
