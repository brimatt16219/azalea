import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { AnimalDef, ItemDef, PetDef, RecipeDef, TileEntityDef } from "../schema";

/**
 * v0.4 stage E, the Ranch (docs/25-milestone-v0.4-spec.md, 5.9): three barn
 * animals, three pets, hay, wool, the churn, the drying rack, the trough and
 * the feeder. Barns, feeding, petting and pets following are rules in
 * packages/sim (row 15); this is what they read.
 */

const { animals: numbers } = balance;
const AFTER_SECOND = { flag: "bloom.2" } as const;
const PLANK = "item.heartwood_planks";

export const ANIMALS = [
  {
    id: "animal.clucker",
    name: "animal.clucker.name",
    product: "item.egg",
    everyDays: 1,
    feed: [{ tag: "seed" }, { item: "item.hay" }],
    price: 400,
    sprite: "creature.clucker",
    sleep: "creature.clucker_sleep",
    love: { item: "item.wheat" },
    coats: [
      { sprite: "creature.clucker", sleep: "creature.clucker_sleep" },
      { sprite: "creature.clucker@brown", sleep: "creature.clucker_sleep@brown" },
      { sprite: "creature.clucker@gold", sleep: "creature.clucker_sleep@gold" },
      { sprite: "creature.clucker@sky", sleep: "creature.clucker_sleep@sky" },
    ],
  },
  {
    id: "animal.woolie",
    name: "animal.woolie.name",
    product: "item.wool",
    everyDays: 3,
    feed: [{ item: "item.hay" }],
    price: 800,
    sprite: "creature.woolie",
    sleep: "creature.woolie_sleep",
    love: { item: "item.clover" },
    coats: [
      { sprite: "creature.woolie", sleep: "creature.woolie_sleep" },
      { sprite: "creature.woolie@brown", sleep: "creature.woolie_sleep@brown" },
      { sprite: "creature.woolie@rime", sleep: "creature.woolie_sleep@rime" },
      { sprite: "creature.woolie@rose", sleep: "creature.woolie_sleep@rose" },
    ],
  },
  {
    id: "animal.moo_ffin",
    name: "animal.moo_ffin.name",
    product: "item.milk",
    everyDays: 1,
    feed: [{ item: "item.hay" }],
    price: 1200,
    sprite: "creature.moo_ffin",
    sleep: "creature.moo_ffin_sleep",
    love: { item: "item.apple" },
    coats: [
      { sprite: "creature.moo_ffin", sleep: "creature.moo_ffin_sleep" },
      { sprite: "creature.moo_ffin@choc", sleep: "creature.moo_ffin_sleep@choc" },
      { sprite: "creature.moo_ffin@mint", sleep: "creature.moo_ffin_sleep@mint" },
      { sprite: "creature.moo_ffin@gold", sleep: "creature.moo_ffin_sleep@gold" },
    ],
  },
  // v0.8 (5.4): truffles every 2 days, from Thatch at 4 hearts.
  {
    id: "animal.truffle_snuffler",
    name: "animal.truffle_snuffler.name",
    product: "item.truffle",
    everyDays: 2,
    feed: [{ item: "item.hay" }, { tag: "mushroom" }],
    price: 1500,
    sprite: "creature.moo_ffin@snuffler",
    sleep: "creature.moo_ffin_sleep@snuffler",
    love: { item: "item.cherry" },
    coats: [
      { sprite: "creature.moo_ffin@snuffler", sleep: "creature.moo_ffin_sleep@snuffler" },
      {
        sprite: "creature.moo_ffin@snuffler_brown",
        sleep: "creature.moo_ffin_sleep@snuffler_brown",
      },
      {
        sprite: "creature.moo_ffin@snuffler_night",
        sleep: "creature.moo_ffin_sleep@snuffler_night",
      },
      { sprite: "creature.moo_ffin@snuffler_gold", sleep: "creature.moo_ffin_sleep@snuffler_gold" },
    ],
  },
] as const satisfies readonly AnimalDef[];

