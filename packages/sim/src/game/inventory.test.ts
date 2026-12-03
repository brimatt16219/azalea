import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import { addStack, addStacks, emptySlots, hasRoomFor, takeWhere } from "./inventory";

const item = defs.item;

describe("adding items (acceptance test 12)", () => {
  test("fills matching stacks first, lowest slot first, then the first empty slot", () => {
    const slots = emptySlots(4);
    slots[1] = { item: "item.twig", count: 98 };
    slots[3] = { item: "item.twig", count: 10 };
    const result = addStack(slots, { item: "item.twig", count: 100 }, item);
    expect(result.left).toBe(0);
    expect(result.slots).toEqual([
      { item: "item.twig", count: 10 },
      { item: "item.twig", count: 99 },
      null,
      { item: "item.twig", count: 99 },
    ]);
    // The array passed in is untouched.
    expect(slots[0]).toBeNull();
  });

  test("tools never stack", () => {
    const result = addStacks(emptySlots(3), stacks("item.wood_axe", 2), item);
    expect(result.slots).toEqual([
      { item: "item.wood_axe", count: 1, inst: { durability: 120 } },
      { item: "item.wood_axe", count: 1, inst: { durability: 120 } },
      null,
    ]);
  });

  test("36 full slots refuse more, and say how much was left over", () => {
    const full = addStacks(emptySlots(36), stacks("item.wood_axe", 36), item).slots;
    expect(hasRoomFor(full, { item: "item.twig", count: 1 }, item)).toBe(false);
    const result = addStack(full, { item: "item.twig", count: 5 }, item);
    expect(result.left).toBe(5);
    expect(result.slots).toBe(full);

    const nearly = full.slice();
    nearly[7] = { item: "item.twig", count: 97 };
    expect(addStack(nearly, { item: "item.twig", count: 5 }, item).left).toBe(3);
  });

  test("taking is all or nothing", () => {
    const slots = addStacks(emptySlots(4), stacks("item.twig", 5), item).slots;
    expect(takeWhere(slots, (id) => id === "item.twig", 6)).toBeNull();
    expect(takeWhere(slots, (id) => id === "item.twig", 5)).toEqual([null, null, null, null]);
  });
});

describe("moving and dropping items (6.6)", () => {
  const chest = { def: "te.wood_chest", at: [2, 1, 9] } as const;
  const inv = (slot: number) => ({ c: "inv", slot }) as const;
  const box = (slot: number) => ({ c: "container", slot }) as const;

  test("a chest must be open, and closes when its player walks away", () => {
    const world = World.of([LAWN], [chest]).join("a", 1.5, 3.5, stacks("item.twig", 5));
    const move = { type: "moveItem", from: inv(0), to: box(-1), count: 5 } as const;
    expect(world.act("a", move)).toBe("not_allowed");
    expect(world.act("a", { type: "interact", verb: "open", x: 2, y: 1, z: 9 })).toBeUndefined();
    expect(world.act("a", move)).toBeUndefined();
    expect(world.entity(2, 1, 9)?.state.container?.slots[0]).toEqual({
      item: "item.twig",
      count: 5,
    });
    expect(world.has("a", "item.twig")).toBe(0);

    world.walk("a", 1, 0, 15).walk("a", 0, 1, 5).tick();
    expect(world.player("a").body.x).toBeGreaterThan(6);
    expect(world.player("a").open).toBeNull();
    expect(world.events.some((event) => event.type === "containerClosed")).toBe(true);
  });

  test("slot -1 merges into matching stacks, then uses an empty slot (acceptance test 17)", () => {
    const world = World.of([LAWN], [chest]).join("a", 1.5, 1.5, [
      { item: "item.twig", count: 90 },
      { item: "item.fiber", count: 3 },
      { item: "item.twig", count: 30 },
    ]);
    world.act("a", { type: "interact", verb: "open", x: 2, y: 1, z: 9 });
    world.act("a", { type: "moveItem", from: inv(2), to: box(-1), count: 30 });
    expect(
      world.act("a", { type: "moveItem", from: box(0), to: inv(-1), count: 30 }),
    ).toBeUndefined();
    expect(world.player("a").inventory.slice(0, 3)).toEqual([
      { item: "item.twig", count: 99 },
      { item: "item.fiber", count: 3 },
      { item: "item.twig", count: 21 },
    ]);
  });

  test("same items merge up to the stack size, different whole stacks swap, the rest is refused", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [
      { item: "item.twig", count: 90 },
      { item: "item.twig", count: 30 },
      { item: "item.fiber", count: 3 },
    ]);
    expect(
      world.act("a", { type: "moveItem", from: inv(1), to: inv(0), count: 30 }),
    ).toBeUndefined();
    expect(world.player("a").inventory.slice(0, 2)).toEqual([
      { item: "item.twig", count: 99 },
      { item: "item.twig", count: 21 },
    ]);
    expect(world.act("a", { type: "moveItem", from: inv(1), to: inv(0), count: 1 })).toBe(
      "inventory_full",
    );
    expect(world.act("a", { type: "moveItem", from: inv(1), to: inv(2), count: 5 })).toBe(
      "not_allowed",
    );
    expect(
      world.act("a", { type: "moveItem", from: inv(1), to: inv(2), count: 21 }),
    ).toBeUndefined();
    expect(world.player("a").inventory.slice(1, 3)).toEqual([
      { item: "item.fiber", count: 3 },
      { item: "item.twig", count: 21 },
    ]);
    expect(world.act("a", { type: "moveItem", from: inv(5), to: inv(6), count: 1 })).toBe(
      "missing_items",
    );
    expect(world.act("a", { type: "moveItem", from: inv(0), to: inv(36), count: 1 })).toBe(
      "not_allowed",
    );
  });

  test("a dropped item waits 2 s before it can come back to the one who dropped it", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.twig", 5));
    expect(world.act("a", { type: "dropItem", slot: 0, count: 6 })).toBe("missing_items");
    expect(world.act("a", { type: "dropItem", slot: 0, count: 2 })).toBeUndefined();
    world.tick(39);
    expect(world.onGround("item.twig")).toBe(2);
    expect(world.has("a", "item.twig")).toBe(3);
    world.tick(1);
    expect(world.onGround("item.twig")).toBe(0);
    expect(world.has("a", "item.twig")).toBe(5);
    expect(world.state.zones[HOME]?.drops).toEqual([]);
  });
});
