import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { markerAt } from "./fishing";
import { beatAt, needleAt } from "./minigames";
import type { CraftGame, GameEvent, InteractVerb } from "./state";

/**
 * Crafts and storage (docs/24-milestone-v0.3-spec.md, 6.10 and 6.11,
 * acceptance tests 132 to 135). The station stands at (2, 1, 9) on the lawn,
 * with the player just west of it.
 */

const AT = { x: 2, y: 1, z: 9 } as const;
const at = (def: string, x = 2, y = 1) => ({ def, at: [x, y, 9] as const });
const one = (item: string, count = 1, stars?: 0 | 1 | 2 | 3): ItemStack =>
  stars === undefined ? { item, count } : { item, count, inst: { stars } };
const interact = (verb: InteractVerb) => ({ type: "interact" as const, verb, ...AT });
const WINDOW = Math.round((balance.minigame.windowMs / 1000) * 20);

function station(def: string, items: readonly ItemStack[], easy = false): World {
  const world = World.of([LAWN], [at(def)], { seed: 3 });
  world.state = { ...world.state, flags: { "bloom.1": true } };
  world.join("a", 1.5, 1.5, items);
  if (easy) world.act("a", { type: "setEasy", easy: true });
  return world;
}

const game = (world: World): CraftGame => {
  const found = world.player("a").craftGame;
  if (!found) throw new Error("no session");
  return found;
};
const craft = (world: World, recipeId: string) =>
  world.act("a", { type: "craft", recipeId, count: 1, station: AT });
const input = (world: World, kind: "press" | "release" | "tap", slackTicks = 0) =>
  world.act("a", { type: "minigameInput", session: game(world).session, kind, slackTicks });

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

const starsOf = (world: World, item: string): number | undefined => {
  const stack = world.player("a").inventory.find((s) => s?.item === item);
  return stack?.inst && "stars" in stack.inst ? stack.inst.stars : undefined;
};

/** True when the hammer's marker is in the zone on a tick. */
function hammerIn(world: World, tick: number): boolean {
  const { pattern, startTick } = game(world);
  const atTick = markerAt(pattern, tick - startTick);
  return atTick >= pattern.zoneFrom && atTick <= pattern.zoneTo;
}

/** Waits for a tick where `good` holds (or has been false for the whole window), then taps. */
function strike(world: World, good: boolean): void {
  const clear = () => {
    for (let t = world.state.tick - WINDOW - 1; t <= world.state.tick; t++) {
      if (hammerIn(world, t)) return false;
    }
    return true;
  };
  while (good ? !hammerIn(world, world.state.tick) : !clear()) world.tick();
  expect(input(world, "tap")).toBeUndefined();
}

/** Holds the wheel until the needle is in the band (or long past it), then lets go. */
function hold(world: World, good: boolean): void {
  expect(input(world, "press")).toBeUndefined();
  const { pattern } = game(world);
  const pressTick = game(world).pressTick ?? 0;
  if (good) {
    while (needleAt(pattern, world.state.tick - pressTick) < pattern.zoneFrom) world.tick();
  } else {
    // Let go too early: the needle has not reached the band for the whole window.
    world.tick(1);
  }
  expect(input(world, "release")).toBeUndefined();
}

/** Taps the loom on a beat, or halfway between two. */
function beat(world: World, good: boolean): void {
  const { pattern, startTick } = game(world);
  const half = Math.floor(pattern.periodTicks / 2);
  const offBeat = () => {
    for (let t = world.state.tick - WINDOW - 1; t <= world.state.tick; t++) {
      if (beatAt(pattern, t - startTick)) return false;
    }
    return true;
  };
  if (good) {
    world.tick();
    while (!beatAt(pattern, world.state.tick - startTick)) world.tick();
  } else {
    world.tick(half);
    while (!offBeat()) world.tick();
  }
  expect(input(world, "tap")).toBeUndefined();
}

