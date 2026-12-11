import { bigWorksPatterns } from "./bigWorks";
import { balance } from "../balance";
import { defineBlock, defineFluid, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { PatternDef } from "../schema";
import { heartcraftPatterns } from "./heartcraft";
import { stargazingPatterns } from "./stargazing";
import { METALS, PART_MB, moltenOf } from "./forge";

/**
 * v0.3 stage A, the Foundry (docs/24-milestone-v0.3-spec.md, 5 and 6.2,
 * D-077): seared clay and foundry bricks, the Foundry and its cells, magma
 * heat, molten metals and bronze, casts and casting, and metal blocks. Like
 * the rest of the Forge it waits for the first Blooming.
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;
const SMITHING = (amount: number) => ({ skill: "skill.smithing", amount }) as const;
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

/** Everything that may stand in the ring of a Foundry (6.2). */
export const FOUNDRY_WALL = "foundry_wall";

// Fluids

const { copper, tin } = balance.foundry.bronze;
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const bronzeParts = gcd(copper, tin);

/** The band each molten metal draws in a tank gauge. */
const GAUGE: Record<(typeof METALS)[number], string> = {
  copper: "warm-3",
  tin: "metal-4",
  bronze: "wood-4",
  iron: "metal-2",
  skysilver: "sky-3",
};

export const foundryFluids = METALS.map((metal) =>
  defineFluid({
    id: moltenOf(metal),
    name: `fluid.molten_${metal}.name`,
    sprite: `ui.fluid.molten${metal === "copper" ? "" : `@${metal}`}`,
    molten: true,
    gauge: GAUGE[metal],
    ...(metal === "bronze"
      ? {
          alloy: [
            { fluid: moltenOf("copper"), parts: copper / bronzeParts },
            { fluid: moltenOf("tin"), parts: tin / bronzeParts },
          ],
        }
      : {}),
  }),
);

// Blocks

const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

export const foundryBlocks = [
  defineBlock({
    ...cube,
    id: "block.foundry_brick",
    name: "block.foundry_brick.name",
    hardness: 3,
    tool: "pickaxe",
    drops: one("item.foundry_brick"),
    sprite: "block.foundry_brick",
    tags: ["stone", FOUNDRY_WALL],
  }),
  ...METALS.map((metal) =>
    defineBlock({
      ...cube,
      id: `block.${metal}_block`,
      name: `block.${metal}_block.name`,
      hardness: 4,
      tool: "pickaxe",
      drops: one(`item.${metal}_block`),
      sprite: `block.${metal}_block`,
      // Skysilver's is a ramp swap of iron's drawing (D-188).
      ...(metal === "skysilver"
        ? {
            faces: {
              top: "block.iron_block.top@skysilver",
              front: "block.iron_block.front@skysilver",
            },
          }
        : {}),
      tags: ["metal"],
    }),
  ),
];

// Casts (5.3): a wooden pattern of each shape is pressed into clay and fired.

interface Shape {
  /** The shape, which names its pattern and cast. */
  readonly id: string;
  /** What it takes of a molten metal. */
  readonly mb: number;
  readonly sec: number;
  /** What it makes of each metal that has one. */
  readonly makes: (metal: (typeof METALS)[number]) => string | undefined;
}

const { casting } = balance;
const partOf = (part: string) => (metal: (typeof METALS)[number]) =>
  metal === "tin" ? undefined : `item.${metal}_${part}`;

export const SHAPES: readonly Shape[] = [
  {
    id: "ingot",
    mb: balance.foundry.mbPerIngot,
    sec: casting.ingotSec,
    makes: (metal) => `item.${metal}_ingot`,
  },
  {
    id: "nugget",
    mb: balance.foundry.mbPerNugget,
    sec: casting.ingotSec,
    makes: (metal) => `item.${metal}_nugget`,
  },
  ...["axe", "pickaxe", "shovel", "hoe", "hammer"].map((kind) => ({
    id: `${kind}_head`,
    mb: PART_MB.head,
    sec: casting.partSec,
    makes: partOf(`${kind}_head`),
  })),
  { id: "sickle_blade", mb: PART_MB.blade, sec: casting.partSec, makes: partOf("sickle_blade") },
  {
    id: "can_body",
    mb: PART_MB.blade,
    sec: casting.partSec,
    makes: (metal) => (metal === "copper" ? "item.copper_can_body" : undefined),
  },
  { id: "handle", mb: PART_MB.fitting, sec: casting.partSec, makes: partOf("handle") },
  { id: "binding", mb: PART_MB.fitting, sec: casting.partSec, makes: partOf("binding") },
  { id: "hook", mb: PART_MB.fitting, sec: casting.partSec, makes: partOf("hook") },
];

export const castItems = SHAPES.flatMap((shape) => [
  defineItem({
    ...basic(`item.pattern_${shape.id}`, `item.cast.${shape.id}@pattern`, ["pattern"]),
    maxStack: 1,
  }),
  defineItem({
    ...basic(`item.cast_${shape.id}_unfired`, `item.cast.${shape.id}@unfired`, ["cast_unfired"]),
    maxStack: 1,
  }),
  defineItem({ ...basic(`item.cast_${shape.id}`, `item.cast.${shape.id}`, ["cast"]), maxStack: 1 }),
]);

// Items

export const foundryItems = [
  defineItem(basic("item.seared_clay")),
  defineItem({
    ...basic("item.foundry_brick", "item.foundry_brick", ["stone"]),
    places: "block.foundry_brick",
  }),
  ...METALS.map((metal) =>
    defineItem({
      ...basic(`item.${metal}_block`, `item.metal_block${metal === "copper" ? "" : `@${metal}`}`),
      places: `block.${metal}_block`,
    }),
  ),
  defineItem({ ...basic("item.foundry"), places: "te.foundry" }),
  defineItem({ ...basic("item.foundry_drain"), places: "te.foundry_drain" }),
  defineItem({ ...basic("item.foundry_faucet"), places: "te.foundry_faucet" }),
  defineItem({ ...basic("item.casting_table"), places: "te.casting_table" }),
  defineItem({ ...basic("item.casting_basin"), places: "te.casting_basin" }),
  // Clay buckets of molten metal (5.3), like magma's.
  ...METALS.map((metal) =>
    defineItem({
      ...basic(`item.clay_bucket_molten_${metal}`, `item.clay_bucket_magma@${metal}`, [
        "tool",
        "bucket_molten",
      ]),
      maxStack: 1,
      charges: { max: 4, emptyItem: "item.clay_bucket" },
      use: { kind: "pour" },
      holds: moltenOf(metal),
    }),
  ),
  ...castItems,
];

// Tile entities

const stonework = (item: string, requiresEmpty = false) => ({
  hardness: 2,
  tool: "pickaxe" as const,
  minTier: 0,
  drops: one(item),
  ...(requiresEmpty ? { requiresEmpty: true } : {}),
});

const MOLTEN = METALS.map(moltenOf);

export const foundryTileEntities = [
  defineTileEntity({
    id: "te.foundry",
    name: "te.foundry.name",
    footprint: [1, 1],
    blocksMovement: true,
    // What it holds is put somewhere safe when it is broken (6.2).
    breakable: stonework("item.foundry"),
    components: [
      { kind: "multiblockController", pattern: "pattern.foundry" },
      { kind: "processor", station: "station.foundry", auto: { inSlots: 4, outSlots: 0 } },
      { kind: "foundry", tankMb: balance.foundry.tankMb, magmaMb: balance.foundry.magmaMb },
      { kind: "light", value: 3, color: "warm", when: "working" },
    ],
    sprite: "te.foundry.idle",
    looks: { working: "te.foundry.working" },
    tags: [FOUNDRY_WALL],
  }),
  defineTileEntity({
    id: "te.foundry_drain",
    name: "te.foundry_drain.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.foundry_drain"),
    components: [{ kind: "drain" }],
    sprite: "te.foundry_drain.idle",
    tags: [FOUNDRY_WALL],
  }),
  defineTileEntity({
    id: "te.foundry_faucet",
    name: "te.foundry_faucet.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.foundry_faucet"),
    components: [{ kind: "faucet" }],
    sprite: "te.foundry_faucet.idle",
    looks: { open: "te.foundry_faucet.open" },
    tags: [FOUNDRY_WALL],
  }),
  defineTileEntity({
    id: "te.casting_table",
    name: "te.casting_table.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.casting_table", true),
    components: [
      { kind: "processor", station: "station.casting_table", auto: { inSlots: 1, outSlots: 1 } },
      { kind: "tank", capacityMb: casting.blockMb, accepts: MOLTEN },
      { kind: "light", value: 2, color: "warm", when: "working" },
    ],
    sprite: "te.casting_table.idle",
    looks: { working: "te.casting_table.working", ready: "te.casting_table.ready" },
    tags: [],
  }),
  defineTileEntity({
    id: "te.casting_basin",
    name: "te.casting_basin.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.casting_basin", true),
    components: [
      { kind: "processor", station: "station.casting_basin", auto: { inSlots: 0, outSlots: 1 } },
      { kind: "tank", capacityMb: casting.blockMb, accepts: MOLTEN },
      { kind: "light", value: 2, color: "warm", when: "working" },
    ],
    sprite: "te.casting_basin.idle",
    looks: { working: "te.casting_basin.working", ready: "te.casting_basin.ready" },
    tags: [],
  }),
] as const;

