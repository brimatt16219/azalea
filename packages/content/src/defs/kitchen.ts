import { balance } from "../balance";
import {
  defineCookRecipe,
  defineItem,
  defineModifier,
  defineRecipe,
  defineTileEntity,
} from "../define";
import type { ComponentDef, Flavor, StatId } from "../schema";
import { FOOD } from "./food";

/**
 * v0.3 stage C, the Kitchen (docs/24-milestone-v0.3-spec.md, 5.2, 5.3, 5.5
 * and 5.6): the quern, four cooking stations, the kitchen pieces, flour,
 * sugar and water cups, and every dish with its named recipe and its buff.
 * The rules that cook are in packages/sim (cooking.ts). The four fish dishes
 * joined with the fish (stage D, `waters.ts`).
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;
const SECOND_PETAL = { flag: "bloom.2" } as const;
const { cooking } = balance;

/** Tags as plain strings, so a family's tag lists stay one type. */
const tagged = (...tags: string[]): string[] => tags;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

// Stations (5.2, 6.7)

const STATIONS = {
  pot: { sec: cooking.potSec, heat: true, plain: "plain_soup" },
  skillet: { sec: cooking.skilletSec, heat: true, plain: "plain_fry" },
  oven: { sec: cooking.ovenSec, heat: true, plain: "plain_bake" },
  mixing_bowl: { sec: cooking.bowlSec, heat: false, plain: "plain_salad" },
} as const;
export type CookStation = keyof typeof STATIONS;
const STATION_NAMES = Object.keys(STATIONS) as CookStation[];

// Dishes (5.6)

type Need =
  { item: string } | { group: "veg" | "fruit" | "fungus" | "flower" | "fish" } | { tag: string };
type Effect = readonly [StatId, "add" | "mul", number];

interface DishSpec {
  station: CookStation;
  needs: readonly Need[];
  buff: readonly Effect[];
  /** Its drawing: a ramp swap of one of the dish shapes. */
  sprite: string;
  drink?: true;
}

const item = (name: string): Need => ({ item: `item.${name}` });
const WATER = item("water_cup");
const VEG: Need = { group: "veg" };
const FRUIT: Need = { group: "fruit" };
const FUNGUS: Need = { group: "fungus" };
const FLOWER: Need = { group: "flower" };
const FISH: Need = { group: "fish" };
const BERRY: Need = { tag: "berry" };
const EGG = item("egg");
const MILK = item("milk");

