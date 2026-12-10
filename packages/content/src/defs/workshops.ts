import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ItemRef } from "../schema";

/**
 * v0.8 stage D, workshops (docs/29-milestone-v0.8-spec.md, 5.7, call 36,
 * D-281). A workshop is a closed room with its stations and a workshop sign
 * naming its kind. A villager at job level 3 or more, given the sign as their
 * job's site, works the first line they can from the room's chests and the
 * storehouses, and the sign writes a ledger each 6:00. The rules are in
 * packages/sim (workshops.ts).
 */

export const WORKSHOP_KINDS = [
  "bakery",
  "smithy",
  "weavery",
  "dairy",
  "apothecary",
  "brewery",
  "cannery",
] as const;
export type WorkshopKind = (typeof WORKSHOP_KINDS)[number];

/** Stations a room must hold: `count` pieces whose id is one of `ids`. */
export interface WorkshopStation {
  readonly ids: readonly string[];
  readonly count: number;
}

/** One production line: what goes in, what comes out, and the job level it asks for. */
export interface WorkshopLine {
  readonly id: string;
  readonly inputs: readonly { readonly ref: ItemRef; readonly count: number }[];
  readonly output: { readonly item: string; readonly count: number };
  readonly level: number;
}

export interface WorkshopDef {
  readonly kind: WorkshopKind;
  readonly name: string;
  readonly stations: readonly WorkshopStation[];
  readonly lines: readonly WorkshopLine[];
}

const station = (count: number, ...ids: string[]): WorkshopStation => ({ ids, count });
const item = (id: string, count = 1) => ({ ref: { item: id }, count });
const tag = (name: string, count = 1) => ({ ref: { tag: name }, count });
const line = (
  id: string,
  inputs: WorkshopLine["inputs"],
  out: string,
  count = 1,
  level = 3,
): WorkshopLine => ({ id, inputs, output: { item: out, count }, level });

const def = (
  kind: WorkshopKind,
  stations: WorkshopStation[],
  lines: WorkshopLine[],
): WorkshopDef => ({ kind, name: `workshop.${kind}.name`, stations, lines });

export const WORKSHOPS: Readonly<Record<WorkshopKind, WorkshopDef>> = {
  bakery: def(
    "bakery",
    [station(1, "te.oven"), station(1, "te.quern", "te.mill"), station(1, "te.counter")],
    [
      line("bakery.flour", [item("item.wheat", 2)], "item.flour"),
      line("bakery.bread", [item("item.flour", 2)], "item.bread"),
      line("bakery.honey_cake", [item("item.bread"), item("item.honey")], "item.honey_cake", 1, 4),
    ],
  ),
  smithy: def(
    "smithy",
    [station(1, "te.anvil"), station(1, "te.furnace"), station(1, "te.tool_bench")],
    [
      line("smithy.hoe_head", [item("item.copper_ingot", 2)], "item.copper_hoe_head"),
      line(
        "smithy.steel",
        [item("item.iron_ingot"), item("item.charcoal", 2)],
        "item.steel_ingot",
        1,
        4,
      ),
    ],
  ),
  weavery: def(
    "weavery",
    [station(1, "te.loom"), station(1, "te.pottery_wheel")],
    [
      line("weavery.linen", [item("item.wool", 2)], "item.linen"),
      line("weavery.plate", [item("item.clay", 2)], "item.plate"),
    ],
  ),
  dairy: def(
    "dairy",
    [station(1, "te.cheese_press"), station(1, "te.churn"), station(1, "te.fridge")],
    [
      line("dairy.butter", [item("item.milk")], "item.butter"),
      line("dairy.cheese", [item("item.milk", 2)], "item.cheese"),
    ],
  ),
  apothecary: def(
    "apothecary",
    [station(1, "te.cauldron"), station(1, "te.essence_press")],
    [
      line("apothecary.solar", [tag("flower_solar")], "item.essence_solar", 2),
      line("apothecary.solar_fine", [tag("flower_solar", 2)], "item.essence_solar", 5, 4),
    ],
  ),
  brewery: def(
    "brewery",
    [station(2, "te.keg"), station(1, "te.aging_cask")],
    [
      line("brewery.wine", [tag("fruit")], "item.wine"),
      line("brewery.mead", [item("item.honey")], "item.mead", 1, 4),
    ],
  ),
  cannery: def(
    "cannery",
    [station(2, "te.preserves_jar"), station(1, "te.cutting_board")],
    [
      line("cannery.pickles", [tag("crop")], "item.pickles"),
      line("cannery.jam", [tag("fruit")], "item.jam"),
    ],
  ),
};

