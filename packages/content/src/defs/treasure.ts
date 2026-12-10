import { defineItem, defineTileEntity } from "../define";

/**
 * Treasure (docs/26-milestone-v0.5-spec.md, 5.1 and 5.6, D-186): each biome
 * island's treasure map, read on its island to mark where its chest is
 * buried, and the relic stand Fennick sells, a piece of furniture that holds
 * one relic for show (the museum takes them in v0.8).
 */

/** The islands that bury a chest, with the map that finds it. */
export const TREASURE_ISLANDS = [
  "mushroom_hollow",
  "dune_atoll",
  "ancient_ruins",
  "frost_spire",
  "ember_crag",
  "silent_foundry",
  "wisteria_reach",
  "overgrown_ark",
] as const;

export const treasureItems = [
  ...TREASURE_ISLANDS.map((island) =>
    defineItem({
      id: `item.treasure_map_${island}`,
      name: `item.treasure_map_${island}.name`,
      description: `item.treasure_map_${island}.desc`,
      maxStack: 1,
      sprite: "item.chart@treasure",
      tags: ["treasure_map"] as string[],
      use: { kind: "treasure_map", island: `island.${island}` },
    }),
  ),
  defineItem({
    id: "item.relic_stand",
    name: "item.relic_stand.name",
    description: "item.relic_stand.desc",
    maxStack: 9,
    sprite: "te.display_box.idle@relic",
    tags: ["furniture"] as string[],
    places: "te.relic_stand",
  }),
] as const;

export const treasureTileEntities = [
  defineTileEntity({
    id: "te.relic_stand",
    name: "te.relic_stand.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [{ item: "item.relic_stand", min: 1, max: 1, chance: 1 }] },
    },
    components: [
      { kind: "container", slots: 1 },
      { kind: "furniture", comfort: 1 },
    ],
    sprite: "te.display_box.idle@relic",
    tags: ["furniture", "relic_stand"],
  }),
] as const;
