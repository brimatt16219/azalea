import { defineBlock, defineItem, defineRecipe, defineTileEntity } from "../define";
import { metalToolRecipes, metalTools } from "./magicGear";

/**
 * Stargazing, its second part (docs/30-milestone-v0.9-spec.md 5.3, D-356):
 * Starlight gathered by collector crystals at night and sent along lenses,
 * aimed with the linking wand, to the starlight altar or a lightwell; a beam
 * on iron ore at night makes starmetal ore; crystals with stats, grown in a
 * lightwell, cut at the grindstone and merged at the altar; starmetal.
 * Night rituals, mantles, celestial crystals and Astra come in row 9c.
 */

const CANOPY = { flag: "bloom.3" } as const;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string) => ({ item, min: 1, max: 1, chance: 1 });
const lifted = (item: string, tool: "axe" | "pickaxe" = "pickaxe") => ({
  hardness: 1.5,
  tool,
  minTier: 0,
  drops: { rolls: [roll(item)] },
});

/** A crystal's three stats (5.3): each 1 to `crystals.max`, plain ones 1. */
export interface CrystalStats {
  readonly size: number;
  readonly purity: number;
  readonly collectivity: number;
}
export const CRYSTAL_STATS = ["size", "purity", "collectivity"] as const;

/**
 * Two crystals merged at the starlight altar (5.3, test 384): the higher of
 * each stat, then the first stat (size, purity, collectivity) where the
 * lower crystal came closest to the higher one rises by one, up to `max`.
 * Nothing is lost: both go in, one better comes out.
 */
export function mergeCrystals(a: CrystalStats, b: CrystalStats, max: number): CrystalStats {
  const out = {
    size: Math.max(a.size, b.size),
    purity: Math.max(a.purity, b.purity),
    collectivity: Math.max(a.collectivity, b.collectivity),
  };
  const lower = (stat: (typeof CRYSTAL_STATS)[number]) => Math.min(a[stat], b[stat]);
  const order = [...CRYSTAL_STATS]
    .filter((stat) => out[stat] < max)
    .sort((x, y) => out[x] - lower(x) - (out[y] - lower(y)));
  const raised = order[0];
  return raised ? { ...out, [raised]: out[raised] + 1 } : out;
}

/** A lens's loss by its crystal's purity (5.3): a tenth at 1, none at 10. */
export function lensLoss(purity: number): number {
  return Math.max(0, Math.min(0.1, (0.1 * (10 - purity)) / 9));
}

export const starlightBlocks = [
  defineBlock({
    solid: true,
    walkableTop: true,
    shape: "cube",
    id: "block.starmetal_ore",
    name: "block.starmetal_ore.name",
    hardness: 3,
    tool: "pickaxe",
    minTier: 3,
    drops: { rolls: [roll("item.starmetal_ore")] },
    sprite: "block.copper_ore",
    // A ramp swap of the ore drawing, as iron's and skysilver's are (D-138).
    faces: { top: "block.copper_ore.top@starmetal", front: "block.copper_ore.front@starmetal" },
    light: { value: 1, color: "sky" },
    tags: tagged("stone", "ore"),
  }),
];

export const starlightItems = [
  defineItem({
    id: "item.linking_wand",
    name: "item.linking_wand.name",
    description: "item.linking_wand.desc",
    sprite: "item.linking_wand",
    maxStack: 1,
    tags: tagged("tool", "linking_wand"),
    sellPrice: 120,
  }),
  defineItem({
    id: "item.starmetal_ore",
    name: "item.starmetal_ore.name",
    description: "item.starmetal_ore.desc",
    sprite: "item.ore_chunk@starmetal",
    maxStack: 64,
    tags: tagged("ore", "magic"),
    sellPrice: 90,
    // Set down again, so a lightwell can stand on it at home (D-373).
    places: "block.starmetal_ore",
  }),
  defineItem({
    id: "item.starmetal_ingot",
    name: "item.starmetal_ingot.name",
    description: "item.starmetal_ingot.desc",
    sprite: "item.ingot@starmetal",
    maxStack: 64,
    tags: tagged("ingot", "magic"),
    sellPrice: 160,
  }),
  ...metalTools("starmetal", ["magic"]),
  ...(
    [
      ["collector_crystal", 16],
      ["star_lens", 16],
      ["starlight_altar", 1],
      ["lightwell", 1],
      ["grindstone", 1],
    ] as const
  ).map(([name, stack]) =>
    defineItem({
      id: `item.${name}`,
      name: `item.${name}.name`,
      description: `item.${name}.desc`,
      sprite: `item.${name}`,
      maxStack: stack,
      tags: tagged("magic"),
      places: `te.${name}`,
    }),
  ),
];