describe("craft minigames (6.10, test 132)", () => {
  test("a recipe with a minigame spends its inputs and starts a session for its maker", () => {
    const world = station("te.anvil", stacks("item.copper_ingot", 3));
    expect(craft(world, "recipe.forge_copper_axe_head")).toBeUndefined();
    expect(world.has("a", "item.copper_ingot")).toBe(0);
    expect(game(world)).toMatchObject({ kind: "hammer", done: 0, good: 0 });
    expect(world.player("a").activity).toBeNull();
    expect(of(world, "minigame").at(-1)?.news).toMatchObject({ state: "play", kind: "hammer" });
    // One at a time.
    expect(craft(world, "recipe.forge_copper_axe_head")).toBe("busy");
  });

  test("the hammer: three good strikes make a 3 star head, three misses still make 1", () => {
    const good = station("te.anvil", stacks("item.copper_ingot", 3));
    craft(good, "recipe.forge_copper_axe_head");
    for (let i = 0; i < 3; i++) strike(good, true);
    expect(good.player("a").craftGame).toBeNull();
    expect(starsOf(good, "item.copper_axe_head")).toBe(3);
    expect(of(good, "minigame").at(-1)?.news).toMatchObject({ state: "done", good: 3, quality: 3 });

    const bad = station("te.anvil", stacks("item.copper_ingot", 3));
    craft(bad, "recipe.forge_copper_axe_head");
    for (let i = 0; i < 3; i++) strike(bad, false);
    expect(starsOf(bad, "item.copper_axe_head")).toBe(1);
    expect(of(bad, "minigame").at(-1)?.news).toMatchObject({ good: 0, quality: 1 });
  });

  test("two good strikes of three make a 2 star head", () => {
    const world = station("te.anvil", stacks("item.copper_ingot", 3));
    craft(world, "recipe.forge_copper_axe_head");
    strike(world, true);
    strike(world, true);
    strike(world, false);
    expect(starsOf(world, "item.copper_axe_head")).toBe(2);
  });

  test("the wheel: a hold let go in the band is good, one let go early is not", () => {
    const world = station("te.pottery_wheel", stacks("item.clay", 2));
    expect(craft(world, "recipe.throw_clay_pot")).toBeUndefined();
    expect(game(world).kind).toBe("wheel");
    // A release with nothing held changes nothing.
    expect(input(world, "release")).toBeUndefined();
    expect(game(world).done).toBe(0);
    hold(world, true);
    hold(world, false);
    hold(world, true);
    expect(starsOf(world, "item.unfired_clay_pot")).toBe(2);
  });

  test("the loom: six taps counted in pairs, a pair good when both taps are", () => {
    const world = station("te.loom", stacks("item.fiber", 4));
    expect(craft(world, "recipe.linen")).toBeUndefined();
    expect(game(world).kind).toBe("loom");
    beat(world, true);
    beat(world, true);
    beat(world, true);
    beat(world, false);
    beat(world, true);
    expect(game(world).good).toBe(1);
    beat(world, true);
    expect(world.player("a").craftGame).toBeNull();
    expect(starsOf(world, "item.linen")).toBe(2);
  });

  test("skip gives 1 star at once", () => {
    const world = station("te.loom", stacks("item.fiber", 4));
    craft(world, "recipe.linen");
    beat(world, true);
    beat(world, true);
    expect(world.act("a", { type: "minigameSkip", session: game(world).session })).toBeUndefined();
    expect(starsOf(world, "item.linen")).toBe(1);
    expect(world.act("a", { type: "minigameSkip", session: 0 })).toBe("no_session");
  });

  test("an input for another session is refused", () => {
    const world = station("te.loom", stacks("item.fiber", 4));
    craft(world, "recipe.linen");
    const session = game(world).session;
    expect(
      world.act("a", { type: "minigameInput", session: session + 1, kind: "tap", slackTicks: 0 }),
    ).toBe("no_session");
  });

  test("a session left for timeoutSec is skipped, and so is one walked away from", () => {
    const late = station("te.loom", stacks("item.fiber", 4));
    craft(late, "recipe.linen");
    const ticks = late.ticksUntil(() => late.player("a").craftGame === null);
    expect(ticks).toBe(balance.minigame.timeoutSec * 20 + 1);
    expect(starsOf(late, "item.linen")).toBe(1);

    const away = station("te.loom", stacks("item.fiber", 4));
    craft(away, "recipe.linen");
    away.patch("a", { body: { ...away.player("a").body, x: 30.5, y: 4.5 } });
    away.tick();
    expect(away.player("a").craftGame).toBeNull();
    expect(starsOf(away, "item.linen")).toBe(1);
  });

  test("leaving the world hands over what was made", () => {
    const world = station("te.loom", stacks("item.fiber", 4));
    craft(world, "recipe.linen");
    world.step({ type: "leave", profileId: "a" });
    const left = of(world, "left").at(-1)?.player;
    expect(left?.craftGame).toBeNull();
    const linen = left?.inventory.find((s) => s?.item === "item.linen");
    expect(linen?.inst).toEqual({ stars: 1 });
  });

  test("easy mode doubles the windows", () => {
    // The zone of the hammer and the band of the wheel are twice as wide.
    const width = (def: string, recipe: string, items: ItemStack[], easy: boolean) => {
      const world = station(def, items, easy);
      craft(world, recipe);
      const { zoneFrom, zoneTo } = game(world).pattern;
      return zoneTo - zoneFrom;
    };
    const anvil = ["te.anvil", "recipe.forge_copper_axe_head", stacks("item.copper_ingot", 3)];
    const wheel = ["te.pottery_wheel", "recipe.throw_clay_pot", stacks("item.clay", 2)];
    for (const [def, recipe, items] of [anvil, wheel] as const) {
      const plain = width(def as string, recipe as string, items as ItemStack[], false);
      const easy = width(def as string, recipe as string, items as ItemStack[], true);
      expect(easy).toBeCloseTo(Math.min(0.9, plain * balance.minigame.easyMul), 5);
    }

    // A loom tap a little more than one window after the beat counts only in easy mode.
    const lateTap = (easy: boolean) => {
      const world = station("te.loom", stacks("item.fiber", 4), easy);
      craft(world, "recipe.linen");
      const { pattern, startTick } = game(world);
      world.tick(pattern.periodTicks + WINDOW + 1 - (world.state.tick - startTick));
      input(world, "tap");
      return game(world).pairHit;
    };
    expect(lateTap(false)).toBe(false);
    expect(lateTap(true)).toBe(true);
  });
});

