import { balance, type CookNeed } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs } from "../testing/game";
import type { ItemStack, Stars, TileEntity } from "../world/tileEntities";
import {
  bestRecipe,
  dishStars,
  ingredientOf,
  kitchenAt,
  planDish,
  type Ingredient,
} from "./cooking";
import { Draft, componentOf } from "./draft";
import type { GameEvent } from "./state";

/**
 * Cooking: v0.3 stage C (docs/24-milestone-v0.3-spec.md, 6.7), acceptance
 * tests 116 to 120. The station stands at (2, 1, 9) on the lawn, the
 * player just west of it.
 */

const AT = { x: 2, y: 1, z: 9 } as const;
const { cooking } = balance;
const one = (item: string, count = 1, stars?: Stars): ItemStack =>
  stars === undefined ? { item, count } : { item, count, inst: { stars } };
const cell = (x: number, y = 1, z = 9) => [x, y, z] as const;
const piece = (name: string, x = 2, y = 1, z = 9) => ({ def: `te.${name}`, at: cell(x, y, z) });
const FIRE = piece("campfire", 2, 2);

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

/** Puts stacks straight into a station's slots, as a player would by hand. */
function fill(world: World, items: readonly ItemStack[], x = 2, y = 1, z = 9): void {
  const entity = world.entity(x, y, z);
  const slots = entity?.state.container?.slots;
  if (!entity || !slots) throw new Error("no slots there");
  const next = slots.map((_, i) => items[i] ?? null);
  setEntity(world, { ...entity, state: { ...entity.state, container: { slots: next } } });
}

