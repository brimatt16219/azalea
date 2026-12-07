import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";

const GRASS = { block: "block.grass", from: [0, 5, 8], to: [6, 6, 8] } as const;
const FARM = { block: "block.farmland", from: [0, 0, 8], to: [6, 4, 8] } as const;

/** Every seed that grows a crop or a flower, with the species it grows. */
const SEEDS = content.items.flatMap((item) => {
  const placed = "places" in item ? item.places : undefined;
  const places = placed ? defs.tileEntityDef(placed) : undefined;
  const growable = places?.components.find((c) => c.kind === "growable");
  const species = growable?.kind === "growable" ? defs.species(growable.species) : undefined;
  return species && species.kind !== "tree" ? [{ item: item.id, species }] : [];
});

/** Plants a seed from the bag, feeds it bone meal until it is ready, and harvests it. */
function growAndHarvest(world: World, seed: string, at: { x: number; y: number; z: number }) {
  const slot = world.player("a").inventory.findIndex((stack) => stack?.item === seed);
  const meal = world.player("a").inventory.findIndex((stack) => stack?.item === "item.bone_meal");
  expect(world.act("a", { type: "place", slot, ...at })).toBeUndefined();
  world.act("a", { type: "selectSlot", slot: meal });
  while (world.act("a", { type: "interact", verb: "fertilize", ...at }) === undefined);
  expect(world.act("a", { type: "interact", verb: "harvest", ...at })).toBeUndefined();
}

describe("flowers and bone meal (6.6)", () => {
  test("a flower blooms in one step without water, is picked, and blooms again", () => {
    const world = World.of([LAWN]).join("a", 0.5, 4.5, stacks("item.daisy_seeds"));
    const at = { x: 3, y: 2, z: 9 };
    expect(world.act("a", { type: "place", slot: 0, ...at })).toBeUndefined();
    expect(world.act("a", { type: "interact", verb: "harvest", ...at })).toBe("wrong_target");
    const stage = () => world.entity(3, 2, 9)?.state.growable?.stage;
    expect(world.ticksUntil(() => stage() === 2)).toBe(6000);
    expect(world.entity(3, 2, 9)?.state.growable?.thirsty).toBe(false);

    expect(world.act("a", { type: "interact", verb: "harvest", ...at })).toBeUndefined();
    expect(world.has("a", "item.daisy")).toBe(1);
    // The plant stays, as a sprout.
    expect(world.entity(3, 2, 9)?.def).toBe("te.flower_daisy");
    expect(stage()).toBe(1);
    expect(world.state.seen["harvested"]).toEqual(["species.daisy"]);
    expect(world.ticksUntil(() => stage() === 2)).toBe(6000);
  });

  test("bone meal moves a crop one stage, makes a flower bloom, and hurries a sapling by a minute", () => {
    const bag: ItemStack[] = [
      ...stacks("item.bone_meal", 8),
      ...stacks("item.turnip_seeds"),
      ...stacks("item.daisy_seeds"),
      ...stacks("item.sapling"),
    ];
    const world = World.of([FARM, GRASS]);
    world.join("a", 0.5, 4.5, bag);
    const crop = { x: 2, y: 3, z: 9 };
    const flower = { x: 2, y: 5, z: 9 };
    const tree = { x: 4, y: 6, z: 9 };
    world.act("a", { type: "place", slot: 1, ...crop });
    world.act("a", { type: "place", slot: 2, ...flower });
    world.act("a", { type: "place", slot: 3, ...tree });

    // Dry ground does not matter to bone meal.
    const turnip = defs.species("species.turnip");
    const stages = turnip?.kind === "crop" ? turnip.stages : 0;
    for (let stage = 2; stage <= stages; stage++) {
      expect(world.act("a", { type: "interact", verb: "fertilize", ...crop })).toBeUndefined();
      expect(world.entity(2, 3, 9)?.state.growable).toEqual({ stage, thirsty: false });
    }
    expect(world.has("a", "item.bone_meal")).toBe(8 - (stages - 1));
    // A ripe crop takes none, and the bone meal stays in the bag.
    expect(world.act("a", { type: "interact", verb: "fertilize", ...crop })).toBe("wrong_target");
    expect(world.has("a", "item.bone_meal")).toBe(8 - (stages - 1));

    expect(world.act("a", { type: "interact", verb: "fertilize", ...flower })).toBeUndefined();
    expect(world.entity(2, 5, 9)?.state.growable?.stage).toBe(2);
    expect(world.act("a", { type: "interact", verb: "fertilize", ...flower })).toBe("wrong_target");

    // A sapling takes 192 s in spring. One bone meal makes that 132 s.
    const due = () => world.zone.events.find((event) => event.key === "grow:4,6,9")?.atTick;
    expect(due()).toBe(3840);
    expect(world.act("a", { type: "interact", verb: "fertilize", ...tree })).toBeUndefined();
    expect(due()).toBe(3840 - 1200);
    // Bare ground and an empty hand are no use.
    expect(world.act("a", { type: "interact", verb: "fertilize", x: 2, y: 4, z: 9 })).toBe(
      "wrong_target",
    );
    world.act("a", { type: "selectSlot", slot: 5 });
    expect(world.act("a", { type: "interact", verb: "fertilize", ...tree })).toBe("wrong_target");
  });

  test("harvesting ten kinds counts ten, one kind ten times counts one (acceptance test 74)", () => {
    expect(SEEDS.length).toBeGreaterThanOrEqual(10);
    const ground = [FARM, GRASS];
    const many = World.of(ground);
    many.join("a", 3.5, 4.5, [
      ...stacks("item.bone_meal", 60),
      ...SEEDS.slice(0, 10).flatMap((seed) => stacks(seed.item)),
    ]);
    SEEDS.slice(0, 10).forEach((seed, index) => {
      // Crops on the farmland, flowers on the grass behind it.
      const at =
        seed.species.kind === "crop" ? { x: index % 7, y: 3, z: 9 } : { x: index % 7, y: 5, z: 9 };
      growAndHarvest(many, seed.item, at);
    });
    expect(many.state.seen["harvested"]).toHaveLength(10);
    expect(many.state.counters["harvested"]).toBe(10);

    const one = World.of(ground);
    one.join("a", 3.5, 4.5, [...stacks("item.bone_meal", 60), ...stacks("item.turnip_seeds", 10)]);
    for (let time = 0; time < 10; time++) {
      growAndHarvest(one, "item.turnip_seeds", { x: 3, y: 3, z: 9 });
    }
    expect(one.state.seen["harvested"]).toEqual(["species.turnip"]);
    expect(one.state.counters["harvested"]).toBe(10);
  });
});

