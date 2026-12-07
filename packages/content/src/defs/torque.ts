import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef } from "../schema";
import { METALS, moltenOf, oreRoll } from "./forge";

/**
 * v0.5 stage A, Torque (docs/26-milestone-v0.5-spec.md, 5.2 and D-154): the
 * first network of engine 4. Sources, conduits, a store and machines are tile
 * entities with a `networkNode` on `network.torque`, joined to the torque
 * pieces on their four sides. Belts, funnels and splitters face the way their
 * player faced. Everything here opens with the second Blooming.
 */

const AFTER_HEARTH = { flag: "bloom.2" } as const;
const ENGINEERING = (amount: number) => ({ skill: "skill.engineering", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];

/** A plain stackable item. Names and descriptions follow the id. */
function basic<const Id extends string>(id: Id, sprite: string = id, tags: readonly string[] = []) {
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

/** Wood and metal pieces: any tool picks them up, and they give themselves back. */
const machine = (item: string, requiresEmpty = false) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
  ...(requiresEmpty ? { requiresEmpty: true } : {}),
});

const NETWORK = "network.torque";
const { source, sink } = balance.torque;
const node = (
  role: "producer" | "consumer" | "storage" | "conduit",
  more: { rate?: number; capacity?: number; drive?: "crank" | "sails" | "water" } = {},
): ComponentDef => ({ kind: "networkNode", network: NETWORK, role, ...more });

/** A Torque piece with no slots: a source, a conduit or the flywheel. */
function piece<const Name extends string>(
  name: Name,
  components: ComponentDef[],
  opts: { working?: boolean; tags?: string[] } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: machine(`item.${name}`),
    components,
    sprite: `te.${name}.idle`,
    ...(opts.working ? { looks: { working: `te.${name}.working` } } : {}),
    tags: opts.tags ?? ["torque"],
  });
}

/** A machine on the network: an auto processor (D-056) that draws Torque while it runs. */
function powered<const Name extends string>(
  name: Name,
  station: string,
  slots: { inSlots: number; outSlots: number },
  tu: number,
  more: { needsWater?: true } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: machine(`item.${name}`, true),
    components: [
      { kind: "processor", station, auto: slots, ...more },
      node("consumer", { rate: tu }),
    ],
    sprite: `te.${name}.idle`,
    looks: { working: `te.${name}.working` },
    tags: ["torque"],
  });
}

/**
 * A belt piece, a funnel or a splitter: it takes the way its player faces, and
 * is a conduit too, moving at the share of the network it is joined to (6.2).
 */
function faced<const Name extends string>(
  name: Name,
  component: ComponentDef,
  looks: Record<"n" | "e" | "s" | "w", string>,
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    // Players and drops ride a belt (6.2), so it is walked on.
    blocksMovement: false,
    breakable: machine(`item.${name}`, true),
    components: [component, node("conduit")],
    faces: true,
    sprite: looks.s,
    looks,
    tags: ["torque"],
  });
}

export const torqueTileEntities = [
  piece("hand_crank", [node("producer", { rate: source.crank, drive: "crank" })], {
    working: true,
  }),
  piece("windmill_bearing", [node("producer", { rate: source.sail, drive: "sails" })], {
    working: true,
  }),
  // Sails join a bearing by touching it or another sail joined to it (5.2).
  piece("sail", [], { tags: ["sail"] }),
  piece("waterwheel", [node("producer", { rate: source.waterwheel, drive: "water" })], {
    working: true,
  }),
  piece("shaft", [node("conduit")], { working: true }),
  piece("gearbox", [node("conduit")], { working: true }),
  piece("flywheel", [node("storage", { capacity: balance.torque.flywheel })], { working: true }),
  // A mesh sits in the second slot and stays, as at a hand sieve.
  powered("auto_sieve", "station.sieve", { inSlots: 2, outSlots: 4 }, sink.autoSieve),
  powered("auto_hammer", "station.hammer", { inSlots: 1, outSlots: 1 }, sink.autoHammer),
  powered("press", "station.press", { inSlots: 1, outSlots: 1 }, sink.press),
  powered("crusher", "station.crusher", { inSlots: 1, outSlots: 2 }, sink.crusher),
  powered("saw", "station.saw", { inSlots: 1, outSlots: 1 }, sink.saw),
  // A fan washes only with water on one of its sides (D-154).
  powered("fan", "station.fan", { inSlots: 1, outSlots: 2 }, sink.fan, { needsWater: true }),
  faced(
    "belt",
    { kind: "belt", slots: balance.belts.slots },
    { n: "te.belt.n", e: "te.belt.e", s: "te.belt.s", w: "te.belt.w" },
  ),
  faced(
    "funnel",
    { kind: "funnel" },
    { n: "te.funnel.n", e: "te.funnel.e", s: "te.funnel.s", w: "te.funnel.w" },
  ),
  faced(
    "splitter",
    { kind: "splitter" },
    { n: "te.splitter.ns", e: "te.splitter.ew", s: "te.splitter.ns", w: "te.splitter.ew" },
  ),
  defineTileEntity({
    id: "te.weather_vane",
    name: "te.weather_vane.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: machine("item.weather_vane"),
    components: [{ kind: "weatherVane" }],
    sprite: "te.weather_vane.idle",
    tags: [],
  }),
] as const;

