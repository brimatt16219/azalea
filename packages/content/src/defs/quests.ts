import { defineQuest } from "../define";
import type { Objective } from "../schema";

interface Node {
  needs?: readonly string[];
  objectives: Objective[];
  items?: Record<string, number>;
  icon: string;
  guide?: string[];
  /** Where the quest sits on its tab's graph, in grid steps, on a tab laid out by hand (D-307). */
  pos?: readonly [number, number];
  /** It closes its chapter: the Canopy tab's are counted for its buds (v0.7, 6.10). */
  capstone?: true;
}

/** A quest of the Hearth tab (docs/24-milestone-v0.3-spec.md, 5.9). Same shape as Sprout's. */
function hearth<const Key extends string>(chapter: string, key: Key, node: Node) {
  return {
    ...sprout(chapter, key, { ...node, needs: [] }),
    id: `quest.hearth.${key}` as const,
    tab: "hearth",
    name: `quest.hearth.${key}.name`,
    text: `quest.hearth.${key}.text`,
    needs: (node.needs ?? []).map((need) => `quest.hearth.${need}`),
    // The whole tab opens with the first Blooming.
    opensWith: "bloom.1",
  };
}

/** A quest of the Life tab (5.13): it opens with the second Blooming and has no capstone in v0.4. */
function life<const Key extends string>(chapter: string, key: Key, node: Node) {
  return {
    ...sprout(chapter, key, { ...node, needs: [] }),
    id: `quest.life.${key}` as const,
    tab: "life",
    name: `quest.life.${key}.name`,
    text: `quest.life.${key}.text`,
    needs: (node.needs ?? []).map((need) => `quest.life.${need}`),
    opensWith: "bloom.2",
  };
}

/** A quest of the Gale tab (docs/26-milestone-v0.5-spec.md, 5.13): it opens with the second Blooming. */
function gale<const Key extends string>(chapter: string, key: Key, node: Node) {
  return {
    ...sprout(chapter, key, { ...node, needs: [] }),
    id: `quest.gale.${key}` as const,
    tab: "gale",
    name: `quest.gale.${key}.name`,
    text: `quest.gale.${key}.text`,
    needs: (node.needs ?? []).map((need) => `quest.gale.${need}`),
    opensWith: "bloom.2",
  };
}

/** A quest of the Canopy tab (docs/27-milestone-v0.6-spec.md, 5.11): it opens with the third Blooming. */
function canopy<const Key extends string>(chapter: string, key: Key, node: Node) {
  return {
    ...sprout(chapter, key, { ...node, needs: [] }),
    id: `quest.canopy.${key}` as const,
    tab: "canopy",
    name: `quest.canopy.${key}.name`,
    text: `quest.canopy.${key}.text`,
    needs: (node.needs ?? []).map((need) => `quest.canopy.${need}`),
    opensWith: "bloom.3",
  };
}

/** A quest that also sets flags when it completes. */
function withFlags<const Q extends { rewards: { items: { item: string; count: number }[] } }>(
  quest: Q,
  flags: string[],
): Q & { rewards: Q["rewards"] & { flags: string[] } } {
  return { ...quest, rewards: { ...quest.rewards, flags } };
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
    icon: node.icon,
    ...(node.guide ? { guide: node.guide } : {}),
    ...(node.pos ? { pos: { x: node.pos[0], y: node.pos[1] } } : {}),
    ...(node.capstone ? { capstone: true as const } : {}),
  };
}

const have = (item: string, count = 1): Objective => ({ have: { item }, count });
const standing = (id: string, atLeast = 1): Objective => ({ standing: id, atLeast });
const crafted = (item: string, atLeast = 1): Objective => ({ count: `crafted:${item}`, atLeast });

/** What the first Bloom asks of the island itself (5.9): checked to dock the Meadow Shelf, and again to bloom. */
const SPROUT_ISLAND: Objective[] = [
  { tiles: 150 },
  { plots: 3 },
  standing("te.stone_spring"),
  standing("te.kiln"),
  { count: "grown:resource_tree", atLeast: 3 },
  { distinct: "harvested", atLeast: 8 },
  { standing: "te.bed", atLeast: 1, perPlayer: true },
];

/** What the Hearth capstone asks of the island (5.13), before and after the Rootcellar. */
/**
 * The Gale capstone (5.13, chapter 05): an unattended sieve line, home sailed
 * to the three regions, three islands found and a contraption moved.
 */
const GALE_ISLAND: Objective[] = [
  { count: "unattended_sieved:te.auto_sieve", atLeast: 200 },
  { count: "sailed:region.trade_winds", atLeast: 1 },
  { count: "sailed:region.shallows", atLeast: 1 },
  { count: "sailed:region.storm_belt", atLeast: 1 },
  { count: "islands_found", atLeast: 3 },
  { count: "contraption_moves", atLeast: 1 },
];

const HEARTH_ISLAND: Objective[] = [
  { count: "formed:pattern.foundry", atLeast: 1 },
  { villagers: 8 },
  { projects: 3 },
  { count: "discovered", atLeast: 25 },
  { count: "feasts", atLeast: 1 },
];

/**
 * The Almanac (docs/23-milestone-v0.2-spec.md, 5.9). Stage A has the first
 * chapter, Roots, which walks through the v0.1 loop. Its objectives look at
 * the world as it stands, so an island from v0.1 completes them without
 * redoing anything. Later stages add their chapters here.
 */
