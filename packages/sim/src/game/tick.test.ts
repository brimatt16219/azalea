import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Balance } from "../context";
import { createRng, type Rng } from "../rng";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import { forEachBlock } from "../world/grid";
import { Draft } from "./draft";
import type { Drop, GameState } from "./state";

function countBlocks(world: World, id: string): number {
  let count = 0;
  forEachBlock(world.zone.grid, (_x, _y, _z, block) => {
    if (defs.blockTable.idOf(block) === id) count += 1;
  });
  return count;
}

function countEntities(world: World, def: string): number {
  return [...world.zone.tileEntities.values()].filter((entity) => entity.def === def).length;
}

/** The balance table with some rule values swapped. */
function withRules(rules: Partial<Balance["rules"]>): Balance {
  return { ...balance, rules: { ...balance.rules, ...rules } };
}

describe("scheduled events (6.1)", () => {
  test("run in time order, then in the order they were added. A key is unique and can be cancelled", () => {
    const world = World.of([LAWN]);
    const draft = new Draft(world.state, world.ctx, 0);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no zone");
    zone.schedule({ atTick: 5, key: "b", kind: "idle" });
    zone.schedule({ atTick: 3, key: "a", kind: "idle" });
    zone.schedule({ atTick: 5, key: "c", kind: "idle" });
    zone.schedule({ atTick: 5, key: "d", kind: "idle" });
    zone.schedule({ atTick: 5, key: "b", kind: "grow" });
    zone.cancel("c");
    expect(zone.events.map((event) => event.key)).toEqual(["a", "d", "b"]);
    expect(zone.takeDueEvent()).toBeUndefined();
    // The world the draft was made from has not changed.
    expect(world.zone.events).toEqual([]);
    expect(draft.finish().zones[HOME]?.events).toHaveLength(3);
  });

  test("a tick changes nothing in the state it was given", () => {
    const world = World.starter().join("a", 2.5, 4.5, stacks("item.wood_axe"));
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    const before = world.state;
    const twin = World.starter().join("a", 2.5, 4.5, stacks("item.wood_axe"));
    twin.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(30);
    expect(world.state).not.toBe(before);
    expect(world.block(2, 1, 9)).toBeUndefined();
    expect(before).toEqual(twin.state);
  });
});