function setEntity(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

const slotsOf = (world: World, x = 2, y = 1, z = 9) =>
  world.entity(x, y, z)?.state.container?.slots ?? [];
const dishIn = (world: World, x = 2, y = 1, z = 9) =>
  slotsOf(world, x, y, z).find((stack) => stack?.inst && "dish" in stack.inst) ?? undefined;
const numbers = (stack: ItemStack | undefined) =>
  stack?.inst && "dish" in stack.inst ? stack.inst.dish : undefined;

/** A pot by a campfire, or another station, with things in it. */
function station(
  name: string,
  items: readonly ItemStack[],
  extra: ReturnType<typeof piece>[] = [],
) {
  const heated = name === "mixing_bowl" ? [] : [FIRE];
  const world = World.of([LAWN], [piece(name), ...heated, ...extra]).join("a", 1.5, 1.5);
  fill(world, items);
  return world;
}

/** Cooks what is in the station and waits for it. */
function cookAll(world: World): ItemStack | undefined {
  expect(world.act("a", { type: "cook", ...AT })).toBeUndefined();
  world.ticksUntil(() => world.entity(2, 1, 9)?.state.cooking?.doneAtTick === null, 2000);
  return dishIn(world);
}

/** The first item in content that fills a need, standing for it in a mix. */
/** One of an item, prepped at the cutting board when a need asks for it (v0.8, call 33). */
const prepped = (item: string, prep?: "sliced" | "minced"): ItemStack =>
  prep ? { item, count: 1, inst: { stars: 1, prep } } : one(item);

function exampleOf(need: CookNeed): string {
  if ("item" in need) return need.item;
  const found = defs.items.find((item) =>
    "group" in need ? item.food?.group === need.group : item.food && item.tags.includes(need.tag),
  );
  if (!found) throw new Error("nothing fills a need");
  return found.id;
}

const draftOf = (world: World) => new Draft(world.state, world.ctx, world.state.tick);
const ingredients = (draft: Draft, items: readonly ItemStack[]): Ingredient[] =>
  items.map((stack) => {
    const made = ingredientOf(draft, stack);
    if (!made) throw new Error(`${stack.item} is not food`);
    return made;
  });

describe("matching (6.7, acceptance test 116)", () => {
  test("every named recipe is made from what it needs, at its own station", () => {
    const draft = draftOf(World.of([LAWN]));
    const recipes = draft.lookups.cookRecipesAt;
    const all = defs.items.length > 0 ? World.of([LAWN]).ctx.content.cookRecipes : [];
    expect(all?.length).toBe(64);
    for (const recipe of all ?? []) {
      const mix = ingredients(
        draft,
        recipe.needs.map((need) => prepped(exampleOf(need), need.prep)),
      );
      expect(bestRecipe(draft, recipe.station, mix)?.recipe.id, recipe.id).toBe(recipe.id);
      expect(recipes(recipe.station)).toContain(recipe);
    }
  });

  test("the recipe with the most needs wins, and each extra adds half its healing", () => {
    // Turnip soup is tried first and fits, but pumpkin soup fills three needs.
    const world = station("pot", [
      one("item.turnip"),
      one("item.pumpkin"),
      one("item.onion"),
      one("item.water_cup"),
    ]);
    const dish = cookAll(world);
    expect(dish?.item).toBe("item.pumpkin_soup");
    // (12 + 6 + 0) x 1.5, and half the turnip's 8.
    expect(numbers(dish)?.heal).toBe(Math.round(18 * cooking.healMul + 8 * 0.5));
    expect(numbers(dish)?.buffs).toEqual([
      { modifier: "modifier.dish.pumpkin_soup", sec: cooking.buffSec },
    ]);
  });

  test("a tie goes to the recipe that comes first, and a vague recipe comes last", () => {
    const draft = draftOf(World.of([LAWN]));
    const at = (station: string, ...items: string[]) =>
      bestRecipe(
        draft,
        station,
        ingredients(
          draft,
          items.map((item) => one(item)),
        ),
      )?.recipe.id;
    // Petal salad and garden salad both fill three needs.
    expect(
      at("station.mixing_bowl", "item.daisy", "item.turnip", "item.carrot", "item.potato"),
    ).toBe("cook.petal_salad");
    // Garden stew takes any three vegetables, but tomato soup names its own.
    expect(at("station.pot", "item.tomato", "item.tomato", "item.onion")).toBe("cook.tomato_soup");
    expect(at("station.pot", "item.turnip", "item.carrot", "item.potato")).toBe("cook.garden_stew");
  });

  test("each need takes an ingredient of its own", () => {
    const draft = draftOf(World.of([LAWN]));
    // Berry juice wants two berries: one strawberry is not enough.
    const short = ingredients(draft, [one("item.strawberry"), one("item.water_cup")]);
    expect(bestRecipe(draft, "station.mixing_bowl", short)).toBeUndefined();
    const juice = ingredients(draft, [
      one("item.strawberry"),
      one("item.cherry"),
      one("item.water_cup"),
    ]);
    expect(bestRecipe(draft, "station.mixing_bowl", juice)?.recipe.id).toBe("cook.berry_juice");
  });
});

describe("plain dishes (6.7, acceptance test 117)", () => {
  test("a mix no recipe fits makes the plain dish, named after its two strongest ingredients", () => {
    // Two vegetables and water: too few for the stew, and no turnip for turnip soup.
    const world = station("pot", [one("item.bean"), one("item.potato"), one("item.water_cup")]);
    const dish = cookAll(world);
    expect(dish?.item).toBe("item.plain_soup");
    expect(numbers(dish)).toEqual({
      stars: 0,
      heal: Math.round((6 + 10 + 0) * cooking.plainHeal),
      // Earthy 2 against savory 1 and fresh 1.
      buffs: [{ modifier: "modifier.flavor.earthy", sec: cooking.buffSec }],
      from: ["item.potato", "item.bean"],
    });
  });

  test("a tie between flavors goes to the first in the list, and water has none", () => {
    // A carrot is sweet 1 and earthy 1.
    const world = station("skillet", [one("item.carrot")]);
    expect(numbers(cookAll(world))?.buffs).toEqual([
      { modifier: "modifier.flavor.sweet", sec: cooking.buffSec },
    ]);
    // Water has no flavor, so a cup of it alone gives no buff.
    const water = station("mixing_bowl", [one("item.water_cup")]);
    expect(numbers(cookAll(water))).toMatchObject({
      heal: 0,
      buffs: [],
      from: ["item.water_cup"],
    });
  });
});

describe("stars, healing and buff time (6.7, acceptance test 118)", () => {
  const cook = (level: number, stars: Stars[]) => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    world.patch("a", { skills: { "skill.cooking": { level, xp: 0 } } });
    const draft = draftOf(world);
    const def = componentOf(defs.tileEntityDef("te.skillet"), "cooking");
    if (!def) throw new Error("no skillet");
    const mix = ingredients(
      draft,
      stars.map((s) => one("item.button_cap", 1, s)),
    );
    return numbers(planDish(draft, world.player("a"), def, mix).dish);
  };

  test.each([0, 1, 2, 3] as const)("one %i star mushroom, at Cooking 1 and 10", (s) => {
    // Fried mushrooms: one fungus, heals 8, times 1.5.
    const base = 8 * cooking.healMul;
    const plain = cook(1, [s]);
    expect(plain?.stars).toBe(s);
    expect(plain?.heal).toBe(Math.round(base * (1 + cooking.healPerStar * s)));
    expect(plain?.buffs[0]?.sec).toBeCloseTo(cooking.buffSec * (1 + cooking.buffSecPerStar * s));

    // Level 10 adds 0.9 stars, which a whole number of stars never reaches.
    const skilled = cook(10, [s]);
    expect(skilled?.stars).toBe(s);
    expect(skilled?.heal).toBe(Math.round(base * (1 + cooking.healPerStar * s) * 1.18));
  });

  test("the Chef's perks: slow simmer lengthens buffs, plating adds a star now and then (v0.7, 5.1)", () => {
    const chef = (rank: number, seed: number) => {
      const world = World.of([LAWN], [], { seed }).join("a", 1.5, 1.5);
      world.patch("a", {
        callings: { active: "calling.chef", ranks: { "calling.chef": { rank, xp: 0 } } },
      });
      const draft = draftOf(world);
      const def = componentOf(defs.tileEntityDef("te.skillet"), "cooking");
      if (!def) throw new Error("no skillet");
      return numbers(
        planDish(draft, world.player("a"), def, ingredients(draft, [one("item.button_cap")])).dish,
      );
    };
    // Rank 1 has no perk: the plain numbers.
    expect(chef(1, 1)?.stars).toBe(0);
    expect(chef(1, 1)?.buffs[0]?.sec).toBeCloseTo(cooking.buffSec);
    // At rank 4 a dish of no stars lasts 15 percent longer, and some seeds give a star.
    const seeds = Array.from({ length: 40 }, (_, i) => chef(4, i + 1));
    const plain = seeds.filter((dish) => dish?.stars === 0);
    expect(plain[0]?.buffs[0]?.sec).toBeCloseTo(cooking.buffSec * 1.15);
    const starred = seeds.filter((dish) => dish?.stars === 1).length;
    expect(starred).toBeGreaterThan(0);
    expect(starred).toBeLessThan(15);
  });

  test("a cook's level lifts a mix of 1 and 2 stars to 2, and never past 3", () => {
    expect(cook(1, [1, 2])?.stars).toBe(1);
    expect(cook(10, [1, 2])?.stars).toBe(2);
    expect(dishStars(3, 50, cooking.starsPerCookingLevel)).toBe(3);
    expect(dishStars(0, 1, cooking.starsPerCookingLevel)).toBe(0);
    // Two mushrooms: one fills the need, the other is an extra.
    expect(cook(1, [0, 0])?.heal).toBe(Math.round(8 * cooking.healMul + 8 * 0.5));
  });
});

