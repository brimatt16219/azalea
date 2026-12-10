import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";

/**
 * v0.8 stage D, the Town (docs/29-milestone-v0.8-spec.md, 5.8, call 37,
 * D-278): six kinds of district, each planted with a banner. A banner counts
 * the pieces of its kind within its radius, and the district forms and
 * levels from that count. The rules are in packages/sim (districts.ts).
 */

/** One way a piece counts toward a district: a tile entity's tag or component, a block's tag, a home. */
export type DistrictCount =
  | { readonly id: string; readonly points: number }
  | { readonly tag: string; readonly points: number }
  | { readonly component: string; readonly points: number }
  | { readonly block: string; readonly points: number }
  | { readonly homes: true; readonly points: number };

export interface DistrictDef {
  readonly kind: DistrictKind;
  readonly name: string;
  readonly description: string;
  readonly counts: readonly DistrictCount[];
}

export const DISTRICT_KINDS = [
  "market",
  "workshop",
  "arcane",
  "farm",
  "harbor",
  "residential",
] as const;
export type DistrictKind = (typeof DISTRICT_KINDS)[number];

/** Furniture adds a point to every district it stands in (5.8). */
const FURNITURE: DistrictCount = { tag: "furniture", points: 1 };

const def = (kind: DistrictKind, counts: DistrictCount[]): DistrictDef => ({
  kind,
  name: `district.${kind}.name`,
  description: `district.${kind}.desc`,
  counts: [...counts, FURNITURE],
});

export const DISTRICTS: Readonly<Record<DistrictKind, DistrictDef>> = {
  market: def("market", [
    { id: "te.shipping_crate", points: 3 },
    { tag: "caravan_dock", points: 5 },
    { tag: "market_stall", points: 3 },
    { tag: "cafe_counter", points: 2 },
  ]),
  workshop: def("workshop", [
    { tag: "machine", points: 2 },
    { component: "processor", points: 1 },
    { tag: "workshop_sign", points: 5 },
  ]),
  arcane: def("arcane", [
    { tag: "magic", points: 2 },
    { id: "te.bookshelf", points: 1 },
  ]),
  farm: def("farm", [
    { block: "farmland", points: 1 },
    { tag: "feeder", points: 3 },
    { tag: "apiary", points: 3 },
    { tag: "farm", points: 3 },
    { tag: "crop_sticks", points: 2 },
  ]),
  harbor: def("harbor", [
    { id: "te.sky_dock", points: 5 },
    { id: "te.helm", points: 8 },
    { tag: "net", points: 3 },
    { block: "water", points: 1 },
  ]),
  residential: def("residential", [{ homes: true, points: 5 }]),
};

/** The look of a banner for each kind, a recolor of the sign (owed as a drawing). */
const BANNER_LOOKS: Readonly<Record<DistrictKind, string>> = {
  market: "te.sign.idle@banner_market",
  workshop: "te.sign.idle@banner_workshop",
  arcane: "te.sign.idle@banner_arcane",
  farm: "te.sign.idle@banner_farm",
  harbor: "te.sign.idle@banner_harbor",
  residential: "te.sign.idle@banner_residential",
};

/** Tags as plain strings, so a family's tag lists stay one type. */
const tagged = (...tags: string[]): string[] => tags;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

export const districtTileEntities = [
  defineTileEntity({
    id: "te.district_banner",
    name: "te.district_banner.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one("item.district_banner") },
    components: [],
    sprite: "te.sign.idle@banner",
    looks: { ...BANNER_LOOKS },
    tags: tagged("district_banner"),
  }),
  // A stall for the market district (5.8).
  defineTileEntity({
    id: "te.market_stall",
    name: "te.market_stall.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one("item.market_stall") },
    components: [],
    sprite: "te.counter.idle@stall",
    tags: tagged("market_stall"),
  }),
];

export const districtItems = [
  defineItem({
    id: "item.district_banner",
    name: "item.district_banner.name",
    description: "item.district_banner.desc",
    sprite: "te.sign.idle@banner",
    maxStack: 16,
    tags: tagged(),
    places: "te.district_banner",
  }),
  defineItem({
    id: "item.market_stall",
    name: "item.market_stall.name",
    description: "item.market_stall.desc",
    sprite: "te.counter.idle@stall",
    maxStack: 16,
    tags: tagged(),
    places: "te.market_stall",
  }),
];

const BUD = { flag: "bud.1" } as const;
export const districtRecipes = [
  defineRecipe({
    id: "recipe.district_banner",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 2 },
      { ref: { item: "item.linen" }, count: 2 },
    ],
    outputs: [{ item: "item.district_banner", count: 1 }],
    timeSec: 2,
    requires: BUD,
  }),
  defineRecipe({
    id: "recipe.market_stall",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 4 },
      { ref: { item: "item.linen" }, count: 1 },
    ],
    outputs: [{ item: "item.market_stall", count: 1 }],
    timeSec: 2,
    requires: BUD,
  }),
];

/** The district level for some points: 0 (not formed) to 3. */
export function districtLevel(points: number): number {
  return balance.districts.levels.filter((at) => points >= at).length;
}
