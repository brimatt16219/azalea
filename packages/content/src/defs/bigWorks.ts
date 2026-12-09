import { balance } from "../balance";
import { defineBlock, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef, PatternDef } from "../schema";
import { SPARK } from "./spark";

/**
 * v0.6 stage F, big works (docs/27-milestone-v0.6-spec.md, 5.6, 6.6, D-223):
 * the Steam Turbine and the Storm Engine, two multiblocks on D-077's engine
 * whose controllers are Spark generators. Forming and unforming never break
 * or spill anything; a turbine only stops turning.
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });
const T = balance.turbine;
const S = balance.stormEngine;

/** Metal pieces: any tool picks them up, and they give themselves back. */
const metal = (item: string) => ({
  hardness: 2,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});
const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

function basic<const Id extends string>(id: Id, sprite: string, tags: readonly string[] = []) {
  const key = id.slice("item.".length);
  return {
    id,
    name: `item.${key}.name`,
    description: `item.${key}.desc`,
    maxStack: 99,
    sprite,
    tags: [...tags],
  };
}

function block<const Name extends string>(name: Name, faces: { top: string; front: string }) {
  return defineBlock({
    ...cube,
    id: `block.${name}`,
    name: `block.${name}.name`,
    hardness: 3,
    tool: "pickaxe",
    drops: one(`item.${name}`),
    sprite: faces.top,
    faces,
    tags: ["metal"],
  });
}

export const bigWorksBlocks = [
  block("steel_plating", {
    top: "block.iron_block.top@steel",
    front: "block.iron_block.front@steel",
  }),
  block("skysilver_frame", {
    top: "block.foundry_brick.top@skysilver",
    front: "block.foundry_brick.front@skysilver",
  }),
  block("stormglass_coil", {
    top: "block.glass_window.top@storm",
    front: "block.glass_window.front@storm",
  }),
  block("storm_heart", {
    top: "block.iron_block.top@heart",
    front: "block.iron_block.front@heart",
  }),
];

function piece<const Name extends string>(
  name: Name,
  components: ComponentDef[],
  sprite: string,
  looks?: Record<string, string>,
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: metal(`item.${name}`),
    components,
    sprite,
    ...(looks ? { looks } : {}),
    tags: ["spark"],
  });
}

export const bigWorksTileEntities = [
  // The turbine's controller stands at the end of its shaft and gives its Spark.
  piece(
    "steam_turbine",
    [
      { kind: "multiblockController", pattern: "pattern.steam_turbine" },
      { kind: "networkNode", network: SPARK, role: "producer", rate: T.sp, drive: "steam" },
    ],
    "te.dynamo.idle@turbine",
    { formed: "te.dynamo.working@turbine" },
  ),
  piece("turbine_shaft", [], "te.shaft.idle@steel"),
  // Fuel burns in it as in a stirling, or magma piped from a crucible keeps it hot.
  piece(
    "turbine_firebox",
    [
      { kind: "container", slots: 1, filter: ["fuel"] },
      { kind: "tank", capacityMb: T.magmaMb, accepts: ["fluid.magma"] },
    ],
    "te.stirling.idle@firebox",
  ),
  // The boiler's water comes in by pipe.
  piece(
    "boiler_inlet",
    [{ kind: "tank", capacityMb: T.waterMb, accepts: ["fluid.water"] }],
    "te.capacitor@tank",
  ),
  piece(
    "storm_engine",
    [
      { kind: "multiblockController", pattern: "pattern.storm_engine" },
      { kind: "networkNode", network: SPARK, role: "producer", rate: S.sp, drive: "storm" },
    ],
    "te.dynamo.idle@storm",
    { formed: "te.dynamo.working@storm" },
  ),
  piece("storm_rod", [], "te.lightning_rod.idle"),
] as const;

/**
 * The Steam Turbine (5.6): the controller and four shaft pieces in a line,
 * then a boiler of 3 by 3 by 2 steel plating behind them with its firebox on
 * one side and its water inlet on the other. Checked in all four turns.
 */
const boiler = [-1, 0, 1].flatMap((dx) =>
  [-7, -6, -5].flatMap((dy) => [0, 1].map((dz) => ({ dx, dy, dz }))),
);
const turbinePattern: PatternDef = {
  id: "pattern.steam_turbine",
  controller: "te.steam_turbine",
  rotates: true,
  cells: [
    ...[-1, -2, -3, -4].map((dy) => ({ dx: 0, dy, dz: 0, tileEntity: "te.turbine_shaft" })),
    ...boiler.map(({ dx, dy, dz }) =>
      dz === 0 && dy === -6 && dx !== 0
        ? { dx, dy, dz, tileEntity: dx > 0 ? "te.turbine_firebox" : "te.boiler_inlet" }
        : { dx, dy, dz, block: "block.steel_plating" },
    ),
  ],
};

