import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { World, calendarDay, defs, stacks } from "../testing/game";
import type { Genome, ItemStack } from "../world/tileEntities";
import { Draft } from "./draft";
import { mutationChance } from "./fields";
import { PLAIN, crossGenomes, genomeOf, vialsNear, yieldChance } from "./genetics";
import { canMerge } from "./inventory";

/**
 * Crop genetics (docs/29-milestone-v0.8-spec.md, 5.1, 6.1, acceptance 335
 * to 338).
 */

const FARM = { block: "block.farmland", from: [0, 0, 8], to: [6, 4, 8] } as const;
const LEFT = { x: 1, y: 2, z: 9 };
const STICKS = { x: 2, y: 2, z: 9 };
const RIGHT = { x: 3, y: 2, z: 9 };

/** Every roll comes up: each chance is taken, each range gives its least. */
const lucky: Rng = {
  next: () => 0,
  int: (min) => min,
  chance: (p) => p > 0,
  pick: (items) => items[0] as never,
  state: 0,
};

/** No roll comes up but a sure one. */
const unlucky: Rng = {
  next: () => 0.999999,
  int: (min) => min,
  chance: (p) => p >= 1,
  pick: (items) => items[0] as never,
  state: 0,
};

const genome = (growth: number, yieldStat: number, hardiness: number, traits: string[] = []) =>
  ({ growth, yield: yieldStat, hardiness, traits, known: true }) satisfies Genome;

const seeds = (item: string, g?: Genome, count = 1): ItemStack[] =>
  g ? [{ item, count, inst: { genome: g } }] : stacks(item, count);

const sure = { ...balance, breeding: { ...balance.breeding, sproutChance: 1 } };

/** Plants a seed from a slot and feeds it bone meal until it is ripe. */
function ripen(world: World, item: string, at: typeof LEFT, g?: Genome): void {
  const bag = world.player("a").inventory;
  const slot = bag.findIndex(
    (stack) => stack?.item === item && JSON.stringify(genomeOf(stack)) === JSON.stringify(g),
  );
  expect(world.act("a", { type: "place", slot, ...at })).toBeUndefined();
  const meal = world.player("a").inventory.findIndex((stack) => stack?.item === "item.bone_meal");
  world.act("a", { type: "selectSlot", slot: meal });
  while (world.act("a", { type: "interact", verb: "fertilize", ...at }) === undefined);
}

function setSticks(world: World): void {
  const slot = world.player("a").inventory.findIndex((s) => s?.item === "item.crop_sticks");
  expect(world.act("a", { type: "place", slot, ...STICKS })).toBeUndefined();
}

const sprouted = (world: World) => world.entity(STICKS.x, STICKS.y, STICKS.z);

