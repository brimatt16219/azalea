import { defineRecipe } from "../define";

const WORKBENCH = "station.workbench";

/** Making a tool teaches a little smithing (docs/23-milestone-v0.2-spec.md, 5.5). */
const TOOL_XP = { skill: "skill.smithing", amount: 8 } as const;

const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];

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
] as const;
