import { balance } from "../balance";
import {
  defineItem,
  defineMaterial,
  defineRecipe,
  defineTileEntity,
  defineToolModifier,
} from "../define";
import type { ToolKind } from "../schema";

/**
 * v0.3 stage A, the Forge (docs/24-milestone-v0.3-spec.md, 5 and 6.2 to
 * 6.3): ore from the sieve, the furnace, the first metals, and the parts
 * that modular tools are built from (D-076). Opens with the first Blooming:
 * the ore in the sieve and every recipe here wait for `bloom.1`.
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;

/** The materials of v0.3 stage A (5.3). Bronze and iron come out of the Foundry. */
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
      effects: [{ stat: "luck", op: "add", value: 1 }],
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
  defineMaterial({
    id: "material.bronze",
    name: "material.bronze.name",
    tier: 3,
    head: { speed: 4.4, durability: 700 },
    handle: { durabilityMul: 1.2 },
    binding: { durability: 140 },
    trait: {
      name: "trait.steady.name",
      effects: [{ stat: "toolWear", op: "mul", value: 0.75 }],
    },
    repair: "item.bronze_ingot",
    variant: "bronze",
  }),
  defineMaterial({
    id: "material.iron",
    name: "material.iron.name",
    tier: 4,
    head: { speed: 5.3, durability: 1000 },
    handle: { durabilityMul: 1.25 },
    binding: { durability: 180 },
    trait: {
      name: "trait.sturdy.name",
      effects: [
        { stat: "toolWear", op: "mul", value: 0.85 },
        { stat: "breakSpeed", op: "mul", value: 1.05 },
      ],
    },
    repair: "item.iron_ingot",
    variant: "iron",
  }),
  // Skysilver (v0.5, 5.6, D-188): mined on Frost Spire and Ember Crag with an iron pickaxe.
  defineMaterial({
    id: "material.skysilver",
    name: "material.skysilver.name",
    tier: 5,
    head: { speed: 6.4, durability: 1500 },
    handle: { durabilityMul: 1.3 },
    binding: { durability: 240 },
    trait: {
      name: "trait.airy.name",
      effects: [
        { stat: "moveSpeed", op: "mul", value: 1.05 },
        { stat: "breakSpeed", op: "mul", value: 1.05 },
      ],
    },
    repair: "item.skysilver_ingot",
    variant: "skysilver",
  }),
  // Bloomsteel and livingwood (v0.7, 5.3, D-248): iron steeped in a Nectar
  // pool, and a log turned by the Purifying Daisy. Tier 6, forged, never cast.
  defineMaterial({
    id: "material.bloomsteel",
    name: "material.bloomsteel.name",
    tier: 6,
    head: { speed: 7.5, durability: 1800 },
    handle: { durabilityMul: 1.35 },
    binding: { durability: 280 },
    trait: {
      name: "trait.blooming.name",
      effects: [
        { stat: "toolWear", op: "mul", value: 0.8 },
        { stat: "breakSpeed", op: "mul", value: 1.05 },
      ],
    },
    repair: "item.bloomsteel_ingot",
    variant: "bloomsteel",
  }),
  // Thaumium (v0.7, 5.6, D-261): an infused iron, tier 7, forged at the anvil.
  defineMaterial({
    id: "material.thaumium",
    name: "material.thaumium.name",
    tier: 7,
    head: { speed: 8.5, durability: 2000 },
    handle: { durabilityMul: 1.4 },
    binding: { durability: 300 },
    trait: {
      name: "trait.attuned.name",
      effects: [
        { stat: "breakSpeed", op: "mul", value: 1.05 },
        { stat: "luck", op: "add", value: 1 },
      ],
    },
    repair: "item.thaumium_ingot",
    variant: "thaumium",
  }),
  // Sapsteel (v0.9, 5.2, D-353): iron infused with imbued tablets at the circle.
  defineMaterial({
    id: "material.sapsteel",
    name: "material.sapsteel.name",
    tier: 7,
    head: { speed: 8, durability: 1800 },
    handle: { durabilityMul: 1.4 },
    binding: { durability: 300 },
    trait: {
      name: "trait.lively.name",
      // Heals out of a fight in a zone that fights, by the Dew pendant's rule.
      effects: [{ stat: "regen", op: "add", value: 1 }],
    },
    repair: "item.sapsteel_ingot",
    variant: "sapsteel",
  }),
  // Starmetal (v0.9, 5.3): iron ore under a beam of Starlight at night.
  defineMaterial({
    id: "material.starmetal",
    name: "material.starmetal.name",
    tier: 7,
    head: { speed: 8.8, durability: 2200 },
    handle: { durabilityMul: 1.4 },
    binding: { durability: 320 },
    trait: {
      name: "trait.starborn.name",
      effects: [{ stat: "breakSpeed", op: "mul", value: 1.05 }],
    },
    repair: "item.starmetal_ingot",
    variant: "starmetal",
  }),
  defineMaterial({
    id: "material.livingwood",
    name: "material.livingwood.name",
    tier: 6,
    head: { speed: 4, durability: 600 },
    handle: { durabilityMul: 1.5 },
    binding: { durability: 120 },
    trait: {
      name: "trait.rooted.name",
      effects: [{ stat: "luck", op: "add", value: 2 }],
    },
    repair: "item.livingwood_planks",
    variant: "livingwood",
  }),
] as const;

