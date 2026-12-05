import { balance } from "../balance";
import { defineItem, defineMaterial, defineRecipe, defineTileEntity } from "../define";
import type { PatternDef, ToolKind } from "../schema";

/**
 * v0.3 stage A, the Forge (docs/24-milestone-v0.3-spec.md, 5 and 6.2 to
 * 6.3): ore from the sieve, the furnace, the first metals, and the parts
 * that modular tools are built from (D-076). Opens with the first Blooming:
 * the ore in the sieve and every recipe here wait for `bloom.1`.
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;

/** The materials of v0.3 stage A (5.3). Bronze and iron arrive with the Foundry. */
export const materials = [
  defineMaterial({
    id: "material.wood",
    name: "material.wood.name",
    tier: 1,
    head: { speed: 2, durability: 100 },
    handle: { durabilityMul: 1 },
    binding: { durability: 20 },
    trait: {
      name: "trait.gentle.name",
      effects: [{ stat: "energyUse", op: "mul", value: 0.9 }],
    },
    repair: "item.heartwood_planks",
  }),
  defineMaterial({
    id: "material.stone",
    name: "material.stone.name",
    tier: 2,
    head: { speed: 3, durability: 220 },
    handle: { durabilityMul: 0.9 },
    binding: { durability: 30 },
    trait: {
      name: "trait.rugged.name",
      effects: [{ stat: "toolWear", op: "mul", value: 0.9 }],
    },
    repair: "item.cobblestone",
    variant: "stone",
  }),
  defineMaterial({
    id: "material.flint",
    name: "material.flint.name",
    tier: 2,
    head: { speed: 3.3, durability: 170 },
    handle: { durabilityMul: 0.9 },
    binding: { durability: 30 },
    trait: {
      name: "trait.keen.name",
      effects: [{ stat: "breakSpeed", op: "mul", value: 1.1 }],
      when: "healthy",
    },
    repair: "item.flint",
    variant: "flint",
  }),
  defineMaterial({
    id: "material.copper",
    name: "material.copper.name",
    tier: 3,
    head: { speed: 4, durability: 400 },
    handle: { durabilityMul: 1.1 },
    binding: { durability: 60 },
    trait: {
      name: "trait.sunlit.name",
      effects: [{ stat: "breakSpeed", op: "mul", value: 1.1 }],
      when: "day",
    },
    repair: "item.copper_ingot",
    variant: "copper",
  }),
] as const;

/** Multiblocks (D-077). The Foundry's pattern arrives with it in stage A PR 4. */
export const patterns: readonly PatternDef[] = [];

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

/** Ores of v0.3, and how each one's drawing is recolored (5.3). */
const ORES = ["copper", "tin", "iron"] as const;
/** Metals made in v0.3 stage A. Bronze and iron need the Foundry. */
const METALS = ["copper", "tin"] as const;

/** Every head the five tool kinds of v0.2 take (5.3). */
const HEADS = ["axe", "pickaxe", "shovel", "hoe", "hammer"] as const satisfies readonly ToolKind[];
/** Materials a head can be made of in stage A, with the drawing each uses. */
const HEAD_MATERIALS = ["wood", "stone", "flint", "copper"] as const;
/** Handles and bindings: wood (a fiber cord) and copper (a wire wrap). */
const FITTING_MATERIALS = ["wood", "copper"] as const;

const variantOf = (material: string) => (material === "wood" ? "" : `@${material}`);

function head<const M extends string, const K extends ToolKind>(material: M, kind: K) {
  return defineItem({
    ...basic(`item.${material}_${kind}_head`, `item.part.${kind}_head${variantOf(material)}`, [
      "part",
    ]),
    maxStack: 16,
    part: { slot: "head", kind, material: `material.${material}` },
  });
}

