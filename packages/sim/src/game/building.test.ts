import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World, stacks } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { strokeCells } from "./building";
import type { GameEvent } from "./state";

/**
 * Build mode (docs/24-milestone-v0.3-spec.md, 6.12, acceptance tests 137 and
 * 138). The lawn is grass at layer 8, so strokes lie on layer 9, and the
 * player stands at (1.5, 1.5).
 */

const PLANKS = "item.heartwood_planks";
const PLANK_BLOCK = "block.heartwood_planks";
const one = (item: string, count = 1): ItemStack => ({ item, count });

function lawn(items: readonly (ItemStack | null)[]): World {
  const world = World.of([LAWN], [], { seed: 5 });
  world.join("a", 1.5, 1.5, items);
  return world;
}

const line = (from: [number, number, number], to: [number, number, number]) => ({
  type: "buildLine" as const,
  from: { x: from[0], y: from[1], z: from[2] },
  to: { x: to[0], y: to[1], z: to[2] },
  shape: "line" as const,
  slot: 0,
});

function built(world: World) {
  return world.events.filter(
    (event): event is Extract<GameEvent, { type: "built" }> => event.type === "built",
  );
}

describe("strokes (test 137)", () => {
  test("a line runs cell by cell in any direction, and a rectangle row by row from its corner", () => {
    expect(strokeCells({ x: 0, y: 0, z: 9 }, { x: 3, y: 0, z: 9 }, "line")).toEqual([
      { x: 0, y: 0, z: 9 },
      { x: 1, y: 0, z: 9 },
      { x: 2, y: 0, z: 9 },
      { x: 3, y: 0, z: 9 },
    ]);
    // Up a column, and backwards.
    expect(strokeCells({ x: 1, y: 1, z: 11 }, { x: 1, y: 1, z: 9 }, "line")).toHaveLength(3);
    expect(strokeCells({ x: 2, y: 2, z: 9 }, { x: 1, y: 1, z: 9 }, "rect")).toEqual([
      { x: 2, y: 2, z: 9 },
      { x: 1, y: 2, z: 9 },
      { x: 2, y: 1, z: 9 },
      { x: 1, y: 1, z: 9 },
    ]);
    // A rectangle lies on one layer.
    expect(strokeCells({ x: 0, y: 0, z: 9 }, { x: 1, y: 1, z: 10 }, "rect")).toBeNull();
  });

  test("a line places a block in every cell, each checked as a plain place", () => {
    const world = lawn(stacks(PLANKS, 10));
    expect(world.act("a", line([2, 3, 9], [5, 3, 9]))).toBeUndefined();
    for (let x = 2; x <= 5; x++) expect(world.block(x, 3, 9)).toBe(PLANK_BLOCK);
    expect(world.player("a").inventory[0]).toEqual(one(PLANKS, 6));
    expect(built(world).at(-1)).toMatchObject({ placed: 4, skipped: [] });
  });

  test("it places as many as the player holds, and says what it skipped and why", () => {
    const world = lawn([one(PLANKS, 2), null, one(PLANKS, 1)]);
    // A cell already taken, then more cells than planks. The second stack carries on.
    world.act("a", { type: "place", slot: 0, x: 3, y: 3, z: 9 });
    expect(world.act("a", line([2, 3, 9], [5, 3, 9]))).toBeUndefined();
    expect(world.block(2, 3, 9)).toBe(PLANK_BLOCK);
    expect(world.block(4, 3, 9)).toBe(PLANK_BLOCK);
    expect(world.block(5, 3, 9)).toBeUndefined();
    expect(built(world).at(-1)).toEqual({
      type: "built",
      profileId: "a",
      placed: 2,
      skipped: [
        { x: 3, y: 3, z: 9, reason: "blocked" },
        { x: 5, y: 3, z: 9, reason: "missing_items" },
      ],
    });
    expect(world.player("a").inventory.filter(Boolean)).toEqual([]);
  });

  test("reach is measured from anywhere the player stood lately", () => {
    const far = line([5, 0, 9], [6, 0, 9]);
    const alone = World.of([LAWN], [], { seed: 5 }).join("a", 0.5, 3.5, stacks(PLANKS, 4));
    expect(alone.act("a", far)).toBe("too_far");
    expect(alone.block(5, 0, 9)).toBeUndefined();

    const walked = World.of([LAWN], [], { seed: 5 }).join("a", 0.5, 3.5, stacks(PLANKS, 4));
    const trail = [{ x: 4.5, y: 1.5, h: 18 }];
    expect(walked.act("a", { ...far, reachFrom: trail })).toBeUndefined();
    expect(walked.block(6, 0, 9)).toBe(PLANK_BLOCK);
  });

  test("a rectangle fills its cells, and a stroke too big or across layers is refused", () => {
    const world = lawn(stacks(PLANKS, 20));
    expect(world.act("a", { ...line([2, 2, 9], [4, 3, 9]), shape: "rect" })).toBeUndefined();
    expect(built(world).at(-1)?.placed).toBe(6);
    expect(world.act("a", { ...line([0, 0, 9], [1, 1, 10]), shape: "rect" })).toBe("wrong_target");
    const max = balance.buildMode.maxPerStroke;
    expect(world.act("a", { ...line([0, 0, 9], [max, 0, 9]) })).toBe("not_allowed");
    // Something that places nothing is refused before any cell is tried.
    const empty = lawn([one("item.stick", 5)]);
    expect(empty.act("a", line([2, 3, 9], [3, 3, 9]))).toBe("wrong_target");
  });
});

