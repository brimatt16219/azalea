import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef, ItemDef, RecipeDef, TileEntityDef } from "../schema";

/**
 * v0.8 stage E, small decor (docs/29-milestone-v0.8-spec.md, 5.13, call 43,
 * D-310). Jars that show what they hold, globes, a hanging sign, ropes and
 * chains, a bug cage and a terrarium, item frames and wall shelves, flower
 * boxes, lantern strings and the rest: comfort 1 each. A piece that holds
 * something is a small drawer, so storing, taking and showing it on its lid
 * need no rule of their own. The ark set comes with arkwood (row 11).
 */

type Input = readonly [string, number];

interface Decor {
  readonly id: string;
  /** Its look: an existing sprite and a ramp swap. */
  readonly look: string;
  /** Walked through (hangs from above, or lies flat). */
  readonly flat?: boolean;
  /** A small drawer: at most this many of one thing, and only things with this tag. */
  readonly holds?: { readonly most: number; readonly stacks?: number; readonly accepts?: string };
  readonly light?: { readonly value: number; readonly color: "warm" | "glow" | "sky" };
  readonly seat?: boolean;
  readonly sign?: boolean;
  readonly recipe: readonly Input[];
}

const PLANK = "item.heartwood_planks";
const GLASS = "item.glass";
const LINEN = "item.linen";
const ROPE = "item.rope";
const COPPER = "item.copper_ingot";
const IRON = "item.iron_ingot";

const DECOR = [
  { id: "jar", look: "te.pot.idle@jar", holds: { most: 999, stacks: 1 }, recipe: [[GLASS, 2]] },
  {
    id: "big_jar",
    look: "te.pot.idle@bigjar",
    holds: { most: 999, stacks: 4 },
    recipe: [
      [GLASS, 4],
      [PLANK, 1],
    ],
  },
  {
    id: "snow_globe",
    look: "te.light_crystal.idle@snowglobe",
    light: { value: 1, color: "sky" },
    recipe: [
      [GLASS, 1],
      ["item.sand", 1],
      [PLANK, 1],
    ],
  },
  {
    id: "star_globe",
    look: "te.light_crystal.idle@starglobe",
    light: { value: 2, color: "glow" },
    recipe: [
      [GLASS, 1],
      ["item.glow_moss", 1],
      [PLANK, 1],
    ],
  },
  {
    id: "hanging_sign",
    look: "te.sign.idle@hanging",
    sign: true,
    flat: true,
    recipe: [
      [PLANK, 2],
      [ROPE, 1],
    ],
  },
  { id: "hanging_rope", look: "te.zipline_post.idle@rope", flat: true, recipe: [[ROPE, 2]] },
  { id: "hanging_chain", look: "te.zipline_post.idle@chain", flat: true, recipe: [[IRON, 1]] },
  {
    id: "bug_cage",
    look: "te.lantern.idle@cage",
    holds: { most: 1, accepts: "bug" },
    recipe: [
      [PLANK, 2],
      [ROPE, 2],
    ],
  },
  {
    id: "terrarium",
    look: "te.display_case.idle@terrarium",
    holds: { most: 4, accepts: "bug" },
    recipe: [
      [GLASS, 4],
      ["item.dirt", 2],
      ["item.leaves", 2],
    ],
  },
  { id: "item_frame", look: "te.sign.idle@frame", holds: { most: 1 }, recipe: [[PLANK, 3]] },
  {
    id: "wall_shelf",
    look: "te.rustic_shelf.idle@wall",
    holds: { most: 3 },
    recipe: [
      [PLANK, 3],
      ["item.plank_slab", 1],
    ],
  },
  {
    id: "flower_box",
    look: "te.garden_planter.idle@box",
    recipe: [
      [PLANK, 3],
      ["item.dirt", 2],
      ["item.daisy", 2],
    ],
  },
  {
    id: "hanging_planter",
    look: "te.flower_pot.idle@hanging",
    flat: true,
    recipe: [
      ["item.clay_pot", 1],
      [ROPE, 1],
      ["item.clover", 1],
    ],
  },
  {
    id: "lantern_string",
    look: "te.garden_lantern.idle@string",
    flat: true,
    light: { value: 3, color: "warm" },
    recipe: [
      [ROPE, 2],
      ["item.torch", 2],
    ],
  },
  {
    id: "candle_cluster",
    look: "te.lantern.idle@candles",
    light: { value: 2, color: "warm" },
    recipe: [["item.candle", 3]],
  },
  {
    id: "book_stack",
    look: "te.crate.idle@books",
    recipe: [
      ["item.paper", 6],
      [LINEN, 1],
    ],
  },
  {
    id: "bell_jar",
    look: "te.display_box.idle@belljar",
    holds: { most: 1 },
    recipe: [
      [GLASS, 3],
      [PLANK, 1],
    ],
  },
  { id: "hat_stand", look: "te.pier_post.idle@hatstand", recipe: [[PLANK, 3]] },
  {
    id: "wind_chime",
    look: "te.star_mobile.idle@chime",
    flat: true,
    recipe: [
      [COPPER, 2],
      [ROPE, 1],
    ],
  },
  {
    id: "world_globe",
    look: "te.moon_clock.idle@globe",
    recipe: [
      [PLANK, 2],
      ["item.paper", 2],
      [COPPER, 1],
    ],
  },
  { id: "cushion", look: "te.cafe_stool.idle@cushion", seat: true, recipe: [[LINEN, 2]] },
  {
    id: "bunting",
    look: "te.cafe_rug.idle@bunting",
    flat: true,
    recipe: [
      [LINEN, 2],
      [ROPE, 1],
    ],
  },
  {
    id: "curtain",
    look: "te.sky_window.idle@curtain",
    recipe: [
      [LINEN, 3],
      [PLANK, 1],
    ],
  },
  {
    id: "wreath",
    look: "te.cloud_plant.idle@wreath",
    recipe: [
      ["item.leaves", 6],
      [ROPE, 1],
    ],
  },
] as const satisfies readonly Decor[];

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