describe("heat and timing (6.7, acceptance test 119)", () => {
  test("the pot, skillet and oven refuse without heat, and the bowl needs none", () => {
    for (const name of ["pot", "skillet", "oven"]) {
      const cold = World.of([LAWN], [piece(name)]).join("a", 1.5, 1.5);
      fill(cold, [one("item.turnip")]);
      const before = cold.state;
      expect(cold.act("a", { type: "cook", ...AT }), name).toBe("needs_heat");
      expect(cold.state).toBe(before);
    }
    const bowl = station("mixing_bowl", [one("item.turnip")]);
    expect(bowl.act("a", { type: "cook", ...AT })).toBeUndefined();
    // At once: the dish is already in the bowl.
    expect(dishIn(bowl)?.item).toBe("item.plain_salad");
  });

  test("a fire below, beside, or by any piece of the kitchen warms a station", () => {
    const below = World.of([LAWN], [piece("pot"), piece("campfire", 2, 1, 8)]).join("a", 1.5, 1.5);
    fill(below, [one("item.turnip")]);
    expect(below.act("a", { type: "cook", ...AT })).toBeUndefined();

    // An unlit furnace by the counter does nothing; a lit one warms the whole kitchen.
    const kitchen = [piece("pot"), piece("counter", 3), piece("furnace", 4)];
    const cold = World.of([LAWN], kitchen).join("a", 1.5, 1.5);
    fill(cold, [one("item.turnip")]);
    expect(cold.act("a", { type: "cook", ...AT })).toBe("needs_heat");
    const furnace = cold.entity(4, 1, 9);
    const processor = furnace?.state.processor;
    if (!furnace || !processor) throw new Error("no furnace");
    setEntity(cold, {
      ...furnace,
      state: { ...furnace.state, processor: { ...processor, recipe: "recipe.smelt_copper" } },
    });
    expect(cold.act("a", { type: "cook", ...AT })).toBeUndefined();
  });

  test("a dish takes the station's time, one of each stack goes in, and the pot waits meanwhile", () => {
    const world = station("pot", [one("item.turnip", 3), one("item.water_cup", 2)]);
    expect(world.act("a", { type: "cook", ...AT })).toBeUndefined();
    expect(slotsOf(world).filter(Boolean)).toEqual([one("item.turnip", 2), one("item.water_cup")]);
    expect(world.act("a", { type: "cook", ...AT })).toBe("busy");
    expect(world.ticksUntil(() => dishIn(world) !== undefined)).toBe(cooking.potSec * 20);
    expect(dishIn(world)?.item).toBe("item.turnip_soup");
    // Nothing that is not food goes in, and an empty pot has nothing to cook.
    const odd = station("pot", [one("item.twig")]);
    expect(odd.act("a", { type: "cook", ...AT })).toBe("wrong_target");
    const empty = station("pot", []);
    expect(empty.act("a", { type: "cook", ...AT })).toBe("missing_items");
  });

  test("nothing goes into a pot while it cooks, and a cooking pot cannot be broken", () => {
    const world = station("pot", [one("item.turnip")]);
    world.patch("a", {
      inventory: world.player("a").inventory.map((_, i) => (i === 0 ? one("item.carrot") : null)),
    });
    expect(world.act("a", { type: "interact", verb: "open", ...AT })).toBeUndefined();
    expect(world.act("a", { type: "cook", ...AT })).toBeUndefined();
    const into = {
      type: "moveItem",
      from: { c: "inv", slot: 0 },
      to: { c: "container", slot: -1 },
      count: 1,
    } as const;
    expect(world.act("a", into)).toBe("busy");
    expect(world.act("a", { type: "breakStart", ...AT })).toBe("not_empty");
  });

  test("a dish keeps cooking through banked time", () => {
    const world = station("pot", [one("item.turnip"), one("item.water_cup")]);
    expect(world.act("a", { type: "cook", ...AT })).toBeUndefined();
    world.catchUp(cooking.potSec * 20 + 1);
    expect(dishIn(world)?.item).toBe("item.turnip_soup");
  });
});