function fitting<const M extends string, const S extends "handle" | "binding">(
  material: M,
  slot: S,
) {
  return defineItem({
    ...basic(`item.${material}_${slot}`, `item.part.${slot}${variantOf(material)}`, ["part"]),
    maxStack: 16,
    part: { slot, material: `material.${material}` },
  });
}

export const forgeItems = [
  ...ORES.flatMap((ore) => [
    defineItem(
      basic(`item.${ore}_piece`, `item.ore_piece${ore === "copper" ? "" : `@${ore}`}`, ["ore"]),
    ),
    defineItem(
      basic(`item.${ore}_chunk`, `item.ore_chunk${ore === "copper" ? "" : `@${ore}`}`, ["ore"]),
    ),
  ]),
  ...METALS.flatMap((metal) => [
    defineItem(
      basic(`item.${metal}_ingot`, `item.ingot${metal === "copper" ? "" : `@${metal}`}`, ["ingot"]),
    ),
    defineItem(
      basic(`item.${metal}_nugget`, `item.nugget${metal === "copper" ? "" : `@${metal}`}`, [
        "nugget",
      ]),
    ),
  ]),
  defineItem({ ...basic("item.copper_mesh", "item.flint_mesh@copper", ["mesh"]), maxStack: 1 }),
  defineItem({ ...basic("item.furnace"), places: "te.furnace" }),
  defineItem({ ...basic("item.tool_bench"), places: "te.tool_bench" }),
  defineItem({ ...basic("item.anvil"), places: "te.anvil" }),
  ...HEAD_MATERIALS.flatMap((material) => HEADS.map((kind) => head(material, kind))),
  ...FITTING_MATERIALS.flatMap((material) => [
    fitting(material, "handle"),
    fitting(material, "binding"),
  ]),
] as const;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const stonework = (item: string, requiresEmpty = false) => ({
  hardness: 1.5,
  tool: "pickaxe" as const,
  minTier: 0,
  drops: one(item),
  ...(requiresEmpty ? { requiresEmpty: true } : {}),
});

export const forgeTileEntities = [
  defineTileEntity({
    id: "te.furnace",
    name: "te.furnace.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.furnace", true),
    components: [
      { kind: "processor", station: "station.furnace", auto: { inSlots: 2, outSlots: 1 } },
      { kind: "light", value: 3, color: "warm", when: "working" },
    ],
    sprite: "te.furnace.idle",
    looks: { working: "te.furnace.working", ready: "te.furnace.ready" },
    tags: [],
  }),
  defineTileEntity({
    id: "te.tool_bench",
    name: "te.tool_bench.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.tool_bench") },
    components: [{ kind: "processor", station: "station.tool_bench" }],
    sprite: "te.tool_bench.idle",
    tags: [],
  }),
  defineTileEntity({
    id: "te.anvil",
    name: "te.anvil.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.anvil"),
    components: [{ kind: "processor", station: "station.anvil" }],
    sprite: "te.anvil.idle",
    tags: [],
  }),
] as const;

const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];
const SMITHING = (amount: number) => ({ skill: "skill.smithing", amount }) as const;

/** The furnace (6.2): one thing and one piece of fuel, like the kiln but quicker. */
const smelting = <const Id extends string>(id: Id, from: string, makes: string, sec: number) =>
  defineRecipe({
    id,
    station: "station.furnace",
    inputs: [input(from, 1), { ref: { tag: "fuel" }, count: 1 }],
    outputs: output(makes),
    timeSec: sec,
    requires: AFTER_BLOOM,
    xp: SMITHING(4),
  });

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
    requires: AFTER_BLOOM,
  });

/** What a head of each hand-made material is carved or knapped from. */
const HEAD_FROM = {
  wood: "item.heartwood_planks",
  stone: "item.cobblestone",
  flint: "item.flint",
} as const;

