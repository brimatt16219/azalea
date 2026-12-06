import { balance } from "@azalea/content";
import { cellKey, setBlocks } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { homeMirror } from "../testing/world";
import { cellOnLayer, hotbarSlotOf, pickedItem, strokePreview } from "./buildMode";
import { topPy } from "./strips";

/** Build mode on the client (docs/24-milestone-v0.3-spec.md, 11.2). */
describe("build mode helpers", () => {
  test("a point of the world lands in the cell of the stroke's layer whose floor it is over", () => {
    // The ground of (3, 4) is the top of layer 8, which starts at topPy(4, 8).
    const py = topPy(4, 8) + 5;
    expect(cellOnLayer(3 * 16 + 2, py, 9)).toEqual({ x: 3, y: 4, z: 9 });
    // A layer up, floors sit 12 pixels higher, so the same point is over the row below.
    expect(cellOnLayer(3 * 16 + 2, py, 10)).toEqual({ x: 3, y: 5, z: 10 });
  });

  test("a preview stays on its first layer and is cut to the most a stroke may place", () => {
    const from = { x: 0, y: 0, z: 9 };
    expect(strokePreview(from, { x: 2, y: 0, z: 11 }, "line")).toEqual([
      { x: 0, y: 0, z: 9 },
      { x: 1, y: 0, z: 9 },
      { x: 2, y: 0, z: 9 },
    ]);
    expect(strokePreview(from, { x: 1, y: 1, z: 9 }, "rect")).toHaveLength(4);
    expect(strokePreview(from, { x: 5, y: 5, z: 9 }, "single")).toEqual([from]);
    const max = balance.buildMode.maxPerStroke;
    expect(strokePreview(from, { x: 20, y: 20, z: 9 }, "rect")).toHaveLength(max);
  });

  test("pick finds what places the block aimed at, with the way it faces", () => {
    const mirror = homeMirror();
    const stairs = lookups.blockTable.numberOf("block.plank_stairs@e");
    const world = {
      grid: setBlocks(mirror.grid, [{ x: 3, y: 3, z: 9, block: stairs }]),
      tileEntities: mirror.tileEntities,
    };
    expect(pickedItem(world, lookups, { x: 3, y: 3, z: 9 })).toEqual({
      item: "item.plank_stairs",
      facing: "e",
    });
    // Open air holds nothing to pick.
    expect(pickedItem(world, lookups, { x: 3, y: 3, z: 14 })).toBeNull();

    const chest = new Map(world.tileEntities);
    chest.set(cellKey(4, 3, 9), { def: "te.wood_chest", x: 4, y: 3, z: 9, state: {} });
    expect(pickedItem({ ...world, tileEntities: chest }, lookups, { x: 4, y: 3, z: 9 })).toEqual({
      item: "item.wood_chest",
      facing: null,
    });
  });

  test("the hotbar slot of an item, or -1 when it is only in the bag", () => {
    const hotbar = balance.inventory.hotbarSlots;
    const bag = Array.from({ length: hotbar + 2 }, () => null as { item: string } | null);
    bag[2] = { item: "item.twig" };
    bag[hotbar] = { item: "item.heartwood_planks" };
    expect(hotbarSlotOf(bag, "item.twig")).toBe(2);
    expect(hotbarSlotOf(bag, "item.heartwood_planks")).toBe(-1);
  });
});