describe("kiln stars (6.10)", () => {
  test("the stars from the wheel stay on the piece through the kiln", () => {
    const world = station("te.kiln", [one("item.unfired_bowl", 1, 3), one("item.twig")]);
    expect(world.act("a", interact("deposit"))).toBeUndefined();
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("deposit"))).toBeUndefined();
    const out = () => world.entity(2, 1, 9)?.state.processor?.out[0];
    world.ticksUntil(() => (out() ?? null) !== null);
    expect(out()).toEqual(one("item.bowl", 1, 3));
  });
});

/** Changes what a tile entity holds directly. */
function setState(world: World, change: Partial<TileEntity["state"]>): void {
  const entity = world.entity(AT.x, AT.y, AT.z);
  if (!entity) throw new Error("nothing there");
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${AT.x},${AT.y},${AT.z}`, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

describe("chest upgrades (6.11, test 133)", () => {
  test("a kit turns a chest into the next one with every stack in its slot", () => {
    const world = station("te.wood_chest", [
      ...stacks("item.copper_chest_kit"),
      ...stacks("item.iron_chest_kit"),
    ]);
    const slots: (ItemStack | null)[] = Array(balance.storage.chestWood).fill(null);
    slots[0] = one("item.dirt", 5);
    slots[17] = one("item.twig", 3);
    setState(world, { container: { slots } });

    // An iron kit is for a copper chest: refused and kept.
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("upgrade"))).toBe("kit_tier");
    expect(world.has("a", "item.iron_chest_kit")).toBe(1);

    world.act("a", { type: "selectSlot", slot: 0 });
    expect(world.act("a", interact("upgrade"))).toBeUndefined();
    const copper = world.entity(2, 1, 9);
    expect(copper?.def).toBe("te.copper_chest");
    const grown = copper?.state.container?.slots ?? [];
    expect(grown).toHaveLength(balance.storage.chestCopper);
    expect(grown[0]).toEqual(one("item.dirt", 5));
    expect(grown[17]).toEqual(one("item.twig", 3));
    expect(grown.slice(18).every((s) => s === null)).toBe(true);
    expect(world.has("a", "item.copper_chest_kit")).toBe(0);

    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("upgrade"))).toBeUndefined();
    const iron = world.entity(2, 1, 9);
    expect(iron?.def).toBe("te.iron_chest");
    expect(iron?.state.container?.slots).toHaveLength(balance.storage.chestIron);
    expect(iron?.state.container?.slots[17]).toEqual(one("item.twig", 3));
  });

  test("a kit on anything else is refused", () => {
    const world = station("te.kiln", stacks("item.copper_chest_kit"));
    expect(world.act("a", interact("upgrade"))).toBe("kit_tier");
    expect(world.has("a", "item.copper_chest_kit")).toBe(1);
  });
});

describe("drawers (6.11, test 134)", () => {
  const drawer = (world: World) => world.entity(2, 1, 9)?.state.drawer;

  test("a drawer takes only its item, set by the first one put in", () => {
    const world = station("te.drawer", [...stacks("item.dirt", 40), ...stacks("item.twig", 5)]);
    expect(drawer(world)).toEqual({ item: null, count: 0 });
    expect(world.act("a", interact("store"))).toBeUndefined();
    expect(drawer(world)).toEqual({ item: "item.dirt", count: 40 });
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.player("a").inventory[1]?.item).toBe("item.twig");
    expect(world.act("a", interact("store"))).toBe("drawer_other");
    expect(world.has("a", "item.twig")).toBe(5);
  });

  test("storing puts in the stack in hand and every like stack in the bag", () => {
    const world = station("te.drawer", [
      one("item.dirt", 10),
      one("item.twig", 2),
      one("item.dirt", 30),
    ]);
    expect(world.act("a", interact("store"))).toBeUndefined();
    expect(drawer(world)).toEqual({ item: "item.dirt", count: 40 });
    expect(world.has("a", "item.dirt")).toBe(0);
    expect(world.has("a", "item.twig")).toBe(2);
    // Nothing in hand, nothing to store.
    world.act("a", { type: "selectSlot", slot: 8 });
    expect(world.act("a", interact("store"))).toBe("missing_items");
  });

  test("it holds up to 32 stacks", () => {
    const max = defs.item("item.dirt")?.maxStack ?? 1;
    const world = station("te.drawer", stacks("item.dirt", 5));
    setState(world, {
      drawer: { item: "item.dirt", count: balance.storage.drawerStacks * max - 2 },
    });
    expect(world.act("a", interact("store"))).toBeUndefined();
    expect(drawer(world)?.count).toBe(balance.storage.drawerStacks * max);
    expect(world.has("a", "item.dirt")).toBe(3);
    expect(world.act("a", interact("store"))).toBe("drawer_full");
  });

  test("taking gives a stack at a time and an empty drawer forgets its item", () => {
    const max = defs.item("item.dirt")?.maxStack ?? 1;
    const world = station("te.drawer", []);
    setState(world, { drawer: { item: "item.dirt", count: max + 5 } });
    expect(world.act("a", interact("take"))).toBeUndefined();
    expect(world.has("a", "item.dirt")).toBe(max);
    expect(world.act("a", interact("take"))).toBeUndefined();
    expect(drawer(world)).toEqual({ item: null, count: 0 });
    expect(world.act("a", interact("take"))).toBe("missing_items");
    // And now it takes something else.
    world.join("b", 1.5, 2.5, stacks("item.twig", 3));
    expect(world.act("b", interact("store"))).toBeUndefined();
    expect(drawer(world)).toEqual({ item: "item.twig", count: 3 });
  });

  test("a tool never goes in a drawer", () => {
    const world = station("te.drawer", stacks("item.stone_axe"));
    expect(world.act("a", interact("store"))).toBe("drawer_other");
  });
});

describe("the backpack (6.11, test 135)", () => {
  test("it adds 9 slots once, and a second is refused", () => {
    const world = station("te.kiln", stacks("item.backpack", 1));
    const before = world.player("a").inventory.length;
    // Two backpacks: maxStack is 1, so they take two slots.
    const inventory = [...world.player("a").inventory];
    inventory[1] = one("item.backpack");
    world.patch("a", { inventory });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.player("a").backpack).toBe(true);
    expect(world.player("a").inventory).toHaveLength(before + balance.storage.backpackSlots);
    expect(world.act("a", { type: "useItem", slot: 1 })).toBe("backpack_worn");
    expect(world.has("a", "item.backpack")).toBe(1);
    expect(world.player("a").inventory).toHaveLength(before + balance.storage.backpackSlots);
  });
});
