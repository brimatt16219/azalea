import { balance } from "../balance";
import { defineBlock, defineFluid, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef, RecipeDef } from "../schema";
import { forgeRecipes } from "./forge";
import { torqueRecipes } from "./torque";

/**
 * v0.6 stage B, Ore and cards (docs/27-milestone-v0.6-spec.md, 5.3, calls
 * 17 to 21): the nine Spark machines and the mixer, the ore ladder to 4x,
 * steel's sheet and block, salt and brine, and the machine upgrade cards.
 * Every machine is an auto processor (D-056) with a Spark consumer node,
 * card slots and sides; most of their looks are ramp swaps of the Torque
 * and plain machines they grow out of (D-213).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const ENGINEERING = (amount: number) => ({ skill: "skill.engineering", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];
const s = balance.spark;

/** The ores the ladder takes (call 18). Iron and skysilver smelt only in the Foundry or the electric furnace. */
export const LADDER_ORES = ["copper", "tin", "iron", "skysilver"] as const;
type Ore = (typeof LADDER_ORES)[number];
const swap = (ore: string) => (ore === "copper" ? "" : `@${ore}`);
const cleanSwap = (ore: string) => (ore === "copper" ? "@clean" : `@clean_${ore}`);
const moltenOf = (ore: string) => `fluid.molten_${ore}`;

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

const machine = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
  requiresEmpty: true,
});

const sparkNode = (rate: number): ComponentDef => ({
  kind: "networkNode",
  network: "network.spark",
  role: "consumer",
  rate,
});

const CARDS: ComponentDef = { kind: "cardSlots", slots: balance.cards.perMachine, fits: "machine" };

/** A look per state of a machine drawn as a ramp swap of another (D-213). */
type Looks = Record<string, string>;

/**
 * A Spark machine: an auto processor with sides and card slots, on Spark.
 * `looks` maps each look of its base machine to this machine's variant.
 */
function sparkMachine<const Name extends string>(
  name: Name,
  station: string,
  slots: { inSlots: number; outSlots: number },
  sp: number,
  look: { sprite: string; looks?: Looks },
  more: { tank?: { fluid: string }; speed?: number } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: machine(`item.${name}`),
    components: [
      {
        kind: "processor",
        station,
        auto: slots,
        sides: true,
        ...(more.speed ? { speed: more.speed } : {}),
      },
      ...(more.tank
        ? [{ kind: "tank" as const, capacityMb: s.tankMb, accepts: [more.tank.fluid] }]
        : []),
      sparkNode(sp),
      CARDS,
    ],
    faces: true,
    sprite: look.sprite,
    ...(look.looks ? { looks: look.looks } : {}),
    tags: ["spark", "machine"],
  });
}

const variantLooks = (base: string, variant: string, names: readonly string[]): Looks =>
  Object.fromEntries(names.map((name) => [name, `te.${base}.${name}@${variant}`]));

const sink = s.sink;

