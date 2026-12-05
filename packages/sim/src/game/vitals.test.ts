import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import type { DishInstance, ItemStack } from "../world/tileEntities";
import { addStack, canMerge } from "./inventory";
import { workSpeedOf } from "./skills";
import { Draft } from "./draft";
import type { GameEvent, InteractVerb } from "./state";

/**
 * Hearts, energy, eating and smelting: v0.3 stage A
 * (docs/24-milestone-v0.3-spec.md, 6.1 and 6.2), acceptance tests 90 to 93
 * and 104.
 */

const LOG = { block: "block.heartwood_log", from: [2, 1, 9] } as const;
const { character } = balance;
const one = (item: string, count = 1, inst?: ItemStack["inst"]): ItemStack =>
  inst ? { item, count, inst } : { item, count };
const dish = (item: string, energy: number, buffs: DishInstance["buffs"] = []): ItemStack =>
  one(item, 1, { dish: { stars: 0, energy, buffs } });

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

/** Breaks the log at (2, 1, 9) and puts it back. */
function chop(world: World): void {
  expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBeUndefined();
  world.ticksUntil(() => !world.block(2, 1, 9), 1000);
  const grid = World.of([LAWN, LOG]).zone.grid;
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, grid } },
  };
}

describe("energy (6.1, acceptance test 90)", () => {
  test("a new character has 5 hearts and a full bar", () => {
    const player = World.of([LAWN]).join("a", 1.5, 1.5).player("a");
    expect(player).toMatchObject({
      health: 10,
      maxHearts: 5,
      energy: 100,
      maxEnergy: 100,
      pels: 0,
      journal: [],
    });
  });

  test("a tool use spends 1, a bare hand nothing, and the energyUse stat scales it", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    chop(world);
    // A wood tool is gentle (6.3): 0.9 a use.
    expect(world.player("a").energy).toBeCloseTo(99.1);
    expect(of(world, "vitals")).toEqual([{ type: "vitals", profileId: "a" }]);

    // Another 0.9 on top, and the fraction is kept.
    world.patch("a", {
      modifiers: [{ id: "modifier.test_gentle", untilTick: 1e9 }],
    });
    const gentle = new World(world.state, {
      content: {
        ...world.ctx.content,
        modifiers: [
          ...(world.ctx.content.modifiers ?? []),
          {
            id: "modifier.test_gentle",
            name: "modifier.woozy.name",
            effects: [{ stat: "energyUse", op: "mul", value: 0.9 }],
          },
        ],
      },
    });
    chop(gentle);
    expect(gentle.player("a").energy).toBeCloseTo(99.1 - 0.81);

    const bare = World.of([LAWN, LOG]).join("a", 1.5, 1.5);
    chop(bare);
    expect(bare.player("a").energy).toBe(100);
  });

  test("at 0 a character is tired: work at 0.6 speed, and everything still works", () => {
    const fresh = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    const tired = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    tired.patch("a", { energy: 0.5 });
    const time = (world: World) => {
      expect(world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 })).toBeUndefined();
      return world.ticksUntil(() => !world.block(2, 1, 9), 1000);
    };
    expect(time(fresh)).toBe(20);
    // The last half point goes on this log, which still breaks at full speed.
    expect(time(tired)).toBe(20);
    expect(tired.player("a").energy).toBe(0);
    const draft = new Draft(tired.state, tired.ctx, tired.state.tick);
    expect(workSpeedOf(draft, tired.player("a"))).toBeCloseTo(character.tiredWorkSpeed);

    // At 0 a log takes 1 / 0.6 as long, and still drops.
    const again = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    again.patch("a", { energy: 0 });
    expect(time(again)).toBe(Math.ceil(20 / character.tiredWorkSpeed));
    expect(again.player("a").energy).toBe(0);
    expect(again.has("a", "item.heartwood_log") + again.onGround("item.heartwood_log")).toBe(1);
  });
});

