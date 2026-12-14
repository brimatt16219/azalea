import { heartcraftBlocks } from "./heartcraft";
import { stargazingBlocks } from "./stargazing";
import { starlightBlocks } from "./starlight";
import { charmBlocks } from "./charms";
import { festivalBlocks } from "./festivals";
import { riteBlocks } from "./rites";
import { defineBlock } from "../define";
import { fieldsBlocks } from "./fields";
import { homeBlocks } from "./home";
import { dungeonBlocks } from "./dungeons";
import { mosswoodBlocks } from "./mosswood";
import { ruinsBlocks } from "./ancientRuins";
import { emberBlocks } from "./emberCrag";
import { silentBlocks } from "./silentFoundry";
import { reachBlocks } from "./wisteriaReach";
import { arkBlocks } from "./overgrownArk";
import { starwatchBlocks } from "./starwatch";
import { roostBlocks } from "./galeRoost";
import { frostBlocks } from "./frostSpire";
import { duneBlocks } from "./duneAtoll";
import { hollowBlocks } from "./mushroomHollow";
import { bigWorksBlocks } from "./bigWorks";
import { foundryBlocks } from "./foundry";
import { florabindingBlocks } from "./florabinding";
import { sparkMachineBlocks } from "./sparkMachines";
import { worksBlocks } from "./works";
import { skyBlocks } from "./sky";

/** The usual shape of a block: a full cube you can stand on. */
const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

/** How long empty farmland lasts before it settles back into dirt. */
const FARMLAND_IDLE_SEC = 300;

/**
 * The leaves of a resource tree (5.1), plain and ripe. They do not fade when
 * the trunk is gone (no `leaves` tag). Plain leaves ripen by themselves, and
 * ripe ones are picked, not broken: they give the tree's material and turn
 * plain again. Broken, either kind gives leaves and now and then the grafted sapling.
 */
function resourceLeaves<const Tree extends string>(
  tree: Tree,
  material: string,
  min: number,
  max: number,
) {
  const base = () => ({
    ...cube,
    hardness: 0.3,
    tool: "any" as const,
    drops: {
      rolls: [
        { item: "item.leaves", min: 1, max: 1, chance: 1 },
        { item: `item.sapling_${tree}`, min: 1, max: 1, chance: 0.1, pity: 8 },
      ],
    },
    xp: { skill: "skill.foraging", amount: 1 },
    // Leaves have holes, so what is behind them shows (D-068).
    cutout: true,
    sways: true,
    tags: ["resource_leaves"],
  });
  return [
    defineBlock({
      ...base(),
      id: `block.${tree}_leaves` as const,
      name: `block.${tree}_leaves.name`,
      sprite: `block.${tree}_leaves`,
      becomes: { ripe: { block: `block.${tree}_leaves_ripe`, minSec: 240, maxSec: 360 } },
    }),
    defineBlock({
      ...base(),
      id: `block.${tree}_leaves_ripe` as const,
      name: `block.${tree}_leaves_ripe.name`,
      sprite: `block.${tree}_leaves_ripe`,
      harvest: {
        loot: { rolls: [{ item: material, min, max, chance: 1 }] },
        becomes: `block.${tree}_leaves`,
        xp: { skill: "skill.foraging", amount: 3 },
      },
    }),
  ] as const;
}

/**
 * A material packed tight (5.1): nine of the tier below make one, and one
 * gives the nine back. Twice and four times as hard as the loose material.
 */
function compressed<const Material extends string>(
  material: Material,
  hardness: number,
  tool: "pickaxe" | "shovel",
) {
  const tier = <const Tier extends 1 | 2>(n: Tier) =>
    defineBlock({
      ...cube,
      id: `block.${material}_x${n}` as const,
      name: `block.${material}_x${n}.name`,
      hardness: hardness * 2 ** n,
      tool,
      drops: one(`item.${material}_x${n}`),
      sprite: `block.${material}_x${n}`,
      // One drawing for the top and the sides.
      faces: { front: `block.${material}_x${n}.top` },
      tags: ["compressed"],
    });
  return [tier(1), tier(2)] as const;
}

