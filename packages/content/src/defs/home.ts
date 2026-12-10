import { defineBlock, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { BlockDef, ComponentDef, ItemDef, RecipeDef, TileEntityDef } from "../schema";

/**
 * v0.4 stage E, Home (docs/25-milestone-v0.4-spec.md, 5.10): four furniture
 * sets of 12, paths, fences and a gate, lamps, a sign, a mirror, a game table
 * and six dyes. Every piece is 1x1. Comfort, signs, the wardrobe and dyeing
 * are rules in packages/sim (row 15); this is what they read.
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;

type FurnitureSet = "rustic" | "garden" | "cafe" | "cloud" | "ark";
type Input = readonly [string, number];

interface Piece {
  readonly id: string;
  readonly set?: FurnitureSet;
  readonly comfort: number;
  /** Walked over rather than around (a rug, an arch, a stepping stone). */
  readonly flat?: boolean;
  readonly dye?: boolean;
  readonly seat?: boolean;
  /** Light it gives, in tiles (D-049). */
  readonly light?: number;
  readonly slots?: number;
  readonly more?: readonly ComponentDef[];
  /** What it is made of. Pickaxe work when it is stone or metal. */
  readonly stone?: boolean;
  readonly recipe: readonly Input[];
  /** Its look when it is a ramp swap of another piece (the Ark's set, v0.8, 5.13). */
  readonly sprite?: string;
}

const PLANK = "item.heartwood_planks";
const COBBLE = "item.cobblestone";
const COPPER = "item.copper_ingot";
const IRON = "item.iron_ingot";