export const sparkMachineTileEntities = [
  sparkMachine("pulverizer", "station.pulverizer", { inSlots: 1, outSlots: 2 }, sink.pulverizer, {
    sprite: "te.crusher.idle@steel",
    looks: variantLooks("crusher", "steel", ["working"]),
  }),
  sparkMachine(
    "electric_furnace",
    "station.electric_furnace",
    { inSlots: 1, outSlots: 1 },
    sink.electricFurnace,
    {
      sprite: "te.furnace.idle@electric",
      looks: variantLooks("furnace", "electric", ["working", "ready"]),
    },
  ),
  sparkMachine(
    "alloy_smelter",
    "station.alloy_smelter",
    { inSlots: 2, outSlots: 1 },
    sink.alloySmelter,
    {
      sprite: "te.kiln.idle@alloy",
      looks: variantLooks("kiln", "alloy", ["working", "ready"]),
    },
  ),
  sparkMachine(
    "washer",
    "station.washer",
    { inSlots: 1, outSlots: 2 },
    sink.washer,
    { sprite: "te.fan.idle@steel", looks: variantLooks("fan", "steel", ["working"]) },
    { tank: { fluid: "fluid.water" } },
  ),
  sparkMachine(
    "chemical_bath",
    "station.chemical_bath",
    { inSlots: 1, outSlots: 2 },
    sink.chemicalBath,
    {
      sprite: "te.rain_barrel.empty@bath",
      looks: variantLooks("rain_barrel", "bath", ["low", "half", "full"]),
    },
    { tank: { fluid: "fluid.brine" } },
  ),
  sparkMachine("centrifuge", "station.centrifuge", { inSlots: 1, outSlots: 2 }, sink.centrifuge, {
    sprite: "te.auto_hammer.idle@steel",
    looks: variantLooks("auto_hammer", "steel", ["working"]),
  }),
  sparkMachine("compressor", "station.compressor", { inSlots: 1, outSlots: 1 }, sink.compressor, {
    sprite: "te.press.idle@steel",
    looks: variantLooks("press", "steel", ["working"]),
  }),
  // A mesh sits in the second slot and stays, as at the auto-sieve.
  sparkMachine(
    "electric_sieve",
    "station.sieve",
    { inSlots: 2, outSlots: 4 },
    sink.electricSieve,
    {
      sprite: "te.auto_sieve.idle@steel",
      looks: variantLooks("auto_sieve", "steel", ["working"]),
    },
    { speed: s.sieveSpeed },
  ),
  sparkMachine("charger", "station.charger", { inSlots: 1, outSlots: 1 }, sink.charger, {
    sprite: "te.capacitor@charger",
  }),
  // The mixer (5.3) is a Torque machine: water and salt in its basin make brine.
  defineTileEntity({
    id: "te.mixer",
    name: "te.mixer.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: machine("item.mixer"),
    components: [
      { kind: "processor", station: "station.mixer", auto: { inSlots: 1, outSlots: 1 } },
      {
        kind: "tank",
        capacityMb: balance.mixer.tankMb,
        accepts: ["fluid.water", "fluid.brine"],
      },
      { kind: "networkNode", network: "network.torque", role: "consumer", rate: balance.mixer.tu },
    ],
    sprite: "te.rain_barrel.empty@mixer",
    looks: variantLooks("rain_barrel", "mixer", ["low", "half", "full"]),
    tags: ["torque", "machine"],
  }),
] as const;

export const sparkMachineFluids = [
  defineFluid({
    id: "fluid.brine",
    name: "fluid.brine.name",
    sprite: "ui.fluid.water",
    gauge: "sky-3",
  }),
] as const;

const PLACED: readonly (readonly [string, string])[] = [
  ["pulverizer", "te.crusher.idle@steel"],
  ["electric_furnace", "te.furnace.idle@electric"],
  ["alloy_smelter", "te.kiln.idle@alloy"],
  ["washer", "te.fan.idle@steel"],
  ["chemical_bath", "te.rain_barrel.empty@bath"],
  ["centrifuge", "te.auto_hammer.idle@steel"],
  ["compressor", "te.press.idle@steel"],
  ["electric_sieve", "te.auto_sieve.idle@steel"],
  ["charger", "te.capacitor@charger"],
  ["mixer", "te.rain_barrel.empty@mixer"],
];

/** Upgrade cards for machines (call 20). */
const MACHINE_CARDS = [
  ["speed", "item.card"],
  ["efficiency", "item.card@efficiency"],
  ["capacity", "item.card@capacity"],
] as const;

/** Upgrade cards for a worn backpack and chests (call 45), and what each goes in. */
const CONTAINER_CARDS = [
  ["magnet", ["backpack"]],
  ["restock", ["backpack"]],
  ["feeding", ["backpack"]],
  ["compacting", ["backpack", "chest"]],
  ["sorting", ["chest"]],
  ["filter", ["chest"]],
] as const;