/** Each placeable piece, with its tile entity's look as its icon. */
const PLACED = [
  ["hand_crank", "idle"],
  ["windmill_bearing", "idle"],
  ["sail", "idle"],
  ["waterwheel", "idle"],
  ["shaft", "idle"],
  ["gearbox", "idle"],
  ["flywheel", "idle"],
  ["auto_sieve", "idle"],
  ["auto_hammer", "idle"],
  ["press", "idle"],
  ["crusher", "idle"],
  ["saw", "idle"],
  ["fan", "idle"],
  ["belt", "e"],
  ["funnel", "s"],
  ["splitter", "ew"],
  ["weather_vane", "idle"],
] as const;

/** Ores the crusher grinds (5.2), and the metal a grit melts to. */
const GRITS = ["copper", "tin", "iron"] as const;
const variant = (metal: string) => (metal === "copper" ? "" : `@${metal}`);

export const torqueItems = [
  ...PLACED.map(([name, look]) =>
    defineItem({
      ...basic(`item.${name}`, `te.${name}.${look}`, ["torque"]),
      places: `te.${name}`,
    }),
  ),
  defineItem(basic("item.copper_gear", "item.copper_gear", ["gear"])),
  // A sheet melts back to what made it (6.2).
  ...METALS.map((metal) =>
    defineItem({
      ...basic(`item.${metal}_sheet`, `item.sheet${variant(metal)}`, ["sheet"]),
      melts: { fluid: moltenOf(metal), mb: balance.foundry.mbPerIngot },
    }),
  ),
  // Grit is a chunk ground fine: it smelts and melts as a chunk does, and the crusher gives 1.5.
  ...GRITS.map((ore) =>
    defineItem({
      ...basic(`item.${ore}_grit`, `item.grit${variant(ore)}`, ["ore", "grit"]),
      melts: { fluid: moltenOf(ore), mb: balance.foundry.mbPerChunk },
    }),
  ),
] as const;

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
    outputs: output(makes, count),
    timeSec: 2,
    requires: AFTER_HEARTH,
    xp: ENGINEERING(4),
  });

/** A machine's work: one thing in, what it makes out, at full share. */
const work = <const Id extends string>(
  id: Id,
  station: string,
  from: string,
  makes: { item: string; count: number; chance?: number }[],
  timeSec: number,
  loot?: { rolls: ReturnType<typeof oreRoll>[] },
) =>
  defineRecipe({
    id,
    station,
    inputs: [input(from, 1)],
    outputs: makes,
    ...(loot ? { loot } : {}),
    timeSec,
    requires: AFTER_HEARTH,
    xp: ENGINEERING(1),
  });

const t = balance.torque;