const DISHES = {
  // The pot.
  turnip_soup: {
    station: "pot",
    needs: [item("turnip"), WATER],
    buff: [["breakSpeed", "mul", 1.1]],
    sprite: "item.dish.soup",
  },
  mushroom_soup: {
    station: "pot",
    needs: [FUNGUS, FUNGUS, item("onion")],
    buff: [["luck", "add", 3]],
    sprite: "item.dish.soup@mushroom",
  },
  tomato_soup: {
    station: "pot",
    needs: [item("tomato"), item("tomato"), item("onion")],
    buff: [["toolWear", "mul", 0.9]],
    sprite: "item.dish.soup@tomato",
  },
  pumpkin_soup: {
    station: "pot",
    needs: [item("pumpkin"), item("onion"), WATER],
    buff: [["cropYield", "add", 0.05]],
    sprite: "item.dish.soup@pumpkin",
  },
  bean_chili: {
    station: "pot",
    needs: [item("bean"), item("pepper"), item("tomato")],
    buff: [["breakSpeed.pickaxe", "mul", 1.15]],
    sprite: "item.dish.soup@chili",
  },
  flower_tea: {
    station: "pot",
    needs: [FLOWER, WATER],
    buff: [["moveSpeed", "mul", 1.1]],
    sprite: "item.dish.tea",
    drink: true,
  },
  // v0.4 stage D (docs/25-milestone-v0.4-spec.md, 5.8): the eight dishes of eggs and dairy.
  creamy_chowder: {
    station: "pot",
    needs: [FISH, MILK, item("potato")],
    buff: [
      ["fishingSize", "add", 0.1],
      ["fishingBite", "mul", 0.9],
    ],
    sprite: "item.dish.soup@creamy",
  },
  milk_pudding: {
    station: "pot",
    needs: [MILK, item("sugar"), item("flour")],
    buff: [["luck", "add", 2]],
    sprite: "item.dish.soup@pudding",
  },
  fish_chowder: {
    station: "pot",
    needs: [FISH, item("potato"), WATER],
    buff: [["fishingBite", "mul", 0.85]],
    sprite: "item.dish.soup@chowder",
  },
  // Any three vegetables: last, so a recipe that names its vegetables wins a tie.
  garden_stew: {
    station: "pot",
    needs: [VEG, VEG, VEG],
    buff: [["workSpeed", "mul", 1.1]],
    sprite: "item.dish.soup@stew",
  },
  // The skillet.
  hash_browns: {
    station: "skillet",
    needs: [item("potato"), item("onion")],
    buff: [["breakSpeed.shovel", "mul", 1.15]],
    sprite: "item.dish.plate",
  },
  fried_mushrooms: {
    station: "skillet",
    needs: [FUNGUS],
    buff: [["luck", "add", 2]],
    sprite: "item.dish.plate@mushroom",
  },
  stir_fry: {
    station: "skillet",
    needs: [item("pepper"), VEG, VEG],
    buff: [
      ["workSpeed", "mul", 1.1],
      ["moveSpeed", "mul", 1.05],
    ],
    sprite: "item.dish.plate@greens",
  },
  omelette: {
    station: "skillet",
    needs: [EGG, EGG, item("onion")],
    buff: [
      ["breakSpeed", "mul", 1.1],
      ["luck", "add", 1],
    ],
    sprite: "item.dish.plate@omelette",
  },
  pancakes: {
    station: "skillet",
    needs: [item("flour"), EGG, MILK],
    buff: [["moveSpeed", "mul", 1.1]],
    sprite: "item.dish.plate@pancake",
  },
  pan_fried_fish: {
    station: "skillet",
    needs: [FISH],
    buff: [["fishingSize", "add", 0.1]],
    sprite: "item.dish.plate@fish",
  },
  fish_cakes: {
    station: "skillet",
    needs: [FISH, item("potato"), item("flour")],
    buff: [
      ["fishingBite", "mul", 0.85],
      ["fishingSize", "add", 0.05],
    ],
    sprite: "item.dish.plate@fishcake",
  },
  glazed_carrots: {
    station: "skillet",
    needs: [item("carrot"), item("sugar")],
    buff: [["breakSpeed.axe", "mul", 1.15]],
    sprite: "item.dish.plate@carrot",
  },
  // The oven.
  bread: {
    station: "oven",
    needs: [item("flour"), WATER],
    buff: [["breakSpeed", "mul", 1.1]],
    sprite: "item.dish.bread",
  },
  apple_pie: {
    station: "oven",
    needs: [item("apple"), item("flour"), item("sugar")],
    buff: [["luck", "add", 4]],
    sprite: "item.dish.pie",
  },
  cherry_tart: {
    station: "oven",
    needs: [item("cherry"), item("flour"), item("sugar")],
    buff: [["moveSpeed", "mul", 1.1]],
    sprite: "item.dish.pie@cherry",
  },
  pumpkin_pie: {
    station: "oven",
    needs: [item("pumpkin"), item("flour"), item("sugar")],
    buff: [
      ["cropYield", "add", 0.05],
      ["luck", "add", 2],
    ],
    sprite: "item.dish.pie@pumpkin",
  },
  custard: {
    station: "oven",
    needs: [EGG, MILK, item("sugar")],
    buff: [["luck", "add", 3]],
    sprite: "item.dish.pie@custard",
  },
  quiche: {
    station: "oven",
    needs: [EGG, item("flour"), VEG],
    buff: [["cropYield", "add", 0.05]],
    sprite: "item.dish.pie@quiche",
  },
  butter_cookies: {
    station: "oven",
    needs: [item("butter"), item("flour"), item("sugar")],
    buff: [
      ["moveSpeed", "mul", 1.05],
      ["luck", "add", 2],
    ],
    sprite: "item.dish.bread@cookie",
  },
  roasted_roots: {
    station: "oven",
    needs: [item("turnip"), item("carrot"), item("potato")],
    buff: [["toolWear", "mul", 0.85]],
    sprite: "item.dish.plate@roots",
  },
  baked_fish: {
    station: "oven",
    needs: [FISH, item("onion"), FLOWER],
    buff: [["fishingSize", "add", 0.15]],
    sprite: "item.dish.plate@baked",
  },
  garden_flatbread: {
    station: "oven",
    needs: [item("flour"), item("tomato"), VEG],
    buff: [["workSpeed", "mul", 1.1]],
    sprite: "item.dish.bread@flat",
  },
  // The mixing bowl.
  fruit_salad: {
    station: "mixing_bowl",
    needs: [FRUIT, FRUIT, FRUIT],
    buff: [["luck", "add", 2]],
    sprite: "item.dish.salad@fruit",
  },
  petal_salad: {
    station: "mixing_bowl",
    needs: [FLOWER, VEG, VEG],
    buff: [["luck", "add", 3]],
    sprite: "item.dish.salad@petal",
  },
  egg_salad: {
    station: "mixing_bowl",
    needs: [EGG, VEG],
    buff: [["workSpeed", "mul", 1.05]],
    sprite: "item.dish.salad@egg",
  },
  berry_juice: {
    station: "mixing_bowl",
    needs: [BERRY, BERRY, WATER],
    buff: [["moveSpeed", "mul", 1.05]],
    sprite: "item.dish.glass",
    drink: true,
  },
  pear_cooler: {
    station: "mixing_bowl",
    needs: [item("pear"), item("sugar"), WATER],
    buff: [["workSpeed", "mul", 1.05]],
    sprite: "item.dish.glass@pear",
    drink: true,
  },
  // Last for the same reason as the stew.
  garden_salad: {
    station: "mixing_bowl",
    needs: [VEG, VEG, VEG],
    buff: [["moveSpeed", "mul", 1.1]],
    sprite: "item.dish.salad",
  },
} as const satisfies Record<string, DishSpec>;