describe("trees and leaves (6.8)", () => {
  test("a sapling becomes a whole tree after 240 s, 192 s in spring (acceptance test 18)", () => {
    const world = World.of([LAWN], [{ def: "te.sapling", at: [3, 2, 9] }]);
    world.join("a", 0.5, 4.5, stacks("item.sapling"));
    // Planted by hand, so its timer starts like any other.
    world.act("a", { type: "place", slot: 0, x: 3, y: 2, z: 9 });
    expect(world.act("a", { type: "place", slot: 0, x: 2, y: 2, z: 9 })).toBeUndefined();
    world.tick(3839);
    expect(world.entity(2, 2, 9)?.def).toBe("te.sapling");
    world.tick(1);
    expect(world.entity(2, 2, 9)).toBeUndefined();
    expect(countBlocks(world, "block.heartwood_log")).toBe(3);
    expect(countBlocks(world, "block.heartwood_leaves")).toBe(13);
    expect(world.block(2, 2, 11)).toBe("block.heartwood_log");
    expect(world.block(2, 2, 12)).toBe("block.heartwood_leaves");
    expect(world.block(1, 1, 11)).toBe("block.heartwood_leaves");
  });

  test("a resource tree grows under its own leaves and counts as one of its kind", () => {
    const world = World.of([LAWN]).join("a", 0.5, 4.5, stacks("item.sapling_claybark"));
    expect(world.act("a", { type: "place", slot: 0, x: 2, y: 2, z: 9 })).toBeUndefined();
    world.tick(600 * 20);
    expect(countBlocks(world, "block.heartwood_log")).toBe(3);
    expect(countBlocks(world, "block.claybark_leaves")).toBe(13);
    // One tree: counted once in all, once as its species and once as a resource tree.
    expect(world.state.counters).toMatchObject({
      grown: 1,
      "grown:species.claybark": 1,
      "grown:resource_tree": 1,
    });
    // Its leaves have no trunk rule: they stay when the logs are gone.
    world.tick(60 * 20);
    expect(countBlocks(world, "block.claybark_leaves")).toBe(13);
  });

  test("it waits while something is in the way, then grows once that is gone", () => {
    const world = World.of([LAWN, { block: "block.heartwood_planks", from: [3, 2, 11] }]);
    world.join("a", 2.5, 4.5, [...stacks("item.sapling"), ...stacks("item.wood_axe")]);
    world.act("a", { type: "place", slot: 0, x: 2, y: 2, z: 9 });
    world.tick(4800 + 1200);
    expect(world.entity(2, 2, 9)?.def).toBe("te.sapling");
    expect(countBlocks(world, "block.heartwood_log")).toBe(0);

    world.act("a", { type: "selectSlot", slot: 1 });
    world.act("a", { type: "breakStart", x: 3, y: 2, z: 11 });
    world.tick(1200);
    expect(world.entity(2, 2, 9)).toBeUndefined();
    expect(countBlocks(world, "block.heartwood_log")).toBe(3);
  });

  test("a player standing on the sapling holds it back", () => {
    const world = World.of([LAWN]).join("a", 2.5, 2.5, stacks("item.sapling"));
    world.act("a", { type: "place", slot: 0, x: 2, y: 2, z: 9 });
    world.tick(4800);
    expect(countBlocks(world, "block.heartwood_log")).toBe(0);
    world.walk("a", 0, 1, 5).tick(1200);
    expect(countBlocks(world, "block.heartwood_log")).toBe(3);
  });

  function chopStarterTree(world: World): void {
    for (const z of [9, 10, 11]) {
      world.act("a", { type: "breakStart", x: 2, y: 1, z });
      world.tick(20);
      expect(world.block(2, 1, z)).toBeUndefined();
    }
  }

  test("leaves with no log near are gone within 40 s of the last log (acceptance test 23)", () => {
    const world = World.starter().join("a", 2.5, 4.5, stacks("item.wood_axe"));
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(20);
    // The other two logs still hold every leaf.
    expect(world.zone.events.filter((event) => event.kind === "leafDecay")).toEqual([]);
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 10 });
    world.tick(20);
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 11 });
    world.tick(20);

    const waits = world.zone.events.filter((event) => event.kind === "leafDecay");
    expect(waits).toHaveLength(13);
    for (const event of waits) {
      expect(event.atTick - world.state.tick).toBeGreaterThanOrEqual(400);
      expect(event.atTick - world.state.tick).toBeLessThanOrEqual(800);
    }
    world.tick(399);
    expect(countBlocks(world, "block.heartwood_leaves")).toBe(13);
    world.tick(401);
    expect(countBlocks(world, "block.heartwood_leaves")).toBe(0);
    // Every leaf gave a leaf, and 13 leaves are sure to give a sapling.
    expect(world.onGround("item.leaves") + world.has("a", "item.leaves")).toBe(13);
    expect(world.onGround("item.sapling") + world.has("a", "item.sapling")).toBeGreaterThanOrEqual(
      1,
    );
  });

  test("leaves near another trunk stay", () => {
    const world = World.starter().join("a", 2.5, 4.5, [
      ...stacks("item.wood_axe"),
      ...stacks("item.heartwood_log"),
    ]);
    expect(world.act("a", { type: "place", slot: 1, x: 4, y: 3, z: 9 })).toBeUndefined();
    chopStarterTree(world);
    world.tick(1000);
    expect(countBlocks(world, "block.heartwood_leaves")).toBe(13);
  });

  test("a log put back in time saves the leaves that were fading", () => {
    const world = World.starter().join("a", 2.5, 4.5, [
      ...stacks("item.wood_axe"),
      ...stacks("item.heartwood_log"),
    ]);
    chopStarterTree(world);
    world.tick(60);
    expect(world.zone.events.filter((event) => event.kind === "leafDecay")).toHaveLength(13);
    expect(world.act("a", { type: "place", slot: 1, x: 2, y: 1, z: 9 })).toBeUndefined();
    world.tick(1000);
    expect(countBlocks(world, "block.heartwood_leaves")).toBe(13);
  });
});