describe("kitchens (6.7, acceptance test 120)", () => {
  const LAYOUT = [
    piece("pot"),
    piece("counter", 3),
    piece("pantry", 4),
    piece("sink", 4, 2),
    piece("oven", 3, 2, 10),
  ];

  test("pieces that touch side to side, a layer apart at most, form one kitchen", () => {
    const zone = draftOf(World.of([LAWN], LAYOUT)).zone(HOME);
    if (!zone) throw new Error("no zone");
    expect(kitchenAt(zone, AT)).toHaveLength(5);
    // Two layers up is too far, and a diagonal does not touch.
    const apart = draftOf(
      World.of([LAWN], [piece("pot"), piece("counter", 3, 1, 11), piece("pantry", 3, 2)]),
    ).zone(HOME);
    if (!apart) throw new Error("no zone");
    expect(kitchenAt(apart, AT)).toHaveLength(1);
    // A pot alone is a kitchen of one, and a chest is no piece at all.
    expect(kitchenAt(zone, { x: 0, y: 0, z: 9 })).toEqual([]);
  });

  test("breaking a piece splits a kitchen", () => {
    const zone = draftOf(World.of([LAWN], LAYOUT.slice(0, 4))).zone(HOME);
    if (!zone) throw new Error("no zone");
    zone.removeEntity(3, 1, 9);
    expect(kitchenAt(zone, AT)).toHaveLength(1);
    expect(kitchenAt(zone, { x: 4, y: 1, z: 9 })).toHaveLength(2);
  });

  test("the Almanac counts the most pieces a kitchen has had", () => {
    const world = World.of([LAWN], LAYOUT.slice(0, 3)).join("a", 1.5, 1.5, [one("item.sink")]);
    expect(world.act("a", { type: "place", slot: 0, x: 4, y: 2, z: 9 })).toBeUndefined();
    expect(world.state.counters["kitchen"]).toBe(4);
    // A smaller kitchen later does not lower it.
    expect(world.act("a", { type: "breakStart", x: 4, y: 2, z: 9 })).toBeUndefined();
    world.ticksUntil(() => !world.entity(4, 2, 9), 2000);
    expect(world.state.counters["kitchen"]).toBe(4);
  });

  test("a kitchen of 40 pieces is found whole, once, and kept until a piece changes", () => {
    const pieces = Array.from({ length: 40 }, (_, i) => piece("counter", i % 8, Math.floor(i / 8)));
    const zone = draftOf(World.of([LAWN], pieces)).zone(HOME);
    if (!zone) throw new Error("no zone");
    const kitchen = kitchenAt(zone, { x: 0, y: 0, z: 9 });
    expect(kitchen).toHaveLength(40);
    // Asked from any of its pieces, the same kitchen comes back without a second search.
    expect(kitchenAt(zone, { x: 7, y: 4, z: 9 })).toBe(kitchen);
    zone.removeEntity(7, 4, 9);
    expect(kitchenAt(zone, { x: 0, y: 0, z: 9 })).toHaveLength(39);
  });
});

