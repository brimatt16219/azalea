import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef, ItemDef, ItemRef } from "../schema";

/**
 * Artisan goods (docs/29-milestone-v0.8-spec.md, 5.5, D-294): seven
 * machines that turn what the island grows into goods worth more, slowly, as
 * auto processors that banked time runs (D-056). A good keeps the stars of
 * what went in (`keepStars`), and the aging cask brings wine, mead and cheese
 * up a star every three game days (`ages`).
 *
 * Every machine is a ramp swap of a machine already drawn.
 */

const a = balance.artisan;
const tagged = (...tags: string[]): string[] => tags;
const AFTER_BUD = { flag: "bud.1" } as const;
const GAME_HOUR = 60;
const GAME_DAY = balance.time.hoursPerDay * GAME_HOUR;
const PLANK = "item.heartwood_planks";

/** The goods, their sprites (ramp swaps), sell prices and what eating one does. */
const GOODS = {
  wine: {
    sprite: "item.poison_flask@wine",
    price: a.prices.wine,
    food: { group: "fruit", flavors: { sweet: 1, fresh: 1 }, heal: 6, drink: true },
  },
  juice: {
    sprite: "item.dish.glass@juice",
    price: a.prices.juice,
    food: { group: "veg", flavors: { fresh: 2 }, heal: 12 },
  },
  mead: {
    sprite: "item.poison_flask@mead",
    price: a.prices.mead,
    food: { group: "sweet", flavors: { sweet: 2 }, heal: 8, drink: true },
  },
  jam: {
    sprite: "item.honey@jam",
    price: a.prices.jam,
    food: { group: "sweet", flavors: { sweet: 3 }, heal: 12 },
  },
  pickles: {
    sprite: "item.honey@pickles",
    price: a.prices.pickles,
    food: { group: "veg", flavors: { fresh: 2, savory: 1 }, heal: 10 },
  },
  cheese: {
    sprite: "item.butter@cheese",
    price: a.prices.cheese,
    food: { group: "dairy", flavors: { savory: 2 }, heal: 16 },
  },
  oil: {
    sprite: "item.honey@oil",
    price: a.prices.oil,
    food: { group: "grain", flavors: { savory: 1 }, heal: 2 },
  },
  smoked_fish: {
    sprite: "item.fish@smoked",
    price: a.prices.smoked_fish,
    food: { group: "protein", flavors: { savory: 3 }, heal: 20 },
  },
} as const;
export type Good = keyof typeof GOODS;

const goods = (Object.keys(GOODS) as Good[]).map((id) => {
  const spec = GOODS[id];
  return defineItem({
    id: `item.${id}`,
    name: `item.${id}.name`,
    description: `item.${id}.desc`,
    sprite: spec.sprite,
    maxStack: 64,
    tags: tagged("artisan", "ingredient"),
    hasQuality: true,
    sellPrice: spec.price,
    ...(spec.food ? { food: spec.food } : {}),
  } as ItemDef);
});

/** The machines: their station, slots, the drawing they are a look of, and Torque for the mill. */
const MACHINES = {
  keg: { sprite: "te.rain_barrel.empty@keg", working: undefined, torque: false },
  preserves_jar: { sprite: "te.crucible.empty@jar", working: undefined, torque: false },
  cheese_press: {
    sprite: "te.press.idle@cheese",
    working: "te.press.working@cheese",
    torque: false,
  },
  oil_press: { sprite: "te.press.idle@oil", working: "te.press.working@oil", torque: false },
  smoker: { sprite: "te.kiln.idle@smoker", working: "te.kiln.working@smoker", torque: false },
  mill: { sprite: "te.crusher.idle@mill", working: "te.crusher.working@mill", torque: true },
  aging_cask: { sprite: "te.rain_barrel.empty@cask", working: undefined, torque: false },
} as const;
type Machine = keyof typeof MACHINES;