describe("crop sticks (5.1, 335)", () => {
  test("two ripe parents of one species sprout a child with their average stats", () => {
    const a = genome(3, 4, 1);
    const b = genome(6, 4, 2);
    const world = World.of([FARM], [], { balance: sure, rng: unlucky });
    world.join("a", 2.5, 4.5, [
      ...seeds("item.turnip_seeds", a),
      ...seeds("item.turnip_seeds", b),
      ...stacks("item.crop_sticks"),
      ...stacks("item.bone_meal", 20),
    ]);
    ripen(world, "item.turnip_seeds", LEFT, a);
    ripen(world, "item.turnip_seeds", RIGHT, b);
    setSticks(world);
    const waited = world.ticksUntil(() => sprouted(world)?.def === "te.crop_turnip");
    // One look a growth day.
    expect(waited).toBe(balance.breeding.checkSec * 20);
    const child = sprouted(world)?.state.growable;
    expect(child?.stage).toBe(1);
    // Rounded down, never below the lower parent, and not yet known.
    expect(child?.genome).toEqual({ growth: 4, yield: 4, hardiness: 1, traits: [] });
    expect(world.state.counters["bred:species.turnip"]).toBe(1);
  });

  test("each stat goes up by one at the up chance, to 10 at most", () => {
    const draft = { balance, rng: lucky } as never;
    expect(crossGenomes(draft, genome(9, 10, 1), genome(10, 10, 2), false, false)).toMatchObject({
      growth: 10,
      yield: 10,
      hardiness: 2,
    });
    // A charm gives the higher parent's stats.
    const none = { balance, rng: unlucky } as never;
    expect(crossGenomes(none, genome(2, 8, 1), genome(7, 3, 5), true, false)).toMatchObject({
      growth: 7,
      yield: 8,
      hardiness: 5,
    });
    // Plain parents give plain stats.
    expect(crossGenomes(none, undefined, undefined, false, false)).toMatchObject({
      growth: 1,
      yield: 1,
      hardiness: 1,
    });
  });

  test("sticks with no ripe pair wait, and two species with no cross give nothing", () => {
    const world = World.of([FARM], [], { balance: sure, rng: lucky });
    world.join("a", 2.5, 4.5, [
      ...seeds("item.turnip_seeds"),
      ...seeds("item.carrot_seeds"),
      ...stacks("item.crop_sticks"),
      ...stacks("item.bone_meal", 20),
    ]);
    ripen(world, "item.turnip_seeds", LEFT);
    setSticks(world);
    world.tick(balance.breeding.checkSec * 20 * 2);
    expect(sprouted(world)?.def).toBe("te.crop_sticks");
    ripen(world, "item.carrot_seeds", RIGHT);
    world.tick(balance.breeding.checkSec * 20 * 2);
    expect(sprouted(world)?.def).toBe("te.crop_sticks");
  });
});

describe("crosses (5.1, 336)", () => {
  const cross = (day: number) => {
    const world = World.of([FARM], [], { balance: sure, rng: lucky, day });
    world.join("a", 2.5, 4.5, [
      ...seeds("item.tomato_seeds"),
      ...seeds("item.pepper_seeds"),
      ...stacks("item.crop_sticks"),
      ...stacks("item.bone_meal", 20),
    ]);
    ripen(world, "item.tomato_seeds", LEFT);
    ripen(world, "item.pepper_seeds", RIGHT);
    setSticks(world);
    world.tick(balance.breeding.checkSec * 20 + 1);
    return world;
  };

  test("a cross whose condition holds sprouts its result", () => {
    const world = cross(calendarDay("season.summer", 2));
    expect(sprouted(world)?.def).toBe("te.crop_sun_pepper");
    expect(world.state.counters["crossed:species.sun_pepper"]).toBe(1);
  });

  test("a cross whose condition fails does not", () => {
    // Tomatoes and peppers both ripen in autumn too, but the sun pepper is summer's.
    const world = cross(calendarDay("season.autumn", 2));
    expect(sprouted(world)?.def).toBe("te.crop_sticks");
    expect(world.state.counters["crossed:species.sun_pepper"]).toBeUndefined();
  });

  test("a cross that misses its chance sprouts a child of a parent", () => {
    const world = World.of([FARM], [], {
      balance: sure,
      rng: { ...lucky, chance: (p) => p >= balance.breeding.sproutChance && p !== 0.25 },
      day: calendarDay("season.spring", 2),
    });
    world.join("a", 2.5, 4.5, [
      ...seeds("item.turnip_seeds"),
      ...seeds("item.potato"),
      ...stacks("item.crop_sticks"),
      ...stacks("item.bone_meal", 20),
    ]);
    ripen(world, "item.turnip_seeds", LEFT);
    ripen(world, "item.potato", RIGHT);
    setSticks(world);
    world.tick(balance.breeding.checkSec * 20 + 1);
    expect(["te.crop_turnip", "te.crop_potato"]).toContain(sprouted(world)?.def);
  });
});

