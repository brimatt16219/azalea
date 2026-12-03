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
] as const;
