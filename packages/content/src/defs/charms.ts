import type { StatId } from "../schema";
import { defineBlock, defineItem, defineModifier, defineRecipe } from "../define";

/**
 * Heartcraft's charms (docs/30-milestone-v0.9-spec.md, 5.2, D-322, D-351):
 * carried in a charm pouch of 4 slots and turned on from the bag. A charm
 * that toggles holds its modifier while on and drains the Wellspring each
 * second while its `when` holds; a charm that is used drains per use.
 */

const CANOPY = { flag: "bloom.3" } as const;
const tagged = (...tags: string[]): string[] => tags;

type Effect = { stat: StatId; op: "add" | "mul"; value: number };
type When = "always" | "gliding" | "fight" | "healing" | "plank";
type Use = "water" | "ember" | "home";

interface CharmRow {
  readonly name: string;
  readonly kind: "utility" | "movement" | "growth" | "combat";
  /** VT a second while on (or a plank, or a use). */
  readonly drain: number;
  readonly when?: When;
  readonly use?: Use;
  readonly effects?: readonly Effect[];
  /** What the Font asks for it: its tier, its VT and a token of what it does. */
  readonly tier: number;
  readonly vt: number;
  readonly token: string;
}

/** Every charm of 5.2. */
export const CHARMS: readonly CharmRow[] = [
  {
    name: "water",
    kind: "utility",
    drain: 50,
    use: "water",
    tier: 1,
    vt: 2000,
    token: "item.wood_bucket_water",
  },
  {
    name: "ember",
    kind: "utility",
    drain: 200,
    use: "ember",
    tier: 2,
    vt: 4000,
    token: "item.charcoal",
  },
  {
    name: "magnet",
    kind: "utility",
    drain: 5,
    when: "always",
    effects: [{ stat: "magnetTiles", op: "add", value: 6 }],
    tier: 1,
    vt: 2000,
    token: "item.iron_ingot",
  },
  {
    name: "drift",
    kind: "movement",
    drain: 10,
    when: "gliding",
    effects: [{ stat: "glide", op: "add", value: 3 }],
    tier: 3,
    vt: 8000,
    token: "item.gust_feather",
  },
  {
    name: "swiftness",
    kind: "movement",
    drain: 4,
    when: "always",
    effects: [{ stat: "moveSpeed", op: "mul", value: 1.2 }],
    tier: 2,
    vt: 4000,
    token: "item.sugar",
  },
  {
    name: "bridge",
    kind: "movement",
    drain: 20,
    when: "plank",
    effects: [{ stat: "bridge", op: "add", value: 1 }],
    tier: 3,
    vt: 8000,
    token: "item.heartwood_planks",
  },
  {
    name: "growth",
    kind: "growth",
    drain: 6,
    when: "always",
    effects: [{ stat: "gardenGrowth", op: "add", value: 0.25 }],
    tier: 2,
    vt: 4000,
    token: "item.bone_meal",
  },
  {
    name: "homecoming",
    kind: "growth",
    drain: 500,
    use: "home",
    tier: 3,
    vt: 8000,
    token: "item.heartwood_log",
  },
  {
    name: "ward",
    kind: "combat",
    drain: 8,
    when: "fight",
    effects: [{ stat: "ward", op: "add", value: 20 }],
    tier: 3,
    vt: 8000,
    token: "item.cobblestone",
  },
  {
    name: "thorns",
    kind: "combat",
    drain: 6,
    when: "fight",
    effects: [{ stat: "thorns", op: "add", value: 0.2 }],
    tier: 3,
    vt: 8000,
    token: "item.flint",
  },
  {
    name: "mending",
    kind: "combat",
    drain: 10,
    when: "healing",
    effects: [{ stat: "regen", op: "add", value: 2 }],
    tier: 3,
    vt: 8000,
    token: "item.honey",
  },
];

/** The sprite of a charm: the mending charm is the drawing, the rest ramp swaps of it. */
const charmSprite = (name: string) => (name === "mending" ? "item.charm" : `item.charm@${name}`);

export const charmModifiers = CHARMS.filter((row) => row.effects).map((row) =>
  defineModifier({
    id: `modifier.charm_${row.name}`,
    name: `item.charm_${row.name}.name`,
    effects: [...(row.effects ?? [])],
  }),
);

/** The bridge charm's phantom plank: laid under a step over the void, gone in a while. */
export const charmBlocks = [
  defineBlock({
    solid: true,
    walkableTop: true,
    shape: "cube",
    minTier: 0,
    id: "block.phantom_plank",
    name: "block.phantom_plank.name",
    hardness: 0.2,
    tool: "any",
    drops: { rolls: [] },
    sprite: "block.heartwood_planks",
    faces: {
      top: "block.heartwood_planks.top@phantom",
      front: "block.heartwood_planks.front@phantom",
    },
    light: { value: 1, color: "sky" },
    tags: tagged("wood", "phantom"),
  }),
];

export const charmItems = [
  // The ember charm's fuel: one job of a furnace or kiln with nothing else burnt.
  defineItem({
    id: "item.ember_mote",
    name: "item.ember_mote.name",
    description: "item.ember_mote.desc",
    sprite: "item.charcoal@mote",
    maxStack: 16,
    sellPrice: 1,
    tags: tagged("fuel"),
  }),
  defineItem({
    id: "item.charm_pouch",
    name: "item.charm_pouch.name",
    description: "item.charm_pouch.desc",
    sprite: "item.charm_pouch",
    maxStack: 1,
    sellPrice: 120,
    use: { kind: "pouch" },
    tags: tagged("charm_pouch"),
  }),
  ...CHARMS.map((row) =>
    defineItem({
      id: `item.charm_${row.name}`,
      name: `item.charm_${row.name}.name`,
      description: `item.charm_${row.name}.desc`,
      sprite: charmSprite(row.name),
      maxStack: 1,
      sellPrice: 60 * row.tier,
      charm: {
        kind: row.kind,
        drain: row.drain,
        ...(row.when ? { when: row.when, modifier: `modifier.charm_${row.name}` } : {}),
        ...(row.use ? { use: row.use } : {}),
      },
      tags: tagged("charm", `charm_${row.kind}`),
    }),
  ),
];

const TABLET = ["item.tablet_blank", "item.tablet_reinforced", "item.tablet_imbued"] as const;

export const charmRecipes = [
  defineRecipe({
    id: "recipe.charm_pouch",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.linen" }, count: 2 },
      { ref: { item: "item.tablet_blank" }, count: 1 },
    ],
    outputs: [{ item: "item.charm_pouch", count: 1 }],
    timeSec: 2,
    requires: CANOPY,
  }),
  ...CHARMS.map((row) =>
    defineRecipe({
      id: `recipe.charm_${row.name}`,
      station: "station.font",
      inputs: [
        { ref: { item: TABLET[row.tier - 1] ?? "item.tablet_blank" }, count: 1 },
        // A bucket of water comes back empty, as at the apothecary.
        row.token === "item.wood_bucket_water"
          ? { ref: { tag: "bucket_water" }, count: 1, emptied: true }
          : { ref: { item: row.token }, count: 1 },
      ],
      outputs: [{ item: `item.charm_${row.name}`, count: 1 }],
      timeSec: 4,
      font: { vt: row.vt, tier: row.tier },
      requires: CANOPY,
    }),
  ),
];