describe("resource trees (6.6)", () => {
  /** A claybark sapling planted at (3, 2) and grown, with what its leaves are waiting for. */
  function grove(extra: Parameters<typeof World.of>[0] = []) {
    const world = World.of([LAWN, ...extra], [], { seed: 7 });
    world.join("a", 0.5, 4.5, stacks("item.sapling_claybark"));
    expect(world.act("a", { type: "place", slot: 0, x: 3, y: 2, z: 9 })).toBeUndefined();
    const grownAt = world.ticksUntil(() => world.block(3, 2, 9) !== undefined, 20_000);
    const waits = new Map(
      world.zone.events
        .filter((event) => event.kind === "ripen")
        .map((event) => [event.key, event.atTick - grownAt]),
    );
    return { world, grownAt, waits };
  }

  test("a grafted sapling grows, its leaves ripen, are picked and ripen again (acceptance test 68)", () => {
    const { world, grownAt, waits } = grove();
    // 600 s, a quarter faster in spring.
    expect(grownAt).toBe(9600);
    expect(world.block(3, 2, 11)).toBe("block.heartwood_log");
    expect(world.block(3, 3, 11)).toBe("block.claybark_leaves");
    expect(world.state.counters["grown:resource_tree"]).toBe(1);
    // Every leaf waits on its own, 240 to 360 s.
    expect(waits.size).toBe(13);
    for (const wait of waits.values()) {
      expect(wait).toBeGreaterThanOrEqual(4800);
      expect(wait).toBeLessThanOrEqual(7200);
    }
    expect(new Set(waits.values()).size).toBeGreaterThan(1);

    const leaf = { x: 3, y: 3, z: 11 };
    // A plain leaf cannot be picked.
    expect(world.act("a", { type: "interact", verb: "harvest", ...leaf })).toBe("wrong_target");
    const ripe = () => world.block(3, 3, 11) === "block.claybark_leaves_ripe";
    expect(world.ticksUntil(ripe)).toBe(waits.get("ripe:3,3,11"));
    world.patch("a", { body: { ...world.player("a").body, x: 3.5, y: 4.5 } });
    expect(world.act("a", { type: "interact", verb: "harvest", ...leaf })).toBeUndefined();
    expect(world.has("a", "item.clay")).toBeGreaterThanOrEqual(1);
    expect(world.has("a", "item.clay")).toBeLessThanOrEqual(2);
    expect(world.block(3, 3, 11)).toBe("block.claybark_leaves");
    expect(world.state.counters["picked"]).toBe(1);
    // Nothing was broken, and it ripens again.
    expect(world.onGround("item.leaves")).toBe(0);
    const again = world.ticksUntil(ripe);
    expect(again).toBeGreaterThanOrEqual(4800);
    expect(again).toBeLessThanOrEqual(7200);
  });

  test("near what it likes a tree ripens 1.5 times faster (acceptance test 68)", () => {
    const plain = grove();
    // Claybark likes water. One block of it, within 3 of every leaf.
    const liked = grove([{ block: "block.water", from: [5, 2, 10] }]);
    expect(liked.waits.size).toBe(13);
    for (const [key, wait] of plain.waits) {
      expect(liked.waits.get(key)).toBe(Math.round(wait / 1.5));
    }
  });

  test("leaves ripen through a catch-up, and a refresh starts the ones that were not waiting", () => {
    const { world } = grove();
    world.catchUp(7200);
    expect(world.block(3, 3, 11)).toBe("block.claybark_leaves_ripe");
    expect(world.block(2, 1, 11)).toBe("block.claybark_leaves_ripe");

    // A world saved before leaves could ripen has no timers. The refresh step gives them one.
    const old = grove().world;
    old.state = {
      ...old.state,
      zones: {
        ...old.state.zones,
        [HOME]: { ...old.zone, events: old.zone.events.filter((e) => e.kind !== "ripen") },
      },
    };
    old.step({ type: "refresh" });
    expect(old.zone.events.filter((event) => event.kind === "ripen")).toHaveLength(13);
  });
});