/** Every line of every workshop, by id. */
export const WORKSHOP_LINES: ReadonlyMap<string, WorkshopLine> = new Map(
  Object.values(WORKSHOPS).flatMap((one) => one.lines.map((each) => [each.id, each] as const)),
);

const tagged = (...tags: string[]): string[] => tags;
const one = (id: string) => ({ rolls: [{ item: id, min: 1, max: 1, chance: 1 }] });
const SIGN_LOOKS: Readonly<Record<WorkshopKind, string>> = {
  bakery: "te.sign.idle@shop_bakery",
  smithy: "te.sign.idle@shop_smithy",
  weavery: "te.sign.idle@shop_weavery",
  dairy: "te.sign.idle@shop_dairy",
  apothecary: "te.sign.idle@shop_apothecary",
  brewery: "te.sign.idle@shop_brewery",
  cannery: "te.sign.idle@shop_cannery",
};

export const workshopTileEntities = [
  // A critic's plaque, for a five-star cafe (v0.8, 5.9).
  defineTileEntity({
    id: "te.critic_plaque",
    name: "te.critic_plaque.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one("item.critic_plaque") },
    components: [{ kind: "furniture", comfort: 3 }],
    sprite: "te.sign.idle@plaque",
    tags: tagged("furniture", "plaque"),
  }),
  defineTileEntity({
    id: "te.workshop_sign",
    name: "te.workshop_sign.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one("item.workshop_sign") },
    components: [],
    sprite: "te.sign.idle@shop",
    looks: { ...SIGN_LOOKS },
    tags: tagged("workshop_sign"),
  }),
  // A chest of 36 that every workshop on home draws from (5.7).
  defineTileEntity({
    id: "te.storehouse",
    name: "te.storehouse.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1.5,
      tool: "any",
      minTier: 0,
      drops: one("item.storehouse"),
      requiresEmpty: true,
    },
    components: [{ kind: "container", slots: balance.workshops.storehouseSlots }],
    sprite: "te.wood_chest.closed@store",
    looks: { open: "te.wood_chest.open@store" },
    tags: tagged("storehouse"),
  }),
];

export const workshopItems = [
  defineItem({
    id: "item.critic_plaque",
    name: "item.critic_plaque.name",
    description: "item.critic_plaque.desc",
    sprite: "te.sign.idle@plaque",
    maxStack: 1,
    tags: tagged("decor"),
    places: "te.critic_plaque",
    aspects: [
      { aspect: "aspect.craft", amount: 2 },
      { aspect: "aspect.light", amount: 2 },
    ],
  }),
  defineItem({
    id: "item.workshop_sign",
    name: "item.workshop_sign.name",
    description: "item.workshop_sign.desc",
    sprite: "te.sign.idle@shop",
    maxStack: 16,
    tags: tagged(),
    places: "te.workshop_sign",
  }),
  defineItem({
    id: "item.storehouse",
    name: "item.storehouse.name",
    description: "item.storehouse.desc",
    sprite: "te.wood_chest.closed@store",
    maxStack: 16,
    tags: tagged(),
    places: "te.storehouse",
  }),
];

const BUD = { flag: "bud.1" } as const;

export const workshopRecipes = [
  defineRecipe({
    id: "recipe.workshop_sign",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 3 },
      { ref: { item: "item.linen" }, count: 1 },
    ],
    outputs: [{ item: "item.workshop_sign", count: 1 }],
    timeSec: 2,
    requires: BUD,
  }),
  defineRecipe({
    id: "recipe.storehouse",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 8 },
      { ref: { item: "item.copper_ingot" }, count: 2 },
    ],
    outputs: [{ item: "item.storehouse", count: 1 }],
    timeSec: 3,
    requires: BUD,
  }),
];