describe("undo (test 138)", () => {
  test("undo takes back the newest placements, one at a time, into the bag", () => {
    const world = lawn(stacks(PLANKS, 5));
    world.act("a", { type: "place", slot: 0, x: 2, y: 3, z: 9 });
    world.act("a", line([3, 3, 9], [4, 3, 9]));
    expect(world.player("a").placed.map((done) => done.x)).toEqual([2, 3, 4]);

    expect(world.act("a", { type: "undoPlace" })).toBeUndefined();
    expect(world.block(4, 3, 9)).toBeUndefined();
    expect(world.block(3, 3, 9)).toBe(PLANK_BLOCK);
    expect(world.player("a").inventory[0]).toEqual(one(PLANKS, 3));

    world.act("a", { type: "undoPlace" });
    world.act("a", { type: "undoPlace" });
    expect(world.player("a").inventory[0]).toEqual(one(PLANKS, 5));
    expect(world.act("a", { type: "undoPlace" })).toBe("nothing_to_undo");
  });

  test("the list keeps the last undoDepth placements", () => {
    const depth = balance.buildMode.undoDepth;
    const world = lawn(stacks(PLANKS, 64));
    world.act("a", { ...line([0, 0, 9], [4, 4, 9]), shape: "rect" });
    expect(world.player("a").placed).toHaveLength(depth);
  });

  test("a cell changed since by anyone is never undone, even with the same block back", () => {
    const world = lawn(stacks(PLANKS, 5));
    world.join("b", 2.5, 2.5, stacks(PLANKS, 5));
    world.act("a", { type: "place", slot: 0, x: 3, y: 3, z: 9 });
    world.tick();
    // Friend b breaks it and puts the same plank back.
    world.act("b", { type: "breakStart", x: 3, y: 3, z: 9 });
    for (let i = 0; i < 400 && world.block(3, 3, 9) !== undefined; i++) world.tick();
    expect(world.block(3, 3, 9)).toBeUndefined();
    world.act("b", { type: "place", slot: 0, x: 3, y: 3, z: 9 });
    world.tick();

    expect(world.act("a", { type: "undoPlace" })).toBe("nothing_to_undo");
    expect(world.block(3, 3, 9)).toBe(PLANK_BLOCK);
    // b can still take back their own.
    expect(world.act("b", { type: "undoPlace" })).toBeUndefined();
  });

  test("a chest comes back while empty, and is kept while it holds something", () => {
    const world = lawn([one("item.wood_chest"), one("item.stick", 3)]);
    world.act("a", { type: "place", slot: 0, x: 3, y: 2, z: 9 });
    world.act("a", { type: "interact", verb: "open", x: 3, y: 2, z: 9 });
    world.act("a", {
      type: "moveItem",
      from: { c: "inv", slot: 1 },
      to: { c: "container", slot: 0 },
      count: 1,
    });
    expect(world.act("a", { type: "undoPlace" })).toBe("not_empty");
    expect(world.entity(3, 2, 9)?.def).toBe("te.wood_chest");

    // Emptied again, it is as it was placed, and undo takes it back.
    world.act("a", {
      type: "moveItem",
      from: { c: "container", slot: 0 },
      to: { c: "inv", slot: 5 },
      count: 1,
    });
    expect(world.act("a", { type: "undoPlace" })).toBeUndefined();
    expect(world.entity(3, 2, 9)).toBeUndefined();
    expect(world.player("a").inventory.find((s) => s?.item === "item.wood_chest")).toBeTruthy();
  });

  test("a plank with a chest standing on it is refused", () => {
    const world = lawn([one(PLANKS, 1), one("item.wood_chest")]);
    world.act("a", { type: "place", slot: 0, x: 3, y: 3, z: 9 });
    world.join("b", 2.5, 2.5, [one("item.wood_chest")]);
    world.act("b", { type: "place", slot: 0, x: 3, y: 3, z: 10 });
    world.tick();
    expect(world.act("a", { type: "undoPlace" })).toBe("supports_something");
    expect(world.block(3, 3, 9)).toBe(PLANK_BLOCK);
  });
});
