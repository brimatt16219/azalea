/**
 * Logistics (docs/27-milestone-v0.6-spec.md, 5.4, call 22): item ducts, the
 * filter duct and the extractor. Ducts lie flat and are walked over, as
 * cables and track are. Pipes and valves share the fluid of the tanks beside
 * them, and a pump fills them from water.
 */
import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef } from "../schema";

/** Tags as plain strings, so the item list keeps its wide type. */
const TAGS: readonly string[] = ["logistics"];
const AFTER_GALE = { flag: "bloom.3" } as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

const breakable = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

function flat<const Name extends string>(name: Name, component: ComponentDef, sprite: string) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    breakable: breakable(`item.${name}`),
    components: [component],
    sprite,
    tags: [...TAGS],
  });
}

const L = balance.logistics;
const T = balance.torque;

/** A Torque arm (5.3): a consumer that always draws while its network turns. */
function arm<const Name extends string>(
  name: Name,
  does: "deploy" | "harvest" | "craft",
  rate: number,
  more: { sprite: string; working: string; faces?: true; slots: number; reach?: number },
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...breakable(`item.${name}`), requiresEmpty: true },
    components: [
      { kind: "networkNode", network: "network.torque", role: "consumer", rate },
      ...(more.slots > 0 ? [{ kind: "container" as const, slots: more.slots }] : []),
      { kind: "arm", does, ...(more.reach ? { reach: more.reach } : {}) },
    ],
    ...(more.faces ? { faces: true } : {}),
    sprite: more.sprite,
    looks: { working: more.working },
    tags: [...TAGS, "torque"],
  });
}

export const logisticsTileEntities = [
  arm("deployer", "deploy", T.sink.deployer, {
    sprite: "te.press.idle@deployer",
    working: "te.press.working@deployer",
    faces: true,
    slots: 1,
  }),
  arm("harvester_arm", "harvest", T.sink.harvester, {
    sprite: "te.auto_hammer.idle@harvester",
    working: "te.auto_hammer.working@harvester",
    faces: true,
    slots: 0,
    reach: T.harvesterReach,
  }),
  arm("mech_crafter", "craft", T.sink.crafter, {
    sprite: "te.workbench.idle@crafter",
    working: "te.workbench.idle@crafter",
    slots: T.crafterSlots,
  }),
  flat("fluid_pipe", { kind: "pipe" }, "te.cable@pipe"),
  defineTileEntity({
    id: "te.valve",
    name: "te.valve.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: breakable("item.valve"),
    components: [
      { kind: "pipe", valve: true },
      // A signal opens it on its rise and shuts it on its fall (D-218).
      { kind: "signal", role: "actuator", acts: "valve" },
    ],
    sprite: "te.cable@valve",
    looks: { shut: "te.cable@valve_shut" },
    tags: [...TAGS],
  }),
  defineTileEntity({
    id: "te.fluid_tank",
    name: "te.fluid_tank.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...breakable("item.fluid_tank"), requiresEmpty: true },
    components: [{ kind: "tank", capacityMb: L.tankMb, accepts: ["fluid.water", "fluid.brine"] }],
    sprite: "te.capacitor@tank",
    tags: [...TAGS],
  }),
  defineTileEntity({
    id: "te.pump",
    name: "te.pump.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: breakable("item.pump"),
    components: [
      { kind: "networkNode", network: "network.spark", role: "consumer", rate: L.pumpSpark },
      { kind: "pump", mbPerSec: L.pumpMbPerSec },
    ],
    sprite: "te.dynamo.idle@pump",
    looks: { working: "te.dynamo.working@pump" },
    tags: [...TAGS, "spark"],
  }),
  flat("item_duct", { kind: "duct" }, "te.cable@duct"),
  flat("filter_duct", { kind: "duct", filter: true }, "te.cable@duct_filter"),
  defineTileEntity({
    id: "te.extractor",
    name: "te.extractor.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: breakable("item.extractor"),
    components: [{ kind: "extractor" }],
    faces: true,
    sprite: "te.funnel.s@extractor",
    looks: {
      n: "te.funnel.n@extractor",
      e: "te.funnel.e@extractor",
      s: "te.funnel.s@extractor",
      w: "te.funnel.w@extractor",
    },
    tags: [...TAGS],
  }),
] as const;

const PLACED = [
  ["deployer", "te.press.idle@deployer"],
  ["harvester_arm", "te.auto_hammer.idle@harvester"],
  ["mech_crafter", "te.workbench.idle@crafter"],
  ["fluid_pipe", "te.cable@pipe"],
  ["valve", "te.cable@valve"],
  ["fluid_tank", "te.capacitor@tank"],
  ["pump", "te.dynamo.idle@pump"],
  ["item_duct", "te.cable@duct"],
  ["filter_duct", "te.cable@duct_filter"],
  ["extractor", "te.funnel.s@extractor"],
] as const;

export const logisticsItems = PLACED.map(([name, sprite]) =>
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    maxStack: 99,
    sprite,
    tags: [...TAGS],
    places: `te.${name}`,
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
    inputs: from.map(([item, n]) => ({ ref: { item }, count: n })),
    outputs: [{ item: makes, count }],
    timeSec: 2,
    requires: AFTER_GALE,
    xp: { skill: "skill.engineering", amount: 4 },
  });

export const logisticsRecipes = [
  workbench(
    "recipe.item_duct",
    [
      ["item.copper_ingot", 1],
      ["item.glass", 1],
    ],
    "item.item_duct",
    balance.logistics.ductsPerCraft,
  ),
  // The spec's paper is linen: the island makes no paper (D-215).
  workbench(
    "recipe.filter_duct",
    [
      ["item.item_duct", 1],
      ["item.linen", 1],
    ],
    "item.filter_duct",
  ),
  workbench(
    "recipe.fluid_pipe",
    [
      ["item.copper_ingot", 1],
      ["item.glass", 1],
    ],
    "item.fluid_pipe",
    balance.logistics.ductsPerCraft,
  ),
  // The spec's lever is a gear: the island makes no lever (D-216).
  workbench(
    "recipe.valve",
    [
      ["item.fluid_pipe", 1],
      ["item.copper_gear", 1],
    ],
    "item.valve",
  ),
  workbench(
    "recipe.fluid_tank",
    [
      ["item.glass", 4],
      ["item.steel_ingot", 2],
    ],
    "item.fluid_tank",
  ),
  workbench(
    "recipe.pump",
    [
      ["item.steel_ingot", 2],
      ["item.fluid_pipe", 1],
    ],
    "item.pump",
  ),
  workbench(
    "recipe.deployer",
    [
      ["item.steel_ingot", 2],
      ["item.copper_gear", 2],
      ["item.funnel", 1],
    ],
    "item.deployer",
  ),
  workbench(
    "recipe.harvester_arm",
    [
      ["item.steel_ingot", 2],
      ["item.copper_gear", 2],
      ["item.iron_ingot", 1],
    ],
    "item.harvester_arm",
  ),
  workbench(
    "recipe.mech_crafter",
    [
      ["item.steel_ingot", 4],
      ["item.copper_gear", 4],
      ["item.conductive_alloy", 1],
    ],
    "item.mech_crafter",
  ),
  workbench(
    "recipe.extractor",
    [
      ["item.copper_ingot", 2],
      ["item.funnel", 1],
    ],
    "item.extractor",
  ),
] as const;