const machines = (Object.keys(MACHINES) as Machine[]).map((id) => {
  const spec = MACHINES[id];
  const components: ComponentDef[] = [
    { kind: "processor", station: `station.${id}`, auto: { inSlots: 1, outSlots: 1 } },
    ...(spec.torque
      ? [
          {
            kind: "networkNode",
            network: "network.torque",
            role: "consumer",
            rate: a.millTu,
          } as ComponentDef,
        ]
      : []),
  ];
  return defineTileEntity({
    id: `te.${id}`,
    name: `te.${id}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "any",
      minTier: 0,
      drops: { rolls: [{ item: `item.${id}`, min: 1, max: 1, chance: 1 }] },
      requiresEmpty: true,
    },
    components,
    sprite: spec.sprite,
    ...(spec.working ? { looks: { working: spec.working } } : {}),
    tags: spec.torque ? tagged("artisan", "machine", "torque") : tagged("artisan", "machine"),
  });
});

const machineItems = (Object.keys(MACHINES) as Machine[]).map((id) =>
  defineItem({
    id: `item.${id}`,
    name: `item.${id}.name`,
    description: `item.${id}.desc`,
    sprite: MACHINES[id].sprite,
    maxStack: 16,
    tags: tagged("artisan"),
    places: `te.${id}`,
  }),
);

export const artisanItems = [
  ...goods,
  ...machineItems,
  // Brie's keepsake (5.14): the Tender's recipe card for the Ark's cheese.
  defineItem({
    id: "item.tender_recipe_card",
    name: "item.tender_recipe_card.name",
    description: "item.tender_recipe_card.desc",
    sprite: "item.chart@recipecard",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
  // The Archivist's keepsake (5.14): the Tender's catalogue of what the Ark carried.
  defineItem({
    id: "item.tender_catalogue",
    name: "item.tender_catalogue.name",
    description: "item.tender_catalogue.desc",
    sprite: "item.tender_catalogue",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
  // Brie's hoops bind kegs, jars and casks (5.5).
  defineItem({
    id: "item.hoop",
    name: "item.hoop.name",
    description: "item.hoop.desc",
    sprite: "item.ingot@hoop",
    maxStack: 64,
    tags: tagged("artisan"),
  }),
];

export const artisanTileEntities = machines;

const job = (
  id: string,
  station: Machine,
  inputs: readonly { ref: ItemRef; count: number }[],
  out: string,
  count: number,
  sec: number,
) =>
  defineRecipe({
    id: `recipe.${id}`,
    station: `station.${station}`,
    inputs: [...inputs],
    outputs: [{ item: out, count }],
    timeSec: sec,
    keepStars: true,
    requires: AFTER_BUD,
  });

const tag = (name: string, count = 1) => ({ ref: { tag: name }, count });
const item = (name: string, count = 1) => ({ ref: { item: name }, count });

const workbench = (id: string, inputs: readonly { ref: ItemRef; count: number }[], count = 1) =>
  defineRecipe({
    id: `recipe.${id}`,
    station: "station.workbench",
    inputs: [...inputs],
    outputs: [{ item: `item.${id}`, count }],
    timeSec: 2,
    requires: AFTER_BUD,
  });

export const artisanRecipes = [
  // The machines a player makes: the keg, the jar and the cask, and the hoops they need.
  workbench("hoop", [item("item.copper_ingot")], 2),
  workbench("keg", [item(PLANK, 8), item("item.hoop", 2)]),
  workbench("preserves_jar", [item("item.glass", 2), item("item.hoop")]),
  workbench("aging_cask", [item(PLANK, 12), item("item.hoop", 4)]),
  workbench("mill", [item("item.cobblestone", 8), item("item.copper_gear", 2), item(PLANK, 4)]),
  // The keg (5.5): fruit to wine, a vegetable to juice, honey to mead.
  job("keg_wine", "keg", [tag("fruit")], "item.wine", 1, a.days.wine * GAME_DAY),
  job("keg_berry_wine", "keg", [tag("berry")], "item.wine", 1, a.days.wine * GAME_DAY),
  job("keg_juice", "keg", [tag("crop")], "item.juice", 1, a.days.juice * GAME_DAY),
  job("keg_mead", "keg", [item("item.honey")], "item.mead", 1, a.days.mead * GAME_DAY),
  // The preserves jar: fruit to jam, a vegetable to pickles.
  job("jar_jam", "preserves_jar", [tag("fruit")], "item.jam", 1, a.days.jam * GAME_DAY),
  job("jar_berry_jam", "preserves_jar", [tag("berry")], "item.jam", 1, a.days.jam * GAME_DAY),
  job("jar_pickles", "preserves_jar", [tag("crop")], "item.pickles", 1, a.days.jam * GAME_DAY),
  job(
    "press_cheese",
    "cheese_press",
    [item("item.milk")],
    "item.cheese",
    1,
    a.hours.cheese * GAME_HOUR,
  ),
  job("press_oil", "oil_press", [tag("seed", a.oilSeeds)], "item.oil", 1, a.hours.oil * GAME_HOUR),
  job("smoke_fish", "smoker", [tag("fish")], "item.smoked_fish", 1, a.hours.smoked * GAME_HOUR),
  // The mill on Torque: 20 s at a full share (the quern stays).
  job("mill_flour", "mill", [item("item.wheat")], "item.flour", 2, a.millSec),
  job("mill_sugar", "mill", [item("item.sugar_beet")], "item.sugar", 2, a.millSec),
  // The aging cask: a star every three game days up to three.
  ...(["wine", "mead", "cheese"] as const).map((good) =>
    defineRecipe({
      id: `recipe.age_${good}`,
      station: "station.aging_cask",
      inputs: [item(`item.${good}`)],
      outputs: [{ item: `item.${good}`, count: 1 }],
      timeSec: a.ageDays * GAME_DAY,
      ages: { everyDays: a.ageDays, upTo: 3 },
      requires: AFTER_BUD,
    }),
  ),
];
