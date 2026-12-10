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
  // v0.8 (5.6): five more stations, ramp swaps of the first four.
  grill: {
    sec: cooking.grillSec,
    heat: true,
    plain: "grilled_plate",
    sprite: "te.skillet.idle@grill",
  },
  smokehouse: {
    sec: cooking.smokeSec,
    heat: true,
    plain: "smoked_bites",
    sprite: "te.oven.idle@smoke",
  },
  steamer: {
    sec: cooking.steamSec,
    heat: true,
    plain: "steamed_bun",
    sprite: "te.pot.idle@steamer",
  },
  dessert_bench: {
    sec: cooking.dessertSec,
    heat: false,
    plain: "plain_sweet",
    sprite: "te.counter.idle@dessert",
  },
  drink_bar: {
    sec: cooking.barSec,
    heat: false,
    plain: "house_tea",
    sprite: "te.counter.idle@bar",
  },
} as const satisfies Record<string, { sec: number; heat: boolean; plain: string; sprite?: string }>;
/** A station's drawing: its own, or the ramp swap it names (v0.8). */
const stationSprite = (name: CookStation): string => {
  const station = STATIONS[name];
  return "sprite" in station ? station.sprite : `te.${name}.idle`;
};
export type CookStation = keyof typeof STATIONS;
const STATION_NAMES = Object.keys(STATIONS) as CookStation[];

// Dishes (5.6)

type Prepped = { prep?: "sliced" | "minced" };
type Need = (
  { item: string } | { group: "veg" | "fruit" | "fungus" | "flower" | "fish" } | { tag: string }
) &
  Prepped;
/** A need for an ingredient made ready at the cutting board (v0.8, call 33). */
const sliced = (need: Need): Need => ({ ...need, prep: "sliced" });
const minced = (need: Need): Need => ({ ...need, prep: "minced" });
type Effect = readonly [StatId, "add" | "mul", number];

