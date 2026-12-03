import { defineBlock, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { RawContent } from "../validate";

/**
 * A tiny made-up content set used only by tests. Not game content.
 * Chain: a soil block drops pebbles, pebbles craft a bench by hand, the bench
 * provides a station that crafts a charm.
 */
export function validFixture() {
  return {
    blocks: [
      defineBlock({
        id: "block.test_soil",
        name: "test.soil.name",
        hardness: 0.5,
        tool: "shovel",
        minTier: 0,
        solid: true,
        walkableTop: true,
        shape: "cube",
        drops: { rolls: [{ item: "item.test_pebble", min: 1, max: 2, chance: 1 }] },
        sprite: "block.test_soil",
        tags: ["soil"],
      }),
    ],
    items: [
      defineItem({
        id: "item.test_pebble",
        name: "test.pebble.name",
        description: "test.pebble.desc",
        maxStack: 99,
        sprite: "item.test_pebble",
        tags: ["stone.small"],
      }),
      defineItem({
        id: "item.test_bench",
        name: "test.bench.name",
        description: "test.bench.desc",
        maxStack: 99,
        sprite: "item.test_bench",
        tags: [],
        places: "te.test_bench",
      }),
      defineItem({
        id: "item.test_charm",
        name: "test.charm.name",
        description: "test.charm.desc",
        maxStack: 1,
        sprite: "item.test_charm",
        tags: [],
      }),
    ],
    recipes: [
      defineRecipe({
        id: "recipe.test_bench",
        station: "hand",
        inputs: [{ ref: { item: "item.test_pebble" }, count: 4 }],
        outputs: [{ item: "item.test_bench", count: 1 }],
        timeSec: 0,
      }),
      defineRecipe({
        id: "recipe.test_charm",
        station: "station.test_bench",
        inputs: [{ ref: { tag: "stone.small" }, count: 2 }],
        outputs: [{ item: "item.test_charm", count: 1 }],
        timeSec: 2,
        requires: { crafted: "item.test_bench", count: 1 },
      }),
    ],
    tileEntities: [
      defineTileEntity({
        id: "te.test_bench",
        name: "test.bench.name",
        footprint: [1, 1],
        blocksMovement: true,
        components: [{ kind: "processor", station: "station.test_bench" }],
        sprite: "te.test_bench.idle",
        tags: [],
      }),
    ],
    strings: {
      "test.soil.name": "Test Soil",
      "test.pebble.name": "Test Pebble",
      "test.pebble.desc": "A small test stone.",
      "test.bench.name": "Test Bench",
      "test.bench.desc": "A bench for tests.",
      "test.charm.name": "Test Charm",
      "test.charm.desc": "Lucky, probably.",
      "ui.tag.stone.small": "a small stone",
    } as Record<string, string>,
    starter: { blocks: ["block.test_soil"], tileEntities: [] as string[], items: [] as string[] },
  } satisfies RawContent;
}

export const fixtureSpriteIds = new Set([
  "block.test_soil.top",
  "block.test_soil.front",
  "item.test_pebble",
  "item.test_bench",
  "item.test_charm",
  "te.test_bench.idle",
]);