describe("a genome at work (call 24, 337)", () => {
  test("growth shortens a stage, yield adds produce and hardiness grows a dry crop", () => {
    const fast = genome(10, 10, 10);
    const world = World.of([FARM], [], { rng: lucky });
    world.join("a", 2.5, 4.5, [
      ...seeds("item.turnip_seeds"),
      ...seeds("item.turnip_seeds", fast),
      ...stacks("item.bone_meal", 20),
    ]);
    world.act("a", { type: "place", slot: 0, ...LEFT });
    world.act("a", { type: "place", slot: 1, ...RIGHT });
    const due = (at: typeof LEFT) =>
      world.zone.events.find((event) => event.key === `grow:${at.x},${at.y},${at.z}`)?.atTick ?? 0;
    const plain = due(LEFT) - world.state.tick;
    const quick = due(RIGHT) - world.state.tick;
    expect(quick / plain).toBeCloseTo(1 - 9 * balance.breeding.growthStep, 2);

    // Neither tile is watered: the plain crop thirsts, the hardy one grows on.
    const first = due(RIGHT);
    world.ticksUntil(() => world.state.tick > first);
    expect(world.entity(RIGHT.x, RIGHT.y, RIGHT.z)?.state.growable?.stage).toBe(2);
    expect(world.entity(RIGHT.x, RIGHT.y, RIGHT.z)?.state.growable?.thirsty).toBe(false);
    world.ticksUntil(() => world.entity(LEFT.x, LEFT.y, LEFT.z)?.state.growable?.thirsty === true);

    // Ripe, the high yield crop gives one more turnip.
    const meal = world.player("a").inventory.findIndex((s) => s?.item === "item.bone_meal");
    world.act("a", { type: "selectSlot", slot: meal });
    for (const at of [LEFT, RIGHT]) {
      while (world.act("a", { type: "interact", verb: "fertilize", ...at }) === undefined);
    }
    world.act("a", { type: "interact", verb: "harvest", ...LEFT });
    const afterPlain = world.has("a", "item.turnip");
    world.act("a", { type: "interact", verb: "harvest", ...RIGHT });
    expect(world.has("a", "item.turnip") - afterPlain).toBeGreaterThan(afterPlain);
    // Its chance is 6 percent a point of yield past the first.
    const draft = { balance } as never;
    expect(yieldChance(draft, genome(1, 10, 1))).toBeCloseTo(9 * balance.breeding.yieldStep);
    expect(yieldChance(draft, undefined)).toBe(0);
  });

  test("a harvest's seeds carry the plant's genome", () => {
    const g = genome(4, 2, 3, ["sweet"]);
    const world = World.of([FARM], [], { rng: lucky });
    world.join("a", 2.5, 4.5, [...seeds("item.turnip_seeds", g), ...stacks("item.bone_meal", 20)]);
    ripen(world, "item.turnip_seeds", LEFT, g);
    world.act("a", { type: "interact", verb: "harvest", ...LEFT });
    const back = world.player("a").inventory.find((s) => s?.item === "item.turnip_seeds");
    expect(genomeOf(back)).toEqual(g);
  });
});