/**
 * What the Tool Bench adds to a tool, a level per modifier slot (6.3). The
 * item is used up. Haste is quicker work, Reach a tile further, Silken takes
 * blocks off whole.
 */
export const toolModifiers = [
  defineToolModifier({
    id: "toolmod.haste",
    name: "toolmod.haste.name",
    item: "item.ember_crystal",
    maxLevel: balance.tools.hasteMax,
    speed: balance.tools.haste,
  }),
  defineToolModifier({
    id: "toolmod.reach",
    name: "toolmod.reach.name",
    item: "item.glass_lens",
    maxLevel: 1,
    effects: [{ stat: "reach", op: "add", value: balance.tools.reach }],
  }),
  defineToolModifier({
    id: "toolmod.silken",
    name: "toolmod.silken.name",
    item: "item.moth_silk_wrap",
    maxLevel: 1,
    silken: true,
  }),
] as const;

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
const ORES = ["copper", "tin", "iron", "skysilver"] as const;
/** Metals of v0.3. Bronze and iron come only out of the Foundry. */
export const METALS = ["copper", "tin", "bronze", "iron", "skysilver"] as const;
/** Metals the furnace smelts from a chunk (6.2). */
const SMELTED = ["copper", "tin"] as const;
/** Metals that make tool parts. Tin makes none. */
export const PART_METALS = ["copper", "bronze", "iron", "skysilver"] as const;

/** The molten form of a metal, in the Foundry and its buckets. */
export const moltenOf = (metal: string) => `fluid.molten_${metal}`;
/** What melting a thing gives (6.2). */
const melts = (metal: string, mb: number) => ({ melts: { fluid: moltenOf(metal), mb } });
const METAL_MB = { chunk: balance.foundry.mbPerChunk, ingot: balance.foundry.mbPerIngot };
/** What a metal part is worth in the Foundry, the same as its cast takes. */
export const PART_MB = {
  head: balance.casting.headMb,
  blade: balance.casting.bladeMb,
  fitting: balance.casting.fittingMb,
} as const;
const isMetal = (material: string): boolean =>
  (PART_METALS as readonly string[]).includes(material);

/** Every head the five tool kinds of v0.2 take (5.3). */
const HEADS = ["axe", "pickaxe", "shovel", "hoe", "hammer"] as const satisfies readonly ToolKind[];
/** Materials a head can be made of in stage A, with the drawing each uses. */
const HEAD_MATERIALS = ["wood", "stone", "flint", ...PART_METALS] as const;
/** Handles and bindings: wood (a fiber cord) and the metals (a wire wrap). */
const FITTING_MATERIALS = ["wood", ...PART_METALS] as const;

/**
 * A metal head, blade, hook or can body carries the stars of the hammer
 * minigame, and a tool built on it takes them as its quality (6.10).
 */
const FORGED = { hasQuality: true, instanceSchema: "quality" } as const;
/** The hammer minigame on an anvil recipe for a head-slot part. */
const HAMMERED = { minigame: "hammer", quality: true } as const;

const variantOf = (material: string) => (material === "wood" ? "" : `@${material}`);

function head<const M extends string, const K extends ToolKind>(material: M, kind: K) {
  return defineItem({
    ...basic(`item.${material}_${kind}_head`, `item.part.${kind}_head${variantOf(material)}`, [
      "part",
    ]),
    maxStack: 16,
    part: { slot: "head", kind, material: `material.${material}` },
    ...(isMetal(material) ? { ...melts(material, PART_MB.head), ...FORGED } : {}),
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
    ...(isMetal(material) ? melts(material, PART_MB.fitting) : {}),
  });
}

/** Kinds of tool with a head of each material, beside the can (6.3). A rod's head is its hook (6.8). */
const TOOL_KINDS = [...HEADS, "sickle", "rod"] as const;