describe("discovery, the cookbook and the skill (6.7)", () => {
  test("a dish new to a cook joins their cookbook, counts once for the world and teaches more", () => {
    const world = station("pot", [one("item.turnip", 2), one("item.water_cup", 2)]);
    world.join("b", 1.5, 2.5);
    cookAll(world);
    expect(world.player("a").cookbook).toEqual(["item.turnip_soup"]);
    expect(of(world, "dish")).toEqual([
      { type: "dish", profileId: "a", dish: "item.turnip_soup", discovered: true },
    ]);
    // 5 a dish, 2 an ingredient, 25 for a named recipe found.
    expect(world.player("a").skills["skill.cooking"]).toEqual({ level: 1, xp: 5 + 4 + 25 });
    expect(world.state.counters).toMatchObject({ cooked: 1, discovered: 1 });

    // The same dish by someone new: their cookbook grows, the world's union does not.
    world.events = [];
    fill(world, [one("item.turnip"), one("item.water_cup")]);
    expect(world.act("b", { type: "cook", ...AT })).toBeUndefined();
    expect(world.player("b").cookbook).toEqual(["item.turnip_soup"]);
    expect(world.state.counters).toMatchObject({ cooked: 2, discovered: 1 });
  });

  test("a plain dish joins the cookbook too, with no reward for finding it", () => {
    const world = station("mixing_bowl", [one("item.turnip")]);
    expect(world.act("a", { type: "cook", ...AT })).toBeUndefined();
    expect(world.player("a").cookbook).toEqual(["item.plain_salad"]);
    expect(world.player("a").skills["skill.cooking"]).toEqual({ level: 1, xp: 5 + 2 });
  });

  test("eating a dish counts it for the Almanac", () => {
    const world = station("mixing_bowl", [one("item.turnip")]);
    world.act("a", { type: "cook", ...AT });
    const dish = dishIn(world);
    if (!dish) throw new Error("no dish");
    world.patch("a", {
      inventory: world.player("a").inventory.map((_, i) => (i === 0 ? dish : null)),
    });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.state.counters).toMatchObject({ eaten: 1, "eaten:item.plain_salad": 1 });
    expect(of(world, "journal")).toEqual([
      { type: "journal", profileId: "a", dish: "item.plain_salad" },
    ]);
  });
});