describe("seeds and genomes (338)", () => {
  test("seeds of different genomes do not stack, plain seeds do", () => {
    const plain: ItemStack = { item: "item.turnip_seeds", count: 4 };
    const bred: ItemStack = {
      item: "item.turnip_seeds",
      count: 4,
      inst: { genome: genome(2, 1, 1) },
    };
    const other: ItemStack = {
      item: "item.turnip_seeds",
      count: 4,
      inst: { genome: genome(3, 1, 1) },
    };
    expect(canMerge(plain, { ...plain })).toBe(true);
    expect(canMerge(plain, bred)).toBe(false);
    expect(canMerge(bred, other)).toBe(false);
    expect(canMerge(bred, { ...bred })).toBe(true);
  });

  test("every seed in the game is plain until bred, and the Analyzer knows it so", () => {
    for (const item of defs.items) {
      if (!item.tags.includes("seed")) continue;
      expect(genomeOf({ item: item.id, count: 1 })).toBeUndefined();
    }
    expect(PLAIN).toEqual({ growth: 1, yield: 1, hardiness: 1, traits: [], known: true });

    const unknown = { growth: 3, yield: 2, hardiness: 1, traits: [] };
    const world = World.of([FARM], [{ def: "te.analyzer", at: [3, 3, 9] }]);
    world.join("a", 2.5, 2.5, [
      ...seeds("item.turnip_seeds", unknown),
      ...stacks("item.carrot_seeds"),
    ]);
    const at = { x: 3, y: 3, z: 9 };
    expect(world.act("a", { type: "interact", verb: "work", ...at })).toBeUndefined();
    expect(genomeOf(world.player("a").inventory[0])).toEqual({ ...unknown, known: true });
    expect(world.act("a", { type: "interact", verb: "work", ...at })).toBe("already_known");
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", { type: "interact", verb: "work", ...at })).toBe("already_known");
  });
});

describe("charms and vials (5.1, 339)", () => {
  test("a charmed parent gives the higher stats, and the charm is used up", () => {
    const a = genome(2, 9, 1);
    const b = genome(7, 3, 4);
    const world = World.of([FARM], [], { balance: sure, rng: unlucky });
    world.join("a", 2.5, 4.5, [
      ...seeds("item.turnip_seeds", a),
      ...seeds("item.turnip_seeds", b),
      ...stacks("item.crop_sticks"),
      ...stacks("item.bone_meal", 20),
      ...stacks("item.heirloom_charm"),
    ]);
    ripen(world, "item.turnip_seeds", LEFT, a);
    ripen(world, "item.turnip_seeds", RIGHT, b);
    const slot = world.player("a").inventory.findIndex((s) => s?.item === "item.heirloom_charm");
    world.act("a", { type: "selectSlot", slot });
    expect(world.act("a", { type: "interact", verb: "charm", ...LEFT })).toBeUndefined();
    expect(world.has("a", "item.heirloom_charm")).toBe(0);
    expect(world.entity(LEFT.x, LEFT.y, LEFT.z)?.state.growable?.charmed).toBe(true);
    setSticks(world);
    world.ticksUntil(() => sprouted(world)?.def === "te.crop_turnip");
    expect(sprouted(world)?.state.growable?.genome).toMatchObject({
      growth: 7,
      yield: 9,
      hardiness: 4,
    });
    expect(world.entity(LEFT.x, LEFT.y, LEFT.z)?.state.growable?.charmed).toBe(false);
  });

  test("a vial adds its points to its mutation and spends a charge a harvest", () => {
    const world = World.of([FARM], [{ def: "te.vial_golden", at: [2, 1, 9] }], { rng: unlucky });
    world.join("a", 2.5, 4.5, [...seeds("item.turnip_seeds"), ...stacks("item.bone_meal", 8)]);
    ripen(world, "item.turnip_seeds", LEFT);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone("home");
    const golden = defs.mutations.find((one) => one.id === "mutation.golden");
    if (!zone || !golden) throw new Error("no zone");
    expect(vialsNear(draft, zone, LEFT)).toEqual({
      "mutation.golden": balance.alchemy.vialPoints,
    });
    const at = { zone, cell: LEFT, stars: 0, fed: false, luck: 0 } as const;
    expect(
      mutationChance(draft, golden, { ...at, vials: vialsNear(draft, zone, LEFT) }) -
        mutationChance(draft, golden, at),
    ).toBeCloseTo(balance.alchemy.vialPoints / 100);

    expect(world.act("a", { type: "interact", verb: "harvest", ...LEFT })).toBeUndefined();
    const kept = world.entity(2, 1, 9)?.state.kept;
    expect(kept).toEqual({ charges: balance.alchemy.vialCharges - 1 });
  });

  test("the Alchemy Bench gives flowers a vial's mutation, a charge a flower", () => {
    const world = World.of([FARM], [{ def: "te.alchemy_bench", at: [3, 3, 9] }]);
    world.join("a", 2.5, 2.5, [
      ...stacks("item.daisy", 5),
      { item: "item.vial_golden", count: 1, inst: { charges: 3 } },
    ]);
    expect(world.act("a", { type: "interact", verb: "work", x: 3, y: 3, z: 9 })).toBeUndefined();
    const golden = world
      .player("a")
      .inventory.find((s) => s?.item === "item.daisy" && s.inst && "mutation" in s.inst);
    expect(golden?.count).toBe(3);
    expect(world.has("a", "item.daisy")).toBe(5);
    // The vial ran dry and left its bottle.
    expect(world.has("a", "item.vial_golden")).toBe(0);
    expect(world.has("a", "item.bottle")).toBe(1);
  });
});