/**
 * A whole tool. The Tool Bench makes the one whose kind and head material
 * match the parts, and its stack carries the parts it was built from. Its
 * drawing is the stone one, recolored to the head's material.
 */
function modularTool<const M extends string, const K extends ToolKind>(material: M, kind: K) {
  const variant = material === "stone" ? "" : `@${material}`;
  return defineItem({
    ...basic(`item.${material}_${kind}`, `item.stone_${kind}${variant}`, [
      "tool",
      `tool_${material}`,
      ...(kind === "rod" ? ["fishing_rod"] : []),
    ]),
    maxStack: 1,
    tool: {
      kind,
      parts: { head: `material.${material}`, handle: "material.wood", binding: "material.wood" },
    },
    instanceSchema: "tool",
    ...(kind === "hoe" ? { use: { kind: "till" } } : {}),
    ...(kind === "sickle" ? { use: { kind: "cut" } } : {}),
  } as const);
}

/** Tools v0.2 already has (in `items.ts`): wood axe, shovel, hoe and pickaxe, and the five of stone. */
const OLDER_TOOLS: readonly string[] = [
  "wood_axe",
  "wood_shovel",
  "wood_hoe",
  "wood_pickaxe",
  ...HEADS.map((kind) => `stone_${kind}`),
];

export const forgeTools = HEAD_MATERIALS.flatMap((material) =>
  TOOL_KINDS.filter((kind) => !OLDER_TOOLS.includes(`${material}_${kind}`)).map((kind) =>
    modularTool(material, kind),
  ),
);

