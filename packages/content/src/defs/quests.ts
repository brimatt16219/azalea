import { defineQuest } from "../define";
import type { Objective } from "../schema";

interface Node {
  needs?: readonly string[];
  objectives: Objective[];
  items?: Record<string, number>;
  pos: [number, number];
  icon: string;
  guide?: string[];
}

/** A quest of the Sprout tab. Its name and text follow its id. */
function sprout<const Key extends string>(chapter: string, key: Key, node: Node) {
  return {
    id: `quest.sprout.${key}` as const,
    tab: "sprout",
    chapter,
    name: `quest.sprout.${key}.name`,
    text: `quest.sprout.${key}.text`,
    needs: (node.needs ?? []).map((need) => `quest.sprout.${need}`),
    objectives: node.objectives,
    rewards: {
      items: Object.entries(node.items ?? {}).map(([item, count]) => ({ item, count })),
    },
    pos: { x: node.pos[0], y: node.pos[1] },
    icon: node.icon,
    ...(node.guide ? { guide: node.guide } : {}),
  };
}

const have = (item: string, count = 1): Objective => ({ have: { item }, count });
const standing = (id: string, atLeast = 1): Objective => ({ standing: id, atLeast });
const crafted = (item: string, atLeast = 1): Objective => ({ count: `crafted:${item}`, atLeast });

/**
 * The Almanac (docs/23-milestone-v0.2-spec.md, 5.9). Stage A has the first
 * chapter, Roots, which walks through the v0.1 loop. Its objectives look at
 * the world as it stands, so an island from v0.1 completes them without
 * redoing anything. Later stages add their chapters here.
 */
export const quests = [
  defineQuest(
    sprout("roots", "first_leaves", {
      objectives: [have("item.leaves", 4)],
      items: { "item.twig": 2 },
      pos: [0, 2],
      icon: "item.leaves",
    }),
  ),
  defineQuest(
    sprout("roots", "next_tree", {
      needs: ["first_leaves"],
      objectives: [{ any: [have("item.sapling"), standing("te.sapling")] }],
      items: { "item.leaves": 4 },
      pos: [1, 1],
      icon: "item.sapling",
    }),
  ),
  defineQuest(
    sprout("roots", "timber", {
      needs: ["first_leaves"],
      objectives: [have("item.heartwood_log")],
      items: { "item.heartwood_planks": 2 },
      pos: [1, 3],
      icon: "item.heartwood_log",
      guide: ["recipe.planks"],
    }),
  ),
  defineQuest(
    sprout("roots", "workbench", {
      needs: ["timber"],
      objectives: [standing("te.workbench")],
      items: { "item.twig": 2 },
      pos: [2, 3],
      icon: "item.workbench",
      guide: ["recipe.planks", "recipe.workbench"],
    }),
  ),
  defineQuest(
    sprout("roots", "wood_axe", {
      needs: ["workbench"],
      objectives: [have("item.wood_axe")],
      items: { "item.satchel_common": 1 },
      pos: [3, 2],
      icon: "item.wood_axe",
      guide: ["recipe.twigs", "recipe.wood_axe"],
    }),
  ),
  defineQuest(
    sprout("roots", "chest", {
      needs: ["workbench"],
      objectives: [standing("te.wood_chest")],
      items: { "item.rope": 2 },
      pos: [3, 3],
      icon: "item.wood_chest",
      guide: ["recipe.wood_chest"],
    }),
  ),
  defineQuest(
    sprout("roots", "compost", {
      needs: ["workbench"],
      objectives: [standing("te.compost_barrel")],
      items: { "item.leaves": 8 },
      pos: [3, 4],
      icon: "item.compost_barrel",
      guide: ["recipe.plank_slab", "recipe.compost_barrel"],
    }),
  ),
  defineQuest(
    sprout("roots", "first_dirt", {
      needs: ["compost"],
      objectives: [have("item.dirt")],
      items: { "item.dirt": 2 },
      pos: [4, 4],
      icon: "item.dirt",
    }),
  ),
  defineQuest(
    sprout("roots", "room_to_breathe", {
      needs: ["first_dirt"],
      objectives: [{ tiles: 40 }],
      items: { "item.satchel_common": 1 },
      pos: [5, 3],
      icon: "block.grass.top",
      guide: ["recipe.plank_slab"],
    }),
  ),
  defineQuest(
    sprout("roots", "first_harvest", {
      needs: ["first_dirt"],
      objectives: [{ count: "harvested:species.turnip", atLeast: 1 }],
      // Carrot seeds once carrots exist (stage D).
      items: { "item.turnip_seeds": 3 },
      pos: [5, 5],
      icon: "item.turnip",
      guide: ["recipe.wood_hoe", "recipe.wood_bucket"],
    }),
  ),
  // Stage B: Stone. Dirt through a sieve gives pebbles, and pebbles give everything else.
  defineQuest(
    sprout("stone", "sieve", {
      needs: ["first_dirt"],
      objectives: [standing("te.sieve")],
      items: { "item.string_mesh": 1, "item.dirt": 4 },
      pos: [6, 4],
      icon: "item.sieve",
      guide: ["recipe.sieve", "recipe.string_mesh"],
    }),
  ),
  defineQuest(
    sprout("stone", "pebbles", {
      needs: ["sieve"],
      objectives: [have("item.pebble", 8)],
      items: { "item.pebble": 4 },
      pos: [7, 4],
      icon: "item.pebble",
      guide: ["recipe.sieve_dirt_string"],
    }),
  ),
  defineQuest(
    sprout("stone", "cobblestone", {
      needs: ["pebbles"],
      objectives: [crafted("item.cobblestone", 4)],
      items: { "item.wood_pickaxe": 1 },
      pos: [8, 4],
      icon: "item.cobblestone",
      guide: ["recipe.cobblestone"],
    }),
  ),
  defineQuest(
    sprout("stone", "hammer", {
      needs: ["cobblestone"],
      objectives: [have("item.stone_hammer")],
      items: { "item.cobblestone": 2 },
      pos: [9, 4],
      icon: "item.stone_hammer",
      guide: ["recipe.stone_hammer"],
    }),
  ),
  defineQuest(
    sprout("stone", "smaller", {
      needs: ["hammer"],
      objectives: [have("item.gravel"), have("item.sand"), have("item.dust")],
      items: { "item.satchel_common": 1 },
      pos: [10, 4],
      icon: "item.sand",
    }),
  ),
  defineQuest(
    sprout("stone", "stone_age", {
      needs: ["cobblestone"],
      objectives: [crafted("item.stone_axe"), crafted("item.stone_pickaxe")],
      items: { "item.land_seed": 1 },
      pos: [9, 3],
      icon: "item.stone_pickaxe",
      guide: ["recipe.stone_axe", "recipe.stone_pickaxe"],
    }),
  ),
  defineQuest(
    sprout("stone", "finer_mesh", {
      needs: ["smaller"],
      objectives: [have("item.flint_mesh")],
      items: { "item.flint": 4 },
      pos: [11, 4],
      icon: "item.flint_mesh",
      guide: ["recipe.flint_mesh", "recipe.sieve_gravel_string"],
    }),
  ),
] as const;
