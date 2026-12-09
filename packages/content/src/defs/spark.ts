import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef } from "../schema";

/**
 * v0.6 stage A, Spark (docs/27-milestone-v0.6-spec.md, 5.2 and D-205): the
 * second network of engine 4. Generators, cables, wire connectors, poles,
 * transformers and capacitors are tile entities with a `networkNode` on
 * `network.spark`. A dynamo stands on both networks: a Torque sink and a
 * Spark source. Everything here opens with the third Blooming.
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const ENGINEERING = (amount: number) => ({ skill: "skill.engineering", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];

export const SPARK = "network.spark";
const s = balance.spark;

/** The three tiers of cable, connector, spool and capacitor, from copper up (call 14). */
export const SPARK_TIERS = ["copper", "iron", "skysilver"] as const;
const tierOf = (metal: (typeof SPARK_TIERS)[number]) => SPARK_TIERS.indexOf(metal) + 1;
const swap = (metal: string) => (metal === "copper" ? "" : `@${metal}`);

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

/** Metal pieces: any tool picks them up, and they give themselves back. */
const machine = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

const node = (
  role: "producer" | "consumer" | "storage" | "conduit",
  more: Partial<Extract<ComponentDef, { kind: "networkNode" }>> = {},
): ComponentDef => ({ kind: "networkNode", network: SPARK, role, ...more });

/** A Spark piece. `sprite` is its idle look; `working` adds a look while it runs. */
function piece<const Name extends string>(
  name: Name,
  components: ComponentDef[],
  opts: { sprite?: string; working?: string; walk?: boolean; tags?: string[] } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    // Cables lie flat and are walked over, as track is (call 22).
    blocksMovement: opts.walk !== true,
    breakable: machine(`item.${name}`),
    components,
    sprite: opts.sprite ?? `te.${name}.idle`,
    ...(opts.working ? { looks: { working: opts.working } } : {}),
    tags: opts.tags ?? ["spark"],
  });
}

export const sparkTileEntities = [
  piece(
    "dynamo",
    [
      // A Torque sink first: Torque's solver reads the first node on its network.
      { kind: "networkNode", network: "network.torque", role: "consumer", rate: s.dynamoTu },
      node("producer", { rate: s.source.dynamo, drive: "torque" }),
    ],
    { working: "te.dynamo.working", tags: ["spark", "torque"] },
  ),
  piece(
    "stirling",
    [
      { kind: "container", slots: 1, filter: ["fuel"] },
      node("producer", { rate: s.source.stirling, drive: "fuel" }),
    ],
    { working: "te.stirling.working" },
  ),
  piece("solar_panel", [node("producer", { rate: s.source.solar, drive: "sun" })]),
  ...SPARK_TIERS.map((metal) =>
    piece(`${metal}_cable`, [node("conduit", { tier: tierOf(metal) })], {
      sprite: `te.cable${swap(metal)}`,
      walk: true,
    }),
  ),
  ...SPARK_TIERS.map((metal) =>
    piece(
      `${metal}_connector`,
      [node("conduit", { tier: tierOf(metal), span: s.span[tierOf(metal) - 1] ?? 12 })],
      { sprite: `te.connector${swap(metal)}`, tags: ["spark", "connector"] },
    ),
  ),
  // A pole lifts a connector a layer up, so wires run over heads (5.2).
  piece("wood_pole", [], { sprite: "te.pole", tags: ["pole"] }),
  piece("steel_pole", [], { sprite: "te.pole@steel", tags: ["pole"] }),
  piece("transformer_low", [node("conduit", { joins: [1, 2] })], {
    sprite: "te.transformer",
    tags: ["spark", "transformer"],
  }),
  piece("transformer_high", [node("conduit", { joins: [2, 3] })], {
    sprite: "te.transformer@high",
    tags: ["spark", "transformer"],
  }),
  ...SPARK_TIERS.map((metal) =>
    piece(
      `${metal}_capacitor`,
      [node("storage", { capacity: s.capacitor[tierOf(metal) - 1] ?? 0 })],
      { sprite: `te.capacitor${swap(metal)}` },
    ),
  ),
] as const;

/** Each placeable piece, with the look its item shows. */
const PLACED: readonly (readonly [string, string])[] = [
  ["dynamo", "te.dynamo.idle"],
  ["stirling", "te.stirling.idle"],
  ["solar_panel", "te.solar_panel.idle"],
  ...SPARK_TIERS.map((metal) => [`${metal}_cable`, `te.cable${swap(metal)}`] as const),
  ...SPARK_TIERS.map((metal) => [`${metal}_connector`, `te.connector${swap(metal)}`] as const),
  ["wood_pole", "te.pole"],
  ["steel_pole", "te.pole@steel"],
  ["transformer_low", "te.transformer"],
  ["transformer_high", "te.transformer@high"],
  ...SPARK_TIERS.map((metal) => [`${metal}_capacitor`, `te.capacitor${swap(metal)}`] as const),
];

