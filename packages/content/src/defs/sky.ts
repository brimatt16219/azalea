import { balance } from "../balance";
import {
  defineBlock,
  defineDriftKind,
  defineItem,
  defineRecipe,
  defineSkyRegion,
  defineTileEntity,
} from "../define";
import { ancientRuins } from "./ancientRuins";
import { emberCrag } from "./emberCrag";
import { silentFoundry } from "./silentFoundry";
import { wisteriaReach } from "./wisteriaReach";
import { overgrownArk } from "./overgrownArk";
import { starwatch } from "./starwatch";
import { frostSpire } from "./frostSpire";
import { duneAtoll } from "./duneAtoll";
import { mushroomHollow } from "./mushroomHollow";

/**
 * v0.5 stage C, Skyward (docs/26-milestone-v0.5-spec.md, 5.5, 5.7 and 5.8,
 * D-162): the sky chart's four regions, the four kinds of drifting island, the
 * sky-boat and its dock, the grappling hook, Atlas's charts and the ore that
 * outcrops and islands carry. Everything here opens with the second Blooming,
 * as Torque does.
 */

const AFTER_HEARTH = { flag: "bloom.2" } as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });

// The chart (5.5, calls 9 to 11): home skies in the middle, three regions around it,
// each next to the other two. The Storm Belt's storms keep the sky-boat out.
export const regions = [
  defineSkyRegion({
    id: "region.home_skies",
    name: "region.home_skies.name",
    text: "region.home_skies.text",
    chart: [0.5, 0.5],
    neighbors: ["region.trade_winds", "region.shallows", "region.storm_belt"],
    drift: [
      { of: "drift.grove", weight: 3 },
      { of: "drift.greenhouse", weight: 1 },
      { of: "drift.outcrop", weight: 1 },
    ],
    catch: {
      rolls: [
        roll("item.heartwood_planks", 1, 3),
        roll("item.rope", 1, 2, 0.5),
        roll("item.wheat_seeds", 1, 2, 0.4),
      ],
    },
    sky: "sky",
  }),
  defineSkyRegion({
    id: "region.trade_winds",
    name: "region.trade_winds.name",
    text: "region.trade_winds.text",
    chart: [0.82, 0.36],
    neighbors: ["region.home_skies", "region.shallows", "region.storm_belt"],
    weather: { "weather.clear": 1.3, "weather.rain": 0.6, "weather.windy": 1.5 },
    drift: [
      { of: "drift.caravan", weight: 3 },
      { of: "drift.outcrop", weight: 1 },
    ],
    catch: {
      rolls: [
        roll("item.sand", 1, 3),
        roll("item.clay", 1, 2, 0.5),
        roll("item.copper_piece", 1, 2, 0.4),
      ],
    },
    sky: "warm",
  }),
  defineSkyRegion({
    id: "region.shallows",
    name: "region.shallows.name",
    text: "region.shallows.text",
    chart: [0.2, 0.3],
    neighbors: ["region.home_skies", "region.trade_winds", "region.storm_belt"],
    weather: { "weather.clear": 0.8, "weather.rain": 1.6 },
    drift: [
      { of: "drift.greenhouse", weight: 3 },
      { of: "drift.grove", weight: 1 },
    ],
    catch: {
      rolls: [
        roll("item.dust", 1, 3),
        roll("item.bait", 1, 2, 0.5),
        roll("item.flax_seeds", 1, 2, 0.4),
      ],
    },
    sky: "water",
  }),
  defineSkyRegion({
    id: "region.storm_belt",
    name: "region.storm_belt.name",
    text: "region.storm_belt.text",
    chart: [0.55, 0.88],
    neighbors: ["region.home_skies", "region.trade_winds", "region.shallows"],
    storms: true,
    weather: { "weather.clear": 0.4, "weather.rain": 1.5, "weather.windy": 2 },
    drift: [
      { of: "drift.outcrop", weight: 3 },
      { of: "drift.caravan", weight: 1 },
    ],
    catch: {
      rolls: [
        roll("item.copper_piece", 1, 3),
        roll("item.iron_piece", 1, 2, 0.5),
        roll("item.dust", 1, 2, 0.4),
      ],
    },
    sky: "stone",
  }),
] as const;