export const torqueRecipes = [
  workbench("recipe.copper_gear", [["item.copper_ingot", 1]], "item.copper_gear", 2),
  workbench(
    "recipe.hand_crank",
    [
      ["item.heartwood_planks", 4],
      ["item.shaft", 1],
    ],
    "item.hand_crank",
  ),
  workbench(
    "recipe.windmill_bearing",
    [
      ["item.iron_ingot", 2],
      ["item.heartwood_planks", 4],
      ["item.copper_gear", 1],
    ],
    "item.windmill_bearing",
  ),
  workbench(
    "recipe.sail",
    [
      ["item.linen", 2],
      ["item.heartwood_planks", 2],
    ],
    "item.sail",
  ),
  workbench(
    "recipe.waterwheel",
    [
      ["item.heartwood_planks", 12],
      ["item.copper_ingot", 2],
    ],
    "item.waterwheel",
  ),
  workbench("recipe.shaft", [["item.copper_ingot", 1]], "item.shaft", 4),
  workbench(
    "recipe.gearbox",
    [
      ["item.copper_gear", 2],
      ["item.iron_ingot", 1],
      ["item.heartwood_planks", 2],
    ],
    "item.gearbox",
  ),
  workbench(
    "recipe.flywheel",
    [
      ["item.iron_ingot", 4],
      ["item.cobblestone", 8],
    ],
    "item.flywheel",
  ),
  workbench(
    "recipe.auto_sieve",
    [
      ["item.sieve", 1],
      ["item.copper_ingot", 2],
      ["item.copper_gear", 2],
    ],
    "item.auto_sieve",
  ),
  workbench(
    "recipe.auto_hammer",
    [
      ["item.stone_hammer_head", 1],
      ["item.iron_ingot", 2],
      ["item.copper_gear", 1],
    ],
    "item.auto_hammer",
  ),
  workbench(
    "recipe.press",
    [
      ["item.iron_ingot", 5],
      ["item.copper_gear", 1],
    ],
    "item.press",
  ),
  workbench(
    "recipe.crusher",
    [
      ["item.iron_ingot", 3],
      ["item.cobblestone", 8],
      ["item.copper_gear", 2],
    ],
    "item.crusher",
  ),
  workbench(
    "recipe.saw",
    [
      ["item.iron_ingot", 3],
      ["item.heartwood_planks", 4],
    ],
    "item.saw",
  ),
  workbench(
    "recipe.fan",
    [
      ["item.copper_ingot", 3],
      ["item.linen", 2],
    ],
    "item.fan",
  ),
  workbench(
    "recipe.belt",
    [
      ["item.linen", 2],
      ["item.heartwood_planks", 2],
    ],
    "item.belt",
    4,
  ),
  workbench("recipe.funnel", [["item.copper_ingot", 2]], "item.funnel"),
  workbench(
    "recipe.splitter",
    [
      ["item.copper_ingot", 2],
      ["item.belt", 1],
    ],
    "item.splitter",
  ),
  workbench(
    "recipe.weather_vane",
    [
      ["item.copper_ingot", 2],
      ["item.heartwood_planks", 2],
    ],
    "item.weather_vane",
  ),
  // The auto-hammer breaks stone down a step at a time.
  work(
    "recipe.hammer_cobblestone",
    "station.hammer",
    "item.cobblestone",
    output("item.gravel"),
    t.hammerSec,
  ),
  work("recipe.hammer_gravel", "station.hammer", "item.gravel", output("item.sand"), t.hammerSec),
  work("recipe.hammer_sand", "station.hammer", "item.sand", output("item.dust"), t.hammerSec),
  ...METALS.map((metal) =>
    work(
      `recipe.press_${metal}`,
      "station.press",
      `item.${metal}_ingot`,
      output(`item.${metal}_sheet`),
      t.pressSec,
    ),
  ),
  ...GRITS.flatMap((ore) => [
    work(
      `recipe.crush_${ore}`,
      "station.crusher",
      `item.${ore}_chunk`,
      [
        { item: `item.${ore}_grit`, count: 1 },
        { item: `item.${ore}_grit`, count: 1, chance: t.gritBonus },
      ],
      t.crushSec,
    ),
    // Grit smelts in the furnace as a chunk does: copper and tin there, iron in the Foundry.
    ...(ore === "iron"
      ? []
      : [
          defineRecipe({
            id: `recipe.smelt_${ore}_grit`,
            station: "station.furnace",
            inputs: [input(`item.${ore}_grit`, 1), { ref: { tag: "fuel" }, count: 1 }],
            outputs: output(`item.${ore}_ingot`),
            timeSec: balance.furnace.smeltSec,
            // Every furnace recipe opens with the first Blooming; grit itself comes later.
            requires: { flag: "bloom.1" },
            xp: { skill: "skill.smithing", amount: 4 },
          }),
        ]),
  ]),
  work(
    "recipe.saw_log",
    "station.saw",
    "item.heartwood_log",
    output("item.heartwood_planks", t.sawPlanks),
    t.sawSec,
  ),
  // Washing (5.2): gravel through falling water, now and then with an ore piece in it.
  work("recipe.wash_gravel", "station.fan", "item.gravel", output("item.sand"), t.washSec, {
    rolls: [oreRoll("copper", 0.08), oreRoll("tin", 0.05), oreRoll("iron", 0.03)],
  }),
] as const;