export const sparkItems = [
  ...PLACED.map(([name, sprite]) =>
    defineItem({ ...basic(`item.${name}`, sprite, ["spark"]), places: `te.${name}` }),
  ),
  ...SPARK_TIERS.map((metal) =>
    defineItem({
      ...basic(`item.${metal}_spool`, `item.spool${swap(metal)}`, ["spool"]),
      use: { kind: "spool", tier: tierOf(metal) },
    }),
  ),
  // Steel (call 19): the machines' frame metal. Its sheet and block come with the machines.
  defineItem(basic("item.steel_ingot", "item.ingot@steel", ["ingot", "metal"])),
  defineItem(basic("item.steel_nugget", "item.nugget@steel", ["nugget"])),
  defineItem(basic("item.conductive_alloy", "item.ingot@alloy", ["ingot"])),
  defineItem(basic("item.spark_dust", "item.spark_dust", ["dust"])),
  // Volt's keepsake (5.1, D-101): how the Tender built machines to tend the first gardens.
  defineItem({
    ...basic("item.tender_schematic", "item.chart@schematic", ["keepsake"]),
    maxStack: 1,
    sellPrice: balance.economy.prices.keepsake,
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

/**
 * Folded by hand at the anvil (D-210): slow, but it needs no machine, so the
 * first steel and alloy are within reach before the alloy smelter.
 */
const anvil = <const Id extends string>(
  id: Id,
  from: readonly (readonly [string, number])[],
  makes: string,
) =>
  defineRecipe({
    id,
    station: "station.anvil",
    inputs: from.map(([item, n]) => input(item, n)),
    outputs: output(makes),
    timeSec: s.handAlloySec,
    requires: AFTER_GALE,
    xp: { skill: "skill.smithing", amount: 6 },
  });

const ingot = (metal: string) => `item.${metal}_ingot`;

export const sparkRecipes = [
  anvil(
    "recipe.steel_by_hand",
    [
      ["item.iron_ingot", 1],
      ["item.charcoal", 2],
    ],
    "item.steel_ingot",
  ),
  anvil(
    "recipe.conductive_alloy_by_hand",
    [
      ["item.copper_ingot", 1],
      ["item.spark_dust", 2],
    ],
    "item.conductive_alloy",
  ),
  workbench("recipe.steel_nuggets", [["item.steel_ingot", 1]], "item.steel_nugget", 9),
  workbench("recipe.steel_ingot", [["item.steel_nugget", 9]], "item.steel_ingot"),
  workbench(
    "recipe.dynamo",
    [
      ["item.copper_ingot", 4],
      ["item.gearbox", 1],
      ["item.conductive_alloy", 2],
    ],
    "item.dynamo",
  ),
  workbench(
    "recipe.stirling",
    [
      ["item.steel_ingot", 4],
      ["item.furnace", 1],
    ],
    "item.stirling",
  ),
  workbench(
    "recipe.solar_panel",
    [
      ["item.glass", 3],
      ["item.steel_ingot", 2],
      ["item.conductive_alloy", 1],
    ],
    "item.solar_panel",
  ),
  workbench(
    "recipe.copper_cable",
    [
      ["item.copper_ingot", 1],
      ["item.linen", 1],
    ],
    "item.copper_cable",
    4,
  ),
  ...(["iron", "skysilver"] as const).map((metal) =>
    workbench(
      `recipe.${metal}_cable`,
      [
        [ingot(metal), 1],
        ["item.conductive_alloy", 1],
      ],
      `item.${metal}_cable`,
      4,
    ),
  ),
  ...SPARK_TIERS.flatMap((metal) => [
    workbench(
      `recipe.${metal}_connector`,
      [
        [ingot(metal), 1],
        ["item.glass", 1],
      ],
      `item.${metal}_connector`,
      2,
    ),
    workbench(`recipe.${metal}_spool`, [[ingot(metal), 2]], `item.${metal}_spool`),
    workbench(
      `recipe.${metal}_capacitor`,
      [
        [ingot(metal), 4],
        ["item.spark_dust", 4 * 2 ** (tierOf(metal) - 1)],
      ],
      `item.${metal}_capacitor`,
    ),
  ]),
  workbench("recipe.wood_pole", [["item.heartwood_planks", 3]], "item.wood_pole", 2),
  workbench("recipe.steel_pole", [["item.steel_ingot", 2]], "item.steel_pole", 2),
  workbench(
    "recipe.transformer_low",
    [
      ["item.steel_ingot", 2],
      ["item.copper_ingot", 2],
      ["item.iron_ingot", 2],
    ],
    "item.transformer_low",
  ),
  workbench(
    "recipe.transformer_high",
    [
      ["item.steel_ingot", 2],
      ["item.iron_ingot", 2],
      ["item.skysilver_ingot", 2],
    ],
    "item.transformer_high",
  ),
] as const;