export const forgeRecipes = [
  ...ORES.map((ore) =>
    workbench(`recipe.${ore}_chunk`, [[`item.${ore}_piece`, 4]], `item.${ore}_chunk`),
  ),
  ...METALS.flatMap((metal) => [
    smelting(
      `recipe.smelt_${metal}`,
      `item.${metal}_chunk`,
      `item.${metal}_ingot`,
      balance.furnace.smeltSec,
    ),
    workbench(`recipe.${metal}_nuggets`, [[`item.${metal}_ingot`, 1]], `item.${metal}_nugget`, 9),
    workbench(`recipe.${metal}_ingot`, [[`item.${metal}_nugget`, 9]], `item.${metal}_ingot`),
  ]),
  smelting("recipe.furnace_glass", "item.sand", "item.glass", balance.furnace.quickSec),
  smelting("recipe.furnace_brick", "item.clay", "item.brick", balance.furnace.quickSec),
  smelting(
    "recipe.furnace_charcoal",
    "item.heartwood_log",
    "item.charcoal",
    balance.furnace.quickSec,
  ),
  workbench(
    "recipe.furnace",
    [
      ["item.cobblestone_x2", 1],
      ["item.cobblestone", 4],
      ["item.brick", 2],
    ],
    "item.furnace",
  ),
  workbench(
    "recipe.copper_mesh",
    [
      ["item.copper_nugget", 4],
      ["item.rope", 2],
    ],
    "item.copper_mesh",
  ),
  workbench(
    "recipe.tool_bench",
    [
      ["item.heartwood_planks", 4],
      ["item.heartwood_log", 2],
      ["item.flint", 1],
    ],
    "item.tool_bench",
  ),
  workbench(
    "recipe.anvil",
    [
      ["item.copper_ingot", 3],
      ["item.cobblestone_x1", 2],
    ],
    "item.anvil",
  ),
  // Parts by hand at the Tool Bench (5.5).
  ...(["wood", "stone", "flint"] as const).flatMap((material) =>
    HEADS.map((kind) =>
      defineRecipe({
        id: `recipe.${material}_${kind}_head`,
        station: "station.tool_bench",
        inputs: [input(HEAD_FROM[material], 3)],
        outputs: output(`item.${material}_${kind}_head`),
        timeSec: 2,
        requires: AFTER_BLOOM,
        xp: SMITHING(2),
      }),
    ),
  ),
  defineRecipe({
    id: "recipe.wood_handle",
    station: "station.tool_bench",
    inputs: [input("item.twig", 2)],
    outputs: output("item.wood_handle"),
    timeSec: 1,
    requires: AFTER_BLOOM,
  }),
  defineRecipe({
    id: "recipe.wood_binding",
    station: "station.tool_bench",
    inputs: [input("item.fiber", 2)],
    outputs: output("item.wood_binding"),
    timeSec: 1,
    requires: AFTER_BLOOM,
  }),
  // Metal parts are forged at the anvil (5.5). The hammer minigame and
  // quality come with the session engine in stage D.
  ...HEADS.map((kind) =>
    defineRecipe({
      id: `recipe.forge_copper_${kind}_head`,
      station: "station.anvil",
      inputs: [input("item.copper_ingot", balance.forge.headIngots)],
      outputs: output(`item.copper_${kind}_head`),
      timeSec: 3,
      requires: AFTER_BLOOM,
      xp: SMITHING(5),
    }),
  ),
  ...(["handle", "binding"] as const).map((slot) =>
    defineRecipe({
      id: `recipe.forge_copper_${slot}`,
      station: "station.anvil",
      inputs: [input("item.copper_ingot", 1)],
      outputs: output(`item.copper_${slot}`),
      timeSec: 3,
      requires: AFTER_BLOOM,
      xp: SMITHING(5),
    }),
  ),
] as const;

/** A loot roll that only happens once the first Blooming is done. */
export const oreRoll = (ore: (typeof ORES)[number], chance: number) => ({
  item: `item.${ore}_piece`,
  min: 1,
  max: 1,
  chance,
  requires: AFTER_BLOOM,
});