/**
 * Biome islands (5.6, D-149) come one a PR from row 13 on, each with its
 * map, its creatures and its boss.
 */
export const islands = [
  mushroomHollow,
  duneAtoll,
  ancientRuins,
  frostSpire,
  emberCrag,
  silentFoundry,
  wisteriaReach,
  overgrownArk,
  starwatch,
] as const;

// Drifting islands (5.7): small, seeded, and never built on.
export const driftKinds = [
  defineDriftKind({
    id: "drift.grove",
    name: "drift.grove.name",
    text: "drift.grove.text",
    radius: [4, 6],
    ground: "block.grass",
    under: "block.dirt",
    spot: [{ of: "block.clay", weight: 1 }],
    spots: [0, 2],
    // Rare saplings and grafting samples.
    finds: {
      rolls: [
        roll("item.sapling_apple", 1, 1, 0.5),
        roll("item.sapling_cherry", 1, 1, 0.5),
        roll("item.sapling_pear", 1, 1, 0.5),
        roll("item.sapling_claybark", 1, 1, 0.3),
      ],
    },
    chests: [1, 2],
  }),
  defineDriftKind({
    id: "drift.outcrop",
    name: "drift.outcrop.name",
    text: "drift.outcrop.text",
    radius: [4, 7],
    ground: "block.cobblestone",
    under: "block.cobblestone",
    spot: [
      { of: "block.copper_ore", weight: 3 },
      { of: "block.iron_ore", weight: 1 },
    ],
    spots: [6, 10],
    finds: { rolls: [roll("item.copper_piece", 2, 4), roll("item.iron_piece", 1, 3, 0.6)] },
    chests: [0, 1],
  }),
  defineDriftKind({
    id: "drift.greenhouse",
    name: "drift.greenhouse.name",
    text: "drift.greenhouse.text",
    radius: [4, 6],
    ground: "block.grass",
    under: "block.dirt",
    spot: [{ of: "block.glass", weight: 1 }],
    spots: [2, 4],
    // Seeds and flowers of other skies.
    finds: {
      rolls: [
        roll("item.strawberry_seeds", 2, 4, 0.5),
        roll("item.tomato_seeds", 2, 4, 0.5),
        roll("item.pumpkin_seeds", 1, 3, 0.4),
        roll("item.sugar_beet_seeds", 2, 4, 0.4),
        roll("item.marigold_seeds", 1, 3, 0.4),
        roll("item.poppy_seeds", 1, 3, 0.4),
      ],
    },
    chests: [2, 3],
  }),
  defineDriftKind({
    id: "drift.caravan",
    name: "drift.caravan.name",
    text: "drift.caravan.text",
    radius: [3, 5],
    ground: "block.sand",
    under: "block.dirt",
    spot: [{ of: "block.heartwood_planks", weight: 1 }],
    spots: [3, 6],
    // Crates of a caravan that came down.
    finds: {
      rolls: [
        roll("item.sugar", 2, 4, 0.6),
        roll("item.flour", 2, 4, 0.6),
        roll("item.butter", 1, 2, 0.4),
        roll("item.flower_tea", 1, 2, 0.3),
        roll("item.dye_blue", 1, 1, 0.3),
      ],
    },
    chests: [2, 4],
  }),
] as const;

/** Ore set into stone (5.6, 5.7): outcrops carry it, and the islands' seeded veins. */
const ore = (metal: "copper" | "iron" | "skysilver", minTier: number, hardness: number) =>
  defineBlock({
    id: `block.${metal}_ore`,
    name: `block.${metal}_ore.name`,
    solid: true,
    walkableTop: true,
    shape: "cube",
    hardness,
    tool: "pickaxe",
    minTier,
    drops: one(`item.${metal}_chunk`),
    dropsWith: { hammer: one(`item.${metal}_piece`) },
    xp: { skill: "skill.mining", amount: 6 },
    sprite: `block.${metal}_ore`,
    // Iron is a ramp swap of copper's drawing (D-138).
    ...(metal === "copper"
      ? {}
      : {
          faces: { top: `block.copper_ore.top@${metal}`, front: `block.copper_ore.front@${metal}` },
        }),
    tags: ["stone", "ore"],
  });