export const PETS = [
  {
    id: "pet.pup",
    name: "pet.pup.name",
    description: "pet.pup.desc",
    perk: "carry",
    slots: numbers.pupSlots,
    intoDungeon: false,
    sprite: "creature.pup",
    sleep: "creature.pup_sleep",
  },
  {
    id: "pet.kitten",
    name: "pet.kitten.name",
    description: "pet.kitten.desc",
    perk: "find",
    // The island's forage table: one small thing a day.
    finds: {
      entries: [
        { item: "item.fiber", min: 1, max: 2, weight: 4 },
        { item: "item.twig", min: 1, max: 2, weight: 3 },
        { item: "item.daisy", min: 1, max: 1, weight: 2 },
        { item: "item.clover", min: 1, max: 1, weight: 2 },
        { item: "item.turnip_seeds", min: 1, max: 1, weight: 2 },
        { item: "item.dew_bug", min: 1, max: 1, weight: 1 },
      ],
    },
    intoDungeon: false,
    sprite: "creature.kitten",
    sleep: "creature.kitten_sleep",
  },
  {
    id: "pet.firefly",
    name: "pet.firefly.name",
    description: "pet.firefly.desc",
    perk: "light",
    light: numbers.fireflyLight,
    intoDungeon: true,
    sprite: "creature.firefly",
    sleep: "creature.firefly_sleep",
  },
] as const satisfies readonly PetDef[];

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const breaks = (item: string, requiresEmpty: boolean) => ({
  hardness: 1,
  tool: "axe" as const,
  minTier: 0,
  drops: one(item),
  ...(requiresEmpty ? { requiresEmpty: true } : {}),
});