describe("grass (acceptance test 22)", () => {
  test("grass spreads only to dirt with air above and grass beside it, one block per pass", () => {
    const world = World.of(
      [
        { block: "block.grass", from: [0, 0, 8] },
        { block: "block.dirt", from: [1, 0, 8], to: [2, 0, 8] },
        // Too far from any grass.
        { block: "block.dirt", from: [5, 0, 8] },
        // Covered by a block, and covered by a chest.
        { block: "block.dirt", from: [0, 1, 8] },
        { block: "block.heartwood_planks", from: [0, 1, 9] },
        { block: "block.dirt", from: [0, -1, 8] },
        // Below the grass, not beside it.
        { block: "block.dirt", from: [0, 0, 7], to: [1, 0, 7] },
      ],
      [{ def: "te.wood_chest", at: [0, -1, 9] }],
      { rules: true, balance: withRules({ grassSpreadChance: 1 }) },
    );
    world.tick(1200); // the rule runs a tick past the minute (ruleEvents)
    expect(countBlocks(world, "block.grass")).toBe(1);
    world.tick(1);
    expect(world.block(1, 0, 8)).toBe("block.grass");
    expect(world.block(2, 0, 8)).toBe("block.dirt");
    world.tick(1200);
    expect(world.block(2, 0, 8)).toBe("block.grass");
    world.tick(6000);
    expect(countBlocks(world, "block.grass")).toBe(3);
    expect(countBlocks(world, "block.dirt")).toBe(5);
  });

  test("with the real odds it still gets there, and never without a neighbor", () => {
    const world = World.of(
      [
        { block: "block.grass", from: [0, 0, 8] },
        { block: "block.dirt", from: [1, 0, 8] },
        { block: "block.dirt", from: [5, 0, 8] },
      ],
      [],
      { rules: true, seed: 5 },
    );
    world.tick(1200 * 40);
    expect(world.block(1, 0, 8)).toBe("block.grass");
    expect(world.block(5, 0, 8)).toBe("block.dirt");
  });

  test("tall grass never passes its cap of one per 6 grass", () => {
    const rules = withRules({ tallGrassChance: 1 });
    const twelve = { block: "block.grass", from: [0, 0, 8], to: [3, 2, 8] } as const;
    const world = World.of([twelve], [], { rules: true, balance: rules });
    world.tick(2402); // three ticks past the two minutes (ruleEvents)
    expect(countEntities(world, "te.tall_grass")).toBe(0);
    world.tick(1);
    expect(countEntities(world, "te.tall_grass")).toBe(2);
    world.tick(2400 * 5);
    expect(countEntities(world, "te.tall_grass")).toBe(2);

    const five = { block: "block.grass", from: [0, 0, 8], to: [4, 0, 8] } as const;
    const small = World.of([five], [], { rules: true, balance: rules });
    small.tick(2400 * 3);
    expect(countEntities(small, "te.tall_grass")).toBe(0);
  });

  test("tall grass does not grow under a player or on covered grass", () => {
    const world = World.of(
      [
        { block: "block.grass", from: [0, 0, 8], to: [5, 0, 8] },
        { block: "block.heartwood_planks", from: [1, 0, 9], to: [5, 0, 9] },
      ],
      [],
      { rules: true, balance: withRules({ tallGrassChance: 1 }) },
    );
    world.join("a", 0.5, 0.5);
    world.tick(2400 * 2);
    expect(countEntities(world, "te.tall_grass")).toBe(0);
  });
});