/**
 * The Foundry (6.2): a 3x3 floor of foundry bricks, and above it a ring of
 * eight with the middle open for the melt. The controller stands in the
 * middle of one side of the ring (here the south), and the rest of the ring
 * is foundry bricks, drains and faucets, with at least one drain. Checked in
 * all four turns.
 */
const ring = [-1, 0, 1].flatMap((dx) => [-2, -1, 0].map((dy) => ({ dx, dy })));
export const patterns: readonly PatternDef[] = [
  {
    id: "pattern.foundry",
    controller: "te.foundry",
    rotates: true,
    cells: [
      ...ring.map(({ dx, dy }) => ({ dx, dy, dz: -1, block: "block.foundry_brick" })),
      ...ring
        .filter(({ dx, dy }) => !(dx === 0 && dy === 0))
        .map(({ dx, dy }) =>
          dx === 0 && dy === -1
            ? { dx, dy, dz: 0, empty: true as const }
            : { dx, dy, dz: 0, tag: FOUNDRY_WALL },
        ),
    ],
    atLeast: [{ tileEntity: "te.foundry_drain", count: 1 }],
  },
  ...bigWorksPatterns,
  ...heartcraftPatterns,
  ...stargazingPatterns,
];

// Recipes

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

/** Fired in the kiln with a bit of fuel, as v0.2's clay is. */
const firing = <const Id extends string>(id: Id, from: string, makes: string) =>
  defineRecipe({
    id,
    station: "station.kiln",
    inputs: [input(from, 1), { ref: { tag: "fuel" }, count: 1 }],
    outputs: output(makes),
    timeSec: 12,
    requires: AFTER_BLOOM,
    xp: SMITHING(3),
  });