interface DishSpec {
  station: CookStation;
  needs: readonly Need[];
  buff: readonly Effect[];
  /** Its drawing: a ramp swap of one of the dish shapes. */
  sprite: string;
  drink?: true;
  /** A dessert holds its buffs beside a meal's and a drink's (v0.8, 5.6). */
  dessert?: true;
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
  // v0.8 (docs/29-milestone-v0.8-spec.md, 5.6): the grill, the smokehouse, the steamer,
  // the dessert bench and the drink bar, with honey, cheese, oil and the other goods.
  grilled_fish: {
    station: "grill",
    needs: [FISH, item("oil")],
    buff: [["attackPower", "mul", 1.05]],
    sprite: "item.dish.plate@grilledfish",
  },
  grilled_vegetables: {
    station: "grill",
    needs: [VEG, VEG, item("oil")],
    buff: [["moveSpeed", "mul", 1.1]],
    sprite: "item.dish.plate@grilledveg",
  },
  cheese_toast: {
    station: "grill",
    needs: [item("cheese"), item("flour")],
    buff: [["defense", "add", 2]],
    sprite: "item.dish.bread@toast",
  },
  garden_skewers: {
    station: "grill",
    needs: [sliced(VEG), FUNGUS, item("oil")],
    buff: [["workSpeed", "mul", 1.08]],
    sprite: "item.dish.plate@skewer",
  },
  truffle_toast: {
    station: "grill",
    needs: [item("truffle"), item("butter"), item("flour")],
    buff: [["luck", "add", 4]],
    sprite: "item.dish.bread@truffle",
  },
  honey_carrots: {
    station: "grill",
    needs: [item("carrot"), item("honey")],
    buff: [["cropYield", "add", 0.05]],
    sprite: "item.dish.plate@glazed",
  },
  ploughman_plate: {
    station: "grill",
    needs: [item("pickles"), item("cheese"), item("flour")],
    buff: [["workSpeed", "mul", 1.1]],
    sprite: "item.dish.bread@ploughman",
  },
  smoked_fish_plate: {
    station: "smokehouse",
    needs: [item("smoked_fish"), VEG],
    buff: [["fishingSize", "add", 0.1]],
    sprite: "item.dish.plate@smoked",
  },
  smoked_cheese: {
    station: "smokehouse",
    needs: [item("cheese"), sliced(item("onion"))],
    buff: [["defense", "add", 2]],
    sprite: "item.dish.bread@smokedcheese",
  },
  smoked_mushrooms: {
    station: "smokehouse",
    needs: [FUNGUS, FUNGUS, item("oil")],
    buff: [["luck", "add", 3]],
    sprite: "item.dish.soup@smokedmush",
  },
  smoky_chowder: {
    station: "smokehouse",
    needs: [item("smoked_fish"), MILK, item("potato")],
    buff: [["fishingBite", "mul", 0.9]],
    sprite: "item.dish.soup@smoky",
  },
  smoked_peppers: {
    station: "smokehouse",
    needs: [item("pepper"), item("pepper"), item("oil")],
    buff: [["attackCooldown", "mul", 0.95]],
    sprite: "item.dish.plate@peppers",
  },
  steamed_fish: {
    station: "steamer",
    needs: [FISH, item("onion")],
    buff: [["regen", "add", 1]],
    sprite: "item.dish.plate@steamed",
  },
  veggie_dumplings: {
    station: "steamer",
    needs: [item("flour"), minced(VEG), VEG],
    buff: [["workSpeed", "mul", 1.08]],
    sprite: "item.dish.bread@dumpling",
  },
  egg_cups: {
    station: "steamer",
    needs: [EGG, MILK, item("sugar")],
    buff: [["maxHealth", "add", 10]],
    sprite: "item.dish.pie@eggcup",
  },
  steamed_greens: {
    station: "steamer",
    needs: [VEG, VEG, WATER],
    buff: [["moveSpeed", "mul", 1.08]],
    sprite: "item.dish.salad@steamed",
  },
  fish_buns: {
    station: "steamer",
    needs: [minced(FISH), item("flour"), item("onion")],
    buff: [["fishingSize", "add", 0.1]],
    sprite: "item.dish.bread@bun",
  },
  truffle_omelette: {
    station: "steamer",
    needs: [item("truffle"), EGG, EGG],
    buff: [["luck", "add", 5]],
    sprite: "item.dish.plate@truffleomelette",
  },
  // The Overgrown Ark's crops (v0.8, 5.15, D-295): rice, tea, cocoa, vanilla and olives.
  rice_bowl: {
    station: "steamer",
    needs: [item("sky_rice"), item("sky_rice"), VEG],
    buff: [["maxHealth", "add", 10]],
    sprite: "item.dish.soup@ricebowl",
  },
  olive_plate: {
    station: "grill",
    needs: [item("olive"), item("olive"), item("cheese")],
    buff: [["defense", "add", 2]],
    sprite: "item.dish.plate@olive",
  },
  cocoa_cake: {
    station: "dessert_bench",
    needs: [item("cocoa"), item("flour"), EGG],
    buff: [["moveSpeed", "mul", 1.08]],
    sprite: "item.dish.pie@cocoa",
    dessert: true,
  },
  vanilla_custard: {
    station: "dessert_bench",
    needs: [item("vanilla"), MILK, item("sugar")],
    buff: [["luck", "add", 3]],
    sprite: "item.dish.pie@custard",
    dessert: true,
  },
  jam_tart: {
    station: "dessert_bench",
    needs: [item("jam"), item("flour"), item("butter")],
    buff: [["luck", "add", 3]],
    sprite: "item.dish.pie@jam",
    dessert: true,
  },
  honey_cake: {
    station: "dessert_bench",
    needs: [item("honey"), item("flour"), EGG],
    buff: [["workSpeed", "mul", 1.1]],
    sprite: "item.dish.pie@honeycake",
    dessert: true,
  },
  cheesecake: {
    station: "dessert_bench",
    needs: [item("cheese"), item("sugar"), EGG],
    buff: [["maxHealth", "add", 20]],
    sprite: "item.dish.pie@cheesecake",
    dessert: true,
  },
  fruit_parfait: {
    station: "dessert_bench",
    needs: [FRUIT, MILK, item("honey")],
    buff: [["moveSpeed", "mul", 1.1]],
    sprite: "item.dish.salad@parfait",
    dessert: true,
  },
  berry_crumble: {
    station: "dessert_bench",
    needs: [BERRY, item("flour"), item("butter")],
    buff: [["cropYield", "add", 0.05]],
    sprite: "item.dish.pie@crumble",
    dessert: true,
  },
  candied_petals: {
    station: "dessert_bench",
    needs: [FLOWER, item("sugar")],
    buff: [["luck", "add", 2]],
    sprite: "item.dish.salad@candied",
    dessert: true,
  },
  green_tea: {
    station: "drink_bar",
    needs: [item("tea_leaf"), WATER],
    buff: [["regen", "add", 1]],
    sprite: "item.dish.glass@greentea",
    drink: true,
  },
  mead_punch: {
    station: "drink_bar",
    needs: [item("mead"), FRUIT],
    buff: [["luck", "add", 4]],
    sprite: "item.dish.glass@punch",
    drink: true,
  },
  mulled_wine: {
    station: "drink_bar",
    needs: [item("wine"), item("apple")],
    buff: [["defense", "add", 2]],
    sprite: "item.dish.glass@mulled",
    drink: true,
  },
  juice_spritz: {
    station: "drink_bar",
    needs: [item("juice"), FRUIT, WATER],
    buff: [["moveSpeed", "mul", 1.08]],
    sprite: "item.dish.glass@spritz",
    drink: true,
  },
  honey_milk: {
    station: "drink_bar",
    needs: [MILK, item("honey")],
    buff: [["regen", "add", 1]],
    sprite: "item.dish.tea@honeymilk",
    drink: true,
  },
  garden_tonic: {
    station: "drink_bar",
    needs: [VEG, FLOWER, WATER],
    buff: [["workSpeed", "mul", 1.08]],
    sprite: "item.dish.tea@tonic",
    drink: true,
  },
  berry_fizz: {
    station: "drink_bar",
    needs: [BERRY, item("sugar"), WATER],
    buff: [["attackPower", "mul", 1.05]],
    sprite: "item.dish.glass@berryade",
    drink: true,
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
  // v0.8 (5.6): a plain dish for each new station; the bench's is a sweet, the bar's a tea.
  grilled_plate: "item.dish.plate@grilledplain",
  smoked_bites: "item.dish.plate@smokedplain",
  steamed_bun: "item.dish.bread@steamedplain",
  plain_sweet: "item.dish.pie@plainsweet",
  house_tea: "item.dish.tea@house",
} as const;
const PLAIN_KIND: Partial<Record<keyof typeof PLAIN, "drink" | "dessert">> = {
  plain_sweet: "dessert",
  house_tea: "drink",
};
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

const dishItem = (id: string, sprite: string, kind: "drink" | "dessert" | undefined) =>
  defineItem({
    id: `item.${id}`,
    name: `item.${id}.name`,
    description: `item.${id}.desc`,
    sprite,
    maxStack: 16,
    tags: tagged("dish"),
    instanceSchema: "dish",
    dish: kind === "drink" ? { drink: true } : kind === "dessert" ? { dessert: true } : {},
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
    return piece(name, stationSprite(name), [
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
  // v0.8 (5.6, call 33): a board to slice on, with a knife in the bag. It joins no kitchen.
  defineTileEntity({
    id: "te.cutting_board",
    name: "te.cutting_board.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one("item.cutting_board") },
    components: [],
    sprite: "te.counter.idle@board",
    tags: tagged("cutting_board"),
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
  ...PLACED.map((id) =>
    defineItem({
      ...simple(id, id in STATIONS ? stationSprite(id as CookStation) : `te.${id}.idle`, []),
      places: `te.${id}`,
    }),
  ),
  defineItem({
    ...simple("cutting_board", "te.counter.idle@board", []),
    places: "te.cutting_board",
  }),
  defineItem({
    ...simple("kitchen_knife", "item.stone_sickle@paring", tagged("knife")),
    maxStack: 1,
  }),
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
    return dishItem(dish, spec.sprite, spec.drink ? "drink" : spec.dessert ? "dessert" : undefined);
  }),
  ...PLAIN_NAMES.map((dish) => dishItem(dish, PLAIN[dish], PLAIN_KIND[dish])),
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
  // v0.8 (5.6): the five new stations and the cutting board, after the first bud.
  ...(
    [
      [
        "grill",
        [
          ["item.iron_ingot", 2],
          ["item.cobblestone", 4],
        ],
      ],
      [
        "smokehouse",
        [
          ["item.brick", 8],
          ["item.heartwood_planks", 4],
        ],
      ],
      [
        "steamer",
        [
          ["item.copper_ingot", 2],
          ["item.heartwood_planks", 4],
        ],
      ],
      [
        "dessert_bench",
        [
          ["item.heartwood_planks", 6],
          ["item.glass", 2],
        ],
      ],
      [
        "drink_bar",
        [
          ["item.heartwood_planks", 6],
          ["item.copper_ingot", 2],
        ],
      ],
      ["cutting_board", [["item.heartwood_planks", 2]]],
      [
        "kitchen_knife",
        [
          ["item.iron_ingot", 1],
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
      requires: { flag: "bud.1" },
    }),
  ),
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