/** The four sets (5.10). The bed and the stool (tileEntities.ts) and the cafe's counter, table, chair and bell (kitchen.ts) make up the rest. */
const PIECES = [
  // Rustic: wood, the first set a home has.
  { id: "rustic_chair", set: "rustic", comfort: 2, seat: true, recipe: [[PLANK, 4]] },
  { id: "rustic_table", set: "rustic", comfort: 1, recipe: [[PLANK, 6]] },
  { id: "rustic_bench", set: "rustic", comfort: 2, seat: true, recipe: [[PLANK, 5]] },
  {
    id: "rustic_shelf",
    set: "rustic",
    comfort: 2,
    slots: 9,
    recipe: [
      [PLANK, 6],
      ["item.plank_slab", 2],
    ],
  },
  { id: "rustic_wardrobe", set: "rustic", comfort: 2, slots: 18, recipe: [[PLANK, 10]] },
  {
    id: "rustic_lamp",
    set: "rustic",
    comfort: 2,
    light: 4,
    dye: true,
    recipe: [
      [PLANK, 2],
      ["item.linen", 1],
      ["item.torch", 1],
    ],
  },
  { id: "crate", set: "rustic", comfort: 1, slots: 9, recipe: [[PLANK, 4]] },
  {
    id: "plant_pot",
    set: "rustic",
    comfort: 2,
    stone: true,
    recipe: [
      ["item.clay_pot", 1],
      ["item.sapling", 1],
    ],
  },
  {
    id: "wall_clock",
    set: "rustic",
    comfort: 1,
    recipe: [
      [PLANK, 3],
      [COPPER, 1],
    ],
  },
  {
    id: "rag_rug",
    set: "rustic",
    comfort: 2,
    flat: true,
    dye: true,
    recipe: [["item.linen", 2]],
  },
  // Garden: for the yard, stone and iron and growing things.
  {
    id: "garden_bench",
    set: "garden",
    comfort: 2,
    seat: true,
    recipe: [
      [PLANK, 4],
      [IRON, 1],
    ],
  },
  {
    id: "garden_arch",
    set: "garden",
    comfort: 2,
    flat: true,
    recipe: [
      [PLANK, 4],
      ["item.leaves", 6],
    ],
  },
  {
    id: "garden_planter",
    set: "garden",
    comfort: 2,
    recipe: [
      [PLANK, 4],
      ["item.dirt", 2],
      ["item.daisy", 1],
    ],
  },
  { id: "birdbath", set: "garden", comfort: 2, stone: true, recipe: [[COBBLE, 6]] },
  {
    id: "garden_lantern",
    set: "garden",
    comfort: 2,
    light: 4,
    stone: true,
    recipe: [
      [COBBLE, 4],
      ["item.torch", 1],
    ],
  },
  {
    id: "trellis",
    set: "garden",
    comfort: 1,
    recipe: [
      ["item.twig", 6],
      ["item.leaves", 2],
    ],
  },
  { id: "stone_path", set: "garden", comfort: 1, flat: true, stone: true, recipe: [[COBBLE, 2]] },
  {
    id: "flower_pot",
    set: "garden",
    comfort: 2,
    stone: true,
    recipe: [
      ["item.clay_pot", 1],
      ["item.poppy", 1],
    ],
  },
  { id: "garden_table", set: "garden", comfort: 1, stone: true, recipe: [[COBBLE, 5]] },
  { id: "garden_chair", set: "garden", comfort: 2, seat: true, stone: true, recipe: [[IRON, 2]] },
  {
    id: "gnome",
    set: "garden",
    comfort: 3,
    stone: true,
    recipe: [
      ["item.clay", 4],
      ["item.poppy", 1],
    ],
  },
  {
    id: "fountain",
    set: "garden",
    comfort: 3,
    stone: true,
    recipe: [
      [COBBLE, 8],
      [COPPER, 2],
    ],
  },
  // Cafe: the counter, table, chair and bell are the cafe's own (kitchen.ts).
  {
    id: "menu_board",
    set: "cafe",
    comfort: 1,
    recipe: [
      [PLANK, 3],
      ["item.flint", 1],
    ],
  },
  {
    id: "display_case",
    set: "cafe",
    comfort: 2,
    slots: 4,
    recipe: [
      [PLANK, 4],
      ["item.glass", 3],
    ],
  },
  {
    id: "cafe_stool",
    set: "cafe",
    comfort: 2,
    seat: true,
    dye: true,
    stone: true,
    recipe: [
      [IRON, 1],
      ["item.linen", 1],
    ],
  },
  {
    id: "pendant_lamp",
    set: "cafe",
    comfort: 2,
    light: 4,
    dye: true,
    flat: true,
    stone: true,
    recipe: [
      [COPPER, 1],
      ["item.glass", 1],
      ["item.torch", 1],
    ],
  },
  {
    id: "tea_set",
    set: "cafe",
    comfort: 2,
    stone: true,
    recipe: [
      ["item.bowl", 1],
      ["item.plate", 1],
    ],
  },
  {
    id: "cake_stand",
    set: "cafe",
    comfort: 2,
    stone: true,
    recipe: [
      ["item.plate", 2],
      [COPPER, 1],
    ],
  },
  {
    id: "cafe_plant",
    set: "cafe",
    comfort: 2,
    stone: true,
    recipe: [
      ["item.clay_pot", 1],
      ["item.leaves", 4],
    ],
  },
  { id: "cafe_rug", set: "cafe", comfort: 2, flat: true, dye: true, recipe: [["item.linen", 2]] },
  // Cloud: soft, pale and a little magic, made with silk.
  {
    id: "puff_chair",
    set: "cloud",
    comfort: 3,
    seat: true,
    dye: true,
    recipe: [
      ["item.silk", 3],
      ["item.linen", 2],
    ],
  },
  {
    id: "puff_bed",
    set: "cloud",
    comfort: 3,
    dye: true,
    more: [{ kind: "bed" }],
    recipe: [
      ["item.silk", 4],
      ["item.linen", 3],
    ],
  },
  {
    id: "cloud_lamp",
    set: "cloud",
    comfort: 3,
    light: 4,
    recipe: [
      ["item.silk", 2],
      ["item.glass", 1],
      ["item.torch", 1],
    ],
  },
  {
    id: "star_mobile",
    set: "cloud",
    comfort: 2,
    light: 2,
    flat: true,
    recipe: [
      ["item.silk", 1],
      [COPPER, 1],
      ["item.torch", 1],
    ],
  },
  {
    id: "cloud_table",
    set: "cloud",
    comfort: 2,
    recipe: [
      ["item.silk", 2],
      [PLANK, 3],
    ],
  },
  {
    id: "cloud_shelf",
    set: "cloud",
    comfort: 2,
    slots: 9,
    recipe: [
      ["item.silk", 2],
      [PLANK, 4],
    ],
  },
  { id: "soft_rug", set: "cloud", comfort: 2, flat: true, dye: true, recipe: [["item.silk", 2]] },
  {
    id: "cloud_stool",
    set: "cloud",
    comfort: 2,
    seat: true,
    recipe: [
      ["item.silk", 1],
      [PLANK, 2],
    ],
  },
  {
    id: "dream_lamp",
    set: "cloud",
    comfort: 3,
    light: 3,
    dye: true,
    recipe: [
      ["item.silk", 1],
      ["item.glass", 2],
      ["item.torch", 1],
    ],
  },
  {
    id: "moon_clock",
    set: "cloud",
    comfort: 2,
    recipe: [
      ["item.silk", 1],
      [COPPER, 1],
      ["item.glass", 1],
    ],
  },
  {
    id: "sky_window",
    set: "cloud",
    comfort: 2,
    recipe: [
      ["item.glass", 4],
      ["item.silk", 1],
    ],
  },
  {
    id: "cloud_plant",
    set: "cloud",
    comfort: 2,
    recipe: [
      ["item.silk", 1],
      ["item.clover", 2],
    ],
  },
  // The Ark (v0.8, 5.13, 5.15): arkwood and green glass, the Tender's ship furniture.
  {
    id: "ark_bench",
    set: "ark",
    comfort: 2,
    seat: true,
    sprite: "te.rustic_bench.idle@ark",
    recipe: [["item.arkwood_planks", 5]],
  },
  {
    id: "ark_table",
    set: "ark",
    comfort: 2,
    sprite: "te.rustic_table.idle@ark",
    recipe: [
      ["item.arkwood_planks", 6],
      ["item.green_glass", 1],
    ],
  },
  {
    id: "ark_bed",
    set: "ark",
    comfort: 2,
    more: [{ kind: "bed" }],
    sprite: "te.bed.idle@ark",
    recipe: [
      ["item.arkwood_planks", 6],
      ["item.linen", 3],
    ],
  },
  {
    id: "ark_shelf",
    set: "ark",
    comfort: 2,
    slots: 9,
    sprite: "te.rustic_shelf.idle@ark",
    recipe: [
      ["item.arkwood_planks", 6],
      ["item.green_glass", 2],
    ],
  },
  {
    id: "ark_lamp",
    set: "ark",
    comfort: 2,
    light: 5,
    sprite: "te.rustic_lamp.idle@greenglass",
    recipe: [
      ["item.green_glass", 2],
      ["item.arkwood_planks", 1],
      ["item.torch", 1],
    ],
  },
  {
    id: "ark_rug",
    set: "ark",
    comfort: 2,
    flat: true,
    sprite: "te.rag_rug.idle@ark",
    recipe: [
      ["item.linen", 2],
      ["item.arkwood_planks", 1],
    ],
  },
  // Everything else a home and a yard want (5.10, plus). No set, no comfort for fences.
  { id: "wood_fence", comfort: 0, recipe: [[PLANK, 2]] },
  { id: "picket_fence", comfort: 0, recipe: [[PLANK, 2]] },
  { id: "iron_fence", comfort: 0, stone: true, recipe: [[IRON, 1]] },
  { id: "wood_gate", comfort: 0, more: [{ kind: "door" }], recipe: [[PLANK, 4]] },
  {
    id: "lamp_post",
    comfort: 1,
    light: 6,
    stone: true,
    recipe: [
      [IRON, 2],
      ["item.torch", 1],
    ],
  },
  {
    id: "stone_lamp",
    comfort: 1,
    light: 5,
    stone: true,
    recipe: [
      [COBBLE, 3],
      ["item.torch", 1],
    ],
  },
  { id: "sign", comfort: 0, more: [{ kind: "sign" }], recipe: [[PLANK, 3]] },
  {
    id: "mirror",
    comfort: 1,
    more: [{ kind: "mirror" }],
    recipe: [
      [PLANK, 2],
      ["item.glass", 2],
    ],
  },
  {
    id: "game_table",
    comfort: 1,
    more: [{ kind: "gameTable" }],
    recipe: [
      [PLANK, 5],
      ["item.clay", 2],
    ],
  },
] as const satisfies readonly Piece[];

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