export type NamedDish = keyof typeof DISHES;
export const NAMED_DISHES = Object.keys(DISHES) as NamedDish[];

/** The plain dish of each station, made when no named recipe fits (6.7). */
const PLAIN = {
  plain_soup: "item.dish.soup@plain",
  plain_fry: "item.dish.plate@plain",
  plain_bake: "item.dish.bread@plain",
  plain_salad: "item.dish.salad@plain",
} as const;
const PLAIN_NAMES = Object.keys(PLAIN) as (keyof typeof PLAIN)[];

/** The one buff of a plain dish, from the strongest flavor in the mix (6.7). */
const FLAVOR_BUFFS = {
  sweet: ["luck", "add", 1],
  savory: ["breakSpeed", "mul", 1.05],
  spicy: ["workSpeed", "mul", 1.05],
  fresh: ["moveSpeed", "mul", 1.05],
  earthy: ["toolWear", "mul", 0.95],
} as const satisfies Record<Flavor, Effect>;
const FLAVORS = Object.keys(FLAVOR_BUFFS) as Flavor[];

const effectsOf = (effects: readonly Effect[]) =>
  effects.map(([stat, op, value]) => ({ stat, op, value }));

/** Meal buffs are named after their dish (5.8). The stars are applied when it is cooked. */
export const kitchenModifiers = [
  ...NAMED_DISHES.map((dish) =>
    defineModifier({
      id: `modifier.dish.${dish}`,
      name: `item.${dish}.name`,
      effects: effectsOf(DISHES[dish].buff),
    }),
  ),
  ...FLAVORS.map((flavor) =>
    defineModifier({
      id: `modifier.flavor.${flavor}`,
      name: `modifier.flavor.${flavor}.name`,
      effects: effectsOf([FLAVOR_BUFFS[flavor]]),
    }),
  ),
];

export const cookRecipes = NAMED_DISHES.map((dish) => {
  const spec: DishSpec = DISHES[dish];
  return defineCookRecipe({
    id: `cook.${dish}`,
    station: `station.${spec.station}`,
    needs: [...spec.needs],
    dish: `item.${dish}`,
    buffs: [{ modifier: `modifier.dish.${dish}`, sec: cooking.buffSec }],
    healMul: cooking.healMul,
  });
});

const dishItem = (id: string, sprite: string, drink: boolean) =>
  defineItem({
    id: `item.${id}`,
    name: `item.${id}.name`,
    description: `item.${id}.desc`,
    sprite,
    maxStack: 16,
    tags: tagged("dish"),
    instanceSchema: "dish",
    dish: drink ? { drink: true } : {},
  });

/**
 * The dining and cafe pieces (docs/25-milestone-v0.4-spec.md, 5.7). A dining
 * table piece holds two dishes, and pieces side by side are one table. A cafe
 * table holds the dish served there. The rules are in packages/sim (row 13).
 */