describe("cooking in a kitchen (6.7)", () => {
  const KITCHEN = [piece("pot"), FIRE, piece("counter", 3), piece("pantry", 4)];

  function kitchen(): World {
    const world = World.of([LAWN], KITCHEN).join("a", 1.5, 1.5);
    world.patch("a", { cookbook: ["item.turnip_soup"] });
    return world;
  }

  test("a known recipe is made from the larders, the fewest stars first", () => {
    const world = kitchen();
    fill(world, [one("item.turnip", 2, 3), one("item.water_cup")], 3);
    fill(world, [one("item.turnip", 1, 1)], 4);
    const ask = { type: "kitchenCook", ...AT, recipeId: "cook.turnip_soup" } as const;
    expect(world.act("a", ask)).toBeUndefined();
    expect(slotsOf(world, 3)).toContainEqual(one("item.turnip", 2, 3));
    expect(slotsOf(world, 3)).not.toContainEqual(one("item.water_cup"));
    expect(slotsOf(world, 4).filter(Boolean)).toEqual([]);
    world.ticksUntil(() => dishIn(world) !== undefined, 2000);
    // A 1 star turnip and a 0 star cup: half a star, so none.
    expect(numbers(dishIn(world))?.stars).toBe(0);
  });

  test("a missing ingredient is refused with the list, and an unknown recipe is locked", () => {
    const world = kitchen();
    fill(world, [one("item.turnip")], 3);
    const before = world.state;
    const result = world.step({
      type: "kitchenCook",
      profileId: "a",
      ...AT,
      recipeId: "cook.turnip_soup",
    });
    expect(result).toBe("missing");
    expect(world.state).toBe(before);
    expect(world.act("a", { type: "kitchenCook", ...AT, recipeId: "cook.garden_stew" })).toBe(
      "locked",
    );
    expect(world.act("a", { type: "kitchenCook", ...AT, recipeId: "cook.bread" })).toBe(
      "wrong_target",
    );
  });

  test("opening a station in a kitchen says what it can make and what is missing", () => {
    const world = kitchen();
    fill(world, [one("item.turnip")], 3);
    expect(world.act("a", { type: "interact", verb: "open", ...AT })).toBeUndefined();
    expect(of(world, "kitchen")).toEqual([
      {
        type: "kitchen",
        profileId: "a",
        ...AT,
        can: [{ recipeId: "cook.turnip_soup", missing: [{ item: "item.water_cup" }] }],
      },
    ]);
  });
});