/** Smithing XP for casting this much metal, to whoever takes it out (D-061). */
const castXp = (mb: number) => SMITHING(Math.max(1, Math.round((mb / 100) * casting.xpPer100Mb)));

export const foundryRecipes = [
  workbench(
    "recipe.seared_clay",
    [
      ["item.clay", 2],
      ["item.gravel", 1],
      ["item.sand", 1],
    ],
    "item.seared_clay",
    2,
  ),
  firing("recipe.foundry_brick", "item.seared_clay", "item.foundry_brick"),
  workbench(
    "recipe.foundry",
    [
      ["item.foundry_brick", 4],
      ["item.furnace", 1],
      ["item.copper_ingot", 2],
    ],
    "item.foundry",
  ),
  workbench(
    "recipe.foundry_drain",
    [
      ["item.foundry_brick", 3],
      ["item.copper_ingot", 1],
      ["item.clay_bucket", 1],
    ],
    "item.foundry_drain",
  ),
  workbench(
    "recipe.foundry_faucet",
    [
      ["item.foundry_brick", 3],
      ["item.copper_ingot", 1],
    ],
    "item.foundry_faucet",
  ),
  ...(["casting_table", "casting_basin"] as const).map((piece) =>
    workbench(
      `recipe.${piece}`,
      [
        ["item.foundry_brick", 6],
        ["item.copper_ingot", 1],
      ],
      `item.${piece}`,
    ),
  ),
  // Metal blocks keep nine ingots, and give them back.
  ...METALS.flatMap((metal) => [
    workbench(`recipe.${metal}_block`, [[`item.${metal}_ingot`, 9]], `item.${metal}_block`),
    workbench(
      `recipe.${metal}_block_ingots`,
      [[`item.${metal}_block`, 1]],
      `item.${metal}_ingot`,
      9,
    ),
  ]),
  // Casts: a pattern carved at the Tool Bench, pressed into clay, then fired.
  ...SHAPES.flatMap((shape) => [
    defineRecipe({
      id: `recipe.pattern_${shape.id}`,
      station: "station.tool_bench",
      inputs: [input("item.heartwood_planks", 2)],
      outputs: output(`item.pattern_${shape.id}`),
      timeSec: 2,
      requires: AFTER_BLOOM,
    }),
    defineRecipe({
      id: `recipe.cast_${shape.id}_unfired`,
      station: "station.workbench",
      inputs: [{ ...input(`item.pattern_${shape.id}`, 1), consumed: false }, input("item.clay", 2)],
      outputs: output(`item.cast_${shape.id}_unfired`),
      timeSec: 2,
      requires: AFTER_BLOOM,
    }),
    firing(`recipe.cast_${shape.id}`, `item.cast_${shape.id}_unfired`, `item.cast_${shape.id}`),
  ]),
  // Casting (6.2): what a faucet pours cools in the cast into the thing.
  ...SHAPES.flatMap((shape) =>
    METALS.flatMap((metal) => {
      const makes = shape.makes(metal);
      if (!makes) return [];
      return [
        defineRecipe({
          id: `recipe.cast_${metal}_${shape.id}`,
          station: "station.casting_table",
          inputs: [{ ...input(`item.cast_${shape.id}`, 1), consumed: false }],
          fluidIn: { fluid: moltenOf(metal), mb: shape.mb },
          outputs: output(makes),
          timeSec: shape.sec,
          requires: AFTER_BLOOM,
          xp: castXp(shape.mb),
        }),
      ];
    }),
  ),
  ...METALS.map((metal) =>
    defineRecipe({
      id: `recipe.cast_${metal}_block`,
      station: "station.casting_basin",
      inputs: [],
      fluidIn: { fluid: moltenOf(metal), mb: casting.blockMb },
      outputs: output(`item.${metal}_block`),
      timeSec: casting.blockSec,
      requires: AFTER_BLOOM,
      xp: castXp(casting.blockMb),
    }),
  ),
];