export const sparkMachineItems = [
  ...PLACED.map(([name, sprite]) =>
    defineItem({ ...basic(`item.${name}`, sprite, ["spark"]), places: `te.${name}` }),
  ),
  ...MACHINE_CARDS.map(([kind, sprite]) =>
    defineItem({
      ...basic(`item.${kind}_card`, sprite, ["card"]),
      maxStack: 16,
      card: { kind, fits: ["machine"] },
    }),
  ),
  ...CONTAINER_CARDS.map(([kind, fits]) =>
    defineItem({
      ...basic(`item.${kind}_card`, `item.card@${kind}`, ["card"]),
      maxStack: 16,
      card: { kind, fits: [...fits] },
    }),
  ),
  defineItem({
    ...basic("item.steel_sheet", "item.sheet@steel", ["sheet"]),
  }),
  defineItem({
    ...basic("item.steel_block", "item.metal_block@steel"),
    places: "block.steel_block",
  }),
  defineItem(basic("item.salt", "item.dust@salt", ["salt"])),
  // Skysilver had no grit before the pulverizer: the crusher never took it.
  defineItem({
    ...basic("item.skysilver_grit", "item.grit@skysilver", ["ore", "grit"]),
    melts: { fluid: moltenOf("skysilver"), mb: balance.foundry.mbPerChunk },
  }),
  ...LADDER_ORES.flatMap((ore) => [
    defineItem({
      ...basic(`item.${ore}_clean_grit`, `item.grit${cleanSwap(ore)}`, ["ore", "grit"]),
      melts: { fluid: moltenOf(ore), mb: balance.foundry.mbPerChunk },
    }),
    defineItem({
      ...basic(`item.${ore}_crystal`, `item.ore_crystal${swap(ore)}`, ["ore", "crystal"]),
      melts: { fluid: moltenOf(ore), mb: balance.foundry.mbPerChunk },
    }),
  ]),
  defineItem({
    ...basic("item.clay_bucket_brine", "item.clay_bucket_water@brine", ["tool"]),
    maxStack: 1,
    charges: { max: 4, emptyItem: "item.clay_bucket" },
    holds: "fluid.brine",
  }),
] as const;

const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

export const sparkMachineBlocks = [
  defineBlock({
    ...cube,
    id: "block.steel_block",
    name: "block.steel_block.name",
    hardness: 4,
    tool: "pickaxe",
    drops: one("item.steel_block"),
    sprite: "block.steel_block",
    faces: { top: "block.iron_block.top@steel", front: "block.iron_block.front@steel" },
    tags: ["metal"],
  }),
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
    requires: AFTER_GALE,
    xp: ENGINEERING(4),
  });

/** One job of a machine at full share: one thing in, what it makes out. */
const work = <const Id extends string>(
  id: Id,
  station: string,
  from: readonly (readonly [string, number])[],
  makes: { item: string; count: number; chance?: number }[],
  timeSec: number,
  fluid: { fluidIn?: { fluid: string; mb: number }; fluidOut?: { fluid: string; mb: number } } = {},
  loot?: RecipeDef["loot"],
) =>
  defineRecipe({
    id,
    station,
    inputs: from.map(([item, n]) => input(item, n)),
    outputs: makes,
    ...fluid,
    ...(loot ? { loot } : {}),
    timeSec,
    requires: AFTER_GALE,
    xp: ENGINEERING(1),
  });

const sec = s.sec;
const ladder = balance.ladder;
const chunk = (ore: Ore) => `item.${ore}_chunk`;
const grit = (ore: Ore) => `item.${ore}_grit`;

/**
 * The electric furnace smelts what a furnace smelts, a half again as fast
 * and with no fuel (5.3), and iron and skysilver too: every furnace recipe
 * is made again here without its fuel.
 */
const electricFurnace = [...forgeRecipes, ...torqueRecipes]
  .filter((recipe) => recipe.station === "station.furnace")
  .map((recipe) =>
    defineRecipe({
      ...recipe,
      id: recipe.id.replace(/^recipe\./, "recipe.electric_"),
      station: "station.electric_furnace",
      inputs: recipe.inputs.filter((one) => !("tag" in one.ref && one.ref.tag === "fuel")),
      timeSec: recipe.timeSec / s.furnaceSpeed,
      requires: AFTER_GALE,
    }),
  );

/** What only the electric furnace (and the Foundry) smelts: iron and skysilver, and every rung of the ladder. */
const smeltsAt = (ore: Ore) =>
  [
    ...(ore === "iron" || ore === "skysilver" ? [chunk(ore), grit(ore)] : []),
    `item.${ore}_clean_grit`,
    `item.${ore}_crystal`,
  ].map((from) =>
    work(
      `recipe.electric_smelt_${from.slice("item.".length)}`,
      "station.electric_furnace",
      [[from, 1]],
      output(`item.${ore}_ingot`),
      balance.furnace.smeltSec / s.furnaceSpeed,
    ),
  );

