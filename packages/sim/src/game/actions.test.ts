import { describe, expect, test } from "vitest";
import { LAWN, World, stacks } from "../testing/game";
import { durabilityOf } from "./inventory";
import type { ItemStack } from "../world/tileEntities";

const LOG = { block: "block.heartwood_log", from: [2, 1, 9] } as const;
const axe = () => stacks("item.wood_axe");
const wornAxe = { item: "item.wood_axe", count: 1, inst: { durability: 0 } };

/** Ticks until the cell holds neither a block nor a tile entity. */
function ticksToBreak(world: World, who: string, x: number, y: number, z: number): number {
  expect(world.act(who, { type: "breakStart", x, y, z })).toBeUndefined();
  return world.ticksUntil(() => !world.block(x, y, z) && !world.entity(x, y, z), 500);
}

describe("breaking (6.4)", () => {
  test("an axe breaks a log in 1 s, a bare hand in 6 s (acceptance test 7)", () => {
    expect(ticksToBreak(World.of([LAWN, LOG]).join("a", 1.5, 1.5, axe()), "a", 2, 1, 9)).toBe(20);
    expect(ticksToBreak(World.of([LAWN, LOG]).join("a", 1.5, 1.5), "a", 2, 1, 9)).toBe(120);
  });

  test("a bare hand breaks leaves in 0.3 s with no penalty (acceptance test 7)", () => {
    const world = World.of([LAWN, { block: "block.heartwood_leaves", from: [2, 1, 9] }]);
    expect(ticksToBreak(world.join("a", 1.5, 1.5), "a", 2, 1, 9)).toBe(6);
  });

  test("the drop appears once, drifts to the breaker and is picked up", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, axe());
    ticksToBreak(world, "a", 2, 1, 9);
    expect(world.onGround("item.heartwood_log")).toBe(1);
    expect(durabilityOf(world.player("a").inventory[0])).toBe(119);
    expect(world.player("a").breaking).toBeNull();
    world.tick(10);
    expect(world.onGround("item.heartwood_log")).toBe(0);
    expect(world.has("a", "item.heartwood_log")).toBe(1);
  });

  test("two players on one log break it once, sooner, and each axe wears by 1", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, axe()).join("b", 3.5, 1.5, axe());
    world.act("b", { type: "breakStart", x: 2, y: 1, z: 9 });
    expect(ticksToBreak(world, "a", 2, 1, 9)).toBe(10);
    world.tick(20);
    const logs = world.has("a", "item.heartwood_log") + world.has("b", "item.heartwood_log");
    expect(logs + world.onGround("item.heartwood_log")).toBe(1);
    expect(durabilityOf(world.player("a").inventory[0])).toBe(119);
    expect(durabilityOf(world.player("b").inventory[0])).toBe(119);
  });

  test("a worn axe works like a bare hand and wears no further", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, [wornAxe]);
    expect(ticksToBreak(world, "a", 2, 1, 9)).toBe(120);
    expect(world.player("a").inventory[0]).toEqual(wornAxe);
  });

  test("progress is forgotten after 2 s untouched, and changing the held slot stops it", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, axe());
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(10);
    world.act("a", { type: "breakCancel" });
    world.tick(39);
    expect(world.zone.breaking.size).toBe(1);
    world.tick(1);
    expect(world.zone.breaking.size).toBe(0);

    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(5);
    expect(world.act("a", { type: "selectSlot", slot: 1 })).toBeUndefined();
    expect(world.player("a").breaking).toBeNull();
    expect(world.act("a", { type: "selectSlot", slot: 9 })).toBe("not_allowed");
  });

  test("the bedrock root and the bud cannot be broken (acceptance test 11)", () => {
    const world = World.of(
      [LAWN, { block: "block.bedrock_root", from: [2, 1, 9] }],
      [{ def: "te.azalea", at: [3, 1, 9] }],
    ).join("a", 1.5, 1.5);
    expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBe("not_allowed");
    expect(world.act("a", { type: "breakStart", x: 3, y: 1, z: 9 })).toBe("not_allowed");
    expect(world.act("a", { type: "breakStart", x: 3, y: 1, z: 8 })).toBe("supports_something");
    expect(world.act("a", { type: "breakStart", x: 2, y: 3, z: 9 })).toBe("wrong_target");
    expect(world.act("a", { type: "breakStart", x: 6, y: 4, z: 8 })).toBe("too_far");
  });

  test("a chest with items cannot be broken, an empty one gives itself back (acceptance test 10)", () => {
    const world = World.of([LAWN], [{ def: "te.wood_chest", at: [2, 1, 9] }]);
    world.join("a", 1.5, 1.5, [...axe(), ...stacks("item.twig", 3)]);
    world.act("a", { type: "interact", verb: "open", x: 2, y: 1, z: 9 });
    const twigs = { type: "moveItem", count: 3 } as const;
    world.act("a", { ...twigs, from: { c: "inv", slot: 1 }, to: { c: "container", slot: 4 } });
    expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBe("not_empty");

    world.act("a", { ...twigs, from: { c: "container", slot: 4 }, to: { c: "inv", slot: -1 } });
    expect(ticksToBreak(world, "a", 2, 1, 9)).toBe(10);
    expect(world.onGround("item.wood_chest")).toBe(1);
    world.tick();
    expect(world.player("a").open).toBeNull();
  });

  test("quick stack puts what the chest already holds into it, past the hotbar, and keeps what does not fit (issue 179)", () => {
    const world = World.of([LAWN], [{ def: "te.wood_chest", at: [2, 1, 9] }]);
    // Twigs on the hotbar and in the bag, dirt in the bag, fiber the chest never had.
    const bag = Array.from({ length: 36 }, () => null) as (ItemStack | null)[];
    bag[0] = { item: "item.twig", count: 5 };
    bag[10] = { item: "item.twig", count: 7 };
    bag[11] = { item: "item.fiber", count: 3 };
    bag[12] = { item: "item.dirt", count: 40 };
    world.join("a", 1.5, 1.5, bag);
    expect(world.act("a", { type: "stash" })).toBe("not_allowed");
    world.act("a", { type: "interact", verb: "open", x: 2, y: 1, z: 9 });
    expect(world.act("a", { type: "stash" })).toBe("missing_items");
    const put = { type: "moveItem", count: 1 } as const;
    world.act("a", { ...put, from: { c: "inv", slot: 10 }, to: { c: "container", slot: 0 } });
    world.act("a", { ...put, from: { c: "inv", slot: 12 }, to: { c: "container", slot: 1 } });

    expect(world.act("a", { type: "stash" })).toBeUndefined();
    const inv = world.player("a").inventory;
    // The hotbar's twigs stay; the bag's twigs and dirt went in; the fiber stayed.
    expect(inv[0]).toEqual({ item: "item.twig", count: 5 });
    expect(inv[10]).toBeNull();
    expect(inv[12]).toBeNull();
    expect(inv[11]).toEqual({ item: "item.fiber", count: 3 });
    const chest = world.entity(2, 1, 9)?.state.container?.slots ?? [];
    expect(chest[0]).toEqual({ item: "item.twig", count: 7 });
    expect(chest[1]).toEqual({ item: "item.dirt", count: 40 });

    // A full chest takes what fits and nothing is lost.
    const fullChest = chest.map((one, slot) => one ?? { item: "item.leaves", count: slot + 1 });
    const entity = world.entity(2, 1, 9);
    if (!entity) throw new Error("no chest");
    world.state = {
      ...world.state,
      zones: {
        home: {
          ...world.zone,
          tileEntities: new Map([
            ["2,1,9", { ...entity, state: { container: { slots: fullChest } } }],
          ]),
        },
      },
    };
    world.patch("a", {
      inventory: inv.map((one, slot) => (slot === 13 ? { item: "item.dirt", count: 99 } : one)),
    });
    expect(world.act("a", { type: "stash" })).toBeUndefined();
    const left = world.player("a").inventory[13]?.count ?? 0;
    const inChest = (world.entity(2, 1, 9)?.state.container?.slots ?? [])
      .filter((one) => one?.item === "item.dirt")
      .reduce((sum, one) => sum + (one?.count ?? 0), 0);
    expect(left + inChest).toBe(40 + 99);
    expect(inChest).toBe(99);
  });

  test("breaking the ground under a small plant pops the plant too", () => {
    const world = World.of([LAWN], [{ def: "te.sapling", at: [2, 1, 9] }]).join("a", 1.5, 1.5);
    ticksToBreak(world, "a", 2, 1, 8);
    expect(world.entity(2, 1, 9)).toBeUndefined();
    expect(world.onGround("item.sapling")).toBe(1);
    expect(world.onGround("item.dirt")).toBe(1);
    expect(world.zone.events).toEqual([]);
  });

  test("the block under a standing player can be dug out, and the player drops with it", () => {
    const world = World.of([LAWN, { block: "block.dirt", from: [0, 0, 7], to: [6, 4, 7] }]);
    world.join("a", 1.5, 1.5, stacks("item.wood_shovel"));
    ticksToBreak(world, "a", 1, 1, 8);
    expect(world.player("a").body.h).toBe(16);
  });
});