describe("eating (6.1, acceptance tests 91 and 92)", () => {
  const BUFF = "modifier.spring_growth";
  const OTHER = "modifier.winter_rest";
  const eat = (world: World, slot = 0) => world.act("a", { type: "useItem", slot });

  test("raw food adds its energy up to the cap, and a full character keeps it", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [one("item.turnip", 3)]);
    expect(eat(world)).toBe("not_hungry");
    expect(world.has("a", "item.turnip")).toBe(3);
    world.patch("a", { energy: 95 });
    expect(eat(world)).toBeUndefined();
    expect(world.player("a").energy).toBe(100);
    expect(world.has("a", "item.turnip")).toBe(2);
    // Raw food is not a dish: no buff, nothing in the journal.
    expect(world.player("a").modifiers).toEqual([]);
    expect(world.player("a").journal).toEqual([]);
    // A twig is not food.
    world.patch("a", {
      energy: 10,
      inventory: [one("item.twig"), ...world.player("a").inventory.slice(1)],
    });
    expect(eat(world)).toBe("wrong_target");
  });

  test("a dish replaces the last meal's buffs, and goes in the journal once", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [
      dish("item.turnip", 30, [{ modifier: BUFF, sec: 60 }]),
      dish("item.carrot", 20, [{ modifier: OTHER, sec: 30 }]),
      dish("item.turnip", 30, [{ modifier: BUFF, sec: 60 }]),
    ]);
    world.patch("a", { energy: 10, modifiers: [{ id: "modifier.woozy", untilTick: 1e6 }] });
    expect(eat(world, 0)).toBeUndefined();
    expect(world.player("a").energy).toBe(40);
    expect(world.player("a").modifiers).toEqual([
      { id: "modifier.woozy", untilTick: 1e6 },
      { id: BUFF, untilTick: world.state.tick + 1200, from: "meal" },
    ]);
    expect(world.player("a").journal).toEqual(["item.turnip"]);

    // A full bar can still eat a dish, for its buff.
    world.patch("a", { energy: 100 });
    expect(eat(world, 1)).toBeUndefined();
    expect(world.player("a").energy).toBe(100);
    expect(world.player("a").modifiers.map((held) => held.id)).toEqual(["modifier.woozy", OTHER]);
    expect(of(world, "modifiers").at(-1)).toMatchObject({ added: [OTHER], removed: [BUFF] });

    expect(eat(world, 2)).toBeUndefined();
    expect(world.player("a").journal).toEqual(["item.turnip", "item.carrot"]);
  });

  test("the 10th and 25th distinct dish each give a heart, once", () => {
    const ids = defs.items.slice(0, 26).map((item) => item.id);
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    for (const [index, id] of ids.entries()) {
      world.patch("a", {
        inventory: [dish(id, 1), dish(id, 1), ...world.player("a").inventory.slice(2)],
      });
      world.patch("a", { energy: 0 });
      expect(eat(world, 0)).toBeUndefined();
      expect(eat(world, 1)).toBeUndefined();
      const player = world.player("a");
      const count = index + 1;
      expect(player.journal).toHaveLength(count);
      expect(player.maxHearts).toBe(5 + (count >= 10 ? 1 : 0) + (count >= 25 ? 1 : 0));
      expect(player.maxEnergy).toBe(100 + (count >= 25 ? 20 : 0));
    }
    expect(world.player("a").health).toBe(14);
    expect(of(world, "varietyHeart")).toEqual([
      { type: "varietyHeart", profileId: "a", hearts: 1 },
      { type: "varietyHeart", profileId: "a", hearts: 1 },
    ]);
  });
});

describe("rest and sleep (6.1)", () => {
  const BEDS = [{ def: "te.bed", at: [2, 1, 9] }] as const;
  const sleep = { type: "interact" as const, verb: "sleep" as InteractVerb, x: 2, y: 1, z: 9 };

  test("lying in bed gives back 10 energy a game hour", () => {
    const world = World.of([LAWN], BEDS, { hour: 12 }).join("a", 1.5, 1.5);
    world.patch("a", { energy: 20 });
    expect(world.act("a", sleep)).toBeUndefined();
    world.tick(balance.time.ticksPerHour);
    expect(world.player("a").energy).toBeCloseTo(30);
  });

  test("sleeping through the night fills the bar", () => {
    const world = World.of([LAWN], BEDS, { hour: 21 }).join("a", 1.5, 1.5);
    world.patch("a", { energy: 5 });
    world.act("a", sleep);
    world.tick(balance.sleep.settleSec * 20);
    expect(of(world, "nightSkipped")).toHaveLength(1);
    expect(world.player("a").energy).toBe(100);
  });
});