const HOSPITALITY = [
  { id: "dining_table", slots: 2, tags: ["dining_table"], seat: false, cafe: 0 },
  { id: "cafe_counter", slots: 0, tags: ["cafe_counter"], seat: false, cafe: 1 },
  { id: "cafe_table", slots: 1, tags: ["cafe_table"], seat: false, cafe: 1 },
  { id: "cafe_chair", slots: 0, tags: ["seat"], seat: true, cafe: 2 },
  { id: "cafe_bell", slots: 0, tags: ["cafe_bell"], seat: false, cafe: 1 },
] as const;

// The kitchen pieces (5.2) and what they make (5.3)

/** Everything that joins a connected kitchen (6.7). */
const KITCHEN = "kitchen";

const piece = (id: string, sprite: string, components: ComponentDef[]) =>
  defineTileEntity({
    id: `te.${id}`,
    name: `te.${id}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "any",
      minTier: 0,
      drops: one(`item.${id}`),
      requiresEmpty: true,
    },
    components,
    sprite,
    tags: tagged(KITCHEN),
  });

export const kitchenTileEntities = [
  ...STATION_NAMES.map((name) => {
    const station = STATIONS[name];
    return piece(name, `te.${name}.idle`, [
      {
        kind: "cooking",
        station: `station.${name}`,
        slots: cooking.slots,
        sec: station.sec,
        plain: `item.${station.plain}`,
        ...(station.heat ? { needsHeat: true } : {}),
      },
    ]);
  }),
  // Worked by hand, like the workbench.
  defineTileEntity({
    id: "te.quern",
    name: "te.quern.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1.5, tool: "pickaxe", minTier: 0, drops: one("item.quern") },
    components: [{ kind: "processor", station: "station.quern" }],
    sprite: "te.quern.idle",
    tags: [],
  }),
  piece("pantry", "te.pantry.idle", [{ kind: "container", slots: 18 }]),
  piece("counter", "te.counter.idle", [{ kind: "container", slots: 9 }]),
  // An endless tap: a cup of water whenever it is asked.
  piece("sink", "te.sink.idle", [{ kind: "processor", station: "station.sink" }]),
  // v0.4 stage D (docs/25-milestone-v0.4-spec.md, 5.7). The fridge holds dishes
  // and joins the kitchen, so cooking and the cafe take from it.
  piece("fridge", "te.fridge.idle", [{ kind: "container", slots: 18, filter: ["dish"] }]),
  // The cafe's pieces are also four of the Cafe set's twelve (5.10): `cafe` is their comfort.
  ...HOSPITALITY.map(({ id, slots, tags, seat, cafe }) =>
    defineTileEntity({
      id: `te.${id}`,
      name: `te.${id}.name`,
      footprint: [1, 1],
      blocksMovement: true,
      breakable: {
        hardness: 1,
        tool: "any",
        minTier: 0,
        drops: one(`item.${id}`),
        ...(slots ? { requiresEmpty: true } : {}),
      },
      components: [
        ...(slots ? [{ kind: "container" as const, slots, filter: ["dish"] }] : []),
        ...(seat ? [{ kind: "seat" as const }] : []),
        ...(cafe ? [{ kind: "furniture" as const, comfort: cafe, set: "cafe" as const }] : []),
      ],
      sprite: `te.${id}.idle`,
      tags: [...tags, ...(cafe ? ["furniture", "set.cafe"] : [])],
    }),
  ),
];

const PLACED = [
  ...STATION_NAMES,
  "quern",
  "pantry",
  "counter",
  "sink",
  "fridge",
  ...HOSPITALITY.map((one) => one.id),
] as const;

const simple = (id: string, sprite: string, tags: string[]) => ({
  id: `item.${id}`,
  name: `item.${id}.name`,
  description: `item.${id}.desc`,
  sprite,
  maxStack: 64,
  tags,
});

export const kitchenItems = [
  ...PLACED.map((id) => defineItem({ ...simple(id, `te.${id}.idle`, []), places: `te.${id}` })),
  defineItem({ ...simple("flour", "item.flour", tagged("ingredient")), food: FOOD.flour }),
  defineItem({ ...simple("sugar", "item.flour@sugar", tagged("ingredient")), food: FOOD.sugar }),
  defineItem({
    ...simple("water_cup", "item.dish.glass@water", tagged("ingredient")),
    food: FOOD.water_cup,
  }),
  ...(["egg", "milk", "butter"] as const).map((id) =>
    defineItem({
      ...simple(id, `item.${id}`, tagged("ingredient", ...(id === "butter" ? [] : ["ranch"]))),
      food: FOOD[id],
      // Eggs and milk carry the stars of the animal's affection (5.9).
      ...(id === "butter" ? {} : { hasQuality: true }),
    }),
  ),
  ...NAMED_DISHES.map((dish) => {
    const spec: DishSpec = DISHES[dish];
    return dishItem(dish, spec.sprite, spec.drink === true);
  }),
  ...PLAIN_NAMES.map((dish) => dishItem(dish, PLAIN[dish], false)),
];

// Recipes (5.5)

const input = (id: string, count: number) => ({ ref: { item: id }, count });
const workbench = <const Id extends string>(id: Id, inputs: [string, number][], makes: string) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: inputs.map(([id, count]) => input(id, count)),
    outputs: [{ item: makes, count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  });

/**
 * The skillet is copper, not iron as in 5.5: the done line (15 dishes, 5.12)
 * is meant to come before the Foundry, and the pot and bowl alone make 12.
 */
export const kitchenRecipes = [
  workbench("recipe.pot", [["item.copper_ingot", 3]], "item.pot"),
  workbench(
    "recipe.skillet",
    [
      ["item.copper_ingot", 2],
      ["item.twig", 1],
    ],
    "item.skillet",
  ),
  workbench(
    "recipe.oven",
    [
      ["item.brick", 8],
      ["item.iron_ingot", 1],
    ],
    "item.oven",
  ),
  workbench("recipe.mixing_bowl", [["item.heartwood_planks", 3]], "item.mixing_bowl"),
  // v0.4 stage D (5.7): the fridge and the dining table for feasts in Hearth,
  // the cafe pieces once the second petal opens the cafe.
  workbench(
    "recipe.fridge",
    [
      ["item.copper_ingot", 4],
      ["item.glass", 2],
      ["item.pantry", 1],
    ],
    "item.fridge",
  ),
  workbench("recipe.dining_table", [["item.heartwood_planks", 6]], "item.dining_table"),
  ...(
    [
      [
        "cafe_counter",
        [
          ["item.heartwood_planks", 4],
          ["item.linen", 2],
        ],
      ],
      [
        "cafe_table",
        [
          ["item.heartwood_planks", 3],
          ["item.linen", 1],
        ],
      ],
      ["cafe_chair", [["item.heartwood_planks", 3]]],
      [
        "cafe_bell",
        [
          ["item.copper_ingot", 2],
          ["item.twig", 1],
        ],
      ],
    ] as const
  ).map(([id, inputs]) =>
    defineRecipe({
      id: `recipe.${id}`,
      station: "station.workbench",
      inputs: inputs.map(([one, count]) => input(one, count)),
      outputs: [{ item: `item.${id}`, count: 1 }],
      timeSec: 2,
      requires: SECOND_PETAL,
    }),
  ),
  workbench(
    "recipe.pantry",
    [
      ["item.heartwood_planks", 6],
      ["item.wood_chest", 1],
    ],
    "item.pantry",
  ),
  workbench(
    "recipe.counter",
    [
      ["item.heartwood_planks", 4],
      ["item.cobble_slab", 1],
    ],
    "item.counter",
  ),
  workbench(
    "recipe.sink",
    [
      ["item.copper_ingot", 2],
      ["item.clay_bucket", 1],
      ["item.cobblestone", 4],
    ],
    "item.sink",
  ),
  workbench(
    "recipe.quern",
    [
      ["item.cobblestone_x1", 2],
      ["item.twig", 1],
    ],
    "item.quern",
  ),
  ...(
    [
      ["flour", "wheat"],
      ["sugar", "sugar_beet"],
    ] as const
  ).map(([made, from]) =>
    defineRecipe({
      id: `recipe.${made}`,
      station: "station.quern",
      inputs: [input(`item.${from}`, 1)],
      outputs: [{ item: `item.${made}`, count: 1 }],
      timeSec: cooking.quernSec,
      requires: AFTER_BLOOM,
    }),
  ),
  defineRecipe({
    id: "recipe.water_cup",
    station: "station.sink",
    inputs: [],
    outputs: [{ item: "item.water_cup", count: 1 }],
    timeSec: 0,
  }),
];