describe("placing (6.5)", () => {
  const place = (x: number, y: number, z: number, slot = 0) =>
    ({ type: "place", slot, x, y, z }) as const;

  test("refused out of reach, in a taken cell, in mid air, outside the bounds and inside a player (acceptance test 8)", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.dirt", 9)).join("b", 3.5, 1.5);
    expect(world.act("a", place(6, 4, 9))).toBe("too_far");
    expect(world.act("a", place(2, 1, 8))).toBe("blocked");
    expect(world.act("a", place(2, 1, 11))).toBe("no_support");
    expect(world.act("a", place(1, 1, 9))).toBe("blocked");
    expect(world.act("a", place(3, 1, 9))).toBe("blocked");
    expect(world.act("a", place(3, 1, 16))).toBe("out_of_bounds");
    expect(world.act("a", place(2, 1, 9, 5))).toBe("wrong_target");
    expect(world.has("a", "item.dirt")).toBe(9);

    const edge = World.of([{ block: "block.grass", from: [24, 0, 8], to: [25, 2, 8] }]);
    edge.join("a", 25.5, 1.5, stacks("item.dirt"));
    expect(edge.act("a", place(26, 1, 8))).toBe("out_of_bounds");
  });

  test("dirt placed in the void beside the island can be walked on (acceptance test 9)", () => {
    const world = World.of([LAWN]).join("a", 6.5, 1.5, stacks("item.dirt", 2));
    world.walk("a", 1, 0, 10);
    expect(world.player("a").body.x).toBeLessThan(7);
    expect(world.act("a", place(7, 1, 8))).toBeUndefined();
    expect(world.block(7, 1, 8)).toBe("block.dirt");
    expect(world.has("a", "item.dirt")).toBe(1);
    world.walk("a", 1, 0, 3);
    expect(world.player("a").body.x).toBeGreaterThan(7);
  });

  test("a sapling needs soil under it, seeds need farmland", () => {
    const world = World.of([LAWN, { block: "block.heartwood_planks", from: [3, 1, 8] }]);
    world.join("a", 1.5, 1.5, [...stacks("item.sapling", 2), ...stacks("item.turnip_seeds")]);
    expect(world.act("a", place(3, 1, 9))).toBe("wrong_target");
    expect(world.act("a", place(2, 1, 9, 1))).toBe("wrong_target");
    expect(world.act("a", place(2, 1, 10))).toBe("no_support");
    expect(world.act("a", place(2, 1, 9))).toBeUndefined();
    expect(world.entity(2, 1, 9)?.def).toBe("te.sapling");
    // 240 s, a quarter faster in spring (v0.2 spec, 5.8).
    expect(world.zone.events).toEqual([
      { atTick: 3840, key: "grow:2,1,9", kind: "grow", x: 2, y: 1, z: 9 },
    ]);
  });

  test("a chest cannot be placed on someone, a sapling can be planted at their feet", () => {
    const world = World.of([LAWN]);
    world.join("a", 1.5, 1.5, [...stacks("item.wood_chest"), ...stacks("item.sapling")]);
    expect(world.act("a", place(1, 1, 9))).toBe("blocked");
    expect(world.act("a", place(1, 1, 9, 1))).toBeUndefined();
  });
});