function entity<const Id extends string>(
  id: Id,
  def: Pick<TileEntityDef, "components" | "tags"> & { empty?: boolean },
): TileEntityDef & { id: `te.${Id}` } {
  return defineTileEntity({
    id: `te.${id}`,
    name: `te.${id}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: breaks(`item.${id}`, def.empty === true),
    components: def.components,
    sprite: `te.${id}.idle`,
    tags: def.tags,
  });
}

export const ranchTileEntities = [
  // Ten things to compost ripen in two game days into rich soil (v0.8, 5.6, call 34).
  defineTileEntity({
    id: "te.compost_heap",
    name: "te.compost_heap.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: breaks("item.compost_heap", true),
    components: [
      { kind: "processor", station: "station.compost_heap", auto: { inSlots: 1, outSlots: 1 } },
    ],
    sprite: "te.feeder.idle@compost",
    tags: ["farm"],
  }),
  entity("churn", {
    components: [
      { kind: "processor", station: "station.churn", auto: { inSlots: 1, outSlots: 1 } },
    ],
    tags: ["ranch"],
    empty: true,
  }),
  entity("drying_rack", {
    components: [
      { kind: "processor", station: "station.drying_rack", auto: { inSlots: 1, outSlots: 1 } },
    ],
    tags: ["ranch"],
    empty: true,
  }),
  // A barn is a room with a trough and a feeder (5.9). The sim finds them by tag.
  entity("trough", {
    components: [{ kind: "tank", capacityMb: numbers.troughMb, accepts: ["fluid.water"] }],
    tags: ["ranch", "trough"],
  }),
  entity("feeder", {
    components: [{ kind: "container", slots: numbers.feederSlots, filter: ["feed", "seed"] }],
    tags: ["ranch", "feeder"],
    empty: true,
  }),
];

type Item<Id extends string> = ItemDef & { id: `item.${Id}` };

function item<const Id extends string>(id: Id, sprite: string, more: Partial<ItemDef>): Item<Id> {
  return defineItem({
    name: `item.${id}.name`,
    description: `item.${id}.desc`,
    maxStack: 64,
    sprite,
    tags: [],
    ...more,
    id: `item.${id}` as const,
  });
}

const PIECES = ["churn", "drying_rack", "trough", "feeder"] as const;

export const ranchItems = [
  ...PIECES.map((id) => item(id, `te.${id}.idle`, { places: `te.${id}` })),
  item("hay", "item.hay", { tags: ["feed"] }),
  item("wool", "item.wool", { tags: ["ranch"], hasQuality: true }),
  // A rare ingredient the truffle snuffler finds (v0.8, 5.4).
  item("truffle", "item.button_cap@truffle", {
    tags: ["ingredient", "ranch"],
    hasQuality: true,
    food: { group: "fungus", flavors: { savory: 2, earthy: 3 }, heal: 16 },
  }),
  // The compost heap's rich soil (v0.8, 5.6, call 34).
  item("rich_soil", "item.dirt@rich", { maxStack: 99, places: "block.rich_soil" }),
  item("compost_heap", "te.feeder.idle@compost", { places: "te.compost_heap" }),
  // An animal in a basket, bought from the shop (5.9).
  ...ANIMALS.map((animal) =>
    item(`${animal.id.slice("animal.".length)}_basket`, animal.sprite, {
      maxStack: 1,
      tags: ["animal"],
      use: { kind: "animal", animal: animal.id },
    }),
  ),
  // The first pet is a quest reward, chosen once (call 24).
  item("pet_basket", "item.pet_basket", {
    maxStack: 1,
    use: { kind: "pet", pets: PETS.map((pet) => pet.id) },
  }),
];

const workbench = <const Id extends string>(
  id: Id,
  inputs: readonly (readonly [string, number])[],
): RecipeDef & { id: `recipe.${Id}` } =>
  defineRecipe({
    id: `recipe.${id}`,
    station: "station.workbench",
    inputs: inputs.map(([one, count]) => ({ ref: { item: one }, count })),
    outputs: [{ item: `item.${id}`, count: 1 }],
    timeSec: 2,
    requires: AFTER_SECOND,
  });

const COMPOST_SEC = balance.compost.days * balance.time.hoursPerDay * 60;
const AFTER_BUD = { flag: "bud.1" } as const;

export const ranchRecipes = [
  defineRecipe({
    id: "recipe.compost_heap",
    station: "station.workbench",
    inputs: [
      { ref: { item: PLANK }, count: 6 },
      { ref: { item: "item.dirt" }, count: 4 },
    ],
    outputs: [{ item: "item.compost_heap", count: 1 }],
    timeSec: 2,
    requires: AFTER_BUD,
  }),
  // What rots well: plants (crops, flowers, leaves), seeds and feed.
  ...(["plant", "seed", "feed"] as const).map((tag) =>
    defineRecipe({
      id: `recipe.compost_${tag}`,
      station: "station.compost_heap",
      inputs: [{ ref: { tag }, count: balance.compost.takes }],
      outputs: [{ item: "item.rich_soil", count: balance.compost.makes }],
      timeSec: COMPOST_SEC,
      requires: AFTER_BUD,
    }),
  ),
  workbench("churn", [
    [PLANK, 6],
    ["item.copper_ingot", 1],
  ]),
  workbench("drying_rack", [
    [PLANK, 4],
    ["item.fiber", 4],
  ]),
  workbench("trough", [
    [PLANK, 5],
    ["item.cobblestone", 2],
  ]),
  workbench("feeder", [[PLANK, 6]]),
  defineRecipe({
    id: "recipe.butter",
    station: "station.churn",
    inputs: [{ ref: { item: "item.milk" }, count: 1 }],
    outputs: [{ item: "item.butter", count: 1 }],
    timeSec: numbers.churnSec,
    requires: AFTER_SECOND,
  }),
  defineRecipe({
    id: "recipe.hay",
    station: "station.drying_rack",
    inputs: [{ ref: { item: "item.wheat" }, count: 1 }],
    outputs: [{ item: "item.hay", count: numbers.hayPerWheat }],
    timeSec: numbers.drySec,
  }),
];