/** Copper and tin's new rungs smelt in a plain furnace too, with fuel. */
const furnaceSmelts = (["copper", "tin"] as const).flatMap((ore) =>
  [`item.${ore}_clean_grit`, `item.${ore}_crystal`].map((from) =>
    defineRecipe({
      id: `recipe.smelt_${from.slice("item.".length)}`,
      station: "station.furnace",
      inputs: [input(from, 1), { ref: { tag: "fuel" }, count: 1 }],
      outputs: output(`item.${ore}_ingot`),
      timeSec: balance.furnace.smeltSec,
      requires: AFTER_GALE,
      xp: { skill: "skill.smithing", amount: 4 },
    }),
  ),
);

/** The compressor packs what the workbench packs, nine into one, one at a time (5.3). */
const COMPRESSED = ["cobblestone", "dirt", "gravel", "sand", "dust"] as const;

export const sparkMachineRecipes = [
  // The machines (5.3): each on a frame of steel.
  workbench(
    "recipe.pulverizer",
    [
      ["item.steel_ingot", 4],
      ["item.crusher", 1],
    ],
    "item.pulverizer",
  ),
  workbench(
    "recipe.electric_furnace",
    [
      ["item.steel_ingot", 4],
      ["item.furnace", 1],
      ["item.conductive_alloy", 2],
    ],
    "item.electric_furnace",
  ),
  workbench(
    "recipe.alloy_smelter",
    [
      ["item.steel_ingot", 4],
      ["item.brick", 8],
      ["item.conductive_alloy", 1],
    ],
    "item.alloy_smelter",
  ),
  workbench(
    "recipe.washer",
    [
      ["item.steel_ingot", 4],
      ["item.fan", 1],
      ["item.rain_barrel", 1],
    ],
    "item.washer",
  ),
  workbench(
    "recipe.chemical_bath",
    [
      ["item.steel_ingot", 4],
      ["item.glass", 4],
      ["item.washer", 1],
    ],
    "item.chemical_bath",
  ),
  workbench(
    "recipe.centrifuge",
    [
      ["item.steel_ingot", 4],
      ["item.press", 1],
    ],
    "item.centrifuge",
  ),
  workbench(
    "recipe.compressor",
    [
      ["item.steel_ingot", 4],
      ["item.piston", 1],
    ],
    "item.compressor",
  ),
  workbench(
    "recipe.electric_sieve",
    [
      ["item.steel_ingot", 4],
      ["item.auto_sieve", 1],
      ["item.conductive_alloy", 2],
    ],
    "item.electric_sieve",
  ),
  workbench(
    "recipe.charger",
    [
      ["item.steel_ingot", 4],
      ["item.copper_capacitor", 1],
    ],
    "item.charger",
  ),
  workbench(
    "recipe.mixer",
    [
      ["item.steel_ingot", 2],
      ["item.rain_barrel", 1],
      ["item.copper_gear", 2],
    ],
    "item.mixer",
  ),
  // The cards (call 20): conductive alloy and a part of their kind.
  workbench(
    "recipe.speed_card",
    [
      ["item.conductive_alloy", 2],
      ["item.copper_gear", 2],
    ],
    "item.speed_card",
  ),
  workbench(
    "recipe.efficiency_card",
    [
      ["item.conductive_alloy", 2],
      ["item.spark_dust", 4],
    ],
    "item.efficiency_card",
  ),
  workbench(
    "recipe.capacity_card",
    [
      ["item.conductive_alloy", 2],
      ["item.copper_chest_kit", 1],
    ],
    "item.capacity_card",
  ),
  // The backpack and chest cards (call 45): conductive alloy and a part of their kind.
  ...(
    [
      [
        "magnet",
        [
          ["item.iron_ingot", 1],
          ["item.spark_dust", 2],
        ],
      ],
      ["restock", [["item.funnel", 1]]],
      ["feeding", [["item.bowl", 1]]],
      ["compacting", [["item.piston", 1]]],
      [
        "sorting",
        [
          ["item.copper_gear", 1],
          ["item.glass", 1],
        ],
      ],
      ["filter", [["item.string_mesh", 1]]],
    ] as const
  ).map(([kind, part]) =>
    workbench(`recipe.${kind}_card`, [["item.conductive_alloy", 2], ...part], `item.${kind}_card`),
  ),
  workbench("recipe.steel_block", [["item.steel_ingot", 9]], "item.steel_block"),
  workbench("recipe.steel_block_ingots", [["item.steel_block", 1]], "item.steel_ingot", 9),
  work(
    "recipe.press_steel",
    "station.press",
    [["item.steel_ingot", 1]],
    output("item.steel_sheet"),
    balance.torque.pressSec,
  ),
  // The alloy smelter (5.3): steel, bronze and conductive alloy, faster than by hand.
  work(
    "recipe.alloy_steel",
    "station.alloy_smelter",
    [
      ["item.iron_ingot", 1],
      ["item.charcoal", 2],
    ],
    output("item.steel_ingot"),
    sec.alloy,
  ),
  work(
    "recipe.alloy_bronze",
    "station.alloy_smelter",
    [
      ["item.copper_ingot", 3],
      ["item.tin_ingot", 1],
    ],
    output("item.bronze_ingot", 4),
    sec.alloy,
  ),
  work(
    "recipe.alloy_conductive",
    "station.alloy_smelter",
    [
      ["item.copper_ingot", 1],
      ["item.spark_dust", 2],
    ],
    output("item.conductive_alloy"),
    sec.alloy,
  ),
  // The ladder (call 18): one chunk, a step a machine.
  ...LADDER_ORES.flatMap((ore) => [
    work(
      `recipe.pulverize_${ore}`,
      "station.pulverizer",
      [[chunk(ore), 1]],
      output(grit(ore), ladder.pulverizer),
      sec.pulverize,
    ),
    work(
      `recipe.wash_${ore}`,
      "station.washer",
      [[chunk(ore), 1]],
      output(`item.${ore}_clean_grit`, ladder.washer),
      sec.wash,
      { fluidIn: { fluid: "fluid.water", mb: s.washMb } },
    ),
    work(
      `recipe.bathe_${ore}`,
      "station.chemical_bath",
      [[chunk(ore), 1]],
      output(`item.${ore}_crystal`, ladder.chemicalBath),
      sec.bath,
      { fluidIn: { fluid: "fluid.brine", mb: s.bathMb } },
    ),
    ...smeltsAt(ore),
  ]),
  ...furnaceSmelts,
  ...electricFurnace,
  // The pulverizer breaks stone down a step at a time, as the auto-hammer does.
  ...(
    [
      ["cobblestone", "gravel"],
      ["gravel", "sand"],
      ["sand", "dust"],
    ] as const
  ).map(([from, to]) =>
    work(
      `recipe.pulverize_${from}`,
      "station.pulverizer",
      [[`item.${from}`, 1]],
      output(`item.${to}`),
      sec.pulverize / 2,
    ),
  ),
  // The centrifuge spins spark dust out of dust, and leaves sand.
  work(
    "recipe.spin_dust",
    "station.centrifuge",
    [["item.dust", 1]],
    [
      { item: "item.sand", count: 1 },
      { item: "item.spark_dust", count: 1, chance: s.centrifugeSparkDust },
    ],
    sec.spin,
  ),
  ...COMPRESSED.flatMap((material) =>
    ([1, 2] as const).map((tier) =>
      work(
        `recipe.compressor_${material}_x${tier}`,
        "station.compressor",
        [[tier === 1 ? `item.${material}` : `item.${material}_x1`, 9]],
        output(`item.${material}_x${tier}`),
        sec.compress,
      ),
    ),
  ),
  // The mixer (5.3): a thousand mb of water and a salt make brine.
  work("recipe.mix_brine", "station.mixer", [["item.salt", 1]], [], balance.mixer.sec, {
    fluidIn: { fluid: "fluid.water", mb: balance.mixer.brineMb },
    fluidOut: { fluid: "fluid.brine", mb: balance.mixer.brineMb },
  }),
] as const;