describe("crafting and repair (6.7)", () => {
  const bench = { def: "te.workbench", at: [2, 1, 9] } as const;
  const station = { x: 2, y: 1, z: 9 };

  test("a hand recipe takes exactly the inputs and gives exactly the outputs (acceptance test 13)", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.heartwood_log", 3));
    expect(world.act("a", { type: "craft", recipeId: "recipe.planks", count: 2 })).toBeUndefined();
    expect(world.has("a", "item.heartwood_log")).toBe(1);
    expect(world.has("a", "item.heartwood_planks")).toBe(8);

    const before = world.state;
    expect(world.act("a", { type: "craft", recipeId: "recipe.planks", count: 2 })).toBe(
      "missing_items",
    );
    expect(world.state).toBe(before);
    expect(world.act("a", { type: "craft", recipeId: "recipe.nope", count: 1 })).toBe(
      "wrong_target",
    );
    expect(world.act("a", { type: "craft", recipeId: "recipe.planks", count: 100 })).toBe(
      "not_allowed",
    );
  });

  test("a station recipe needs its station in reach and takes its time (acceptance test 15)", () => {
    const world = World.of([LAWN], [bench]);
    world.join("a", 1.5, 1.5, [...stacks("item.heartwood_planks", 6), ...stacks("item.twig", 4)]);
    const axeRecipe = { type: "craft", recipeId: "recipe.wood_axe", count: 1 } as const;
    expect(world.act("a", axeRecipe)).toBe("wrong_target");
    expect(world.act("a", { ...axeRecipe, station: { x: 3, y: 1, z: 9 } })).toBe("wrong_target");
    expect(world.act("a", { ...axeRecipe, station })).toBeUndefined();
    expect(world.has("a", "item.heartwood_planks")).toBe(3);
    expect(world.act("a", { ...axeRecipe, station })).toBe("busy");

    world.tick(39);
    expect(world.has("a", "item.wood_axe")).toBe(0);
    world.tick(1);
    expect(world.has("a", "item.wood_axe")).toBe(1);
    expect(world.player("a").activity).toBeNull();
    expect(world.player("a").inventory[2]).toEqual(stacks("item.wood_axe")[0]);
    expect(durabilityOf(world.player("a").inventory[2])).toBe(120);

    const far = World.of([LAWN], [bench]).join("a", 6.5, 4.5, stacks("item.heartwood_planks", 8));
    expect(far.act("a", { type: "craft", recipeId: "recipe.wood_chest", count: 1, station })).toBe(
      "too_far",
    );
  });

  test("refused when the outputs would not fit once the inputs are gone", () => {
    const world = World.of([LAWN]);
    world.join("a", 1.5, 1.5, [...stacks("item.wood_axe", 35), ...stacks("item.heartwood_log", 2)]);
    expect(world.act("a", { type: "craft", recipeId: "recipe.planks", count: 1 })).toBe(
      "inventory_full",
    );
    expect(world.has("a", "item.heartwood_log")).toBe(2);
    // Using up the whole stack frees its slot, so this one fits.
    expect(world.act("a", { type: "craft", recipeId: "recipe.planks", count: 2 })).toBeUndefined();
    expect(world.has("a", "item.heartwood_planks")).toBe(8);
  });

  test("a recipe with a loot table cannot be made from a list, and nothing is taken", () => {
    const sieve = { def: "te.sieve", at: [2, 1, 9] } as const;
    const world = World.of([LAWN], [sieve]);
    world.join("a", 1.5, 1.5, [...stacks("item.dirt", 4), ...stacks("item.string_mesh")]);
    const before = world.state;
    expect(
      world.act("a", { type: "craft", recipeId: "recipe.sieve_dirt_string", count: 1, station }),
    ).toBe("not_allowed");
    expect(world.state).toBe(before);
  });

  test("a machine's recipe cannot be made from a list either", () => {
    const kiln = { def: "te.kiln", at: [2, 1, 9] } as const;
    const world = World.of([LAWN], [kiln]);
    world.join("a", 1.5, 1.5, [...stacks("item.clay", 2), ...stacks("item.twig", 2)]);
    const before = world.state;
    // The kiln works by itself, so it offers no station to craft at.
    expect(world.act("a", { type: "craft", recipeId: "recipe.brick", count: 1, station })).toBe(
      "wrong_target",
    );
    expect(world.state).toBe(before);
  });

  test("a recipe that takes what buckets hold hands the buckets back empty", () => {
    const world = World.of([LAWN], [bench]);
    world.join("a", 1.5, 1.5, [
      ...stacks("item.clay_bucket_magma"),
      ...stacks("item.wood_bucket_water"),
      ...stacks("item.cobblestone", 4),
    ]);
    expect(
      world.act("a", { type: "craft", recipeId: "recipe.stone_spring", count: 1, station }),
    ).toBeUndefined();
    world.ticksUntil(() => world.player("a").activity === null, 200);
    expect(world.has("a", "item.stone_spring")).toBe(1);
    expect(world.has("a", "item.clay_bucket")).toBe(1);
    expect(world.has("a", "item.wood_bucket")).toBe(1);
    expect(
      world.has("a", "item.clay_bucket_magma") + world.has("a", "item.wood_bucket_water"),
    ).toBe(0);
    expect(world.has("a", "item.cobblestone")).toBe(0);
  });

  test("a craft still delivers when its player leaves part-way", () => {
    const world = World.of([LAWN], [bench]).join("a", 1.5, 1.5, stacks("item.heartwood_planks", 8));
    world.act("a", { type: "craft", recipeId: "recipe.wood_chest", count: 1, station });
    world.tick(10);
    expect(world.step({ type: "leave", profileId: "a" })).toBeUndefined();
    const left = world.events.find((event) => event.type === "left");
    expect(left?.type === "left" && left.player.inventory[0]).toEqual({
      item: "item.wood_chest",
      count: 1,
    });
    expect(left?.type === "left" && left.player.activity).toBeNull();
    expect(world.state.players.size).toBe(0);
    expect(world.zone.events).toEqual([]);
    expect(world.step({ type: "leave", profileId: "a" })).toBe("not_allowed");
  });

  test("repair takes planks, a quarter of 120 each, and refuses a tool that is whole (acceptance tests 16 and 102)", () => {
    const world = World.of([LAWN], [bench]);
    world.join("a", 1.5, 1.5, [wornAxe, ...stacks("item.wood_axe")]);
    const repair = { type: "repair", slot: 0, ...station } as const;
    expect(world.act("a", repair)).toBe("missing_items");
    world.join("b", 3.5, 1.5, [wornAxe, ...stacks("item.heartwood_planks", 5)]);
    expect(world.act("b", repair)).toBeUndefined();
    expect(durabilityOf(world.player("b").inventory[0])).toBe(120);
    expect(world.has("b", "item.heartwood_planks")).toBe(1);
    expect(world.act("b", repair)).toBe("not_allowed");
    expect(world.act("b", { ...repair, slot: 1 })).toBe("wrong_target");
    expect(world.act("b", { ...repair, x: 4 })).toBe("wrong_target");
  });
});

