import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";

/**
 * Sailing the home island (v0.5, 5.11, D-190): sails glued to a mast bearing
 * give the island its sail area, and the Helm sets a heading on the chart.
 */

const AFTER_HEARTH = { flag: "bloom.2" } as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });

/** Wood and metal pieces: any tool picks them up, and they give themselves back. */
const piece = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

export const sailingTileEntities = [
  defineTileEntity({
    id: "te.helm",
    name: "te.helm.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.helm"),
    components: [{ kind: "helm" }],
    sprite: "te.helm.idle",
    tags: [] as string[],
  }),
  // Sails join a mast as they join a windmill's bearing: touching it or a sail joined to it.
  defineTileEntity({
    id: "te.mast_bearing",
    name: "te.mast_bearing.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.mast_bearing"),
    components: [{ kind: "mast" }],
    sprite: "te.windmill_bearing.idle@mast",
    tags: [] as string[],
  }),
] as const;

export const sailingItems = [
  defineItem({
    id: "item.helm",
    name: "item.helm.name",
    description: "item.helm.desc",
    maxStack: 1,
    sprite: "te.helm.idle",
    tags: [] as string[],
    places: "te.helm",
  }),
  defineItem({
    id: "item.mast_bearing",
    name: "item.mast_bearing.name",
    description: "item.mast_bearing.desc",
    maxStack: 99,
    sprite: "te.windmill_bearing.idle@mast",
    tags: ["torque"] as string[],
    places: "te.mast_bearing",
  }),
  // Marlow's bait (5.1): bait like any other, sold by the sky sailor.
  defineItem({
    id: "item.cloud_bait",
    name: "item.cloud_bait.name",
    description: "item.cloud_bait.desc",
    maxStack: 99,
    sprite: "item.bait@cloud",
    tags: ["bait"] as string[],
  }),
] as const;

export const sailingRecipes = [
  // The Helm's works are old gears from the Ruins, its compass a sunstone from Dune Atoll (5.11).
  defineRecipe({
    id: "recipe.helm",
    station: "station.workbench",
    inputs: [
      input("item.old_gear", balance.sky.helmGears),
      input("item.sunstone", 1),
      input("item.heartwood_planks", 8),
    ],
    outputs: [{ item: "item.helm", count: 1 }],
    timeSec: 3,
    requires: AFTER_HEARTH,
    xp: { skill: "skill.engineering", amount: 10 },
  }),
  defineRecipe({
    id: "recipe.mast_bearing",
    station: "station.workbench",
    inputs: [input("item.iron_ingot", 2), input("item.heartwood_planks", 6), input("item.rope", 2)],
    outputs: [{ item: "item.mast_bearing", count: 1 }],
    timeSec: 2,
    requires: AFTER_HEARTH,
    xp: { skill: "skill.engineering", amount: 4 },
  }),
] as const;