function componentsOf(piece: Piece): ComponentDef[] {
  return [
    {
      kind: "furniture",
      comfort: piece.comfort,
      ...(piece.set ? { set: piece.set } : {}),
      ...(piece.dye ? { dye: true as const } : {}),
    },
    ...(piece.seat ? [{ kind: "seat" as const }] : []),
    ...(piece.light
      ? [{ kind: "light" as const, value: piece.light, color: "warm" as const }]
      : []),
    ...(piece.slots ? [{ kind: "container" as const, slots: piece.slots }] : []),
    ...(piece.more ?? []),
  ];
}

/** A piece's tile entity, typed wide so the content lists keep their optional fields (and its id literal). */
function pieceEntity<const Id extends string>(
  piece: Piece & { id: Id },
): TileEntityDef & { id: `te.${Id}` } {
  return defineTileEntity({
    id: `te.${piece.id}`,
    name: `te.${piece.id}.name`,
    footprint: [1, 1],
    blocksMovement: !piece.flat,
    breakable: {
      hardness: piece.stone ? 1.5 : 1,
      tool: piece.stone ? "pickaxe" : "axe",
      minTier: 0,
      drops: one(`item.${piece.id}`),
      ...(piece.slots ? { requiresEmpty: true } : {}),
    },
    components: componentsOf(piece),
    sprite: piece.sprite ?? `te.${piece.id}.idle`,
    tags: ["furniture", ...(piece.set ? [`set.${piece.set}`] : [])],
  });
}