describe("farming (6.7)", () => {
  const use = (
    verb: "till" | "fill" | "water" | "harvest" | "deposit" | "collect",
    x: number,
    y: number,
    z = 8,
  ) => ({ type: "interact", verb, x, y, z }) as const;
  const WET = { block: "block.farmland_wet", from: [2, 1, 8] } as const;

  test("a hoe turns grass into farmland, which settles back to dirt after 300 s alone (acceptance test 20)", () => {
    const world = World.of([LAWN], [{ def: "te.tall_grass", at: [2, 1, 9] }]);
    world.join("a", 1.5, 1.5, [...stacks("item.wood_hoe"), ...stacks("item.turnip_seeds", 2)]);
    expect(world.act("a", use("till", 2, 1))).toBeUndefined();
    expect(world.block(2, 1, 8)).toBe("block.farmland");
    expect(world.entity(2, 1, 9)).toBeUndefined();
    expect(durabilityOf(world.player("a").inventory[0])).toBe(119);
    expect(world.act("a", use("till", 2, 1))).toBe("wrong_target");
    world.act("a", use("till", 3, 1));

    // One plot is planted, the other is left alone.
    world.act("a", { type: "place", slot: 1, x: 3, y: 1, z: 9 });
    world.tick(5999);
    expect(world.block(2, 1, 8)).toBe("block.farmland");
    world.tick(1);
    expect(world.block(2, 1, 8)).toBe("block.dirt");
    expect(world.block(3, 1, 8)).toBe("block.farmland");

    // Pulling the crop up starts the wait again.
    const seeds = () => world.onGround("item.turnip_seeds") + world.has("a", "item.turnip_seeds");
    const before = seeds();
    // The hoe in hand is a tool like any other, so the crop comes up in 2 ticks, not 4.
    expect(ticksToBreak(world, "a", 3, 1, 9)).toBe(2);
    // An unripe turnip gives its seed back.
    expect(seeds()).toBe(before + 1);
    world.tick(5999);
    expect(world.block(3, 1, 8)).toBe("block.farmland");
    world.tick(1);
    expect(world.block(3, 1, 8)).toBe("block.dirt");
  });

  test("a hoe does nothing under a block or with a worn head", () => {
    const world = World.of([LAWN, { block: "block.dirt", from: [2, 1, 9] }]);
    world.join("a", 1.5, 1.5, [{ item: "item.wood_hoe", count: 1, inst: { durability: 0 } }]);
    expect(world.act("a", use("till", 3, 1))).toBe("worn");
    world.join("b", 3.5, 1.5, stacks("item.wood_hoe"));
    expect(world.act("b", use("till", 2, 1))).toBe("blocked");
  });

  test("a bucket fills only from open sky, takes 2 s, waters 4 tiles, then is empty (acceptance test 26)", () => {
    const world = World.of([LAWN, { block: "block.farmland", from: [3, 0, 8], to: [6, 0, 8] }]);
    world.join("a", 5.5, 1.5, stacks("item.wood_bucket"));
    expect(world.act("a", use("fill", 5, 2))).toBe("wrong_target");
    expect(world.act("a", use("water", 5, 0))).toBe("wrong_target");
    expect(world.act("a", use("fill", 7, 1))).toBeUndefined();
    expect(world.act("a", use("fill", 7, 1))).toBe("busy");
    world.tick(39);
    expect(world.has("a", "item.wood_bucket")).toBe(1);
    world.tick(1);
    expect(world.player("a").inventory[0]).toEqual({
      item: "item.wood_bucket_water",
      count: 1,
      inst: { charges: 4 },
    });

    for (const x of [3, 4, 5]) expect(world.act("a", use("water", x, 0))).toBeUndefined();
    expect(world.act("a", use("water", 5, 0))).toBe("wrong_target");
    expect(world.player("a").inventory[0]?.inst).toEqual({ charges: 1 });
    expect(world.act("a", use("water", 6, 0))).toBeUndefined();
    expect(world.block(6, 0, 8)).toBe("block.farmland_wet");
    expect(world.player("a").inventory[0]).toEqual({ item: "item.wood_bucket", count: 1 });
  });

  test("a bucket moved out of its slot does not fill", () => {
    const world = World.of([LAWN]).join("a", 5.5, 1.5, stacks("item.wood_bucket"));
    world.act("a", use("fill", 7, 1));
    world.act("a", {
      type: "moveItem",
      from: { c: "inv", slot: 0 },
      to: { c: "inv", slot: 3 },
      count: 1,
    });
    world.tick(40);
    expect(world.has("a", "item.wood_bucket")).toBe(1);
    expect(world.player("a").activity).toBeNull();
  });

  test("a turnip grows only on wet ground, dries it, and drinks at once when thirsty (acceptance test 19)", () => {
    const world = World.of([LAWN, WET]);
    const water = { item: "item.wood_bucket_water", count: 1, inst: { charges: 4 } };
    world.join("a", 1.5, 1.5, [...stacks("item.turnip_seeds"), water]);
    world.act("a", { type: "place", slot: 0, x: 2, y: 1, z: 9 });
    world.act("a", { type: "selectSlot", slot: 1 });
    const stage = () => world.entity(2, 1, 9)?.state.growable;

    world.tick(2399);
    expect(stage()).toEqual({ stage: 1, thirsty: false });
    world.tick(1);
    expect(stage()).toEqual({ stage: 2, thirsty: false });
    expect(world.block(2, 1, 8)).toBe("block.farmland");

    world.tick(2400);
    expect(stage()).toMatchObject({ stage: 2, thirsty: true });
    world.tick(5000);
    expect(stage()).toMatchObject({ stage: 2, thirsty: true });
    expect(world.act("a", use("harvest", 2, 1, 9))).toBe("wrong_target");

    expect(world.act("a", use("water", 2, 1))).toBeUndefined();
    expect(stage()).toMatchObject({ stage: 3, thirsty: false });
    expect(world.block(2, 1, 8)).toBe("block.farmland");
    world.act("a", use("water", 2, 1));
    expect(world.block(2, 1, 8)).toBe("block.farmland_wet");
    world.tick(2400);
    expect(stage()).toMatchObject({ stage: 4, thirsty: false });
    // Ripe: it stops growing and the ground has nothing waiting on it.
    expect(world.zone.events).toEqual([]);

    expect(world.act("a", use("harvest", 2, 1, 9))).toBeUndefined();
    expect(world.entity(2, 1, 9)).toBeUndefined();
    expect(world.has("a", "item.turnip")).toBe(1);
    expect([1, 2]).toContain(world.has("a", "item.turnip_seeds"));
    expect(world.zone.events.map((event) => event.key)).toEqual(["idle:2,1,8"]);
  });

  test("breaking a ripe crop is a harvest too", () => {
    const world = World.of([LAWN, WET], [{ def: "te.crop_turnip", at: [2, 1, 9] }]);
    const crop = world.entity(2, 1, 9);
    if (!crop) throw new Error("no crop");
    const ripe = { ...crop, state: { growable: { stage: 4, thirsty: false } } };
    world.state = {
      ...world.state,
      zones: { home: { ...world.zone, tileEntities: new Map([["2,1,9", ripe]]) } },
    };
    world.join("a", 1.5, 1.5);
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(4);
    expect(world.has("a", "item.turnip")).toBe(1);
    expect(world.zone.drops).toEqual([]);
  });

  test("8 compost units make exactly 1 dirt after 10 s (acceptance test 21)", () => {
    const world = World.of([LAWN], [{ def: "te.compost_barrel", at: [2, 1, 9] }]);
    world.join("a", 1.5, 1.5, [
      ...stacks("item.leaves", 7),
      ...stacks("item.sapling", 3),
      ...stacks("item.twig", 5),
      ...stacks("item.rope"),
      ...stacks("item.wood_axe"),
    ]);
    const barrel = () => world.entity(2, 1, 9)?.state.accumulator;
    expect(world.act("a", use("deposit", 2, 1, 9))).toBeUndefined();
    expect(barrel()).toEqual({ units: 7, readyAtTick: null, output: null });
    expect(world.has("a", "item.leaves")).toBe(0);

    // A sapling is worth 2 and does not fit in the last unit. Rope is not compost.
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", use("deposit", 2, 1, 9))).toBe("not_empty");
    world.act("a", { type: "selectSlot", slot: 3 });
    expect(world.act("a", use("deposit", 2, 1, 9))).toBe("wrong_target");
    world.act("a", { type: "selectSlot", slot: 2 });
    expect(world.act("a", use("deposit", 2, 1, 9))).toBeUndefined();
    expect(world.has("a", "item.twig")).toBe(4);
    expect(barrel()).toEqual({ units: 8, readyAtTick: 200, output: null });
    expect(world.act("a", use("deposit", 2, 1, 9))).toBe("not_empty");
    expect(world.act("a", use("collect", 2, 1, 9))).toBe("wrong_target");

    world.tick(199);
    expect(barrel()?.output).toBeNull();
    world.tick(1);
    expect(barrel()).toEqual({
      units: 0,
      readyAtTick: null,
      output: { item: "item.dirt", count: 1 },
    });
    expect(world.act("a", use("deposit", 2, 1, 9))).toBe("not_empty");

    // The barrel cannot be picked up while its dirt is waiting.
    world.act("a", { type: "selectSlot", slot: 4 });
    expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBe("not_empty");
    expect(world.act("a", use("collect", 2, 1, 9))).toBeUndefined();
    expect(world.has("a", "item.dirt")).toBe(1);
    expect(barrel()).toEqual({ units: 0, readyAtTick: null, output: null });
    expect(ticksToBreak(world, "a", 2, 1, 9)).toBe(10);
  });
});