describe("safety nets (6.9)", () => {
  const leaves = defs.blockDef("block.heartwood_leaves");
  if (!leaves) throw new Error("no leaves");

  function saplingsFrom(rng: Rng, state: GameState, rolls: number): number[] {
    const draft = new Draft(state, { rng, content, balance }, 0);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no zone");
    return Array.from({ length: rolls }, () =>
      zone
        .roll(leaves?.drops ?? { rolls: [] }, "block.heartwood_leaves")
        .filter((stack) => stack.item === "item.sapling")
        .reduce((sum, stack) => sum + stack.count, 0),
    );
  }

  test("after 10 sapling misses in a row the 11th is sure to hit (acceptance test 24)", () => {
    const unlucky: Rng = { ...createRng(1), chance: () => false };
    const state = World.of([LAWN]).state;
    expect(saplingsFrom(unlucky, state, 23)).toEqual([
      ...Array<number>(10).fill(0),
      1,
      ...Array<number>(10).fill(0),
      1,
      0,
    ]);
  });

  test("every one of 1,000 seeded trees gives at least one sapling (acceptance test 24)", () => {
    const state = World.of([LAWN]).state;
    for (let seed = 1; seed <= 1000; seed++) {
      const total = saplingsFrom(createRng(seed), state, 13).reduce((a, b) => a + b, 0);
      expect(total).toBeGreaterThanOrEqual(1);
    }
  });

  test("the misses are counted in the world and carried from one leaf to the next", () => {
    const world = World.of(
      [LAWN, { block: "block.heartwood_leaves", from: [2, 1, 9], to: [2, 1, 10] }],
      [],
      { rng: { ...createRng(1), chance: () => false } },
    ).join("a", 1.5, 1.5);
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(6);
    const key = "block.heartwood_leaves>item.sapling";
    expect(world.state.pity[key]).toBe(1);
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 10 });
    world.tick(6);
    expect(world.state.pity[key]).toBe(2);
    expect(world.onGround("item.sapling") + world.has("a", "item.sapling")).toBe(0);
  });

  test("a world with no trees and no soil gets one sapling and one dirt from the bud, and no second (acceptance test 25)", () => {
    const world = World.of(
      [{ block: "block.heartwood_planks", from: [2, 2, 8], to: [2, 4, 8] }],
      [{ def: "te.azalea", at: [2, 3, 9] }],
      { rules: true },
    );
    world.tick(1201); // two ticks past the minute (ruleEvents)
    expect(world.zone.drops).toEqual([]);
    world.tick(1);
    expect(world.onGround("item.sapling")).toBe(1);
    expect(world.onGround("item.dirt")).toBe(1);
    // Beside the bud, resting on the plank to its south.
    expect(world.zone.drops.map((drop) => [drop.x, drop.y, drop.h])).toEqual([
      [2.5, 4.5, 18],
      [2.5, 4.5, 18],
    ]);
    expect(world.events.filter((event) => event.type === "gift")).toHaveLength(2);
    world.tick(1200 * 3);
    expect(world.onGround("item.sapling")).toBe(1);
    expect(world.onGround("item.dirt")).toBe(1);
  });

  test("the starter island needs no gifts, and what a player carries counts", () => {
    const world = World.starter();
    world.tick(1200 * 2);
    expect(world.events.filter((event) => event.type === "gift")).toEqual([]);

    const carried = World.of(
      [{ block: "block.heartwood_planks", from: [2, 2, 8], to: [2, 4, 8] }],
      [{ def: "te.azalea", at: [2, 3, 9] }],
      { rules: true },
    ).join("a", 2.5, 2.5, [...stacks("item.sapling"), ...stacks("item.dirt")]);
    carried.tick(1200 * 2);
    expect(carried.zone.drops).toEqual([]);
  });
});

describe("drops (6.6)", () => {
  const twig = (id: number, x: number, y: number, extra: Partial<Drop> = {}): Drop => ({
    id,
    stack: { item: "item.twig", count: 3 },
    x,
    y,
    h: 18,
    despawnAtTick: 12_000,
    ...extra,
  });

  test("a drop drifts to a player with room and is picked up (acceptance test 27)", () => {
    const world = World.of([LAWN], [], { drops: [twig(1, 3.4, 1.5)] }).join("a", 1.5, 1.5);
    world.tick(1);
    expect(world.zone.drops[0]?.x).toBeCloseTo(3.1);
    const taken = world.ticksUntil(() => world.zone.drops.length === 0, 20);
    expect(taken).toBeLessThanOrEqual(6);
    expect(world.has("a", "item.twig")).toBe(3);
    expect(world.events).toContainEqual({
      type: "pickup",
      profileId: "a",
      item: "item.twig",
      count: 3,
    });
  });

  test("it stays put when nobody is within 2 tiles", () => {
    const world = World.of([LAWN], [], { drops: [twig(1, 4.5, 1.5)] }).join("a", 1.5, 1.5);
    world.tick(100);
    expect(world.zone.drops).toEqual([twig(1, 4.5, 1.5)]);
  });

  test("it never crosses the island edge", () => {
    const world = World.of([LAWN], [], { drops: [twig(1, 8.6, 1.5)] }).join("a", 6.9, 1.5);
    world.tick(200);
    const drop = world.zone.drops[0];
    expect(drop?.x).toBeGreaterThanOrEqual(8);
    expect(drop?.x).toBeLessThan(8.6);
    expect(world.has("a", "item.twig")).toBe(0);
  });

  test("one hovering in the next column over the void can still be reached", () => {
    const world = World.of([LAWN], [], { drops: [twig(1, 7.5, 1.5)] }).join("a", 6.9, 1.5);
    world.tick(20);
    expect(world.has("a", "item.twig")).toBe(3);
  });

  test("a full inventory leaves it floating, a nearly full one takes what fits", () => {
    const world = World.of([LAWN], [], { drops: [twig(1, 2.5, 1.5)] });
    world.join("a", 1.5, 1.5, stacks("item.wood_axe", 36));
    world.tick(100);
    expect(world.zone.drops).toEqual([twig(1, 2.5, 1.5)]);

    const nearly = World.of([LAWN], [], { drops: [twig(1, 1.6, 1.5)] });
    nearly.join("a", 1.5, 1.5, [...stacks("item.wood_axe", 35), { item: "item.twig", count: 98 }]);
    nearly.tick(5);
    expect(nearly.has("a", "item.twig")).toBe(99);
    expect(nearly.zone.drops).toEqual([
      twig(1, 1.6, 1.5, { stack: { item: "item.twig", count: 2 } }),
    ]);
  });

  test("it settles when the ground under it is dug out, and is gone after its time (acceptance test 28)", () => {
    const world = World.of([LAWN, { block: "block.dirt", from: [0, 0, 7], to: [6, 4, 7] }], [], {
      drops: [twig(1, 5.5, 3.5, { despawnAtTick: 300 })],
    }).join("a", 2.5, 3.5, stacks("item.wood_shovel"));
    world.act("a", { type: "breakStart", x: 5, y: 3, z: 8 });
    world.tick(10);
    expect(world.block(5, 3, 8)).toBeUndefined();
    expect(world.zone.drops.find((drop) => drop.id === 1)?.h).toBe(16);
    world.tick(289);
    expect(world.zone.drops.some((drop) => drop.id === 1)).toBe(true);
    world.tick(1);
    expect(world.zone.drops.some((drop) => drop.id === 1)).toBe(false);
  });

  test("new drops join a same-item drop within a tile, tools stay apart, and all last 600 s", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [
      ...stacks("item.twig", 4),
      ...stacks("item.wood_axe", 2),
    ]);
    const draft = new Draft(world.state, world.ctx, 0);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no zone");
    zone.spawnDrop({ item: "item.twig", count: 1 }, 5.5, 3.5, 22);
    zone.spawnDrop({ item: "item.twig", count: 2 }, 5.9, 3.9, 18);
    zone.spawnDrop({ item: "item.twig", count: 2 }, 3.5, 3.5, 18);
    for (const axe of stacks("item.wood_axe", 2)) zone.spawnDrop(axe, 5.5, 3.5, 18);
    expect(
      zone.drops.map((drop) => [drop.id, drop.stack.count, drop.h, drop.despawnAtTick]),
    ).toEqual([
      [1, 3, 18, 12_000],
      [2, 2, 18, 12_000],
      [3, 1, 18, 12_000],
      [4, 1, 18, 12_000],
    ]);
  });
});