export const forgeItems = [
  ...ORES.flatMap((ore) => [
    defineItem(
      basic(`item.${ore}_piece`, `item.ore_piece${ore === "copper" ? "" : `@${ore}`}`, ["ore"]),
    ),
    defineItem({
      ...basic(`item.${ore}_chunk`, `item.ore_chunk${ore === "copper" ? "" : `@${ore}`}`, ["ore"]),
      ...melts(ore, METAL_MB.chunk),
    }),
  ]),
  ...METALS.flatMap((metal) => [
    defineItem({
      ...basic(`item.${metal}_ingot`, `item.ingot${metal === "copper" ? "" : `@${metal}`}`, [
        "ingot",
      ]),
      ...melts(metal, METAL_MB.ingot),
    }),
    defineItem({
      ...basic(`item.${metal}_nugget`, `item.nugget${metal === "copper" ? "" : `@${metal}`}`, [
        "nugget",
      ]),
      ...melts(metal, balance.foundry.mbPerNugget),
    }),
  ]),
  defineItem({ ...basic("item.copper_mesh", "item.flint_mesh@copper", ["mesh"]), maxStack: 1 }),
  // The iron mesh (D-194): finer than copper, and fine enough for the Storm Belt's dust.
  defineItem({ ...basic("item.iron_mesh", "item.flint_mesh@iron", ["mesh"]), maxStack: 1 }),
  // The finest mesh (D-188): more of everything a sieve finds.
  defineItem({
    ...basic("item.skysilver_mesh", "item.flint_mesh@skysilver", ["mesh"]),
    maxStack: 1,
  }),
  defineItem({ ...basic("item.furnace"), places: "te.furnace" }),
  defineItem({ ...basic("item.tool_bench"), places: "te.tool_bench" }),
  defineItem({ ...basic("item.anvil"), places: "te.anvil" }),
  ...HEAD_MATERIALS.flatMap((material) => HEADS.map((kind) => head(material, kind))),
  ...FITTING_MATERIALS.flatMap((material) => [
    fitting(material, "handle"),
    fitting(material, "binding"),
  ]),
  // The sickle and the watering can (6.3).
  ...HEAD_MATERIALS.map((material) =>
    defineItem({
      ...basic(`item.${material}_sickle_blade`, `item.part.sickle_blade${variantOf(material)}`, [
        "part",
      ]),
      maxStack: 16,
      part: { slot: "head", kind: "sickle", material: `material.${material}` },
      ...(isMetal(material) ? { ...melts(material, PART_MB.blade), ...FORGED } : {}),
    }),
  ),
  // The fishing rod's hook (6.8): small, so it takes what a binding does.
  ...HEAD_MATERIALS.map((material) =>
    defineItem({
      ...basic(`item.${material}_hook`, `item.part.hook${variantOf(material)}`, ["part"]),
      maxStack: 16,
      part: { slot: "head", kind: "rod", material: `material.${material}` },
      ...(isMetal(material) ? { ...melts(material, PART_MB.fitting), ...FORGED } : {}),
    }),
  ),
  defineItem({
    ...basic("item.copper_can_body", "item.part.can_body@copper", ["part"]),
    maxStack: 16,
    part: { slot: "head", kind: "can", material: "material.copper" },
    ...melts("copper", PART_MB.blade),
    ...FORGED,
  }),
  ...forgeTools,
  defineItem({
    ...basic("item.copper_can", "item.copper_can", ["tool"]),
    maxStack: 1,
    tool: {
      kind: "can",
      parts: { head: "material.copper", handle: "material.wood", binding: "material.wood" },
    },
    instanceSchema: "tool",
    use: { kind: "water" },
  }),
  // Tool modifiers (6.3) and what Silken takes whole.
  defineItem(basic("item.ember_crystal", "item.ember_crystal", ["toolmod"])),
  defineItem(basic("item.glass_lens", "item.glass_lens", ["toolmod"])),
  defineItem(basic("item.moth_silk_wrap", "item.moth_silk_wrap", ["toolmod"])),
  defineItem({ ...basic("item.grass", "item.grass"), places: "block.grass" }),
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
  ...SMELTED.map((metal) =>
    smelting(
      `recipe.smelt_${metal}`,
      `item.${metal}_chunk`,
      `item.${metal}_ingot`,
      balance.furnace.smeltSec,
    ),
  ),
  ...METALS.flatMap((metal) => [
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
    "recipe.iron_mesh",
    [
      ["item.iron_nugget", 4],
      ["item.rope", 2],
    ],
    "item.iron_mesh",
  ),
  workbench(
    "recipe.skysilver_mesh",
    [
      ["item.skysilver_nugget", 4],
      ["item.rope", 2],
    ],
    "item.skysilver_mesh",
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
  ...(["wood", "stone", "flint"] as const).map((material) =>
    defineRecipe({
      id: `recipe.${material}_hook`,
      station: "station.tool_bench",
      inputs: [input(HEAD_FROM[material], 1)],
      outputs: output(`item.${material}_hook`),
      timeSec: 1,
      requires: AFTER_BLOOM,
      xp: SMITHING(2),
    }),
  ),
  ...(["wood", "stone", "flint"] as const).map((material) =>
    defineRecipe({
      id: `recipe.${material}_sickle_blade`,
      station: "station.tool_bench",
      inputs: [input(HEAD_FROM[material], 2)],
      outputs: output(`item.${material}_sickle_blade`),
      timeSec: 2,
      requires: AFTER_BLOOM,
      xp: SMITHING(2),
    }),
  ),
  workbench("recipe.glass_lens", [["item.glass", 2]], "item.glass_lens"),
  workbench("recipe.moth_silk_wrap", [["item.silk", 2]], "item.moth_silk_wrap"),
  // Metal parts are forged at the anvil (5.5). Head-slot parts are hammered
  // for their quality (6.10). Handles and bindings have none.
  ...PART_METALS.flatMap((metal) => [
    ...HEADS.map((kind) =>
      defineRecipe({
        id: `recipe.forge_${metal}_${kind}_head`,
        station: "station.anvil",
        inputs: [input(`item.${metal}_ingot`, balance.forge.headIngots)],
        outputs: output(`item.${metal}_${kind}_head`),
        timeSec: 3,
        requires: AFTER_BLOOM,
        xp: SMITHING(5),
        ...HAMMERED,
      }),
    ),
    ...(metal === "copper"
      ? (["sickle_blade", "can_body"] as const)
      : (["sickle_blade"] as const)
    ).map((part) =>
      defineRecipe({
        id: `recipe.forge_${metal}_${part}`,
        station: "station.anvil",
        inputs: [input(`item.${metal}_ingot`, balance.forge.bladeIngots)],
        outputs: output(`item.${metal}_${part}`),
        timeSec: 3,
        requires: AFTER_BLOOM,
        xp: SMITHING(4),
        ...HAMMERED,
      }),
    ),
    ...(["handle", "binding", "hook"] as const).map((slot) =>
      defineRecipe({
        id: `recipe.forge_${metal}_${slot}`,
        station: "station.anvil",
        inputs: [input(`item.${metal}_ingot`, 1)],
        outputs: output(`item.${metal}_${slot}`),
        timeSec: 3,
        requires: AFTER_BLOOM,
        xp: SMITHING(5),
        ...(slot === "hook" ? HAMMERED : {}),
      }),
    ),
  ]),
] as const;

/** A loot roll that only happens once the first Blooming is done. */
export const oreRoll = (ore: (typeof ORES)[number], chance: number) => ({
  item: `item.${ore}_piece`,
  min: 1,
  max: 1,
  chance,
  requires: AFTER_BLOOM,
});
