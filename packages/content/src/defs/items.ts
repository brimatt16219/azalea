import { defineItem } from "../define";

/** A plain stackable item. Names and descriptions follow the id. */
function basic<const Id extends string>(id: Id, tags: readonly string[] = []) {
  const key = id.slice("item.".length);
  return {
    id,
    name: `item.${key}.name`,
    description: `item.${key}.desc`,
    maxStack: 99,
    sprite: id,
    tags: [...tags],
  };
}

const WOOD_TOOL = {
  tier: 1,
  power: 2,
  durability: 120,
  repair: { item: "item.heartwood_planks", count: 1 },
} as const;

/** v0.1 items (docs/20-milestone-v0.1-spec.md, 5.3). */
export const items = [
  defineItem({ ...basic("item.heartwood_log", ["wood"]), places: "block.heartwood_log" }),
  defineItem({ ...basic("item.heartwood_planks", ["wood"]), places: "block.heartwood_planks" }),
  defineItem({ ...basic("item.plank_slab", ["wood"]), places: "block.plank_slab" }),
  defineItem({ ...basic("item.dirt"), places: "block.dirt" }),
  defineItem({ ...basic("item.leaves", ["plant"]), places: "block.heartwood_leaves" }),
  defineItem(basic("item.twig", ["plant"])),
  defineItem(basic("item.fiber", ["plant"])),
  defineItem(basic("item.rope")),
  defineItem(basic("item.turnip", ["plant", "crop"])),
  defineItem({ ...basic("item.sapling", ["plant"]), places: "te.sapling" }),
  defineItem({ ...basic("item.turnip_seeds", ["plant", "seed"]), places: "te.crop_turnip" }),
  defineItem({ ...basic("item.workbench"), places: "te.workbench" }),
  defineItem({ ...basic("item.wood_chest"), places: "te.wood_chest" }),
  defineItem({ ...basic("item.compost_barrel"), places: "te.compost_barrel" }),
  defineItem({
    ...basic("item.wood_axe", ["tool"]),
    maxStack: 1,
    tool: { kind: "axe", ...WOOD_TOOL },
    instanceSchema: "tool",
  }),
  defineItem({
    ...basic("item.wood_shovel", ["tool"]),
    maxStack: 1,
    tool: { kind: "shovel", ...WOOD_TOOL },
    instanceSchema: "tool",
  }),
  defineItem({
    ...basic("item.wood_hoe", ["tool"]),
    maxStack: 1,
    tool: { kind: "hoe", ...WOOD_TOOL },
    instanceSchema: "tool",
    use: { kind: "till" },
  }),
  defineItem({
    ...basic("item.wood_bucket", ["tool"]),
    maxStack: 1,
    use: { kind: "fill", becomes: "item.wood_bucket_water" },
  }),
  defineItem({
    ...basic("item.wood_bucket_water", ["tool"]),
    maxStack: 1,
    charges: { max: 4, emptyItem: "item.wood_bucket" },
    use: { kind: "water" },
  }),
  // v0.2 stage A (docs/23-milestone-v0.2-spec.md, 5.3 and 5.7). The table grows with each stage.
  defineItem({
    ...basic("item.satchel_common", ["satchel"]),
    use: {
      kind: "open",
      picks: 1,
      table: {
        entries: [
          { item: "item.twig", min: 6, max: 8, weight: 3 },
          { item: "item.fiber", min: 4, max: 6, weight: 3 },
          { item: "item.turnip_seeds", min: 3, max: 3, weight: 3 },
          { item: "item.rope", min: 2, max: 2, weight: 2 },
          { item: "item.dirt", min: 2, max: 2, weight: 2 },
          { item: "item.sapling", min: 1, max: 1, weight: 1 },
        ],
      },
    },
  }),
] as const;