/** v0.1 blocks (docs/20-milestone-v0.1-spec.md, 5.1). */
export const blocks = [
  defineBlock({
    ...cube,
    id: "block.grass",
    name: "block.grass.name",
    hardness: 0.6,
    tool: "shovel",
    drops: one("item.dirt"),
    silken: "item.grass",
    sprite: "block.grass",
    topVariants: 3,
    tags: ["soil", "grass"],
    becomes: { hoe: "block.farmland" },
    sprouts: "te.tall_grass",
  }),
  defineBlock({
    ...cube,
    id: "block.dirt",
    name: "block.dirt.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.dirt",
    tags: ["soil"],
    becomes: { hoe: "block.farmland", spread: "block.grass" },
  }),
  defineBlock({
    ...cube,
    id: "block.farmland",
    name: "block.farmland.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.farmland",
    faces: { front: "block.dirt.front" },
    tags: ["farmland"],
    becomes: {
      water: "block.farmland_wet",
      idle: { block: "block.dirt", sec: FARMLAND_IDLE_SEC },
    },
  }),
  defineBlock({
    ...cube,
    id: "block.farmland_wet",
    name: "block.farmland_wet.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dirt"),
    sprite: "block.farmland_wet",
    faces: { front: "block.dirt.front" },
    tags: ["farmland", "wet"],
    becomes: {
      dry: "block.farmland",
      idle: { block: "block.dirt", sec: FARMLAND_IDLE_SEC },
    },
  }),
  // Rich soil from the compost heap (v0.8, 5.6, call 34): tilled, it never settles back.
  defineBlock({
    ...cube,
    id: "block.rich_soil",
    name: "block.rich_soil.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.rich_soil"),
    sprite: "block.dirt",
    faces: { top: "block.dirt.top@rich", front: "block.dirt.front@rich" },
    tags: ["soil", "rich"],
    becomes: { hoe: "block.rich_farmland" },
  }),
  defineBlock({
    ...cube,
    id: "block.rich_farmland",
    name: "block.rich_farmland.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.rich_soil"),
    sprite: "block.farmland",
    faces: { top: "block.farmland.top@rich", front: "block.dirt.front@rich" },
    tags: ["farmland", "rich"],
    becomes: { water: "block.rich_farmland_wet" },
  }),
  defineBlock({
    ...cube,
    id: "block.rich_farmland_wet",
    name: "block.rich_farmland_wet.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.rich_soil"),
    sprite: "block.farmland_wet",
    faces: { top: "block.farmland_wet.top@rich", front: "block.dirt.front@rich" },
    tags: ["farmland", "wet", "rich"],
    becomes: { dry: "block.rich_farmland" },
  }),
  defineBlock({
    ...cube,
    id: "block.heartwood_log",
    name: "block.heartwood_log.name",
    hardness: 2,
    tool: "axe",
    drops: one("item.heartwood_log"),
    xp: { skill: "skill.foraging", amount: 6 },
    sprite: "block.heartwood_log",
    tags: ["log", "wood"],
  }),
  defineBlock({
    ...cube,
    id: "block.heartwood_leaves",
    name: "block.heartwood_leaves.name",
    hardness: 0.3,
    tool: "any",
    drops: {
      rolls: [
        { item: "item.leaves", min: 1, max: 1, chance: 1 },
        { item: "item.twig", min: 1, max: 1, chance: 0.25 },
        // Sure after 10 misses, so every tree gives at least one sapling (D-045).
        { item: "item.sapling", min: 1, max: 1, chance: 0.12, pity: 10 },
        // Now and then a silk moth was sleeping in there (5.6).
        { item: "item.silk_moth_cocoon", min: 1, max: 1, chance: 0.02, pity: 60 },
      ],
    },
    xp: { skill: "skill.foraging", amount: 1 },
    sprite: "block.heartwood_leaves",
    cutout: true,
    sways: true,
    topVariants: 2,
    tags: ["leaves"],
  }),
  defineBlock({
    ...cube,
    id: "block.heartwood_planks",
    name: "block.heartwood_planks.name",
    hardness: 1.5,
    tool: "axe",
    drops: one("item.heartwood_planks"),
    sprite: "block.heartwood_planks",
    tags: ["wood"],
  }),
  defineBlock({
    ...cube,
    id: "block.plank_slab",
    name: "block.plank_slab.name",
    shape: "slab",
    hardness: 1,
    tool: "axe",
    drops: one("item.plank_slab"),
    sprite: "block.plank_slab",
    tags: ["wood"],
  }),
  // v0.2 stage B, the stone chain (docs/23-milestone-v0.2-spec.md, 5.1).
  // A hammer crushes each one into the next: cobblestone, gravel, sand, dust.
  defineBlock({
    ...cube,
    id: "block.cobblestone",
    name: "block.cobblestone.name",
    hardness: 2.5,
    tool: "pickaxe",
    drops: one("item.cobblestone"),
    dropsWith: { hammer: one("item.gravel") },
    xp: { skill: "skill.mining", amount: 4 },
    sprite: "block.cobblestone",
    tags: ["stone"],
  }),
  defineBlock({
    ...cube,
    id: "block.gravel",
    name: "block.gravel.name",
    hardness: 0.8,
    tool: "shovel",
    drops: one("item.gravel"),
    dropsWith: { hammer: one("item.sand") },
    sprite: "block.gravel",
    tags: [],
  }),
  defineBlock({
    ...cube,
    id: "block.sand",
    name: "block.sand.name",
    hardness: 0.6,
    tool: "shovel",
    drops: one("item.sand"),
    dropsWith: { hammer: one("item.dust") },
    sprite: "block.sand",
    tags: ["sand"],
  }),
  defineBlock({
    ...cube,
    id: "block.dust",
    name: "block.dust.name",
    hardness: 0.5,
    tool: "shovel",
    drops: one("item.dust"),
    sprite: "block.dust",
    tags: [],
  }),
  // v0.2 stage B, water and fire (5.1).
  defineBlock({
    ...cube,
    id: "block.clay",
    name: "block.clay.name",
    hardness: 0.8,
    tool: "shovel",
    drops: { rolls: [{ item: "item.clay", min: 4, max: 4, chance: 1 }] },
    sprite: "block.clay",
    tags: [],
  }),
  defineBlock({
    ...cube,
    id: "block.bricks",
    name: "block.bricks.name",
    hardness: 3,
    tool: "pickaxe",
    drops: one("item.bricks"),
    sprite: "block.bricks",
    tags: ["stone"],
  }),
  defineBlock({
    ...cube,
    id: "block.glass",
    name: "block.glass.name",
    hardness: 0.5,
    tool: "any",
    drops: one("item.glass"),
    sprite: "block.glass",
    clear: true,
    // A room roofed with it is a greenhouse (6.4).
    tags: ["glass"],
  }),
  // v0.5 (5.1, D-189): Tansy's colored glass, ramp swaps of the plain pane, and her framed window.
  ...(["rose", "leaf", "amber", "sea"] as const).map((color) =>
    defineBlock({
      ...cube,
      id: `block.glass_${color}`,
      name: `block.glass_${color}.name`,
      hardness: 0.5,
      tool: "any",
      drops: one(`item.glass_${color}`),
      sprite: "block.glass",
      faces: { top: `block.glass.top@${color}`, front: `block.glass.front@${color}` },
      clear: true,
      tags: ["glass"],
    }),
  ),
  defineBlock({
    ...cube,
    id: "block.glass_window",
    name: "block.glass_window.name",
    hardness: 0.8,
    tool: "any",
    drops: one("item.glass_window"),
    sprite: "block.glass_window",
    clear: true,
    tags: ["glass"],
  }),
  // v0.2 stage B, shapes (5.1). Their movement rules are in 6.2.
  defineBlock({
    ...cube,
    id: "block.cobble_slab",
    name: "block.cobble_slab.name",
    shape: "slab",
    hardness: 1.5,
    tool: "pickaxe",
    drops: one("item.cobble_slab"),
    sprite: "block.cobble_slab",
    faces: { top: "block.cobblestone.top" },
    tags: ["stone"],
  }),
  defineBlock({
    ...cube,
    id: "block.brick_slab",
    name: "block.brick_slab.name",
    shape: "slab",
    hardness: 2,
    tool: "pickaxe",
    drops: one("item.brick_slab"),
    sprite: "block.brick_slab",
    faces: { top: "block.bricks.top" },
    tags: ["stone"],
  }),
  // Stairs stand like a slab from every side, and are drawn as steps facing one way: a
  // low tread and a high back, with the top and front of the block they are made of (issue #244).
  defineBlock({
    ...cube,
    id: "block.plank_stairs",
    name: "block.plank_stairs.name",
    shape: "stairs",
    rotates: true,
    hardness: 1.5,
    tool: "axe",
    drops: one("item.plank_stairs"),
    sprite: "block.plank_stairs",
    faces: { top: "block.heartwood_planks.top", front: "block.heartwood_planks.front" },
    tags: ["wood"],
  }),
  defineBlock({
    ...cube,
    id: "block.cobble_stairs",
    name: "block.cobble_stairs.name",
    shape: "stairs",
    rotates: true,
    hardness: 2.5,
    tool: "pickaxe",
    drops: one("item.cobble_stairs"),
    sprite: "block.cobble_stairs",
    faces: { top: "block.cobblestone.top", front: "block.cobblestone.front" },
    tags: ["stone"],
  }),
  // A ladder cell is air that can be stood in.
  defineBlock({
    id: "block.ladder",
    name: "block.ladder.name",
    shape: "ladder",
    rotates: true,
    solid: false,
    walkableTop: false,
    minTier: 0,
    hardness: 0.4,
    tool: "axe",
    drops: one("item.ladder"),
    sprite: "shape.ladder",
    tags: ["wood"],
  }),
  // Blocks the way, and nothing stands on it.
  defineBlock({
    id: "block.plank_fence",
    name: "block.plank_fence.name",
    shape: "fence",
    solid: true,
    walkableTop: false,
    minTier: 0,
    hardness: 1,
    tool: "axe",
    drops: one("item.plank_fence"),
    sprite: "shape.plank_fence",
    tags: ["wood"],
  }),
  // Still water (D-054). It arrives with the pond of a land plot, and nobody carries it.
  defineBlock({
    id: "block.water",
    name: "block.water.name",
    shape: "liquid",
    solid: false,
    walkableTop: false,
    minTier: 0,
    hardness: 0,
    tool: "any",
    drops: { rolls: [] },
    unbreakable: true,
    sprite: "block.water",
    seeThrough: 0.78,
    tags: ["water"],
  }),
  defineBlock({
    ...cube,
    id: "block.bedrock_root",
    name: "block.bedrock_root.name",
    hardness: 0,
    tool: "any",
    drops: { rolls: [] },
    unbreakable: true,
    sprite: "block.bedrock_root",
    tags: [],
  }),
  // v0.2 stage D, the orchard (5.1).
  ...resourceLeaves("claybark", "item.clay", 1, 2),
  ...resourceLeaves("flintthorn", "item.flint", 1, 1),
  ...resourceLeaves("sandwillow", "item.sand", 1, 2),
  // v0.2 stage D, compressed blocks (5.1). Tier 2 cobblestone is the furnace core of v0.3.
  ...compressed("cobblestone", 2.5, "pickaxe"),
  ...compressed("dirt", 0.5, "shovel"),
  ...compressed("gravel", 0.8, "shovel"),
  ...compressed("sand", 0.6, "shovel"),
  ...compressed("dust", 0.5, "shovel"),
  ...foundryBlocks,
  ...bigWorksBlocks,
  ...sparkMachineBlocks,
  ...dungeonBlocks,
  ...mosswoodBlocks,
  ...hollowBlocks,
  ...duneBlocks,
  ...ruinsBlocks,
  ...florabindingBlocks,
  ...frostBlocks,
  ...emberBlocks,
  ...roostBlocks,
  ...silentBlocks,
  ...reachBlocks,
  ...arkBlocks,
  ...starwatchBlocks,
  ...heartcraftBlocks,
  ...stargazingBlocks,
  ...starlightBlocks,
  ...charmBlocks,
  ...festivalBlocks,
  ...riteBlocks,
  // v0.3 stage B, Fields in Season.
  ...fieldsBlocks,
  // v0.4 stage E, Home.
  ...homeBlocks,
  // v0.5 stage B, Works and Rails.
  ...worksBlocks,
  ...skyBlocks,
] as const;