describe("resource crops (5.2, 340)", () => {
  const LOWER: Record<number, string> = {
    2: "item.dirt_essence",
    3: "item.copper_essence",
    4: "item.iron_essence",
  };
  const RESOURCES = [
    ["dirt", 1, "item.dirt", "item.dirt", 16],
    ["copper", 2, "item.copper_ingot", "item.copper_ingot", 2],
    ["iron", 3, "item.iron_ingot", "item.iron_ingot", 2],
    ["skysilver", 4, "item.skysilver_ingot", "item.skysilver_ingot", 1],
  ] as const;

  test.each(RESOURCES)(
    "a %s crop grows from its seed and its essences make it",
    (name, tier, from, makes, count) => {
      const world = World.of(
        [FARM],
        [
          { def: "te.seed_infuser", at: [4, 1, 9] },
          { def: "te.workbench", at: [5, 1, 9] },
        ],
      );
      world.state = { ...world.state, flags: { ...world.state.flags, "bud.1": true } };
      const lower = LOWER[tier];
      world.join("a", 3.5, 3.5, [
        ...stacks("item.base_seed"),
        ...stacks(from, 8),
        ...(lower ? stacks(lower, 4) : []),
        ...stacks("item.bone_meal", 10),
      ]);
      const infuse = { type: "craft", recipeId: `recipe.infuse_${name}`, count: 1 } as const;
      expect(world.act("a", { ...infuse, station: { x: 4, y: 1, z: 9 } })).toBeUndefined();
      world.tick(20 * 5);
      expect(world.has("a", `item.${name}_seeds`)).toBe(1);
      expect(world.has("a", from)).toBe(0);

      const at = { x: 2, y: 2, z: 9 };
      const slot = world.player("a").inventory.findIndex((s) => s?.item === `item.${name}_seeds`);
      expect(world.act("a", { type: "place", slot, ...at })).toBeUndefined();
      const meal = world.player("a").inventory.findIndex((s) => s?.item === "item.bone_meal");
      world.act("a", { type: "selectSlot", slot: meal });
      while (world.act("a", { type: "interact", verb: "fertilize", ...at }) === undefined);
      expect(world.act("a", { type: "interact", verb: "harvest", ...at })).toBeUndefined();
      expect(world.has("a", `item.${name}_essence`)).toBeGreaterThan(0);
      // It regrows.
      expect(world.entity(at.x, at.y, at.z)?.def).toBe(`te.crop_res_${name}`);

      world.patch("a", {
        inventory: [...stacks(`item.${name}_essence`, 8), ...world.player("a").inventory.slice(1)],
      });
      const make = { type: "craft", recipeId: `recipe.essence_${name}`, count: 1 } as const;
      expect(world.act("a", { ...make, station: { x: 5, y: 1, z: 9 } })).toBeUndefined();
      world.tick(20 * 3);
      expect(world.has("a", makes)).toBeGreaterThanOrEqual(count);
    },
  );
});