describe("determinism (acceptance test 37)", () => {
  function play(seed: number) {
    const world = World.starter({ seed });
    world.join("a", 3.5, 4.5, stacks("item.wood_axe")).join("b", 1.5, 4.5);
    for (const z of [9, 10, 11]) {
      world.act("a", { type: "breakStart", x: 2, y: 1, z });
      world.act("b", { type: "breakStart", x: 1, y: 1, z: 11 });
      world.tick(25);
    }
    world.walk("a", 0, -1, 8).walk("b", 1, -1, 8).tick(900);
    world.act("a", { type: "craft", recipeId: "recipe.planks", count: 1 });
    world.act("a", { type: "craft", recipeId: "recipe.workbench", count: 1 });
    const bench = world.player("a").inventory.findIndex((s) => s?.item === "item.workbench");
    // Clear of b, who walks through the bud now (issue #187).
    world.act("a", { type: "place", slot: bench, x: 4, y: 4, z: 9 });
    // Whoever walked over the sapling plants it.
    const planter = world.has("a", "item.sapling") > 0 ? "a" : "b";
    const sapling = world.player(planter).inventory.findIndex((s) => s?.item === "item.sapling");
    world.act(planter, { type: "place", slot: sapling, x: 0, y: 4, z: 9 });
    world.act("b", { type: "dropItem", slot: 0, count: 1 });
    world.tick(6000);
    return world;
  }

  test("one seed and one list of actions give identical state, twice", () => {
    const first = play(42);
    const second = play(42);
    expect(second.state).toEqual(first.state);
    expect(second.events).toEqual(first.events);
    expect(second.ctx.rng.state).toBe(first.ctx.rng.state);
    // And it did something worth comparing.
    expect(first.state.tick).toBe(6975);
    expect(first.entity(4, 4, 9)?.def).toBe("te.workbench");
    expect(first.has("a", "item.heartwood_planks")).toBe(0);
    expect(first.has("a", "item.heartwood_log")).toBe(2);
    // The old tree is gone, and the sapling it left has grown into a new one.
    expect(first.block(2, 1, 9)).toBeUndefined();
    expect(first.block(0, 4, 11)).toBe("block.heartwood_log");
  });

  test("another seed gives another world", () => {
    expect(play(43).state).not.toEqual(play(42).state);
  });
});