export const quests = [
  defineQuest(
    sprout("roots", "first_leaves", {
      pos: [0, 2],
      objectives: [have("item.leaves", 4)],
      items: { "item.twig": 2 },
      icon: "item.leaves",
    }),
  ),
  defineQuest(
    sprout("roots", "next_tree", {
      pos: [1, 1],
      needs: ["first_leaves"],
      objectives: [{ any: [have("item.sapling"), standing("te.sapling")] }],
      items: { "item.leaves": 4 },
      icon: "item.sapling",
    }),
  ),
  defineQuest(
    sprout("roots", "timber", {
      pos: [1, 3],
      needs: ["first_leaves"],
      objectives: [have("item.heartwood_log")],
      items: { "item.heartwood_planks": 2 },
      icon: "item.heartwood_log",
      guide: ["recipe.planks"],
    }),
  ),
  defineQuest(
    sprout("roots", "workbench", {
      pos: [2, 3],
      needs: ["timber"],
      objectives: [standing("te.workbench")],
      items: { "item.twig": 2 },
      icon: "item.workbench",
      guide: ["recipe.planks", "recipe.workbench"],
    }),
  ),
  defineQuest(
    sprout("roots", "wood_axe", {
      pos: [3, 2],
      needs: ["workbench"],
      objectives: [have("item.wood_axe")],
      items: { "item.satchel_common": 1 },
      icon: "item.wood_axe",
      guide: ["recipe.twigs", "recipe.wood_axe"],
    }),
  ),
  defineQuest(
    sprout("roots", "chest", {
      pos: [3, 3],
      needs: ["workbench"],
      objectives: [standing("te.wood_chest")],
      items: { "item.rope": 2 },
      icon: "item.wood_chest",
      guide: ["recipe.wood_chest"],
    }),
  ),
  defineQuest(
    sprout("roots", "compost", {
      pos: [3, 4],
      needs: ["workbench"],
      objectives: [standing("te.compost_barrel")],
      items: { "item.leaves": 8 },
      icon: "item.compost_barrel",
      guide: ["recipe.plank_slab", "recipe.compost_barrel"],
    }),
  ),
  defineQuest(
    sprout("roots", "first_dirt", {
      pos: [4, 4],
      needs: ["compost"],
      objectives: [have("item.dirt")],
      items: { "item.dirt": 2 },
      icon: "item.dirt",
    }),
  ),
  defineQuest(
    sprout("roots", "room_to_breathe", {
      pos: [5, 3],
      needs: ["first_dirt"],
      objectives: [{ tiles: 40 }],
      items: { "item.satchel_common": 1 },
      icon: "block.grass.top",
      guide: ["recipe.plank_slab"],
    }),
  ),
  defineQuest(
    sprout("roots", "first_harvest", {
      pos: [5, 5],
      needs: ["first_dirt"],
      objectives: [{ count: "harvested:species.turnip", atLeast: 1 }],
      items: { "item.carrot_seeds": 3 },
      icon: "item.turnip",
      guide: ["recipe.wood_hoe", "recipe.wood_bucket"],
    }),
  ),
  // Stage B: Stone. Dirt through a sieve gives pebbles, and pebbles give everything else.
  defineQuest(
    sprout("stone", "sieve", {
      pos: [6, 4],
      needs: ["first_dirt"],
      objectives: [standing("te.sieve")],
      items: { "item.string_mesh": 1, "item.dirt": 4 },
      icon: "item.sieve",
      guide: ["recipe.sieve", "recipe.string_mesh"],
    }),
  ),
  defineQuest(
    sprout("stone", "pebbles", {
      pos: [7, 4],
      needs: ["sieve"],
      objectives: [have("item.pebble", 8)],
      items: { "item.pebble": 4 },
      icon: "item.pebble",
      guide: ["recipe.sieve_dirt_string"],
    }),
  ),
  defineQuest(
    sprout("stone", "cobblestone", {
      pos: [8, 4],
      needs: ["pebbles"],
      objectives: [crafted("item.cobblestone", 4)],
      items: { "item.wood_pickaxe": 1 },
      icon: "item.cobblestone",
      guide: ["recipe.cobblestone"],
    }),
  ),
  defineQuest(
    sprout("stone", "hammer", {
      pos: [9, 4],
      needs: ["cobblestone"],
      objectives: [have("item.stone_hammer")],
      items: { "item.cobblestone": 2 },
      icon: "item.stone_hammer",
      guide: ["recipe.stone_hammer"],
    }),
  ),
  defineQuest(
    sprout("stone", "smaller", {
      pos: [10, 4],
      needs: ["hammer"],
      objectives: [have("item.gravel"), have("item.sand"), have("item.dust")],
      items: { "item.satchel_common": 1 },
      icon: "item.sand",
    }),
  ),
  defineQuest(
    sprout("stone", "stone_age", {
      pos: [9, 3],
      needs: ["cobblestone"],
      objectives: [crafted("item.stone_axe"), crafted("item.stone_pickaxe")],
      items: { "item.land_seed": 1 },
      icon: "item.stone_pickaxe",
      guide: ["recipe.stone_axe", "recipe.stone_pickaxe"],
    }),
  ),
  defineQuest(
    sprout("stone", "finer_mesh", {
      pos: [11, 4],
      needs: ["smaller"],
      objectives: [have("item.flint_mesh")],
      items: { "item.flint": 4 },
      icon: "item.flint_mesh",
      guide: ["recipe.flint_mesh", "recipe.sieve_gravel_string"],
    }),
  ),
  // Stage B: Water and fire. Rain makes clay, clay makes the kiln, and the
  // kiln makes everything that needs baking.
  defineQuest(
    sprout("water", "rain_barrel", {
      pos: [10, 6],
      needs: ["chest"],
      objectives: [standing("te.rain_barrel")],
      items: { "item.wood_bucket": 1 },
      icon: "item.rain_barrel",
      guide: ["recipe.rain_barrel"],
    }),
  ),
  defineQuest(
    sprout("water", "mud_pies", {
      pos: [11, 6],
      needs: ["smaller", "rain_barrel"],
      objectives: [have("item.clay", 4)],
      items: { "item.dust": 4 },
      icon: "item.clay",
      guide: ["recipe.clay"],
    }),
  ),
  defineQuest(
    sprout("water", "kiln", {
      pos: [12, 6],
      needs: ["mud_pies"],
      objectives: [standing("te.kiln")],
      items: { "item.charcoal": 4 },
      icon: "item.kiln",
      guide: ["recipe.kiln"],
    }),
  ),
  defineQuest(
    sprout("water", "bricks", {
      pos: [13, 5],
      needs: ["kiln"],
      objectives: [crafted("item.brick", 8)],
      items: { "item.land_seed": 1 },
      icon: "item.brick",
      guide: ["recipe.brick", "recipe.bricks"],
    }),
  ),
  defineQuest(
    sprout("water", "crucible", {
      pos: [13, 6],
      needs: ["kiln"],
      // The crucible only works with the fire beside it. The text says so.
      objectives: [standing("te.crucible"), standing("te.campfire")],
      items: { "item.clay_bucket": 1 },
      icon: "item.crucible",
      guide: ["recipe.crucible_raw", "recipe.crucible", "recipe.campfire"],
    }),
  ),
  defineQuest(
    sprout("water", "magma", {
      pos: [14, 6],
      needs: ["crucible"],
      objectives: [have("item.clay_bucket_magma")],
      items: { "item.cobblestone": 4 },
      icon: "item.clay_bucket_magma",
      guide: ["recipe.magma", "recipe.clay_bucket_raw", "recipe.clay_bucket"],
    }),
  ),
  defineQuest(
    sprout("water", "stone_spring", {
      pos: [15, 6],
      needs: ["magma"],
      objectives: [standing("te.stone_spring")],
      items: { "item.satchel_fine": 1 },
      icon: "item.stone_spring",
      guide: ["recipe.stone_spring"],
    }),
  ),
  defineQuest(
    sprout("water", "lantern", {
      pos: [13, 7],
      needs: ["kiln"],
      objectives: [standing("te.lantern")],
      items: { "item.torch": 4 },
      icon: "item.lantern",
      guide: ["recipe.charcoal", "recipe.torch", "recipe.glass", "recipe.lantern"],
    }),
  ),
  // The first quest of Days. The rest of the chapter arrives with the clock in stage C.
  defineQuest(
    sprout("days", "up_and_over", {
      pos: [4, 1],
      needs: ["wood_axe"],
      objectives: [
        { any: [crafted("item.plank_stairs", 4), crafted("item.cobble_stairs", 4)] },
        crafted("item.door"),
      ],
      items: { "item.heartwood_planks": 8 },
      icon: "item.plank_stairs",
      guide: ["recipe.plank_stairs", "recipe.door", "recipe.ladder"],
    }),
  ),
  defineQuest(
    sprout("days", "bed", {
      pos: [6, 6],
      needs: ["first_harvest"],
      objectives: [standing("te.bed")],
      items: { "item.satchel_common": 1 },
      icon: "item.bed",
      guide: ["recipe.bed"],
    }),
  ),
  defineQuest(
    sprout("days", "sleep", {
      pos: [7, 6],
      needs: ["bed"],
      objectives: [{ count: "slept", atLeast: 1 }],
      items: { "item.torch": 2 },
      icon: "item.torch",
    }),
  ),
  // Stage D: Garden. A kind counts the first time it is harvested ripe or picked in bloom.
  defineQuest(
    sprout("garden", "a_little_of_each", {
      pos: [5, 6],
      needs: ["first_harvest"],
      objectives: [{ distinct: "harvested", atLeast: 3 }],
      items: { "item.bean_seeds": 3 },
      icon: "item.carrot",
      guide: ["item.carrot_seeds", "item.flax_seeds", "item.daisy_seeds", "item.bone_meal"],
    }),
  ),
  defineQuest(
    sprout("garden", "proper_garden", {
      pos: [5, 7],
      needs: ["a_little_of_each"],
      objectives: [{ distinct: "harvested", atLeast: 6 }],
      items: { "item.bone_meal": 4, "item.buttercup_seeds": 2 },
      icon: "item.daisy",
      guide: ["item.potato", "item.clover_seeds", "item.poppy_seeds", "item.marigold_seeds"],
    }),
  ),
  // Stage D: Orchard and sky.
  defineQuest(
    sprout("orchard", "grafting_bench", {
      pos: [11, 3],
      needs: ["finer_mesh"],
      objectives: [standing("te.grafting_bench")],
      items: { "item.sapling": 2 },
      icon: "item.grafting_bench",
      guide: ["recipe.grafting_bench"],
    }),
  ),
  defineQuest(
    sprout("orchard", "resource_tree", {
      pos: [12, 3],
      needs: ["grafting_bench"],
      objectives: [{ count: "grown:resource_tree", atLeast: 1 }],
      items: { "item.bonsai_pot": 1 },
      icon: "item.sapling_claybark",
      guide: ["recipe.graft_claybark", "recipe.graft_flintthorn", "recipe.graft_sandwillow"],
    }),
  ),
  defineQuest(
    sprout("orchard", "picking_season", {
      pos: [13, 3],
      needs: ["resource_tree"],
      objectives: [{ count: "picked", atLeast: 6 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.clay",
    }),
  ),
  defineQuest(
    sprout("orchard", "tiny_tree", {
      pos: [12, 2],
      needs: ["resource_tree"],
      objectives: [{ count: "potted", atLeast: 1 }],
      items: { "item.brick": 2 },
      icon: "item.bonsai_pot",
      guide: ["recipe.bonsai_pot"],
    }),
  ),
  defineQuest(
    sprout("orchard", "cast_a_net", {
      pos: [4, 2],
      needs: ["chest"],
      objectives: [standing("te.twine_net")],
      items: { "item.rope": 4 },
      icon: "item.twine_net",
      guide: ["recipe.twine_net"],
    }),
  ),
  defineQuest(
    sprout("orchard", "wind_brings", {
      pos: [5, 2],
      needs: ["cast_a_net"],
      objectives: [{ count: "caught", atLeast: 10 }],
      items: { "item.mystery_pod": 1 },
      icon: "item.fiber",
    }),
  ),
  defineQuest(
    sprout("orchard", "leaf_guest", {
      pos: [1, 0],
      needs: ["next_tree"],
      objectives: [standing("te.silk_moth")],
      items: { "item.leaves": 8 },
      icon: "item.silk_moth_cocoon",
    }),
  ),
  defineQuest(
    sprout("orchard", "silk", {
      pos: [2, 0],
      needs: ["leaf_guest"],
      objectives: [standing("te.silk_net")],
      items: { "item.satchel_fine": 1 },
      icon: "item.silk",
      guide: ["recipe.silk_net"],
    }),
  ),
  defineQuest(
    sprout("orchard", "little_helpers", {
      pos: [3, 5],
      needs: ["compost"],
      objectives: [{ helpers: 2 }],
      items: { "item.compost_worm": 1 },
      icon: "item.compost_worm",
      guide: ["item.compost_worm", "item.dew_bug", "item.silk_moth_cocoon"],
    }),
  ),
  // Stage D: Growing, the land.
  defineQuest(
    sprout("growing", "new_land", {
      pos: [9, 2],
      needs: ["stone_age"],
      objectives: [{ plots: 1 }],
      items: { "item.marigold_seeds": 3 },
      icon: "item.land_seed",
      guide: ["item.land_seed"],
    }),
  ),
  defineQuest(
    sprout("growing", "wide_open", {
      pos: [6, 3],
      needs: ["room_to_breathe"],
      objectives: [{ tiles: 100 }],
      items: { "item.land_seed": 1 },
      icon: "item.dirt",
    }),
  ),
  defineQuest(
    sprout("growing", "three_corners", {
      pos: [10, 2],
      needs: ["new_land"],
      objectives: [{ plots: 3 }],
      items: { "item.satchel_fine": 1, "item.land_seed": 1 },
      icon: "item.land_seed",
    }),
  ),
  defineQuest(
    sprout("orchard", "pack_it_tight", {
      pos: [8, 3],
      needs: ["cobblestone"],
      objectives: [crafted("item.cobblestone_x1")],
      items: { "item.cobblestone": 9 },
      icon: "item.cobblestone_x1",
      guide: ["recipe.compress_cobblestone_x1", "recipe.uncompress_cobblestone_x1"],
    }),
  ),
  // Stage E: the first Blooming, and the neighbors it brings.
  // The island the first Bloom asks for (5.9): with it done, the Meadow Shelf docks at the next 6:00 (D-070).
  defineQuest(
    sprout("blooming", "island_drifts", {
      pos: [16, 4],
      needs: ["stone_spring", "proper_garden", "three_corners", "resource_tree"],
      objectives: SPROUT_ISLAND,
      // Something to defend yourself with on the island that drifts in (D-115).
      items: { "item.twig_blade": 1, "item.torch": 4 },
      icon: "item.burrow_map",
    }),
  ),
  defineQuest(
    sprout("blooming", "into_the_burrow", {
      pos: [17, 4],
      needs: ["island_drifts"],
      objectives: [{ count: "entered:room.warren_burrow_commons", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.puff_fluff",
    }),
  ),
  defineQuest(
    sprout("blooming", "seed_sling", {
      pos: [18, 4],
      needs: ["into_the_burrow"],
      objectives: [{ count: "soothed:creature.old_prickle", atLeast: 1 }],
      items: { "item.turnip_seeds": 5 },
      icon: "item.seed_sling",
    }),
  ),
  defineQuest(
    sprout("blooming", "great_puffbun", {
      pos: [19, 4],
      needs: ["seed_sling"],
      objectives: [{ count: "soothed:creature.great_puffbun", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.sprout_keystone",
    }),
  ),
  defineQuest(
    sprout("blooming", "ready_to_bloom", {
      pos: [20, 4],
      needs: ["great_puffbun"],
      // The capstone of the first Bloom (5.9): the island still holds, and the Keeper trusts it.
      objectives: SPROUT_ISLAND,
      items: { "item.satchel_fine": 1 },
      icon: "item.buttercup",
    }),
  ),
  defineQuest(
    sprout("blooming", "first_petal", {
      pos: [21, 4],
      needs: ["ready_to_bloom"],
      objectives: [{ flag: "bloom.1" }],
      items: { "item.satchel_fine": 1, "item.mystery_pod": 1 },
      icon: "item.poppy",
    }),
  ),
  defineQuest(
    sprout("neighbors", "home_for_a_friend", {
      pos: [22, 4],
      needs: ["first_petal"],
      objectives: [{ any: [{ freeHomes: 1 }, { villagers: 1 }] }],
      items: { "item.door": 1, "item.torch": 2 },
      icon: "item.door",
      guide: ["item.bed", "item.door", "item.torch"],
    }),
  ),
  defineQuest(
    sprout("neighbors", "full_house", {
      pos: [23, 4],
      needs: ["home_for_a_friend"],
      objectives: [{ villagers: 4 }],
      items: { "item.satchel_fine": 2 },
      icon: "item.bed",
    }),
  ),
  // The Hearth tab opens with the first Blooming. v0.3 stage A: Ore and Fire.
  defineQuest(
    hearth("ore_and_fire", "a_glint", {
      pos: [0, 3],
      objectives: [{ any: [have("item.copper_piece"), have("item.tin_piece")] }],
      items: { "item.gravel": 16 },
      icon: "item.ore_piece",
      guide: ["recipe.sieve_gravel_flint"],
    }),
  ),
  defineQuest(
    hearth("ore_and_fire", "first_chunk", {
      pos: [1, 3],
      needs: ["a_glint"],
      objectives: [have("item.copper_chunk")],
      items: { "item.charcoal": 2 },
      icon: "item.ore_chunk",
      guide: ["recipe.copper_chunk"],
    }),
  ),
  defineQuest(
    hearth("ore_and_fire", "furnace", {
      pos: [2, 3],
      needs: ["first_chunk"],
      objectives: [standing("te.furnace")],
      items: { "item.charcoal": 4 },
      icon: "item.furnace",
      guide: ["recipe.furnace", "recipe.compress_cobblestone_x2"],
    }),
  ),
  defineQuest(
    hearth("ore_and_fire", "first_ingot", {
      pos: [3, 3],
      needs: ["furnace"],
      objectives: [have("item.copper_ingot")],
      items: { "item.satchel_fine": 1 },
      icon: "item.ingot",
      guide: ["recipe.smelt_copper"],
    }),
  ),
  defineQuest(
    hearth("ore_and_fire", "copper_mesh", {
      pos: [4, 2],
      needs: ["first_ingot"],
      objectives: [have("item.copper_mesh")],
      items: { "item.gravel": 16, "item.dust": 16 },
      icon: "item.flint_mesh@copper",
      guide: ["recipe.copper_nuggets", "recipe.copper_mesh"],
    }),
  ),
  defineQuest(
    hearth("ore_and_fire", "tool_bench", {
      pos: [2, 5],
      objectives: [standing("te.tool_bench")],
      items: { "item.flint": 4 },
      icon: "item.tool_bench",
      guide: ["recipe.tool_bench", "recipe.wood_handle", "recipe.wood_binding"],
    }),
  ),
  defineQuest(
    hearth("ore_and_fire", "copper_head", {
      pos: [4, 5],
      needs: ["first_ingot", "tool_bench"],
      objectives: [have("item.copper_pickaxe")],
      items: { "item.satchel_fine": 1 },
      icon: "item.stone_pickaxe@copper",
      guide: ["recipe.anvil", "recipe.forge_copper_pickaxe_head"],
    }),
  ),
  // The Foundry (5.9, quests 8 to 14).
  defineQuest(
    hearth("foundry", "seared_clay", {
      pos: [4, 4],
      needs: ["first_ingot"],
      objectives: [have("item.seared_clay")],
      items: { "item.clay": 8 },
      icon: "item.seared_clay",
      guide: ["recipe.seared_clay"],
    }),
  ),
  defineQuest(
    hearth("foundry", "foundry_bricks", {
      pos: [5, 5],
      needs: ["seared_clay"],
      objectives: [have("item.foundry_brick", 16)],
      items: { "item.charcoal": 8 },
      icon: "item.foundry_brick",
      guide: ["recipe.foundry_brick"],
    }),
  ),
  defineQuest(
    hearth("foundry", "formed", {
      pos: [6, 5],
      needs: ["foundry_bricks"],
      objectives: [{ count: "formed:pattern.foundry", atLeast: 1 }],
      items: { "item.foundry_faucet": 1 },
      icon: "item.foundry",
      guide: ["recipe.foundry", "recipe.foundry_drain"],
    }),
  ),
  defineQuest(
    hearth("foundry", "magma_in", {
      pos: [7, 5],
      needs: ["formed"],
      objectives: [{ count: "poured:fluid.magma", atLeast: 1 }],
      items: { "item.copper_chunk": 4 },
      icon: "item.clay_bucket_magma",
    }),
  ),
  defineQuest(
    hearth("foundry", "first_cast", {
      pos: [7, 6],
      needs: ["formed"],
      objectives: [{ have: { tag: "cast" }, count: 1 }],
      items: { "item.casting_table": 1 },
      icon: "item.cast.ingot",
      guide: ["recipe.pattern_ingot", "recipe.cast_ingot_unfired", "recipe.cast_ingot"],
    }),
  ),
  defineQuest(
    hearth("foundry", "bronze", {
      pos: [8, 5],
      needs: ["magma_in"],
      objectives: [have("item.bronze_ingot")],
      items: { "item.tin_chunk": 4 },
      icon: "item.ingot@bronze",
      guide: ["recipe.casting_table", "recipe.foundry_faucet"],
    }),
  ),
  defineQuest(
    hearth("foundry", "iron_tool", {
      pos: [9, 6],
      needs: ["bronze", "first_cast"],
      objectives: [{ have: { tag: "tool_iron" }, count: 1 }],
      items: { "item.glass_lens": 1 },
      icon: "item.stone_pickaxe@iron",
      guide: ["recipe.forge_iron_pickaxe_head", "recipe.cast_iron_pickaxe_head"],
    }),
  ),
  // Fields in Season (5.9, quests 15 to 22). A harvest in each of three
  // seasons stands alone, so a world can start the chapter in any season.
  ...(
    [
      ["spring", { "item.rich_loam": 4 }, "item.strawberry"],
      ["summer", { "item.tomato_seeds": 4 }, "item.tomato"],
      ["autumn", { "item.pumpkin_seeds": 2 }, "item.pumpkin"],
    ] as const
  ).map(([season, items, icon], i) =>
    defineQuest(
      hearth("fields", `${season}_crop`, {
        pos: [0, i],
        objectives: [{ count: `harvested_in:season.${season}`, atLeast: 1 }],
        items,
        icon,
      }),
    ),
  ),
  defineQuest(
    hearth("fields", "greenhouse", {
      pos: [1, 1],
      objectives: [{ count: "greenhouse", atLeast: 1 }],
      items: { "item.sugar_beet_seeds": 4 },
      icon: "item.glass",
    }),
  ),
  defineQuest(
    hearth("fields", "sprinkler", {
      pos: [4, 1],
      needs: ["first_ingot"],
      objectives: [standing("sprinkler")],
      items: { "item.sapling_cherry": 1 },
      icon: "item.sprinkler",
      guide: ["recipe.sprinkler_copper"],
    }),
  ),
  defineQuest(
    hearth("fields", "three_stars", {
      pos: [1, 0],
      needs: ["spring_crop"],
      objectives: [{ count: "stars:3", atLeast: 1 }],
      items: { "item.speed_feed": 4 },
      icon: "item.rich_loam",
      guide: ["recipe.rich_loam"],
    }),
  ),
  defineQuest(
    hearth("fields", "fruit_tree", {
      pos: [5, 1],
      needs: ["sprinkler"],
      objectives: [{ count: "grown:fruit_tree", atLeast: 1 }],
      items: { "item.sapling_pear": 1 },
      icon: "item.apple",
    }),
  ),
  defineQuest(
    hearth("fields", "mutation", {
      pos: [2, 0],
      needs: ["three_stars"],
      objectives: [{ count: "mutation", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.speed_feed",
      guide: ["recipe.speed_feed"],
    }),
  ),
  // The Kitchen (5.9, quests 23 to 29). Fifteen dishes discovered is the
  // roadmap's done line, and it counts every member's cookbook.
  defineQuest(
    hearth("kitchen", "pot", {
      pos: [4, 3],
      needs: ["first_ingot"],
      objectives: [standing("te.pot")],
      items: { "item.onion_seeds": 4 },
      icon: "te.pot.idle",
      guide: ["recipe.pot", "recipe.sink"],
    }),
  ),
  defineQuest(
    hearth("kitchen", "quern", {
      pos: [6, 1],
      objectives: [standing("te.quern")],
      items: { "item.wheat_seeds": 4 },
      icon: "te.quern.idle",
      guide: ["recipe.quern", "recipe.flour", "recipe.sugar"],
    }),
  ),
  defineQuest(
    hearth("kitchen", "first_dish", {
      pos: [5, 3],
      needs: ["pot"],
      objectives: [{ count: "cooked", atLeast: 1 }],
      items: { "item.mixing_bowl": 1 },
      icon: "item.dish.soup",
    }),
  ),
  defineQuest(
    hearth("kitchen", "five_dishes", {
      pos: [6, 3],
      needs: ["first_dish"],
      objectives: [{ count: "discovered", atLeast: 5 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.dish.pie",
    }),
  ),
  defineQuest(
    hearth("kitchen", "kitchen", {
      pos: [5, 2],
      needs: ["pot"],
      objectives: [{ count: "kitchen", atLeast: 4 }],
      items: { "item.pantry": 1 },
      icon: "te.counter.idle",
      guide: ["recipe.counter", "recipe.pantry"],
    }),
  ),
  defineQuest(
    hearth("kitchen", "ten_eaten", {
      pos: [6, 2],
      needs: ["first_dish"],
      objectives: [{ count: "eaten", atLeast: 10 }],
      items: { "item.speed_feed": 2 },
      icon: "item.dish.bread",
    }),
  ),
  defineQuest(
    hearth("kitchen", "fifteen_dishes", {
      pos: [7, 3],
      needs: ["five_dishes"],
      objectives: [{ count: "discovered", atLeast: 15 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.dish.salad",
    }),
  ),
  // Waters and Coin (5.9, quests 30 to 34). A rod comes from the Tool Bench,
  // so the chapter opens with it.
  defineQuest(
    hearth("waters", "rod", {
      pos: [3, 6],
      needs: ["tool_bench"],
      objectives: [{ have: { tag: "fishing_rod" }, count: 1 }],
      items: { "item.bait": 10 },
      icon: "item.stone_rod",
      guide: ["recipe.wood_hook", "recipe.wood_handle", "recipe.wood_binding"],
    }),
  ),
  defineQuest(
    hearth("waters", "five_fish", {
      pos: [4, 6],
      needs: ["rod"],
      objectives: [{ count: "fish_found", atLeast: 5 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.fish",
    }),
  ),
  defineQuest(
    hearth("waters", "cloud_catch", {
      pos: [4, 7],
      needs: ["rod"],
      objectives: [{ count: "fished_at:cloud", atLeast: 1 }],
      items: { "item.bait": 10 },
      icon: "item.fish@sprat",
    }),
  ),
  defineQuest(
    hearth("waters", "crate", {
      pos: [2, 7],
      objectives: [standing("te.shipping_crate")],
      items: { "item.speed_feed": 2 },
      icon: "te.shipping_crate.idle",
      guide: ["recipe.shipping_crate"],
    }),
  ),
  defineQuest(
    hearth("waters", "five_hundred", {
      pos: [3, 7],
      needs: ["crate"],
      objectives: [{ count: "earned", atLeast: 500 }],
      items: { "item.drawer": 1 },
      icon: "item.fish@sunfin",
    }),
  ),
  // Neighbors (docs/25-milestone-v0.4-spec.md, 5.13, v0.4 stage A). Friendship,
  // requests and chains. The Merit and license quests of the spec's list come
  // with Merit in stage C, and the pet reward (the heart scene's) came with pets in stage E.
  defineQuest(
    hearth("neighbors", "meet_everyone", {
      pos: [5, 8],
      objectives: [{ count: "met", atLeast: 4 }],
      items: { "item.satchel_common": 1 },
      icon: "item.daisy",
    }),
  ),
  defineQuest(
    hearth("neighbors", "loved_gift", {
      pos: [6, 10],
      needs: ["meet_everyone"],
      objectives: [{ count: "loved_gift", atLeast: 1 }],
      items: { "item.speed_feed": 2 },
      icon: "item.strawberry",
    }),
  ),
  defineQuest(
    hearth("neighbors", "two_hearts", {
      pos: [7, 10],
      needs: ["loved_gift"],
      objectives: [{ befriended: 1, hearts: 2 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.cherry",
    }),
  ),
  defineQuest(
    hearth("neighbors", "daily_request", {
      pos: [6, 9],
      needs: ["meet_everyone"],
      objectives: [{ count: "requests", atLeast: 1 }],
      items: { "item.bait": 10 },
      icon: "item.satchel_common",
    }),
  ),
  defineQuest(
    hearth("neighbors", "chain_step", {
      pos: [6, 7],
      needs: ["meet_everyone"],
      objectives: [{ count: "chain_steps", atLeast: 1 }],
      items: { "item.rich_loam": 2 },
      icon: "item.rich_loam",
    }),
  ),
  defineQuest(
    hearth("neighbors", "heart_scene", {
      pos: [8, 10],
      needs: ["two_hearts"],
      objectives: [{ count: "scenes", atLeast: 1 }],
      // The first pet, chosen once (call 24).
      items: { "item.satchel_fine": 1, "item.pet_basket": 1 },
      icon: "item.dish.salad",
    }),
  ),
  defineQuest(
    hearth("neighbors", "six_neighbors", {
      pos: [6, 8],
      needs: ["meet_everyone"],
      objectives: [{ villagers: 6 }],
      items: { "item.bed": 1 },
      icon: "te.bed.idle",
    }),
  ),
  defineQuest(
    hearth("neighbors", "first_merit", {
      pos: [7, 9],
      needs: ["daily_request"],
      objectives: [{ merit: 50 }],
      items: { "item.satchel_common": 1 },
      icon: "ui.merit",
    }),
  ),
  defineQuest(
    hearth("neighbors", "license", {
      pos: [8, 9],
      needs: ["first_merit"],
      objectives: [{ licensed: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "ui.license@shop_stock",
    }),
  ),
  // The Town (5.13, v0.4 stage C). A job, a field a villager tends and a room
  // of comfort 10 join with jobs (row 10) and furniture (stage E).
  defineQuest(
    hearth("town", "notice_board", {
      pos: [7, 8],
      needs: ["six_neighbors"],
      objectives: [standing("te.notice_board")],
      items: { "item.heartwood_planks": 20 },
      icon: "te.notice_board.idle",
      guide: ["item.notice_board"],
    }),
  ),
  defineQuest(
    hearth("town", "town_hearth", {
      pos: [8, 7],
      needs: ["notice_board"],
      objectives: [{ project: "project.town_hearth" }],
      items: { "item.satchel_fine": 1 },
      icon: "te.communal_oven.idle",
    }),
  ),
  defineQuest(
    hearth("town", "house_kit", {
      pos: [8, 8],
      needs: ["notice_board"],
      objectives: [{ count: "kits", atLeast: 1 }],
      items: { "item.bed": 1, "item.lantern": 1 },
      icon: "item.house_kit",
      guide: ["item.kit_cottage", "item.kit_room", "item.kit_porch"],
    }),
  ),
  defineQuest(
    hearth("town", "three_projects", {
      pos: [9, 7],
      needs: ["town_hearth"],
      objectives: [{ projects: 3 }],
      items: { "item.satchel_fine": 2 },
      icon: "te.town_clock.idle",
    }),
  ),
  defineQuest(
    hearth("town", "eight_housed", {
      pos: [9, 8],
      needs: ["house_kit"],
      objectives: [{ villagers: 8 }],
      // The dining table set of 5.13.
      items: { "item.locker": 1, "item.dining_table": 2, "item.stool": 4 },
      icon: "te.locker.idle",
    }),
  ),
  // Hospitality (5.13, v0.4 stage D, quests 58 to 63). The Hearth capstone
  // joins with the Rootcellar (row 19).
  defineQuest(
    hearth("hospitality", "first_feast", {
      pos: [8, 3],
      needs: ["fifteen_dishes"],
      objectives: [{ count: "feasts", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.dining_table.idle",
      guide: ["recipe.dining_table"],
    }),
  ),
  defineQuest(
    hearth("hospitality", "fridge", {
      pos: [8, 2],
      needs: ["fifteen_dishes"],
      objectives: [standing("te.fridge")],
      items: { "item.flour": 5, "item.sugar": 5 },
      icon: "te.fridge.idle",
      guide: ["recipe.fridge"],
    }),
  ),
  defineQuest(
    hearth("hospitality", "twenty_eaten", {
      pos: [9, 2],
      needs: ["first_feast"],
      objectives: [{ count: "journal", atLeast: 20 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.dish.bread",
    }),
  ),
  defineQuest(
    hearth("hospitality", "twenty_five_dishes", {
      pos: [9, 4],
      needs: ["first_feast"],
      objectives: [{ count: "discovered", atLeast: 25 }],
      items: { "item.satchel_fine": 2 },
      icon: "item.dish.salad",
    }),
  ),
  defineQuest(
    hearth("hospitality", "feast_friends", {
      pos: [9, 1],
      needs: ["first_feast"],
      objectives: [{ count: "feast_guests", atLeast: 3 }],
      items: { "item.dining_table": 1, "item.stool": 2 },
      icon: "te.stool.idle",
    }),
  ),
  defineQuest(
    hearth("hospitality", "favorite_dish", {
      pos: [9, 0],
      needs: ["first_feast"],
      objectives: [{ count: "favorite_dish", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "ui.mark.heart_full",
    }),
  ),
  // The Hearth capstone (5.13): the town holds, then the Rootcellar drifts in
  // and docks at the next 6:00 (D-070), east of the starter island.
  defineQuest(
    hearth("hospitality", "island_drifts", {
      pos: [10, 3],
      needs: ["three_projects", "eight_housed", "twenty_five_dishes", "first_feast"],
      objectives: HEARTH_ISLAND,
      items: { "item.satchel_fine": 1, "item.torch": 4 },
      icon: "item.burrow_map@cellar",
    }),
  ),
  defineQuest(
    hearth("hospitality", "ready_to_bloom", {
      pos: [16, 2],
      needs: ["old_mossback"],
      // The capstone of the second Bloom: the town still holds, and the Keeper trusts it.
      objectives: HEARTH_ISLAND,
      items: { "item.satchel_rare": 1 },
      icon: "item.sprout_keystone@hearth",
    }),
  ),
  defineQuest(
    hearth("hospitality", "second_petal", {
      pos: [17, 2],
      needs: ["ready_to_bloom"],
      objectives: [{ flag: "bloom.2" }],
      items: { "item.satchel_rare": 1, "item.mystery_pod": 2 },
      icon: "item.poppy",
    }),
  ),
  // Adventure (5.13, quests 43 to 49): the first weapon, the roll, and the
  // way through the Rootcellar to Old Mossback.
  defineQuest(
    hearth("adventure", "a_blade", {
      pos: [10, 0],
      objectives: [crafted("item.twig_blade")],
      items: { "item.torch": 4 },
      icon: "item.twig_blade",
      guide: [
        "recipe.twig_blade",
        "recipe.thistle_knives",
        "recipe.reed_bow",
        "recipe.bloom_staff",
      ],
    }),
  ),
  defineQuest(
    hearth("adventure", "roll", {
      pos: [11, 1],
      needs: ["a_blade"],
      objectives: [{ count: "dodged", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.feather_sash",
    }),
  ),
  defineQuest(
    hearth("adventure", "soothed", {
      pos: [11, 0],
      needs: ["a_blade"],
      objectives: [{ count: "soothed", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.puff_fluff",
    }),
  ),
  defineQuest(
    hearth("adventure", "accessory", {
      pos: [12, 0],
      needs: ["soothed"],
      objectives: [{ have: { tag: "accessory" }, count: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.puff_charm",
    }),
  ),
  defineQuest(
    hearth("adventure", "into_the_rootcellar", {
      pos: [13, 2],
      needs: ["island_drifts", "roll", "accessory"],
      objectives: [{ count: "entered:room.pantry_rest", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.puff_fluff@moss",
    }),
  ),
  defineQuest(
    hearth("adventure", "ember_lantern", {
      pos: [14, 2],
      needs: ["into_the_rootcellar"],
      objectives: [{ count: "soothed:creature.pantry_thief", atLeast: 1 }],
      items: { "item.charcoal": 4 },
      icon: "item.lantern@ember",
    }),
  ),
  defineQuest(
    hearth("adventure", "old_mossback", {
      pos: [15, 2],
      needs: ["ember_lantern"],
      objectives: [{ count: "soothed:creature.old_mossback", atLeast: 1 }],
      items: { "item.satchel_rare": 1, "item.caravan_dock": 1 },
      icon: "item.old_mossback_trophy",
    }),
  ),
  // The Life tab (5.13): the cafe, the ranch, the tavern, the wardrobe and the Harvest Fair.
  defineQuest(
    life("cafe", "open_the_cafe", {
      objectives: [{ count: "served", atLeast: 1 }],
      items: { "item.sugar": 4 },
      icon: "te.cafe_bell.idle",
    }),
  ),
  defineQuest(
    life("cafe", "busy_cafe", {
      needs: ["open_the_cafe"],
      objectives: [{ count: "served", atLeast: 20 }],
      items: { "item.cafe_table": 1 },
      icon: "te.cafe_bell.idle",
    }),
  ),
  defineQuest(
    life("cafe", "four_stars", {
      needs: ["busy_cafe"],
      objectives: [{ count: "cafe_rating", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.cafe_bell.idle",
    }),
  ),
  defineQuest(
    life("ranch", "first_animal", {
      objectives: [{ count: "animals", atLeast: 1 }],
      items: { "item.hay": 10 },
      icon: "item.hay",
    }),
  ),
  defineQuest(
    life("ranch", "a_full_barn", {
      needs: ["first_animal"],
      objectives: [{ count: "animals", atLeast: 4 }],
      items: { "item.speed_feed": 2 },
      icon: "item.hay",
    }),
  ),
  defineQuest(
    life("ranch", "fresh_from_the_barn", {
      needs: ["first_animal"],
      objectives: [{ count: "animal_products", atLeast: 20 }],
      items: { "item.satchel_common": 1 },
      icon: "item.wool",
    }),
  ),
  defineQuest(
    life("tavern", "a_game_table", {
      objectives: [{ standing: "te.game_table", atLeast: 1 }],
      items: { "item.berry_juice": 2 },
      icon: "te.game_table.idle",
    }),
  ),
  defineQuest(
    life("tavern", "petal_draughts", {
      needs: ["a_game_table"],
      objectives: [{ count: "draughts_won", atLeast: 1 }],
      items: { "item.festival_ribbon": 1 },
      icon: "te.game_table.idle",
    }),
  ),
  defineQuest(
    life("wardrobe", "a_new_look", {
      objectives: [{ count: "wardrobe", atLeast: 1 }],
      items: { "item.linen": 2 },
      icon: "te.mirror.idle",
    }),
  ),
  defineQuest(
    life("wardrobe", "a_splash_of_color", {
      needs: ["a_new_look"],
      objectives: [{ count: "dyed", atLeast: 3 }],
      items: { "item.dye_yellow": 2 },
      icon: "item.dye@yellow",
    }),
  ),
  defineQuest(
    life("fair", "harvest_fair", {
      objectives: [{ count: "festival:festival.harvest_fair", atLeast: 1 }],
      items: { "item.display_box": 1 },
      icon: "item.festival_ribbon",
    }),
  ),
  defineQuest(
    life("fair", "blue_ribbon", {
      needs: ["harvest_fair"],
      objectives: [{ count: "festival_won:festival.harvest_fair", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.harvest_trophy",
    }),
  ),
  // The Gale tab (5.13), its first chapter: the Wind, Torque from a crank to a windmill.
  defineQuest(
    gale("wind", "a_turn_of_the_crank", {
      objectives: [standing("te.hand_crank")],
      items: { "item.copper_gear": 2 },
      icon: "te.hand_crank.idle",
      guide: ["item.hand_crank", "item.shaft"],
    }),
  ),
  defineQuest(
    gale("wind", "along_the_shaft", {
      needs: ["a_turn_of_the_crank"],
      objectives: [standing("te.shaft", 3)],
      items: { "item.shaft": 4 },
      icon: "te.shaft.idle",
      guide: ["item.shaft", "item.gearbox"],
    }),
  ),
  defineQuest(
    gale("wind", "the_first_machine", {
      needs: ["along_the_shaft"],
      objectives: [{ count: "torque_runs", atLeast: 1 }],
      items: { "item.belt": 4 },
      icon: "te.auto_sieve.idle",
      guide: ["item.auto_sieve", "item.auto_hammer", "item.saw"],
    }),
  ),
  defineQuest(
    gale("wind", "catch_the_wind", {
      needs: ["the_first_machine"],
      objectives: [standing("te.windmill_bearing"), standing("te.sail", 4)],
      items: { "item.sail": 4 },
      icon: "te.windmill_bearing.idle",
      guide: ["item.windmill_bearing", "item.sail"],
    }),
  ),
  defineQuest(
    gale("wind", "a_heavy_wheel", {
      needs: ["catch_the_wind"],
      objectives: [standing("te.flywheel")],
      items: { "item.iron_sheet": 2 },
      icon: "te.flywheel.idle",
      guide: ["item.flywheel"],
    }),
  ),
  defineQuest(
    gale("wind", "which_way_the_wind", {
      needs: ["catch_the_wind"],
      objectives: [standing("te.weather_vane")],
      items: { "item.satchel_fine": 1 },
      icon: "te.weather_vane.idle",
      guide: ["item.weather_vane"],
    }),
  ),
  // The Works (5.13): belts, glue and pistons, lifts, track and trains.
  defineQuest(
    gale("works", "on_the_belt", {
      needs: ["the_first_machine"],
      objectives: [standing("te.belt", 8)],
      items: { "item.funnel": 2 },
      icon: "te.belt.e",
      guide: ["item.belt"],
    }),
  ),
  defineQuest(
    gale("works", "a_funnel_line", {
      needs: ["on_the_belt"],
      objectives: [standing("te.funnel", 2)],
      items: { "item.copper_gear": 3 },
      icon: "te.funnel.s",
      guide: ["item.funnel", "item.splitter"],
    }),
  ),
  defineQuest(
    gale("works", "stuck_together", {
      needs: ["on_the_belt"],
      objectives: [{ count: "contraption_moves:te.piston", atLeast: 1 }],
      items: { "item.piston_pole": 4 },
      icon: "te.piston.e",
      guide: ["item.glue", "item.piston", "item.handle"],
    }),
  ),
  defineQuest(
    gale("works", "going_up", {
      needs: ["stuck_together"],
      objectives: [{ count: "contraption_moves:te.pulley", atLeast: 1 }],
      items: { "item.iron_sheet": 2 },
      icon: "te.pulley.idle",
      guide: ["item.pulley"],
    }),
  ),
  defineQuest(
    gale("works", "all_aboard", {
      needs: ["on_the_belt"],
      objectives: [standing("track", 16), { count: "cart_tiles:item.hand_cart", atLeast: 20 }],
      items: { "item.track_straight": 16 },
      icon: "te.cart_hand.ew",
      guide: ["item.track_straight", "item.track_curve", "item.hand_cart"],
    }),
  ),
  defineQuest(
    gale("works", "a_train_of_three", {
      needs: ["all_aboard"],
      objectives: [{ count: "train_tiles", atLeast: 20 }],
      items: { "item.track_booster": 2 },
      icon: "te.cart_engine.ew",
      guide: ["item.engine_cart", "item.winder", "item.rider_cart", "item.cargo_cart"],
    }),
  ),
  defineQuest(
    gale("works", "round_and_round", {
      needs: ["a_train_of_three"],
      objectives: [{ count: "boosts", atLeast: 10 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.track_booster.ew",
      guide: ["item.track_booster", "item.track_brake", "item.track_junction"],
    }),
  ),
  // Skyward (5.13): a boat of our own, the first voyages and the islands they find.
  defineQuest(
    gale("skyward", "a_boat_of_our_own", {
      needs: ["the_first_machine"],
      objectives: [standing("te.sky_dock")],
      items: { "item.rope": 8 },
      icon: "te.sky_dock.boat",
      guide: ["item.sky_dock", "item.sky_boat"],
    }),
  ),
  defineQuest(
    gale("skyward", "cast_off", {
      needs: ["a_boat_of_our_own"],
      objectives: [{ count: "voyages", atLeast: 1 }],
      items: { "item.bait": 4 },
      icon: "item.sky_boat",
      guide: ["item.sky_boat"],
    }),
  ),
  defineQuest(
    gale("skyward", "three_new_shores", {
      needs: ["cast_off"],
      objectives: [{ count: "islands_found", atLeast: 3 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
      guide: ["item.chart_trade_winds", "item.chart_shallows"],
    }),
  ),
  defineQuest(
    gale("skyward", "a_stone_that_hums", {
      needs: ["cast_off"],
      objectives: [{ count: "waystones", atLeast: 1 }],
      items: { "item.copper_gear": 2 },
      icon: "item.sky_boat",
    }),
  ),
  defineQuest(
    gale("skyward", "something_drifting_by", {
      needs: ["cast_off"],
      objectives: [{ count: "drift_visits", atLeast: 1 }],
      items: { "item.rope_bridge_kit": 2 },
      icon: "block.copper_ore.top",
      guide: ["item.weather_vane"],
    }),
  ),
  defineQuest(
    gale("skyward", "a_camp_far_away", {
      needs: ["a_stone_that_hums"],
      objectives: [{ count: "outpost_placed", atLeast: 10 }],
      items: { "item.grappling_hook": 1 },
      icon: "item.grappling_hook",
    }),
  ),
  // Far Islands (5.13): a Gale weapon, then the Keepers of the biome islands.
  defineQuest(
    gale("far_islands", "a_wind_in_hand", {
      needs: ["cast_off"],
      objectives: [{ have: { tag: "gale_weapon" }, count: 1 }],
      items: { "item.sail": 2 },
      icon: "item.gale_cutlass",
      guide: ["item.gale_cutlass", "item.book_of_breezes", "item.healing_parasol"],
    }),
  ),
  defineQuest(
    gale("far_islands", "a_keeper_far_away", {
      needs: ["a_wind_in_hand"],
      objectives: [{ count: "biome_bosses", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.stormcaller",
    }),
  ),
  defineQuest(
    gale("far_islands", "three_keepers", {
      needs: ["a_keeper_far_away"],
      objectives: [{ count: "biome_bosses", atLeast: 3 }],
      items: { "item.storm_feather": 1, "item.satchel_fine": 1 },
      icon: "item.storm_feather",
    }),
  ),
  // Atlas's survey of Mushroom Hollow (5.6): its landmarks, champions, dungeon, Keeper and relics.
  defineQuest(
    gale("hollow_survey", "hollow_landmarks", {
      needs: ["cast_off"],
      objectives: [{ count: "landmark:island.mushroom_hollow", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    gale("hollow_survey", "hollow_champions", {
      needs: ["hollow_landmarks"],
      objectives: [
        { count: "camp:room.hollow_puff_camp", atLeast: 1 },
        { count: "camp:room.hollow_crawler_camp", atLeast: 1 },
      ],
      items: { "item.spore_silk": 6 },
      icon: "item.thistle_knives@spore",
    }),
  ),
  defineQuest(
    gale("hollow_survey", "hollow_rootweb", {
      needs: ["hollow_landmarks"],
      objectives: [{ count: "soothed:creature.mycel_weaver", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.seed_sling@spore",
    }),
  ),
  defineQuest(
    gale("hollow_survey", "hollow_mother", {
      needs: ["hollow_rootweb"],
      objectives: [{ count: "soothed:creature.mycelial_mother", atLeast: 1 }],
      items: { "item.satchel_fine": 1, "item.spore_silk": 8 },
      icon: "item.great_puffbun_trophy@mother",
    }),
  ),
  defineQuest(
    gale("hollow_survey", "hollow_relics", {
      needs: ["hollow_landmarks"],
      objectives: [{ count: "relic:island.mushroom_hollow", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.pebble@ring",
    }),
  ),
  // Atlas's survey of Dune Atoll (5.6), in the same five steps.
  defineQuest(
    gale("dune_survey", "dune_landmarks", {
      needs: ["cast_off"],
      objectives: [{ count: "landmark:island.dune_atoll", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    gale("dune_survey", "dune_champions", {
      needs: ["dune_landmarks"],
      objectives: [
        { count: "camp:room.dune_skitter_camp", atLeast: 1 },
        { count: "camp:room.dune_knight_camp", atLeast: 1 },
      ],
      items: { "item.sunstone": 3 },
      icon: "item.thistle_knives@fang",
    }),
  ),
  defineQuest(
    gale("dune_survey", "dune_observatory", {
      needs: ["dune_landmarks"],
      objectives: [{ count: "soothed:creature.sun_scarab", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.glass_lens@sunlens",
    }),
  ),
  defineQuest(
    gale("dune_survey", "dune_warden", {
      needs: ["dune_observatory"],
      objectives: [{ count: "soothed:creature.dune_warden", atLeast: 1 }],
      items: { "item.satchel_fine": 1, "item.sunstone": 4 },
      icon: "item.great_puffbun_trophy@warden",
    }),
  ),
  defineQuest(
    gale("dune_survey", "dune_relics", {
      needs: ["dune_landmarks"],
      objectives: [{ count: "relic:island.dune_atoll", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.pebble@sandbell",
    }),
  ),
  // Atlas's survey of the Ancient Ruins (5.6), in the same five steps.
  defineQuest(
    gale("ruins_survey", "ruins_landmarks", {
      needs: ["cast_off"],
      objectives: [{ count: "landmark:island.ancient_ruins", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    gale("ruins_survey", "ruins_champions", {
      needs: ["ruins_landmarks"],
      objectives: [
        { count: "camp:room.ruins_sentry_camp", atLeast: 1 },
        { count: "camp:room.ruins_ivy_camp", atLeast: 1 },
      ],
      items: { "item.old_gear": 3 },
      icon: "item.twig_blade@ruin",
    }),
  ),
  defineQuest(
    gale("ruins_survey", "ruins_vault", {
      needs: ["ruins_landmarks"],
      objectives: [{ count: "soothed:creature.archivist", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.seed_sling@clockwork",
    }),
  ),
  defineQuest(
    gale("ruins_survey", "ruins_sentinel", {
      needs: ["ruins_vault"],
      objectives: [{ count: "soothed:creature.ruin_sentinel", atLeast: 1 }],
      items: { "item.satchel_fine": 1, "item.old_gear": 4 },
      icon: "item.great_puffbun_trophy@sentinel",
    }),
  ),
  defineQuest(
    gale("ruins_survey", "ruins_relics", {
      needs: ["ruins_landmarks"],
      objectives: [{ count: "relic:island.ancient_ruins", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.copper_gear@clock",
    }),
  ),
  // Atlas's survey of Frost Spire (5.6), in the same five steps.
  defineQuest(
    gale("frost_survey", "frost_landmarks", {
      needs: ["cast_off"],
      objectives: [{ count: "landmark:island.frost_spire", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    gale("frost_survey", "frost_champions", {
      needs: ["frost_landmarks"],
      objectives: [
        { count: "camp:room.frost_stag_camp", atLeast: 1 },
        { count: "camp:room.frost_puff_camp", atLeast: 1 },
      ],
      items: { "item.frost_crystal": 3 },
      icon: "item.twig_blade@frost",
    }),
  ),
  defineQuest(
    gale("frost_survey", "frost_halls", {
      needs: ["frost_landmarks"],
      objectives: [{ count: "soothed:creature.icewright", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.seed_sling@snow",
    }),
  ),
  defineQuest(
    gale("frost_survey", "frost_king", {
      needs: ["frost_halls"],
      objectives: [{ count: "soothed:creature.rime_stag_king", atLeast: 1 }],
      items: { "item.satchel_fine": 1, "item.frost_crystal": 4 },
      icon: "item.great_puffbun_trophy@stag",
    }),
  ),
  defineQuest(
    gale("frost_survey", "frost_relics", {
      needs: ["frost_landmarks"],
      objectives: [{ count: "relic:island.frost_spire", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.button_cap@bell",
    }),
  ),
  // Atlas's survey of Ember Crag (5.6): only once home has sailed into the Storm Belt.
  defineQuest(
    gale("ember_survey", "ember_landmarks", {
      needs: ["cast_off"],
      objectives: [{ count: "landmark:island.ember_crag", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    gale("ember_survey", "ember_champions", {
      needs: ["ember_landmarks"],
      objectives: [
        { count: "camp:room.crag_pup_camp", atLeast: 1 },
        { count: "camp:room.crag_snail_camp", atLeast: 1 },
      ],
      items: { "item.ember_coal": 4 },
      icon: "item.twig_blade@cinder",
    }),
  ),
  defineQuest(
    gale("ember_survey", "ember_deep", {
      needs: ["ember_landmarks"],
      objectives: [{ count: "soothed:creature.ashback", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.lantern@cinder",
    }),
  ),
  defineQuest(
    gale("ember_survey", "ember_smolder", {
      needs: ["ember_deep"],
      objectives: [{ count: "soothed:creature.old_smolder", atLeast: 1 }],
      items: { "item.satchel_fine": 1, "item.ember_coal": 6 },
      icon: "item.great_puffbun_trophy@smolder",
    }),
  ),
  defineQuest(
    gale("ember_survey", "ember_relics", {
      needs: ["ember_landmarks"],
      objectives: [{ count: "relic:island.ember_crag", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.button_cap@rivet",
    }),
  ),
  // The Eddy docks with the first Keeper soothed (5.10): ten waves in one run.
  defineQuest(
    gale("far_islands", "eddy_ten", {
      needs: ["a_keeper_far_away"],
      objectives: [{ count: "eddy_cleared", atLeast: 1 }],
      items: { "item.eddy_token": 20 },
      icon: "item.eddy_token",
    }),
  ),
  // Skysilver (5.6, D-188): mined on Frost Spire with an iron pickaxe, melted in the Foundry.
  defineQuest(
    gale("far_islands", "sky_bright", {
      needs: ["a_wind_in_hand"],
      objectives: [{ have: { tag: "tool_skysilver" }, count: 1 }],
      items: { "item.skysilver_ingot": 2 },
      icon: "item.stone_pickaxe@skysilver",
      guide: ["item.skysilver_chunk", "recipe.forge_skysilver_pickaxe_head"],
    }),
  ),
  // Sailing (5.11, 5.13): sails on a mast, the Helm, and home sailed to each of the three regions.
  defineQuest(
    gale("sailing", "set_sail", {
      needs: ["cast_off"],
      objectives: [standing("te.mast_bearing"), standing("te.sail", 8)],
      items: { "item.sail": 4 },
      icon: "te.windmill_bearing.idle@mast",
      guide: ["item.mast_bearing", "item.sail"],
    }),
  ),
  defineQuest(
    gale("sailing", "the_helm", {
      needs: ["set_sail"],
      objectives: [standing("te.helm")],
      items: { "item.cloud_bait": 8 },
      icon: "te.helm.idle",
      guide: ["item.helm", "item.old_gear", "item.sunstone"],
    }),
  ),
  defineQuest(
    gale("sailing", "home_under_sail", {
      needs: ["the_helm"],
      objectives: [{ count: "sailed", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.sail.idle",
    }),
  ),
  ...(["trade_winds", "shallows", "storm_belt"] as const).map((region) =>
    defineQuest(
      gale("sailing", `sailed_${region}`, {
        needs: ["home_under_sail"],
        objectives: [{ count: `sailed:region.${region}`, atLeast: 1 }],
        items: { [`item.chart_${region}`]: 1 },
        icon: "item.chart",
      }),
    ),
  ),
  // The Roost (5.12, 5.13, D-196): the island works by itself and has sailed,
  // then Storm Reef drifts in north of home at the next 6:00 (D-070).
  defineQuest(
    gale("roost", "an_unattended_line", {
      needs: ["a_funnel_line"],
      objectives: [{ count: "unattended_sieved:te.auto_sieve", atLeast: 200 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.auto_sieve.idle",
      guide: ["item.auto_sieve", "item.belt", "item.funnel"],
    }),
  ),
  defineQuest(
    gale("roost", "the_roost_drifts", {
      needs: ["an_unattended_line", "sailed_storm_belt", "three_new_shores"],
      objectives: GALE_ISLAND,
      items: { "item.satchel_fine": 1, "item.torch": 4 },
      icon: "item.burrow_map@reef",
    }),
  ),
  defineQuest(
    gale("roost", "into_the_roost", {
      needs: ["the_roost_drifts"],
      objectives: [{ count: "entered:room.lower_rest", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "creature.clucker@gull",
    }),
  ),
  defineQuest(
    gale("roost", "the_gust_cloak", {
      needs: ["into_the_roost"],
      objectives: [{ count: "soothed:creature.gale_hen", atLeast: 1 }],
      items: { "item.skysilver_ingot": 2 },
      icon: "item.gust_cloak",
    }),
  ),
  defineQuest(
    gale("roost", "the_squall_matron", {
      needs: ["the_gust_cloak"],
      objectives: [{ count: "soothed:creature.squall_matron", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.great_puffbun_trophy@matron",
    }),
  ),
  defineQuest(
    gale("roost", "ready_to_bloom", {
      needs: ["the_squall_matron"],
      // The capstone of the third Bloom: the works still run and the sky is known.
      objectives: GALE_ISLAND,
      items: { "item.satchel_rare": 1 },
      icon: "item.sprout_keystone@gale",
    }),
  ),
  defineQuest(
    gale("roost", "third_petal", {
      needs: ["ready_to_bloom"],
      objectives: [{ flag: "bloom.3" }],
      items: { "item.satchel_rare": 1, "item.mystery_pod": 2 },
      icon: "item.poppy",
    }),
  ),
  // The Canopy tab (v0.6, 5.11), the Spark chapter's first half: a dynamo to a stored night.
  defineQuest(
    canopy("spark", "a_spark_of_power", {
      objectives: [standing("te.dynamo")],
      items: { "item.copper_cable": 8 },
      icon: "te.dynamo.idle",
      guide: ["item.dynamo", "item.conductive_alloy", "item.spark_dust"],
    }),
  ),
  defineQuest(
    canopy("spark", "along_the_cable", {
      needs: ["a_spark_of_power"],
      objectives: [standing("te.copper_cable", 8)],
      items: { "item.copper_connector": 2 },
      icon: "te.cable",
      guide: ["item.copper_cable"],
    }),
  ),
  defineQuest(
    canopy("spark", "over_the_rooftops", {
      needs: ["along_the_cable"],
      objectives: [standing("te.wood_pole", 2), { count: "wires", atLeast: 1 }],
      items: { "item.copper_spool": 2 },
      icon: "te.pole",
      guide: ["item.wood_pole", "item.copper_connector", "item.copper_spool"],
    }),
  ),
  defineQuest(
    canopy("spark", "a_jar_of_lightning", {
      needs: ["along_the_cable"],
      objectives: [standing("te.copper_capacitor")],
      items: { "item.spark_dust": 4 },
      icon: "te.capacitor",
      guide: ["item.copper_capacitor"],
    }),
  ),
  defineQuest(
    canopy("spark", "folded_steel", {
      needs: ["a_spark_of_power"],
      objectives: [{ count: "crafted:item.steel_ingot", atLeast: 4 }],
      items: { "item.iron_ingot": 4 },
      icon: "item.ingot@steel",
      guide: ["item.steel_ingot"],
    }),
  ),
  defineQuest(
    canopy("spark", "fire_and_flywheel", {
      needs: ["folded_steel"],
      objectives: [standing("te.stirling")],
      items: { "item.charcoal": 8 },
      icon: "te.stirling.idle",
      guide: ["item.stirling"],
    }),
  ),
  defineQuest(
    canopy("spark", "sunny_side_up", {
      needs: ["folded_steel"],
      objectives: [standing("te.solar_panel", 2)],
      items: { "item.glass": 4 },
      icon: "te.solar_panel.idle",
      guide: ["item.solar_panel"],
    }),
  ),
  // The Spark chapter's second half (v0.6, 5.11): the ladder, a card, the turbine and the capstone.
  defineQuest(
    canopy("spark", "machine_hum", {
      needs: ["a_spark_of_power"],
      objectives: [
        {
          any: [
            standing("te.electric_furnace"),
            standing("te.pulverizer"),
            standing("te.alloy_smelter"),
          ],
        },
      ],
      items: { "item.spark_dust": 4 },
      icon: "te.crusher.idle@steel",
      guide: ["item.electric_furnace", "item.pulverizer"],
    }),
  ),
  defineQuest(
    canopy("spark", "twice_the_ore", {
      needs: ["machine_hum"],
      objectives: [standing("te.pulverizer")],
      items: { "item.iron_chunk": 4 },
      icon: "te.crusher.idle@steel",
      guide: ["item.pulverizer"],
    }),
  ),
  defineQuest(
    canopy("spark", "rinse_and_repeat", {
      needs: ["twice_the_ore"],
      objectives: [standing("te.washer")],
      items: { "item.copper_chunk": 4 },
      icon: "te.fan.idle@steel",
      guide: ["item.washer"],
    }),
  ),
  defineQuest(
    canopy("spark", "a_good_soak", {
      needs: ["rinse_and_repeat"],
      objectives: [standing("te.chemical_bath")],
      items: { "item.salt": 8 },
      icon: "te.rain_barrel.empty@bath",
      guide: ["item.chemical_bath", "item.salt"],
    }),
  ),
  defineQuest(
    canopy("spark", "card_trick", {
      needs: ["machine_hum"],
      objectives: [
        {
          any: [
            crafted("item.speed_card"),
            crafted("item.efficiency_card"),
            crafted("item.capacity_card"),
          ],
        },
      ],
      items: { "item.conductive_alloy": 2 },
      icon: "item.card",
      guide: ["item.speed_card", "item.efficiency_card", "item.capacity_card"],
    }),
  ),
  defineQuest(
    canopy("spark", "full_steam_ahead", {
      needs: ["fire_and_flywheel"],
      objectives: [{ count: "formed:pattern.steam_turbine", atLeast: 1 }],
      items: { "item.iron_cable": 8 },
      icon: "te.dynamo.working@turbine",
      guide: [
        "item.steam_turbine",
        "item.turbine_shaft",
        "item.steel_plating",
        "item.turbine_firebox",
        "item.boiler_inlet",
      ],
    }),
  ),
  // The chapter's capstone (5.11).
  defineQuest(
    canopy("spark", "heart_of_the_storm", {
      capstone: true,
      needs: ["full_steam_ahead", "a_good_soak"],
      objectives: [{ count: "formed:pattern.storm_engine", atLeast: 1 }],
      items: { "item.skysilver_capacitor": 1 },
      icon: "te.dynamo.working@storm",
      guide: [
        "item.storm_engine",
        "item.storm_heart",
        "item.skysilver_frame",
        "item.stormglass_coil",
        "item.storm_rod",
      ],
    }),
  ),
  // The Silent Foundry chapter (v0.6, 5.11), Atlas's survey style: the Tender's works, explored.
  defineQuest(
    canopy("foundry", "the_silent_works", {
      objectives: [{ count: "landmark:island.silent_foundry", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    canopy("foundry", "works_landmarks", {
      needs: ["the_silent_works"],
      objectives: [{ count: "landmark:island.silent_foundry", atLeast: 4 }],
      items: { "item.tenders_brass": 2 },
      icon: "te.transformer@socket_on",
    }),
  ),
  defineQuest(
    canopy("foundry", "works_camps", {
      needs: ["the_silent_works"],
      objectives: [
        { count: "camp:room.works_moth_camp", atLeast: 1 },
        { count: "camp:room.works_foreman_camp", atLeast: 1 },
        { count: "camp:room.works_heap_camp", atLeast: 1 },
      ],
      items: { "item.satchel_fine": 1 },
      icon: "item.gale_cutlass@wrench",
    }),
  ),
  defineQuest(
    canopy("foundry", "works_relics", {
      needs: ["works_landmarks"],
      objectives: [{ count: "relic:island.silent_foundry", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.copper_gear@first",
    }),
  ),
  defineQuest(
    canopy("foundry", "into_the_halls", {
      needs: ["the_silent_works"],
      objectives: [{ count: "entered:room.asm_stairs", atLeast: 1 }],
      items: { "item.copper_cable": 8 },
      icon: "te.burrow_stairs.idle",
    }),
  ),
  defineQuest(
    canopy("foundry", "the_belt_wyrm", {
      needs: ["into_the_halls"],
      objectives: [{ count: "soothed:creature.belt_wyrm", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.seed_sling@glove",
    }),
  ),
  defineQuest(
    canopy("foundry", "works_mapped", {
      needs: ["into_the_halls"],
      objectives: [{ count: "mapFound:dungeon.foundry_works", atLeast: 1 }],
      items: { "item.oil_shale": 4 },
      icon: "item.burrow_map@works",
    }),
  ),
  defineQuest(
    canopy("foundry", "the_gallery", {
      needs: ["the_belt_wyrm"],
      objectives: [{ count: "entered:room.gal_landing", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.lightning_rod.idle@pylon",
    }),
  ),
  defineQuest(
    canopy("foundry", "nell_wakes", {
      needs: ["the_gallery"],
      objectives: [{ count: "freed:villager.nell", atLeast: 1 }],
      items: { "item.tenders_brass": 3 },
      icon: "te.root_lift.idle",
    }),
  ),
  // The chapter's last quest: the Overseer soothed, and its Cog for the Storm Heart (5.11).
  defineQuest(
    canopy("foundry", "the_overseer", {
      needs: ["the_gallery"],
      objectives: [{ count: "soothed:creature.overseer", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.great_puffbun_trophy@overseer",
    }),
  ),
  // The Wisteria Reach chapter (v0.7, 5.13): Atlas's survey of the Tender's study garden.
  defineQuest(
    canopy("wisteria", "the_study_garden", {
      objectives: [{ count: "landmark:island.wisteria_reach", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.chart",
    }),
  ),
  defineQuest(
    canopy("wisteria", "reach_landmarks", {
      needs: ["the_study_garden"],
      objectives: [{ count: "landmark:island.wisteria_reach", atLeast: 5 }],
      items: { "item.tenders_ink": 2 },
      icon: "te.bloom_door.lit",
    }),
  ),
  defineQuest(
    canopy("wisteria", "reach_camps", {
      needs: ["the_study_garden"],
      objectives: [
        { count: "camp:room.reach_inkmother_camp", atLeast: 1 },
        { count: "camp:room.reach_thornking_camp", atLeast: 1 },
        { count: "camp:room.reach_shardback_camp", atLeast: 1 },
      ],
      items: { "item.satchel_fine": 1 },
      icon: "item.inkmother_quill",
    }),
  ),
  defineQuest(
    canopy("wisteria", "reach_relics", {
      needs: ["reach_landmarks"],
      objectives: [{ count: "relic:island.wisteria_reach", atLeast: 4 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.cracked_lens",
    }),
  ),
  defineQuest(
    canopy("wisteria", "into_the_archive", {
      needs: ["the_study_garden"],
      objectives: [{ count: "entered:room.arc_landing", atLeast: 1 }],
      items: { "item.paper": 8 },
      icon: "te.burrow_stairs.idle",
    }),
  ),
  defineQuest(
    canopy("wisteria", "the_bookwyrm", {
      needs: ["into_the_archive"],
      objectives: [{ count: "soothed:creature.bookwyrm", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.phial_sling",
    }),
  ),
  defineQuest(
    canopy("wisteria", "reach_mapped", {
      needs: ["into_the_archive"],
      objectives: [{ count: "mapFound:dungeon.reach_study", atLeast: 1 }],
      items: { "item.ink": 4 },
      icon: "item.wisteria_map",
    }),
  ),
  defineQuest(
    canopy("wisteria", "wick_wakes", {
      needs: ["the_bookwyrm"],
      objectives: [{ count: "freed:villager.wick", atLeast: 1 }],
      items: { "item.candle": 4 },
      icon: "te.cauldron.idle",
    }),
  ),
  // The chapter's last quest: the Unraveled soothed, and the Loose Thread for the Thaum Core.
  defineQuest(
    canopy("wisteria", "the_unraveled", {
      needs: ["the_bookwyrm"],
      objectives: [{ count: "soothed:creature.unraveled", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.unraveled_trophy",
    }),
  ),
  // The Overgrown Ark chapter (v0.8, 5.17): the Tender's greenhouse ship, found and tended.
  defineQuest(
    canopy("ark", "the_overgrown_ark", {
      objectives: [{ count: "landmark:island.overgrown_ark", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.heartwood_log@arkwood",
    }),
  ),
  defineQuest(
    canopy("ark", "ark_landmarks", {
      needs: ["the_overgrown_ark"],
      objectives: [{ count: "landmark:island.overgrown_ark", atLeast: 4 }],
      items: { "item.arkwood": 8 },
      icon: "te.light_crystal.idle@bloomcrystallit",
    }),
  ),
  defineQuest(
    canopy("ark", "ark_camps", {
      needs: ["the_overgrown_ark"],
      objectives: [
        { count: "camp:room.ark_boar_camp", atLeast: 1 },
        { count: "camp:room.ark_wasp_camp", atLeast: 1 },
        { count: "camp:room.ark_mosshorn_camp", atLeast: 1 },
      ],
      items: { "item.satchel_fine": 1 },
      icon: "item.twig_blade@tusk",
    }),
  ),
  defineQuest(
    canopy("ark", "into_the_vaults", {
      needs: ["the_overgrown_ark"],
      objectives: [{ count: "entered:room.sv_landing", atLeast: 1 }],
      items: { "item.honey": 4 },
      icon: "te.burrow_stairs.idle",
    }),
  ),
  defineQuest(
    canopy("ark", "the_seed_warden", {
      needs: ["into_the_vaults"],
      objectives: [{ count: "soothed:creature.seed_warden", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.seed_sling@bellows",
    }),
  ),
  defineQuest(
    canopy("ark", "hollis_wakes", {
      needs: ["the_seed_warden"],
      objectives: [{ count: "freed:villager.hollis", atLeast: 1 }],
      items: { "item.heirloom_charm": 1 },
      icon: "te.crop_sticks.idle@arksprouted",
    }),
  ),
  // The chapter's last quest: the Hive Mother soothed, and her royal comb.
  defineQuest(
    canopy("ark", "the_hive_mother", {
      needs: ["the_seed_warden"],
      objectives: [{ count: "soothed:creature.hive_mother", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.great_puffbun_trophy@royalcomb",
    }),
  ),
  // The Starwatch chapter (v0.9, 5.8): the Tender's observatory, found and its star sent home.
  defineQuest(
    canopy("starwatch", "the_starwatch", {
      objectives: [{ count: "landmark:island.starwatch", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.brass_telescope",
    }),
  ),
  defineQuest(
    canopy("starwatch", "starwatch_landmarks", {
      needs: ["the_starwatch"],
      objectives: [{ count: "landmark:island.starwatch", atLeast: 4 }],
      items: { "item.rock_crystal": 4 },
      icon: "te.light_crystal.idle@starcrystallit",
    }),
  ),
  defineQuest(
    canopy("starwatch", "starwatch_camps", {
      needs: ["the_starwatch"],
      objectives: [
        { count: "camp:room.sw_scrap_camp", atLeast: 1 },
        { count: "camp:room.sw_barkback_camp", atLeast: 1 },
        { count: "camp:room.sw_heron_camp", atLeast: 1 },
      ],
      items: { "item.satchel_fine": 1 },
      icon: "item.twig_blade@gearhammer",
    }),
  ),
  defineQuest(
    canopy("starwatch", "under_the_dome", {
      needs: ["the_starwatch"],
      objectives: [{ count: "entered:room.clock_landing", atLeast: 1 }],
      items: { "item.starstone": 8 },
      icon: "te.burrow_stairs.idle",
    }),
  ),
  defineQuest(
    canopy("starwatch", "the_head_golem", {
      needs: ["under_the_dome"],
      objectives: [{ count: "soothed:creature.head_golem", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.seed_sling@starbeam",
    }),
  ),
  defineQuest(
    canopy("starwatch", "otis_wakes", {
      needs: ["under_the_dome"],
      objectives: [{ count: "freed:villager.otis", atLeast: 1 }],
      items: { "item.program_card": 1 },
      icon: "te.turning_statue.idle@gear",
    }),
  ),
  // The chapter's last quest: the Fallen Star soothed and sent home to the sky.
  defineQuest(
    canopy("starwatch", "the_fallen_star", {
      needs: ["the_head_golem"],
      objectives: [{ count: "soothed:creature.fallen_star", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.great_puffbun_trophy@starheart",
    }),
  ),
  // The Logistics and Signals chapter (v0.6, 5.11): ducts, pipes and the first logic.
  defineQuest(
    canopy("logistics", "duct_work", {
      objectives: [{ count: "ducted", atLeast: 10 }],
      items: { "item.item_duct": 8 },
      icon: "te.cable@duct",
      guide: ["item.item_duct", "item.extractor"],
    }),
  ),
  defineQuest(
    canopy("logistics", "sorted_out", {
      needs: ["duct_work"],
      objectives: [standing("te.filter_duct")],
      items: { "item.linen": 2 },
      icon: "te.cable@duct_filter",
      guide: ["item.filter_duct"],
    }),
  ),
  defineQuest(
    canopy("logistics", "pipe_dreams", {
      objectives: [standing("te.fluid_tank"), standing("te.fluid_pipe", 4)],
      items: { "item.fluid_pipe": 8 },
      icon: "te.capacitor@tank",
      guide: ["item.fluid_pipe", "item.fluid_tank", "item.valve"],
    }),
  ),
  defineQuest(
    canopy("logistics", "from_the_deep", {
      needs: ["pipe_dreams"],
      objectives: [{ count: "pumped", atLeast: 4000 }],
      items: { "item.glass": 4 },
      icon: "te.dynamo.idle@pump",
      guide: ["item.pump"],
    }),
  ),
  defineQuest(
    canopy("logistics", "open_sesame", {
      objectives: [standing("te.lever"), standing("te.signal_door")],
      items: { "item.signal_wire": 8 },
      icon: "te.handle.idle@lever",
      guide: ["item.lever", "item.signal_door", "item.signal_wire"],
    }),
  ),
  defineQuest(
    canopy("logistics", "a_sense_of_things", {
      needs: ["open_sesame"],
      objectives: [standing("sensor", 2)],
      items: { "item.spark_dust": 4 },
      icon: "te.transformer@container_sensor",
      guide: ["item.container_sensor", "item.player_sensor", "item.clock_sensor"],
    }),
  ),
  defineQuest(
    canopy("logistics", "a_little_logic", {
      needs: ["a_sense_of_things"],
      objectives: [standing("gate")],
      items: { "item.probe": 1 },
      icon: "te.funnel.s@and_gate",
      guide: ["item.and_gate", "item.or_gate", "item.not_gate", "item.probe"],
    }),
  ),
  defineQuest(
    canopy("logistics", "hold_that_thought", {
      needs: ["a_little_logic"],
      objectives: [standing("te.latch_gate")],
      items: { "item.iron_ingot": 2 },
      icon: "te.funnel.s@latch_gate",
      guide: ["item.latch_gate"],
    }),
  ),
  defineQuest(
    canopy("logistics", "tick_tock", {
      needs: ["a_little_logic"],
      objectives: [standing("te.timer_gate")],
      items: { "item.copper_gear": 2 },
      icon: "te.funnel.s@timer_gate",
      guide: ["item.timer_gate", "item.counter_gate", "item.pulse_gate"],
    }),
  ),
  defineQuest(
    canopy("logistics", "salt_and_water", {
      needs: ["pipe_dreams"],
      objectives: [{ count: "torque_runs:te.mixer", atLeast: 1 }],
      items: { "item.salt": 4 },
      icon: "te.rain_barrel.full@mixer",
      guide: ["item.mixer", "item.salt"],
    }),
  ),
  defineQuest(
    canopy("logistics", "draw_it_up", {
      objectives: [{ count: "blueprints_saved", atLeast: 1 }],
      items: { "item.glass": 2 },
      icon: "ui.build.icon.rect@blueprint",
    }),
  ),
  defineQuest(
    canopy("logistics", "by_the_book", {
      needs: ["draw_it_up"],
      objectives: [{ count: "blueprints_filled", atLeast: 1 }],
      items: { "item.copper_gear": 2 },
      icon: "ui.build.icon.rect@blueprint",
    }),
  ),
  defineQuest(
    canopy("logistics", "on_time", {
      objectives: [{ count: "train_stops", atLeast: 3 }],
      items: { "item.copper_cable": 8 },
      icon: "te.cart_engine.ew@spark",
      guide: ["item.spark_engine_cart", "item.station", "item.charging_station"],
    }),
  ),
  defineQuest(
    canopy("logistics", "a_ride_to_work", {
      needs: ["on_time"],
      objectives: [{ count: "rides", atLeast: 1 }],
      items: { "item.rider_cart": 1 },
      icon: "te.cart_rider.ew",
    }),
  ),
  // The chapter's capstone (5.11): an ore line laddering 100 chunks by itself, run by logic.
  defineQuest(
    canopy("logistics", "the_ore_line", {
      capstone: true,
      needs: ["a_little_logic", "from_the_deep"],
      objectives: [{ count: "laddered", atLeast: 100 }],
      items: { "item.copper_capacitor": 2 },
      icon: "te.funnel.s@and_gate",
      guide: ["item.washer", "item.chemical_bath", "item.machine_switch"],
    }),
  ),
  // The Callings chapter (v0.7, 5.13): the stones wake, three callings tried.
  defineQuest(
    canopy("callings", "the_stones_wake", {
      objectives: [{ count: "stones_woken", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.calling_stone.awake",
    }),
  ),
  defineQuest(
    canopy("callings", "a_calling", {
      needs: ["the_stones_wake"],
      objectives: [{ count: "callings_chosen", atLeast: 1 }],
      items: { "item.torch": 4 },
      icon: "ui.calling.engineer",
    }),
  ),
  defineQuest(
    canopy("callings", "finding_your_feet", {
      needs: ["a_calling"],
      objectives: [{ count: "calling_rank:3", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "ui.calling.mason",
    }),
  ),
  defineQuest(
    canopy("callings", "a_change_of_hats", {
      needs: ["a_calling"],
      objectives: [{ count: "callings_tried:2", atLeast: 1 }],
      items: { "item.copper_ingot": 4 },
      icon: "ui.calling.chef",
    }),
  ),
  // The done line of the milestone: one character has switched between three callings.
  defineQuest(
    canopy("callings", "three_hats", {
      needs: ["a_change_of_hats"],
      objectives: [{ count: "callings_tried:3", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "ui.calling.rancher",
    }),
  ),
  defineQuest(
    canopy("callings", "a_capstone", {
      needs: ["finding_your_feet"],
      objectives: [{ count: "capstones", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "ui.calling.florist",
    }),
  ),
  // v0.7 stage B (5.13): the Florabinding half of "Florabinding and Brewing". The
  // Brewing half and the rituals follow.
  defineQuest(
    canopy("florabinding", "a_magic_flower", {
      objectives: [{ standing: "generating", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.magic_flower.dayblossom",
    }),
  ),
  defineQuest(
    canopy("florabinding", "first_nectar", {
      needs: ["a_magic_flower"],
      objectives: [{ count: "nectar_made", atLeast: 1000 }],
      items: { "item.glass": 4 },
      icon: "te.magic_flower.nightshade_lily",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_spreader_bound", {
      needs: ["first_nectar"],
      objectives: [{ count: "nectar_bound", atLeast: 1 }],
      items: { "item.copper_ingot": 4 },
      icon: "te.spreader",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_pool", {
      needs: ["first_nectar"],
      objectives: [{ standing: "te.stone_pool", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.nectar_pool",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_helping_flower", {
      needs: ["a_spreader_bound"],
      objectives: [{ standing: "functional", atLeast: 1 }],
      items: { "item.bone_meal": 8 },
      icon: "te.magic_flower.watering_lotus",
    }),
  ),
  defineQuest(
    canopy("florabinding", "the_purifying_daisy", {
      needs: ["a_magic_flower"],
      objectives: [{ count: "purified", atLeast: 1 }],
      items: { "item.heartwood_log": 8 },
      icon: "te.magic_flower.purifying_daisy",
    }),
  ),
  defineQuest(
    canopy("florabinding", "bloomsteel", {
      needs: ["a_pool"],
      objectives: [{ have: { item: "item.bloomsteel_ingot" }, count: 1 }],
      items: { "item.iron_ingot": 4 },
      icon: "item.ingot@bloomsteel",
    }),
  ),
  defineQuest(
    canopy("florabinding", "the_runic_table", {
      needs: ["the_purifying_daisy"],
      objectives: [{ standing: "te.runic_table", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.runic_table",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_rune", {
      needs: ["the_runic_table", "a_pool"],
      objectives: [{ have: { tag: "rune" }, count: 1 }],
      items: { "item.livingstone": 8 },
      icon: "item.rune@spring",
    }),
  ),
  // A flower-powered farm: Harvest Daisies with no Torque or Spark piece within 16 tiles.
  defineQuest(
    canopy("florabinding", "a_flower_farm", {
      needs: ["a_helping_flower"],
      objectives: [{ count: "daisy_harvests", atLeast: 50 }],
      items: { "item.satchel_rare": 1 },
      icon: "te.magic_flower.harvest_daisy",
    }),
  ),
  // v0.7 stage C (5.13): the Brewing half.
  defineQuest(
    canopy("florabinding", "the_essence_press", {
      needs: ["a_magic_flower"],
      objectives: [{ standing: "te.essence_press", atLeast: 1 }],
      items: { "item.bottle": 6 },
      icon: "te.essence_press.idle",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_first_brew", {
      needs: ["the_essence_press"],
      objectives: [{ count: "brewed", atLeast: 1 }],
      items: { "item.sugar": 4, "item.salt": 4 },
      icon: "te.cauldron.idle",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_hint_followed", {
      needs: ["a_first_brew"],
      objectives: [{ count: "hint_brewed", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.potion@cloudy",
    }),
  ),
  defineQuest(
    canopy("florabinding", "a_splash_tonic", {
      needs: ["a_first_brew"],
      objectives: [{ count: "splashed", atLeast: 1 }],
      items: { "item.glow_moss": 4 },
      icon: "item.splash_flask@mending",
    }),
  ),
  defineQuest(
    canopy("florabinding", "an_elixir", {
      needs: ["a_hint_followed"],
      objectives: [{ count: "elixirs", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.elixir_phial@hearty",
    }),
  ),
  defineQuest(
    canopy("florabinding", "the_eclipse_tonic", {
      needs: ["an_elixir"],
      objectives: [{ count: "eclipse", atLeast: 1 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.elixir_phial@eclipse",
    }),
  ),
  // v0.7 stage C (5.5, D-253): a ritual, and the chapter's capstone.
  defineQuest(
    canopy("florabinding", "a_ritual", {
      needs: ["a_rune"],
      objectives: [{ count: "rituals", atLeast: 1 }],
      items: { "item.livingstone": 9 },
      icon: "te.ritual_altar.idle",
    }),
  ),
  // The chapter's capstone (5.3): the Verdant Conclave makes a verdant ingot.
  defineQuest(
    canopy("florabinding", "the_verdant_conclave", {
      capstone: true,
      needs: ["a_ritual", "bloomsteel", "a_flower_farm", "the_eclipse_tonic"],
      objectives: [{ count: "rituals:recipe.ritual_verdant_conclave", atLeast: 1 }],
      items: { "item.satchel_rare": 2 },
      icon: "item.verdant_ingot",
    }),
  ),
  // v0.7 stage D (5.13): the Aspectry chapter, from the lens to thaumium.
  defineQuest(
    canopy("aspectry", "the_lens_of_inquiry", {
      objectives: [have("item.lens_of_inquiry")],
      items: { "item.paper": 6 },
      icon: "item.lens_of_inquiry",
    }),
  ),
  defineQuest(
    canopy("aspectry", "ten_things_scanned", {
      needs: ["the_lens_of_inquiry"],
      objectives: [{ count: "scanned", atLeast: 10 }],
      items: { "item.ink": 4 },
      icon: "item.lens_of_inquiry",
    }),
  ),
  defineQuest(
    canopy("aspectry", "an_entry_researched", {
      needs: ["ten_things_scanned"],
      objectives: [{ count: "researched", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.research_desk",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_shared_note", {
      needs: ["an_entry_researched"],
      objectives: [{ count: "notes_copied", atLeast: 1 }],
      items: { "item.paper": 8 },
      icon: "item.shared_note",
    }),
  ),
  // Row 7b (D-256): the Alembic, a jar of phials, an infusion and thaumium.
  defineQuest(
    canopy("aspectry", "the_alembic", {
      needs: ["an_entry_researched"],
      objectives: [standing("te.alembic")],
      items: { "item.bottle": 8 },
      icon: "te.alembic.idle",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_jar_of_phials", {
      needs: ["the_alembic"],
      objectives: [{ count: "jarred", atLeast: 16 }],
      items: { "item.candle": 3 },
      icon: "te.aspect_jar",
    }),
  ),
  defineQuest(
    canopy("aspectry", "an_infusion", {
      needs: ["a_jar_of_phials"],
      objectives: [{ count: "infusions", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.ritual_altar.idle",
    }),
  ),
  defineQuest(
    canopy("aspectry", "thaumium", {
      needs: ["an_infusion"],
      objectives: [have("item.thaumium_ingot")],
      items: { "item.iron_ingot": 4 },
      icon: "item.thaumium_ingot",
    }),
  ),
  // Row 9a (D-259): travel boots, the Enchanting Lectern and an enchant.
  defineQuest(
    canopy("aspectry", "travel_boots", {
      needs: ["thaumium"],
      objectives: [have("item.travel_boots")],
      items: { "item.phial_air": 8 },
      icon: "item.travel_boots",
    }),
  ),
  // Row 9c (D-261): a tool of thaumium.
  defineQuest(
    canopy("aspectry", "a_thaumium_tool", {
      needs: ["thaumium"],
      objectives: [{ have: { tag: "tool_thaumium" }, count: 1 }],
      items: { "item.thaumium_ingot": 2 },
      icon: "item.stone_pickaxe@thaumium",
    }),
  ),
  defineQuest(
    canopy("aspectry", "the_enchanting_lectern", {
      needs: ["an_entry_researched"],
      objectives: [standing("te.enchanting_lectern")],
      items: { "item.bookshelf": 2 },
      icon: "te.lectern.idle",
    }),
  ),
  defineQuest(
    canopy("aspectry", "an_enchant", {
      needs: ["the_enchanting_lectern"],
      objectives: [{ count: "enchants", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.armor_boots",
    }),
  ),
  // Row 13 (D-270): the chapter's capstone, the Thaum Core with the Unraveled soothed.
  defineQuest(
    canopy("aspectry", "the_thaum_core", {
      capstone: true,
      needs: ["thaumium"],
      objectives: [
        { count: "rituals:recipe.ritual_thaum_core", atLeast: 1 },
        { count: "soothed:creature.unraveled", atLeast: 1 },
      ],
      items: { "item.satchel_rare": 2 },
      icon: "item.thaum_core",
      guide: ["recipe.ritual_thaum_core", "item.loose_thread", "item.tenders_ink"],
    }),
  ),
  // Canopy's first bud (6.10, D-241, D-270): the radiant satchel, claimed by each member once.
  // Its flag opens the v0.8 Life work that waits for the bud (crop sticks, Sorrel).
  defineQuest(
    withFlags(
      canopy("bud", "the_first_bud", {
        needs: ["heart_of_the_storm", "the_ore_line", "the_verdant_conclave", "the_thaum_core"],
        objectives: [{ count: "buds", atLeast: 1 }],
        items: { "item.satchel_radiant": 1 },
        icon: "te.azalea.petal3_bud",
      }),
      ["bud.1"],
    ),
  ),
  // v0.8 Life chapters of the Canopy tab (docs/29-milestone-v0.8-spec.md, 5.17, D-311): three
  // capstones (husbandry, agronomy, culinary) and Collections, which has none.
  defineQuest(
    canopy("husbandry", "a_wild_hive", {
      needs: ["the_first_bud"],
      objectives: [{ count: "hives_scooped", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.bee_scoop",
    }),
  ),
  defineQuest(
    canopy("husbandry", "a_queen", {
      needs: ["a_wild_hive"],
      objectives: [{ count: "queens", atLeast: 1 }],
      items: { "item.frame_plain": 2 },
      icon: "item.queen",
    }),
  ),
  defineQuest(
    canopy("husbandry", "combs_spun", {
      needs: ["a_queen"],
      objectives: [have("item.honey", 5)],
      items: { "item.beeswax": 4 },
      icon: "item.honey",
    }),
  ),
  defineQuest(
    canopy("husbandry", "a_new_species", {
      needs: ["a_queen"],
      objectives: [{ count: "bee_mutations", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.princess",
    }),
  ),
  defineQuest(
    canopy("husbandry", "an_iron_bee", {
      needs: ["a_new_species"],
      objectives: [{ count: "bees_bred:bee.iron", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.drone",
    }),
  ),
  defineQuest(
    canopy("husbandry", "a_baby_animal", {
      needs: ["the_first_bud"],
      objectives: [{ count: "animals_bred", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.milk",
    }),
  ),
  defineQuest(
    canopy("husbandry", "a_truffle", {
      needs: ["a_baby_animal"],
      objectives: [have("item.truffle", 1)],
      items: { "item.satchel_common": 1 },
      icon: "item.button_cap@truffle",
    }),
  ),
  defineQuest(
    canopy("husbandry", "a_rare_coat", {
      needs: ["a_baby_animal"],
      objectives: [{ count: "rare_coats", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.milk",
    }),
  ),
  defineQuest(
    canopy("culinary", "the_cafe_staffed", {
      needs: ["a_job_level"],
      objectives: [{ count: "cafe_staff", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.cafe_bell.idle",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_critic", {
      needs: ["the_cafe_staffed"],
      objectives: [{ count: "critics", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.cafe_bell.idle",
    }),
  ),
  defineQuest(
    canopy("collections", "a_wing", {
      needs: ["the_museum"],
      objectives: [
        {
          any: [
            { project: "project.museum_fish" },
            { project: "project.museum_bugs" },
            { project: "project.museum_relics" },
            { project: "project.museum_crafts" },
          ],
        },
      ],
      items: { "item.satchel_fine": 1 },
      icon: "te.display_box.idle@museum_pedestal",
    }),
  ),
  defineQuest(
    canopy("husbandry", "the_perfect_herd", {
      capstone: true,
      needs: ["an_iron_bee", "a_truffle", "a_rare_coat"],
      objectives: [
        { count: "perfect_animals", atLeast: 1 },
        { count: "bees_bred:bee.skysilver", atLeast: 1 },
      ],
      items: { "item.satchel_rare": 2 },
      icon: "item.queen",
    }),
  ),
  defineQuest(
    canopy("husbandry", "the_royal_comb", {
      needs: ["the_perfect_herd"],
      objectives: [have("item.royal_comb")],
      items: { "item.royal_jelly": 2 },
      icon: "item.great_puffbun_trophy@royalcomb",
    }),
  ),
  defineQuest(
    canopy("agronomy", "crop_sticks", {
      needs: ["the_first_bud"],
      objectives: [standing("te.crop_sticks")],
      items: { "item.satchel_common": 1 },
      icon: "te.crop_sticks.idle",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_child", {
      needs: ["crop_sticks"],
      objectives: [{ count: "bred", atLeast: 1 }],
      items: { "item.base_seed": 4 },
      icon: "item.turnip_seeds@baseseed",
    }),
  ),
  defineQuest(
    canopy("agronomy", "the_analyzer", {
      needs: ["a_child"],
      objectives: [{ count: "analyzed", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.analyzer.idle",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_stat_of_5", {
      needs: ["the_analyzer"],
      objectives: [{ count: "bred_stat:5", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.turnip_seeds@skyradish",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_trait", {
      needs: ["the_analyzer"],
      objectives: [{ count: "bred_trait", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.turnip_seeds@baseseed",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_cross", {
      needs: ["a_child"],
      objectives: [{ count: "crossed", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.turnip@skyradish",
    }),
  ),
  defineQuest(
    canopy("agronomy", "rich_soil", {
      needs: ["the_first_bud"],
      objectives: [have("item.rich_soil", 1)],
      items: { "item.satchel_common": 1 },
      icon: "item.dirt@rich",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_tier_1_crop", {
      needs: ["a_child"],
      objectives: [have("item.wood_essence", 1)],
      items: { "item.base_seed": 4 },
      icon: "item.dust@reswood",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_tier_2_crop", {
      needs: ["a_tier_1_crop"],
      objectives: [have("item.copper_essence", 1)],
      items: { "item.satchel_fine": 1 },
      icon: "item.dust@rescopper",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_tier_3_crop", {
      needs: ["a_tier_2_crop"],
      objectives: [have("item.iron_essence", 1)],
      items: { "item.satchel_fine": 1 },
      icon: "item.dust@resiron",
    }),
  ),
  defineQuest(
    canopy("agronomy", "a_skysilver_harvest", {
      capstone: true,
      needs: ["a_tier_3_crop", "a_cross"],
      objectives: [have("item.skysilver_essence", 1)],
      items: { "item.satchel_rare": 2 },
      icon: "item.dust@resskysilver",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_keg", {
      needs: ["the_first_bud"],
      objectives: [standing("te.keg")],
      items: { "item.hoop": 2 },
      icon: "te.keg",
    }),
  ),
  defineQuest(
    canopy("culinary", "an_aged_good", {
      needs: ["a_keg"],
      objectives: [{ count: "aged", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.wine",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_new_station", {
      needs: ["the_first_bud"],
      objectives: [standing("te.grill")],
      items: { "item.satchel_common": 1 },
      icon: "te.grill.idle",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_mastery_star", {
      needs: ["a_new_station"],
      objectives: [{ count: "mastery_stars", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.cheese",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_signature_dish", {
      needs: ["a_mastery_star"],
      objectives: [{ count: "signatures", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.cheese",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_job_level", {
      needs: ["the_first_bud"],
      objectives: [{ count: "job_level:3", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.sign.idle@shop",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_workshop", {
      needs: ["a_job_level"],
      objectives: [{ count: "ledgers", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.sign.idle@shop",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_district", {
      needs: ["the_first_bud"],
      objectives: [{ count: "banners", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.sign.idle@banner",
    }),
  ),
  defineQuest(
    canopy("culinary", "a_five_star_town", {
      capstone: true,
      needs: ["an_aged_good", "a_signature_dish", "a_workshop", "a_district", "a_critic"],
      objectives: [
        { count: "cafe_rating", atLeast: 5 },
        { count: "district:farm", atLeast: 1 },
        { count: "district:workshop", atLeast: 1 },
        { count: "district:arcane", atLeast: 1 },
        { count: "district:market", atLeast: 1 },
        { count: "district:harbor", atLeast: 1 },
        { count: "district:residential", atLeast: 1 },
      ],
      items: { "item.satchel_rare": 2 },
      icon: "te.cafe_bell.idle",
    }),
  ),
  defineQuest(
    canopy("collections", "a_codex_set", {
      needs: ["the_first_bud"],
      objectives: [{ count: "codex_sets", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.dew_bug@red",
    }),
  ),
  defineQuest(
    canopy("collections", "the_museum", {
      needs: ["a_codex_set"],
      objectives: [{ project: "project.museum" }],
      items: { "item.satchel_fine": 1 },
      icon: "te.display_box.idle@museum_pedestal",
    }),
  ),
  defineQuest(
    canopy("collections", "ten_donations", {
      needs: ["the_museum"],
      objectives: [{ count: "exhibited", atLeast: 10 }],
      items: { "item.satchel_common": 1 },
      icon: "te.display_box.idle@museum_pedestal",
    }),
  ),
  defineQuest(
    canopy("collections", "a_museum_set", {
      needs: ["ten_donations"],
      objectives: [{ count: "museum_sets", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.display_box.idle@museum_pedestal",
    }),
  ),
  defineQuest(
    canopy("collections", "twenty_bugs", {
      needs: ["the_first_bud"],
      objectives: [{ count: "bugs_caught", atLeast: 20 }],
      items: { "item.satchel_common": 1 },
      icon: "item.bee_scoop@net",
    }),
  ),
  defineQuest(
    canopy("collections", "a_void_fish", {
      needs: ["the_first_bud"],
      objectives: [{ count: "fished_at:void", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.fish@starless",
    }),
  ),
  // v0.9 Canopy chapters (docs/30-milestone-v0.9-spec.md 5.11, D-366): Heartcraft, ending on
  // the Font at tier 5, and Stargazing and Spellweaving, ending on an attunement and a long spell.
  defineQuest(
    canopy("heartcraft", "a_heart_given", {
      needs: ["the_first_bud"],
      objectives: [{ count: "vitality_given:heart", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.thorn_charm",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "a_sap_tap", {
      needs: ["a_heart_given"],
      objectives: [{ count: "placed:item.sap_tap", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.sap_tap",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "the_font", {
      needs: ["a_heart_given"],
      objectives: [{ count: "font_tier", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.vitality_font.idle",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "an_orb_bound", {
      needs: ["the_font"],
      objectives: [{ count: "crafted:item.orb_weak", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.orb",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "font_tier_two", {
      needs: ["the_font"],
      objectives: [{ count: "font_tier", atLeast: 2 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.vitality_font.idle",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "a_charm", {
      needs: ["an_orb_bound"],
      objectives: [{ have: { tag: "charm" }, count: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.charm",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "a_hearth_totem", {
      needs: ["a_sap_tap"],
      objectives: [{ count: "placed:item.hearth_totem", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.hearth_totem",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "font_tier_three", {
      needs: ["font_tier_two"],
      objectives: [{ count: "font_tier", atLeast: 3 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.vitality_font.idle",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "a_lasting_rite", {
      needs: ["font_tier_three"],
      objectives: [{ count: "rites", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.master_stone.idle",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "rowan_met", {
      needs: ["the_font"],
      objectives: [{ count: "met:villager.rowan", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.charm_pouch",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "a_living_trait", {
      needs: ["font_tier_three"],
      objectives: [{ count: "living_trait", atLeast: 3 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.armor_top@sapsteel",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "font_tier_four", {
      needs: ["font_tier_three"],
      objectives: [{ count: "font_tier", atLeast: 4 }],
      items: { "item.satchel_rare": 1 },
      icon: "te.vitality_font.idle",
    }),
  ),
  defineQuest(
    canopy("heartcraft", "the_radiant_font", {
      capstone: true,
      needs: ["font_tier_four", "a_lasting_rite"],
      objectives: [{ count: "font_tier", atLeast: 5 }],
      items: { "item.satchel_rare": 2 },
      icon: "te.vitality_font.idle",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_constellation", {
      needs: ["the_first_bud"],
      objectives: [{ count: "traced", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.looking_glass",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_collector", {
      needs: ["a_constellation"],
      objectives: [{ count: "placed:item.collector_crystal", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.collector_crystal",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_beam", {
      needs: ["a_collector"],
      objectives: [{ count: "beams", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.star_lens",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_crystal_grown", {
      needs: ["a_beam"],
      objectives: [{ count: "crystal:size", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.rock_crystal",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_night_ritual", {
      needs: ["a_beam"],
      objectives: [{ count: "night_rituals", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.ritual_pedestal",
    }),
  ),
  defineQuest(
    canopy("stargazing", "starmetal", {
      needs: ["a_beam"],
      objectives: [{ count: "starmetal:ore", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.ingot@starmetal",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_mantle", {
      needs: ["starmetal"],
      objectives: [{ have: { tag: "mantle" }, count: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.mantle",
    }),
  ),
  defineQuest(
    canopy("stargazing", "the_scribes_table", {
      needs: ["the_first_bud"],
      objectives: [{ count: "placed:item.scribes_table", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.scribes_table",
    }),
  ),
  defineQuest(
    canopy("stargazing", "five_glyphs", {
      needs: ["the_scribes_table"],
      objectives: [{ count: "glyphs", atLeast: 5 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.glyph_scroll",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_spell_cast", {
      needs: ["five_glyphs"],
      objectives: [{ count: "spells_cast:book", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.spellbook@apprentice",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_focus_fighting", {
      needs: ["five_glyphs"],
      objectives: [{ count: "spells_cast:focus", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.focus@apprentice",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_turret", {
      needs: ["a_spell_cast"],
      objectives: [{ count: "spells_cast:turret", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.spell_turret",
    }),
  ),
  defineQuest(
    canopy("stargazing", "a_familiar", {
      needs: ["a_constellation"],
      objectives: [{ count: "familiars", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.charm@familiar",
    }),
  ),
  defineQuest(
    canopy("stargazing", "an_attunement", {
      needs: ["a_constellation"],
      objectives: [{ count: "attuned", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.attunement_altar",
    }),
  ),
  defineQuest(
    canopy("stargazing", "the_woven_sky", {
      capstone: true,
      needs: ["an_attunement", "a_focus_fighting", "a_mantle"],
      objectives: [
        { count: "perks", atLeast: 6 },
        { count: "long_spells:item.focus_archmage", atLeast: 1 },
      ],
      items: { "item.satchel_rare": 2 },
      icon: "item.focus@archmage",
    }),
  ),
  // The golem quests join the Aspectry chapter after the Thaum Core (call 43, D-333).
  defineQuest(
    canopy("aspectry", "a_golem", {
      needs: ["the_thaum_core"],
      objectives: [{ count: "golems", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "te.golem_bench",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_field_tended", {
      needs: ["a_golem"],
      objectives: [{ count: "golem_jobs:harvest", atLeast: 40 }],
      items: { "item.satchel_fine": 1 },
      icon: "te.field_flag",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_carry_line", {
      needs: ["a_golem"],
      objectives: [{ count: "golem_jobs:carry", atLeast: 20 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.golem_core@nectar",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_craft_job", {
      needs: ["a_golem"],
      objectives: [{ count: "golem_jobs:craft", atLeast: 1 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.golem_core@starlight",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_ghost_by_golems", {
      needs: ["a_craft_job"],
      objectives: [{ count: "golem_jobs:build", atLeast: 16 }],
      items: { "item.satchel_fine": 1 },
      icon: "item.golem_body@livingstone",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_program_card", {
      needs: ["a_golem"],
      objectives: [{ count: "programs", atLeast: 1 }],
      items: { "item.satchel_common": 1 },
      icon: "item.program_card",
    }),
  ),
  defineQuest(
    canopy("aspectry", "a_golem_crew", {
      needs: ["a_field_tended", "a_carry_line"],
      objectives: [{ count: "golems", atLeast: 6 }],
      items: { "item.satchel_rare": 1 },
      icon: "item.golem_body@thaumium",
    }),
  ),
  // Canopy's second bud (call 41, D-366): at 8 capstones, a radiant satchel each; its flag opens Starfall.
  defineQuest(
    withFlags(
      canopy("bud", "the_second_bud", {
        needs: ["the_first_bud"],
        objectives: [{ count: "buds", atLeast: 2 }],
        items: { "item.satchel_radiant": 1 },
        icon: "te.azalea.petal3_bud",
      }),
      ["bud.2"],
    ),
  ),
] as const;