describe("the bonsai pot (6.6)", () => {
  const pot = { x: 2, y: 2, z: 9 };
  const potted = () => World.of([LAWN], [{ def: "te.bonsai_pot", at: [2, 2, 9] }]);

  test("a pot gives half a harvest at 1.5 times the time and starts again (acceptance test 71)", () => {
    const world = potted().join("a", 0.5, 4.5, stacks("item.sapling", 2));
    expect(world.act("a", { type: "interact", verb: "harvest", ...pot })).toBe("wrong_target");
    expect(world.act("a", { type: "interact", verb: "plant", ...pot })).toBeUndefined();
    expect(world.has("a", "item.sapling")).toBe(1);
    expect(world.act("a", { type: "interact", verb: "plant", ...pot })).toBe("not_empty");
    expect(world.entity(2, 2, 9)?.state.planter).toMatchObject({
      species: "species.heartwood",
      ready: false,
    });
    expect(world.act("a", { type: "interact", verb: "harvest", ...pot })).toBe("not_done");

    // A Heartwood Tree takes 240 s. In a pot that is 360 s, whatever the season.
    const ready = () => world.entity(2, 2, 9)?.state.planter?.ready === true;
    expect(world.ticksUntil(ready)).toBe(7200);
    expect(world.act("a", { type: "interact", verb: "harvest", ...pot })).toBeUndefined();
    // The tree is 3 logs and 13 leaves. Half of each, rounded up.
    expect(world.has("a", "item.heartwood_log")).toBe(2);
    expect(world.has("a", "item.leaves")).toBe(7);
    expect(world.state.counters["potted"]).toBe(1);
    // No tree stands anywhere, and the pot is growing the next one.
    expect(world.block(2, 2, 10)).toBeUndefined();
    expect(world.entity(2, 2, 9)?.state.planter?.ready).toBe(false);
    expect(world.ticksUntil(ready)).toBe(7200);
  });

  test("a crop in a pot gives at least one, and a pot grows through a catch-up", () => {
    const world = potted().join("a", 0.5, 4.5, stacks("item.turnip_seeds"));
    expect(world.act("a", { type: "interact", verb: "plant", ...pot })).toBeUndefined();
    const turnip = defs.species("species.turnip");
    if (turnip?.kind !== "crop") throw new Error("no turnip");
    const whole = turnip.stageSec * (turnip.stages - 1) * 1.5 * 20;
    world.catchUp(whole - 1);
    expect(world.entity(2, 2, 9)?.state.planter?.ready).toBe(false);
    world.catchUp(1);
    expect(world.entity(2, 2, 9)?.state.planter?.ready).toBe(true);
    expect(world.act("a", { type: "interact", verb: "harvest", ...pot })).toBeUndefined();
    const most = Math.ceil((turnip.harvest.rolls[0]?.max ?? 1) / 2);
    expect(world.has("a", "item.turnip")).toBeGreaterThanOrEqual(1);
    expect(world.has("a", "item.turnip")).toBeLessThanOrEqual(most);
    expect(world.state.seen["harvested"]).toEqual(["species.turnip"]);
  });

  test("a pot is emptied with the quick verb, and only an empty pot can be picked up", () => {
    const world = potted().join("a", 2.5, 3.5, [
      ...stacks("item.daisy_seeds"),
      ...stacks("item.stone_pickaxe"),
    ]);
    // Only something that grows goes in.
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", { type: "interact", verb: "plant", ...pot })).toBe("wrong_target");
    world.act("a", { type: "selectSlot", slot: 0 });
    expect(world.act("a", { type: "interact", verb: "plant", ...pot })).toBeUndefined();
    expect(world.has("a", "item.daisy_seeds")).toBe(0);
    expect(world.act("a", { type: "breakStart", ...pot })).toBe("not_empty");

    expect(world.act("a", { type: "interact", verb: "collect", ...pot })).toBeUndefined();
    expect(world.has("a", "item.daisy_seeds")).toBe(1);
    expect(world.entity(2, 2, 9)?.state.planter).toBeNull();
    expect(world.zone.events).toEqual([]);
    expect(world.act("a", { type: "breakStart", ...pot })).toBeUndefined();
  });
});

