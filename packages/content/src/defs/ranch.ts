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

export const ranchRecipes = [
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