export const homeTileEntities = PIECES.map((piece) => pieceEntity(piece));

/** The paths (5.10): ground to walk on, laid like any block. */
export const PATHS = ["flagstone_path", "brick_path", "plank_path", "pebble_path"] as const;

/** The six dyes, one from each v0.3 flower (5.10): the flower, then the look it gives. */
export const DYES = [
  ["poppy", "red"],
  ["daisy", "white"],
  ["buttercup", "yellow"],
  ["bluebell", "blue"],
  ["marigold", "orange"],
  ["clover", "green"],
] as const;

export const homeBlocks = PATHS.map((path): BlockDef & { id: `block.${typeof path}` } =>
  defineBlock({
    solid: true,
    walkableTop: true,
    shape: "cube",
    minTier: 0,
    id: `block.${path}`,
    name: `block.${path}.name`,
    hardness: path === "plank_path" ? 1.5 : 2,
    tool: path === "plank_path" ? "axe" : "pickaxe",
    drops: one(`item.${path}`),
    sprite: `block.${path}`,
    tags: [path === "plank_path" ? "wood" : "stone"],
  }),
);

type Item<Id extends string> = ItemDef & { id: `item.${Id}` };

/** A home item: its strings follow its id, and it is typed wide like the other content lists. */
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

export const homeItems = [
  ...PIECES.map((piece) =>
    item(piece.id, (piece as Piece).sprite ?? `te.${piece.id}.idle`, {
      tags: ["furniture"],
      places: `te.${piece.id}`,
    }),
  ),
  ...PATHS.map((path) => item(path, `item.${path}`, { places: `block.${path}` })),
  ...DYES.map(([, look]) => item(`dye_${look}`, `item.dye@${look}`, { tags: ["dye"], dye: look })),
];

const recipe = <const Id extends string>(
  id: Id,
  inputs: readonly Input[],
  makes: string,
  count = 1,
): RecipeDef & { id: `recipe.${Id}` } =>
  defineRecipe({
    id: `recipe.${id}`,
    station: "station.workbench",
    inputs: inputs.map(([item, n]) => ({ ref: { item }, count: n })),
    outputs: [{ item: makes, count }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  });

const PATH_INPUTS: Record<(typeof PATHS)[number], readonly Input[]> = {
  flagstone_path: [[COBBLE, 2]],
  brick_path: [["item.brick", 2]],
  plank_path: [["item.plank_slab", 2]],
  pebble_path: [
    ["item.gravel", 1],
    ["item.dirt", 1],
  ],
};

/**
 * Made at the workbench. Dyes too: the mixing bowl is a cooking station and
 * every cook recipe makes a dish (D-130), so two flowers make a dye here.
 */
export const homeRecipes = [
  ...PIECES.map((piece) => recipe(piece.id, piece.recipe, `item.${piece.id}`)),
  ...PATHS.map((path) => recipe(path, PATH_INPUTS[path], `item.${path}`, 4)),
  ...DYES.map(([flower, look]) =>
    recipe(`dye_${look}`, [[`item.${flower}`, 2]], `item.dye_${look}`),
  ),
];