describe("compressed blocks (5.5)", () => {
  test("cobblestone packs and unpacks with nothing gained or lost, twice (acceptance test 72)", () => {
    const station = { x: 2, y: 1, z: 9 };
    const world = World.of([LAWN], [{ def: "te.workbench", at: [2, 1, 9] }]);
    world.join("a", 1.5, 2.5, stacks("item.cobblestone", 81));
    const craft = (recipeId: string, count: number) => {
      expect(world.act("a", { type: "craft", recipeId, count, station })).toBeUndefined();
      world.ticksUntil(() => world.player("a").activity === null);
    };
    for (let round = 0; round < 2; round++) {
      craft("recipe.compress_cobblestone_x1", 9);
      expect(world.has("a", "item.cobblestone")).toBe(0);
      expect(world.has("a", "item.cobblestone_x1")).toBe(9);
      craft("recipe.compress_cobblestone_x2", 1);
      expect(world.has("a", "item.cobblestone_x1")).toBe(0);
      expect(world.has("a", "item.cobblestone_x2")).toBe(1);
      craft("recipe.uncompress_cobblestone_x2", 1);
      expect(world.has("a", "item.cobblestone_x1")).toBe(9);
      craft("recipe.uncompress_cobblestone_x1", 9);
      expect(world.has("a", "item.cobblestone")).toBe(81);
      expect(world.has("a", "item.cobblestone_x1")).toBe(0);
      expect(world.has("a", "item.cobblestone_x2")).toBe(0);
    }
    // Nine packed each round, and nine more out of the dense block.
    expect(world.state.counters["crafted:item.cobblestone_x1"]).toBe(36);
  });
});