export const skyBlocks = [
  ore("copper", 2, 3),
  ore("iron", 3, 3.5),
  // Skysilver needs an iron pickaxe (v0.5, 5.6, D-188).
  ore("skysilver", 4, 4.5),
] as const;

export const skyTileEntities = [
  // Set at an island's edge facing open sky (5.5); a boat waits at it.
  defineTileEntity({
    id: "te.sky_dock",
    name: "te.sky_dock.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: { hardness: 1, tool: "any", minTier: 0, drops: one("item.sky_dock") },
    components: [{ kind: "dock", riders: balance.sky.boatRiders }],
    sprite: "te.sky_dock.idle",
    looks: { boat: "te.sky_dock.boat" },
    tags: ["sky"],
  }),
  // An island's waystone (5.6): placed by its map, woken by a touch.
  defineTileEntity({
    id: "te.waystone",
    name: "te.waystone.name",
    footprint: [1, 1],
    blocksMovement: true,
    components: [{ kind: "fixture", role: "waystone" }],
    sprite: "te.waystone.idle",
    looks: { awake: "te.waystone.awake" },
    tags: ["sky"],
  }),
  // The Calling Stones (call 33): stood by the third Blooming. A calling is
  // chosen at any of them, and the first choice at one wakes it (v0.7, 5.1).
  // Nothing breaks them.
  defineTileEntity({
    id: "te.calling_stone",
    name: "te.calling_stone.name",
    footprint: [1, 1],
    blocksMovement: true,
    components: [{ kind: "callingStone" }],
    sprite: "te.calling_stone.idle",
    looks: { awake: "te.calling_stone.awake" },
    tags: ["sky"],
  }),
] as const;

/** A plain item. Names and descriptions follow the id. */
function basic<const Id extends string>(id: Id, sprite: string, maxStack = 99) {
  const key = id.slice("item.".length);
  return {
    id,
    name: `item.${key}.name`,
    description: `item.${key}.desc`,
    maxStack,
    sprite,
    tags: ["sky"],
  };
}

/** The three outer regions Atlas charts (5.5). */
export const CHARTED = ["trade_winds", "shallows", "storm_belt"] as const;

export const skyItems = [
  defineItem({ ...basic("item.sky_dock", "te.sky_dock.idle", 1), places: "te.sky_dock" }),
  defineItem({ ...basic("item.sky_boat", "item.sky_boat", 1), use: { kind: "boat" } }),
  defineItem({
    ...basic("item.grappling_hook", "item.grappling_hook", 1),
    use: { kind: "grapple", range: balance.traversal.grapple },
  }),
  ...CHARTED.map((region) =>
    defineItem({
      ...basic(`item.chart_${region}`, "item.chart", 1),
      use: { kind: "chart", region: `region.${region}` },
    }),
  ),
] as const;

const workbench = <const Id extends string>(
  id: Id,
  from: readonly (readonly [string, number])[],
  makes: string,
) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, count]) => ({ ref: { item }, count })),
    outputs: [{ item: makes, count: 1 }],
    timeSec: 2,
    requires: AFTER_HEARTH,
    xp: { skill: "skill.engineering", amount: 6 },
  });

// The first dock and boat are made at home: Atlas comes only once an island is found (D-162).
export const skyRecipes = [
  workbench(
    "recipe.sky_dock",
    [
      ["item.heartwood_planks", 12],
      ["item.rope", 6],
      ["item.iron_ingot", 2],
    ],
    "item.sky_dock",
  ),
  workbench(
    "recipe.sky_boat",
    [
      ["item.heartwood_planks", 16],
      ["item.linen", 4],
      ["item.rope", 8],
      ["item.copper_gear", 2],
    ],
    "item.sky_boat",
  ),
] as const;