/** Starlight a collector or a lens holds a crystal for, and a store's room (5.3). */
const crystalSlot = () => ({ kind: "container" as const, slots: 1, filter: ["crystal"] });

export const starlightEntities = [
  defineTileEntity({
    id: "te.collector_crystal",
    name: "te.collector_crystal.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.collector_crystal"),
    components: [crystalSlot(), { kind: "light", value: 2, color: "sky" }],
    sprite: "te.collector_crystal",
    tags: tagged("magic", "starlight_collector"),
  }),
  defineTileEntity({
    id: "te.star_lens",
    name: "te.star_lens.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.star_lens"),
    components: [crystalSlot(), { kind: "light", value: 1, color: "sky" }],
    sprite: "te.star_lens",
    tags: tagged("magic", "starlight_lens"),
  }),
  defineTileEntity({
    id: "te.starlight_altar",
    name: "te.starlight_altar.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.starlight_altar"),
    components: [
      { kind: "processor", station: "station.starlight_altar" },
      { kind: "light", value: 2, color: "sky" },
    ],
    sprite: "te.starlight_altar",
    tags: tagged("magic", "starlight_store", "starlight_altar"),
  }),
  defineTileEntity({
    id: "te.lightwell",
    name: "te.lightwell.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.lightwell"),
    components: [
      // A crystal to grow, and a rock crystal as the catalyst.
      { kind: "container", slots: 2, filter: ["crystal", "stardust"] },
      { kind: "tank", capacityMb: 4000, accepts: ["fluid.liquid_starlight"] },
      { kind: "light", value: 2, color: "water" },
    ],
    sprite: "te.lightwell",
    tags: tagged("magic", "starlight_store", "lightwell"),
  }),
  defineTileEntity({
    id: "te.grindstone",
    name: "te.grindstone.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.grindstone"),
    components: [],
    sprite: "te.grindstone",
    tags: tagged("grindstone"),
  }),
];

const it = (item: string, count = 1) => ({ ref: { item }, count });
const workbench = (
  id: string,
  out: string,
  inputs: { ref: { item: string }; count: number }[],
  count = 1,
) =>
  defineRecipe({
    id: `recipe.${id}`,
    station: "station.workbench",
    inputs,
    outputs: [{ item: out, count }],
    timeSec: 3,
    requires: CANOPY,
    xp: { skill: "skill.arcana", amount: 8 },
  });

export const starlightRecipes = [
  workbench("linking_wand", "item.linking_wand", [
    it("item.twig", 2),
    it("item.rock_crystal"),
    it("item.copper_ingot"),
  ]),
  workbench("collector_crystal", "item.collector_crystal", [
    it("item.starstone", 2),
    it("item.rock_crystal"),
  ]),
  workbench("star_lens", "item.star_lens", [it("item.starstone"), it("item.glass", 2)]),
  workbench("starlight_altar", "item.starlight_altar", [
    it("item.starstone", 6),
    it("item.rock_crystal", 2),
    it("item.bronze_ingot", 2),
  ]),
  workbench("lightwell", "item.lightwell", [
    it("item.starstone", 4),
    it("item.glass", 2),
    it("item.wood_bucket"),
  ]),
  workbench("grindstone", "item.grindstone", [it("item.cobblestone", 6), it("item.twig", 2)]),
  // At the starlight altar (5.3): starmetal ore made into ingots with Starlight.
  defineRecipe({
    id: "recipe.starmetal_ingot",
    station: "station.starlight_altar",
    inputs: [it("item.starmetal_ore")],
    outputs: [{ item: "item.starmetal_ingot", count: 1 }],
    timeSec: 4,
    starlight: 200,
    xp: { skill: "skill.arcana", amount: 12 },
  }),
  ...metalToolRecipes("starmetal", CANOPY),
];