/**
 * The Storm Engine (5.6): 5 by 5 by 4 with the controller in the middle of
 * its south face. A skysilver frame along every edge and over the floor and
 * the roof, stormglass coils on its four sides, the Storm Heart in the middle
 * with room around it, and a storm rod on the roof.
 */
const SIDE = [-2, -1, 0, 1, 2];
const stormCells: PatternDef["cells"] = [];
for (let dz = 0; dz <= 3; dz++) {
  for (const dx of SIDE) {
    for (const dy of SIDE.map((one) => one - 2)) {
      if (dx === 0 && dy === 0 && dz === 0) continue;
      const edgeX = dx === -2 || dx === 2;
      const edgeY = dy === -4 || dy === 0;
      if (dz === 0 || dz === 3 || (edgeX && edgeY)) {
        stormCells.push({ dx, dy, dz, block: "block.skysilver_frame" });
      } else if (edgeX || edgeY) {
        stormCells.push({ dx, dy, dz, block: "block.stormglass_coil" });
      } else if (dx === 0 && dy === -2 && dz === 1) {
        stormCells.push({ dx, dy, dz, block: "block.storm_heart" });
      } else {
        stormCells.push({ dx, dy, dz, empty: true });
      }
    }
  }
}
stormCells.push({ dx: 0, dy: -2, dz: 4, tileEntity: "te.storm_rod" });
const stormPattern: PatternDef = {
  id: "pattern.storm_engine",
  controller: "te.storm_engine",
  rotates: true,
  cells: stormCells,
};

export const bigWorksPatterns: readonly PatternDef[] = [turbinePattern, stormPattern];

const PLACED: readonly (readonly [string, string, string])[] = [
  ["steel_plating", "block.iron_block.top@steel", "block"],
  ["skysilver_frame", "block.foundry_brick.top@skysilver", "block"],
  ["stormglass_coil", "block.glass_window.top@storm", "block"],
  ["storm_heart", "block.iron_block.top@heart", "block"],
  ["steam_turbine", "te.dynamo.idle@turbine", "te"],
  ["turbine_shaft", "te.shaft.idle@steel", "te"],
  ["turbine_firebox", "te.stirling.idle@firebox", "te"],
  ["boiler_inlet", "te.capacitor@tank", "te"],
  ["storm_engine", "te.dynamo.idle@storm", "te"],
  ["storm_rod", "te.lightning_rod.idle", "te"],
];

export const bigWorksItems = PLACED.map(([name, sprite, kind]) =>
  defineItem({
    ...basic(`item.${name}`, sprite, ["spark"]),
    places: `${kind === "block" ? "block" : "te"}.${name}`,
  }),
);

const workbench = <const Id extends string>(
  id: Id,
  from: readonly (readonly [string, number])[],
  makes: string,
  count = 1,
) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, n]) => input(item, n)),
    outputs: [{ item: makes, count }],
    timeSec: 3,
    requires: AFTER_GALE,
    xp: { skill: "skill.engineering", amount: 6 },
  });

export const bigWorksRecipes = [
  workbench("recipe.steel_plating", [["item.steel_ingot", 1]], "item.steel_plating", 2),
  workbench(
    "recipe.turbine_shaft",
    [
      ["item.steel_plating", 2],
      ["item.copper_ingot", 2],
    ],
    "item.turbine_shaft",
  ),
  workbench(
    "recipe.turbine_firebox",
    [
      ["item.steel_plating", 4],
      ["item.furnace", 1],
    ],
    "item.turbine_firebox",
  ),
  workbench(
    "recipe.boiler_inlet",
    [
      ["item.steel_plating", 2],
      ["item.fluid_tank", 1],
    ],
    "item.boiler_inlet",
  ),
  workbench(
    "recipe.steam_turbine",
    [
      ["item.steel_plating", 4],
      ["item.dynamo", 1],
      ["item.conductive_alloy", 4],
    ],
    "item.steam_turbine",
  ),
  workbench("recipe.skysilver_frame", [["item.skysilver_ingot", 1]], "item.skysilver_frame", 4),
  workbench(
    "recipe.stormglass_coil",
    [
      ["item.stormglass", 1],
      ["item.conductive_alloy", 1],
    ],
    "item.stormglass_coil",
    2,
  ),
  // The Overseer's Cog and the Tender's brass from the Silent Foundry (5.6, 5.8, D-224).
  workbench(
    "recipe.storm_heart",
    [
      ["item.skysilver_block", 1],
      ["item.stormglass", 4],
      ["item.conductive_alloy", 4],
      ["item.overseers_cog", 1],
      ["item.tenders_brass", 4],
    ],
    "item.storm_heart",
  ),
  workbench(
    "recipe.storm_rod",
    [
      ["item.skysilver_ingot", 2],
      ["item.stormglass", 1],
    ],
    "item.storm_rod",
  ),
  workbench(
    "recipe.storm_engine",
    [
      ["item.skysilver_frame", 4],
      ["item.conductive_alloy", 8],
      ["item.iron_capacitor", 1],
    ],
    "item.storm_engine",
  ),
];