function componentsOf(piece: Decor): ComponentDef[] {
  return [
    { kind: "furniture", comfort: 1 },
    ...(piece.seat ? [{ kind: "seat" as const }] : []),
    ...(piece.sign ? [{ kind: "sign" as const }] : []),
    ...(piece.light ? [{ kind: "light" as const, ...piece.light }] : []),
    ...(piece.holds
      ? [
          {
            kind: "drawer" as const,
            stacks: piece.holds.stacks ?? 1,
            ...(piece.holds.most < 999 ? { most: piece.holds.most } : {}),
            ...(piece.holds.accepts ? { accepts: piece.holds.accepts } : {}),
          },
        ]
      : []),
  ];
}

export const decorTileEntities: TileEntityDef[] = DECOR.map((piece: Decor) =>
  defineTileEntity({
    id: `te.${piece.id}`,
    name: `te.${piece.id}.name`,
    footprint: [1, 1],
    blocksMovement: !piece.flat,
    breakable: {
      hardness: 1,
      tool: "any",
      minTier: 0,
      drops: one(`item.${piece.id}`),
      ...(piece.holds ? { requiresEmpty: true } : {}),
    },
    components: componentsOf(piece),
    sprite: piece.look,
    tags: ["furniture", "decor"],
  }),
);

export const decorItems: ItemDef[] = DECOR.map((piece: Decor) =>
  defineItem({
    id: `item.${piece.id}`,
    name: `item.${piece.id}.name`,
    description: `item.${piece.id}.desc`,
    maxStack: 64,
    sprite: piece.look,
    tags: ["furniture", "decor"],
    places: `te.${piece.id}`,
  }),
);

/** Made at the workbench once the first bud is open, with the rest of the Collections. */
export const decorRecipes: RecipeDef[] = DECOR.map((piece: Decor) =>
  defineRecipe({
    id: `recipe.${piece.id}`,
    station: "station.workbench",
    inputs: piece.recipe.map(([item, count]) => ({ ref: { item }, count })),
    outputs: [{ item: `item.${piece.id}`, count: 1 }],
    timeSec: 2,
    requires: { flag: "bud.1" },
  }),
);
