import { balance } from "../balance";
import { defineRecipe } from "../define";

const WORKBENCH = "station.workbench";

/** Making a tool teaches a little smithing (docs/23-milestone-v0.2-spec.md, 5.5). */
const TOOL_XP = { skill: "skill.smithing", amount: 8 } as const;

const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];

type Roll = { item: string; min: number; max: number; chance: number };
/** A loot roll: `chance` of between `min` and `max` of an item. */
const roll = (item: string, chance: number, min = 1, max = min): Roll => ({
  item: `item.${item}`,
  min,
  max,
  chance,
});

/**
 * One shake of a sieve (5.6): a block goes in, the mesh stays, and the table
 * is rolled. The mesh is an input that is not used up.
 */
function sieving<const Id extends string>(id: Id, block: string, mesh: string, rolls: Roll[]) {
  return defineRecipe({
    id,
    station: "station.sieve",
    inputs: [input(block, 1), { ref: { item: mesh }, count: 1, consumed: false }],
    outputs: [],
    loot: { rolls },
    timeSec: balance.sieve.workSec,
    xp: { skill: "skill.foraging", amount: 2 },
  });
}

const stoneTool = <const Id extends string>(id: Id, item: string, cobblestone: number) =>
  defineRecipe({
    id,
    station: WORKBENCH,
    inputs: [input("item.cobblestone", cobblestone), input("item.twig", 2)],
    outputs: output(item),
    timeSec: 2,
    xp: TOOL_XP,
  });

/** v0.1 recipes (docs/20-milestone-v0.1-spec.md, 5.5). */
export const recipes = [
  defineRecipe({
    id: "recipe.planks",
    station: "hand",
    inputs: [input("item.heartwood_log", 1)],
    outputs: output("item.heartwood_planks", 4),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.twigs",
    station: "hand",
    inputs: [input("item.heartwood_planks", 1)],
    outputs: output("item.twig", 4),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.workbench",
    station: "hand",
    inputs: [input("item.heartwood_planks", 4)],
    outputs: output("item.workbench"),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.rope",
    station: "hand",
    inputs: [input("item.fiber", 3)],
    outputs: output("item.rope"),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.wood_axe",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3), input("item.twig", 2)],
    outputs: output("item.wood_axe"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.wood_shovel",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 1), input("item.twig", 2)],
    outputs: output("item.wood_shovel"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.wood_hoe",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 2), input("item.twig", 2)],
    outputs: output("item.wood_hoe"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.wood_bucket",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3), input("item.rope", 1)],
    outputs: output("item.wood_bucket"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.compost_barrel",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 6), input("item.plank_slab", 1)],
    outputs: output("item.compost_barrel"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.wood_chest",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 8)],
    outputs: output("item.wood_chest"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.plank_slab",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3)],
    outputs: output("item.plank_slab", 6),
    timeSec: 1,
  }),
  // v0.2 stage B, the stone chain (docs/23-milestone-v0.2-spec.md, 5.5 and 5.6).
  defineRecipe({
    id: "recipe.sieve",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 4), input("item.twig", 4)],
    outputs: output("item.sieve"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.string_mesh",
    station: WORKBENCH,
    inputs: [input("item.rope", 2), input("item.twig", 4)],
    outputs: output("item.string_mesh"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.flint_mesh",
    station: WORKBENCH,
    inputs: [input("item.flint", 4), input("item.rope", 2), input("item.twig", 4)],
    outputs: output("item.flint_mesh"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.cobblestone",
    station: "hand",
    inputs: [input("item.pebble", 4)],
    outputs: output("item.cobblestone"),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.wood_pickaxe",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3), input("item.twig", 2)],
    outputs: output("item.wood_pickaxe"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  stoneTool("recipe.stone_axe", "item.stone_axe", 3),
  stoneTool("recipe.stone_pickaxe", "item.stone_pickaxe", 3),
  stoneTool("recipe.stone_shovel", "item.stone_shovel", 1),
  stoneTool("recipe.stone_hoe", "item.stone_hoe", 2),
  stoneTool("recipe.stone_hammer", "item.stone_hammer", 2),
  // The tables only name things that exist so far. Seeds, worms, dew bugs and
  // pods join them in stage D.
  sieving("recipe.sieve_dirt_string", "item.dirt", "item.string_mesh", [
    roll("pebble", 1, 2, 4),
    roll("flint", 0.15),
    roll("bone_meal", 0.1),
  ]),
  sieving("recipe.sieve_dirt_flint", "item.dirt", "item.flint_mesh", [
    roll("pebble", 1, 3, 5),
    roll("flint", 0.25),
    roll("bone_meal", 0.1),
  ]),
  sieving("recipe.sieve_gravel_string", "item.gravel", "item.string_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.3),
  ]),
  sieving("recipe.sieve_gravel_flint", "item.gravel", "item.flint_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.45),
    roll("clay", 0.05),
  ]),
  sieving("recipe.sieve_sand_string", "item.sand", "item.string_mesh", [roll("pebble", 0.3)]),
  sieving("recipe.sieve_sand_flint", "item.sand", "item.flint_mesh", [roll("pebble", 0.3)]),
  sieving("recipe.sieve_dust_string", "item.dust", "item.string_mesh", [
    roll("bone_meal", 0.2),
    roll("clay", 0.15),
  ]),
  sieving("recipe.sieve_dust_flint", "item.dust", "item.flint_mesh", [
    roll("bone_meal", 0.3),
    roll("clay", 0.25),
  ]),
] as const;