describe("the furnace (6.2, acceptance test 93)", () => {
  const AT = { x: 2, y: 1, z: 9 } as const;
  const furnace = (...items: ItemStack[]) => {
    const world = World.of([LAWN], [{ def: "te.furnace", at: [2, 1, 9] }]).join(
      "a",
      1.5,
      1.5,
      items,
    );
    world.state = { ...world.state, flags: { "bloom.1": true } };
    return world;
  };
  const machine = (world: World) => {
    const state = world.entity(2, 1, 9)?.state.processor;
    if (!state) throw new Error("no furnace");
    return state;
  };
  const deposit = (world: World, slot: number) => {
    world.act("a", { type: "selectSlot", slot });
    return world.act("a", { type: "interact", verb: "deposit", ...AT });
  };

  test("a chunk and a fuel make an ingot in 10 s, and it burns fuel only per recipe", () => {
    const world = furnace(one("item.copper_chunk", 2), one("item.charcoal"));
    expect(deposit(world, 0)).toBeUndefined();
    expect(machine(world).recipe).toBeNull();
    expect(deposit(world, 1)).toBeUndefined();
    expect(machine(world).recipe).toBe("recipe.smelt_copper");
    expect(world.ticksUntil(() => machine(world).out[0] !== null)).toBe(
      balance.furnace.smeltSec * 20,
    );
    expect(machine(world).out[0]).toEqual(one("item.copper_ingot"));
    // One chunk is left, and no fuel: it rests.
    expect(machine(world)).toMatchObject({ recipe: null, doneAtTick: null });
    expect(machine(world).in.filter(Boolean)).toEqual([one("item.copper_chunk")]);
  });

  test("before the first Blooming the furnace smelts nothing", () => {
    const world = furnace(one("item.copper_chunk"), one("item.charcoal"));
    world.state = { ...world.state, flags: {} };
    deposit(world, 0);
    deposit(world, 1);
    expect(machine(world).recipe).toBeNull();
  });
});

describe("stacks with instance data (3.1, acceptance test 104)", () => {
  const item = (id: string) => defs.item(id);

  test("two stacks merge only when their instance data is equal", () => {
    const star = (stars: 0 | 1 | 2 | 3) => one("item.turnip", 1, { stars });
    expect(canMerge(star(1), star(1))).toBe(true);
    expect(canMerge(star(1), star(2))).toBe(false);
    expect(canMerge(star(1), one("item.turnip"))).toBe(false);
    expect(canMerge(one("item.turnip"), one("item.turnip"))).toBe(true);
    expect(canMerge(dish("item.turnip", 30), dish("item.turnip", 30))).toBe(true);
    expect(canMerge(dish("item.turnip", 30), dish("item.turnip", 31))).toBe(false);
    // Keys in another order are still equal.
    expect(
      canMerge(
        one("item.turnip", 1, { stars: 1, mutation: "m" }),
        one("item.turnip", 1, { mutation: "m", stars: 1 }),
      ),
    ).toBe(true);
    // A worn tool is one of a kind, even beside an equal one.
    const axe = one("item.wood_axe", 1, { durability: 5 });
    expect(canMerge(axe, axe)).toBe(false);

    const slots = [star(1), null, null];
    const added = addStack(slots, one("item.turnip", 2, { stars: 1 }), item);
    expect(added.slots[0]).toEqual(one("item.turnip", 3, { stars: 1 }));
    const apart = addStack(added.slots, one("item.turnip", 1, { stars: 2 }), item);
    expect(apart.slots[1]).toEqual(one("item.turnip", 1, { stars: 2 }));
    const tools = addStack([axe, null], axe, item);
    expect(tools.slots).toEqual([axe, axe]);
  });
});