describe("cooking v2 (v0.8, 5.6, 349 and 350)", () => {
  const dishStack = (item: string, modifier: string): ItemStack => ({
    item,
    count: 1,
    inst: { dish: { stars: 0, heal: 0, buffs: [{ modifier, sec: 60 }] } },
  });

  test("350: a meal, a drink and a dessert hold their buffs at once", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    world.patch("a", {
      inventory: [
        dishStack("item.honey_carrots", "modifier.dish.honey_carrots"),
        dishStack("item.berry_fizz", "modifier.dish.berry_fizz"),
        dishStack("item.honey_cake", "modifier.dish.honey_cake"),
        dishStack("item.jam_tart", "modifier.dish.jam_tart"),
        ...new Array<null>(32).fill(null),
      ],
    });
    for (const slot of [0, 1, 2]) {
      expect(world.act("a", { type: "useItem", slot })).toBeUndefined();
    }
    const held = () => world.player("a").modifiers.map((one) => [one.id, one.from]);
    expect(held()).toEqual([
      ["modifier.dish.honey_carrots", "meal"],
      ["modifier.dish.berry_fizz", "drink"],
      ["modifier.dish.honey_cake", "dessert"],
    ]);
    // A second dessert takes the first one's place, and leaves the meal and drink.
    expect(world.act("a", { type: "useItem", slot: 3 })).toBeUndefined();
    expect(held()).toEqual([
      ["modifier.dish.honey_carrots", "meal"],
      ["modifier.dish.berry_fizz", "drink"],
      ["modifier.dish.jam_tart", "dessert"],
    ]);
  });

  test("349: mastery stars come at 10, 30 and 60 cooks and shorten the time", () => {
    const tart = [one("item.jam"), one("item.flour"), one("item.butter")];
    const timeAt = (cooks: number) => {
      const world = station("dessert_bench", tart);
      world.patch("a", { mastery: { "cook.jam_tart": cooks } });
      const start = world.state.tick;
      expect(world.act("a", { type: "cook", ...AT })).toBeUndefined();
      const done = world.entity(2, 1, 9)?.state.cooking?.doneAtTick ?? 0;
      return { ticks: done - start, world };
    };
    const plain = timeAt(9);
    expect(plain.world.player("a").mastery?.["cook.jam_tart"]).toBe(10);
    expect(timeAt(10).ticks).toBe(Math.round(plain.ticks * 0.9));
    expect(timeAt(29).ticks).toBe(Math.round(plain.ticks * 0.9));
    expect(timeAt(30).ticks).toBe(Math.round(plain.ticks * 0.8));
    expect(timeAt(60).ticks).toBe(Math.round(plain.ticks * 0.7));
    // Reaching a star says so.
    expect(of(plain.world, "mastery")).toHaveLength(1);
  });

  test("349: a signature needs three stars, is filtered, and names the dish", () => {
    const world = station("dessert_bench", [
      one("item.jam"),
      one("item.flour"),
      one("item.butter"),
    ]);
    const name = (text: string) =>
      world.act("a", { type: "signature", recipe: "cook.jam_tart", name: text });
    world.patch("a", { mastery: { "cook.jam_tart": 59 } });
    expect(name("Nana's tart")).toBe("locked");
    world.patch("a", { mastery: { "cook.jam_tart": 60 } });
    expect(name("  Nana's tart that is far too long  ")).toBeUndefined();
    expect(world.player("a").signatures?.["cook.jam_tart"]).toBe("Nana's tart that is far ");
    world.state = { ...world.state, filter: true };
    expect(name("shit tart")).toBeUndefined();
    expect(world.player("a").signatures?.["cook.jam_tart"]).not.toContain("shit");
    expect(name("Nana's tart")).toBeUndefined();
    const dish = cookAll(world);
    expect(numbers(dish)).toMatchObject({ signature: "Nana's tart" });
    // An empty name clears it.
    expect(name("")).toBeUndefined();
    expect(world.player("a").signatures?.["cook.jam_tart"]).toBeUndefined();
  });

  test("a cutting board slices for a star and minces with a knife in the bag", () => {
    const world = World.of([LAWN], [piece("cutting_board")]).join("a", 1.5, 1.5);
    const prep = () => world.act("a", { type: "interact", verb: "work", ...AT });
    world.patch("a", { inventory: [one("item.carrot", 2, 1), ...new Array<null>(35).fill(null)] });
    expect(prep()).toBe("missing");
    world.patch("a", {
      inventory: [
        one("item.carrot", 2, 1),
        one("item.kitchen_knife"),
        ...new Array<null>(34).fill(null),
      ],
    });
    expect(prep()).toBeUndefined();
    const bag = () => world.player("a").inventory.filter((stack) => stack?.item === "item.carrot");
    expect(bag()).toEqual([
      one("item.carrot", 1, 1),
      { item: "item.carrot", count: 1, inst: { stars: 2, prep: "sliced" } },
    ]);
    // Mincing a sliced one keeps its stars.
    world.patch("a", { selected: 2 });
    expect(prep()).toBeUndefined();
    expect(bag()[1]).toEqual({ item: "item.carrot", count: 1, inst: { stars: 2, prep: "minced" } });
    expect(prep()).toBe("already_known");
  });
});
