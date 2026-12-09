import { balance } from "../balance";
import { defineBlock, defineItem, defineRecipe, defineSpecies, defineTileEntity } from "../define";
import { FOOD } from "./food";
import type { ComponentDef, FLOWER_TYPES, RARITIES } from "../schema";

/**
 * v0.7 stage B, Florabinding (docs/28-milestone-v0.7-spec.md, 5.3, D-234,
 * D-248): magic flowers made at the Petal Apothecary, spreaders, pools and
 * the Tending Wand on the Nectar network, the Runic Table and its runes,
 * livingwood and livingstone from the Purifying Daisy, and bloomsteel from a
 * pool. Everything here opens with the third Blooming, as Spark does.
 *
 * The four wildflowers of the flower types no flower had yet (frost, storm,
 * shadow, zephyr) come here too, since the magic flowers ask for them.
 *
 * Every look is a ramp swap until Dotquill is back (spec 17).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const ARCANA = (amount: number) => ({ skill: "skill.arcana", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const roll = (item: string, min: number, max: number, chance = 1) => ({ item, min, max, chance });
const input = (item: string, count: number) => ({ ref: { item }, count });
const typed = (type: (typeof FLOWER_TYPES)[number], count: number) => ({
  ref: { tag: `flower_${type}` },
  count,
});
const output = (item: string, count = 1) => [{ item, count }];
const tagged = (...tags: string[]): string[] => tags;

export const NECTAR = "network.nectar";
const n = balance.nectar;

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

// The four new wildflowers (D-248): grown like the six of v0.2.

interface Wildflower {
  type: (typeof FLOWER_TYPES)[number];
  rarity: (typeof RARITIES)[number];
  base: "daisy" | "bluebell" | "poppy" | "buttercup";
}

const WILDFLOWERS = {
  // Frost: a pale bell that keeps a little rime on it.
  rimebell: { type: "frost", rarity: "uncommon", base: "bluebell" },
  // Storm: a grey cup that hums before rain.
  stormwort: { type: "storm", rarity: "uncommon", base: "buttercup" },
  // Shadow: a dark poppy that opens at dusk.
  duskpetal: { type: "shadow", rarity: "uncommon", base: "poppy" },
  // Zephyr: a sky-blue daisy whose petals turn in a breeze.
  windwisp: { type: "zephyr", rarity: "uncommon", base: "daisy" },
} as const satisfies Record<string, Wildflower>;

type WildflowerName = keyof typeof WILDFLOWERS;
export const WILDFLOWER_NAMES = Object.keys(WILDFLOWERS) as WildflowerName[];

export const wildflowerSpecies = WILDFLOWER_NAMES.map((name) => {
  const flower: Wildflower = WILDFLOWERS[name];
  return defineSpecies({
    id: `species.${name}`,
    kind: "flower",
    type: flower.type,
    rarity: flower.rarity,
    growSec: 300,
    harvest: { rolls: [roll(`item.${name}`, 1, 1), roll(`item.${name}_seeds`, 1, 1, 0.6)] },
    xp: { skill: "skill.farming", amount: 5 },
  });
});

const wildflowerItems = WILDFLOWER_NAMES.flatMap((name) => {
  const flower: Wildflower = WILDFLOWERS[name];
  return [
    defineItem({
      id: `item.${name}`,
      name: `item.${name}.name`,
      description: `item.${name}.desc`,
      sprite: `item.${flower.base}@${name}`,
      maxStack: 99,
      tags: tagged("plant", "flower"),
      hasQuality: true,
      food: FOOD.flower,
    }),
    defineItem({
      id: `item.${name}_seeds`,
      name: `item.${name}_seeds.name`,
      description: `item.${name}_seeds.desc`,
      sprite: `item.${flower.base}_seeds@${name}`,
      maxStack: 99,
      tags: tagged("plant", "seed"),
      places: `te.flower_${name}`,
    }),
  ];
});

const plant = { hardness: 0.2, tool: "any", minTier: 0 } as const;

const wildflowerEntities = WILDFLOWER_NAMES.map((name) => {
  const flower: Wildflower = WILDFLOWERS[name];
  return defineTileEntity({
    id: `te.flower_${name}`,
    name: `te.flower_${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["grass", "soil"],
    breakable: { ...plant, drops: { rolls: [roll(`item.${name}_seeds`, 1, 1)] } },
    components: [{ kind: "growable", species: `species.${name}` }],
    sprite: `crop.${flower.base}.sprout`,
    looks: { bloom: `crop.${flower.base}.bloom@${name}` },
    tags: tagged("plant", "decor"),
  });
});

// Magic flowers (5.3): tile entities, placed like a machine, never planted.

const node = (
  role: "producer" | "consumer" | "storage" | "conduit",
  more: Partial<Extract<ComponentDef, { kind: "networkNode" }>> = {},
): ComponentDef => ({ kind: "networkNode", network: NECTAR, role, ...more });

/** Magic pieces lift with any tool and give themselves back. */
const lifted = (item: string) => ({
  hardness: 0.5,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

interface MagicFlower {
  /** The drawing it is a ramp swap of, and the look. */
  base: "daisy" | "bluebell" | "poppy" | "marigold" | "clover" | "buttercup";
  /** Its light (D-242): every magic flower glows a little. */
  light: { value: number; color: "warm" | "glow" | "petal" | "sky" | "water" };
  components: ComponentDef[];
  /** What it is made of at the Petal Apothecary, beside a seed for a generating flower. */
  from: readonly (readonly [(typeof FLOWER_TYPES)[number], number])[];
  /** A generating flower takes a seed; a Sweet Tooth a dish. */
  plus?: { tag: string };
  tags: string[];
}

const job = (cost: number) => cost / n.flowerSec;

const MAGIC_FLOWERS = {
  dayblossom: {
    base: "buttercup",
    light: { value: 2, color: "glow" },
    components: [
      node("producer", { rate: n.rate.dayblossom, drive: "day" }),
      { kind: "magicFlower", crowded: true },
    ],
    from: [
      ["solar", 2],
      ["grove", 1],
    ],
    plus: { tag: "seed" },
    tags: ["generating"],
  },
  nightshade_lily: {
    base: "bluebell",
    light: { value: 2, color: "petal" },
    components: [
      node("producer", { rate: n.rate.nightshadeLily, drive: "night" }),
      { kind: "magicFlower", crowded: true },
    ],
    from: [
      ["lunar", 2],
      ["shadow", 1],
    ],
    plus: { tag: "seed" },
    tags: ["generating"],
  },
  raindrinker: {
    base: "bluebell",
    light: { value: 2, color: "water" },
    components: [
      node("producer", { rate: n.rate.raindrinker, drive: "rain" }),
      { kind: "magicFlower", crowded: true },
    ],
    from: [
      ["tide", 2],
      ["storm", 1],
    ],
    plus: { tag: "seed" },
    tags: ["generating"],
  },
  windchime_iris: {
    base: "clover",
    light: { value: 2, color: "sky" },
    components: [
      node("producer", { rate: n.rate.windchimeIris, drive: "wind" }),
      { kind: "magicFlower", crowded: true },
    ],
    from: [
      ["zephyr", 2],
      ["storm", 1],
    ],
    plus: { tag: "seed" },
    tags: ["generating"],
  },
  emberpetal: {
    base: "poppy",
    light: { value: 3, color: "warm" },
    components: [
      { kind: "container", slots: 1, filter: ["fuel"] },
      node("producer", { rate: n.rate.emberpetal, drive: "fuel" }),
      { kind: "magicFlower" },
    ],
    from: [
      ["blaze", 2],
      ["grove", 1],
    ],
    plus: { tag: "seed" },
    tags: ["generating"],
  },
  sweet_tooth: {
    base: "clover",
    light: { value: 2, color: "petal" },
    components: [
      { kind: "container", slots: 1, filter: ["dish"] },
      node("producer", { rate: n.sweetToothPerStar, drive: "dish" }),
      { kind: "magicFlower" },
    ],
    from: [
      ["fairy", 2],
      ["grove", 1],
    ],
    plus: { tag: "dish" },
    tags: ["generating"],
  },
  thunderbell: {
    base: "marigold",
    light: { value: 2, color: "sky" },
    components: [
      node("producer", { rate: n.thunderbell, drive: "thunder" }),
      { kind: "magicFlower" },
    ],
    from: [
      ["storm", 2],
      ["stellar", 1],
    ],
    plus: { tag: "seed" },
    tags: ["generating"],
  },
  tiller_tulip: {
    base: "poppy",
    light: { value: 1, color: "warm" },
    components: [
      node("consumer", { rate: job(n.tiller.cost) }),
      {
        kind: "magicFlower",
        effect: "till",
        radius: n.tiller.radius,
        cost: n.tiller.cost,
        per: "job",
      },
    ],
    from: [
      ["grove", 2],
      ["blaze", 1],
    ],
    tags: ["functional"],
  },
  watering_lotus: {
    base: "bluebell",
    light: { value: 1, color: "water" },
    components: [
      node("consumer", { rate: n.lotus.perSec }),
      { kind: "magicFlower", effect: "water", radius: n.lotus.radius, per: "second" },
    ],
    from: [
      ["tide", 2],
      ["grove", 1],
    ],
    tags: ["functional"],
  },
  growth_hyacinth: {
    base: "clover",
    light: { value: 1, color: "glow" },
    components: [
      node("consumer", { rate: n.hyacinth.perSec }),
      { kind: "magicFlower", effect: "grow", radius: n.hyacinth.radius, per: "second" },
    ],
    from: [
      ["grove", 2],
      ["arcane", 1],
    ],
    tags: ["functional"],
  },
  harvest_daisy: {
    base: "daisy",
    light: { value: 1, color: "glow" },
    components: [
      node("consumer", { rate: job(n.harvester.cost) }),
      {
        kind: "magicFlower",
        effect: "harvest",
        radius: n.harvester.radius,
        cost: n.harvester.cost,
        per: "job",
      },
    ],
    from: [
      ["solar", 2],
      ["fairy", 1],
    ],
    tags: ["functional"],
  },
  magnet_marigold: {
    base: "marigold",
    light: { value: 1, color: "petal" },
    components: [
      node("consumer", { rate: job(n.magnet.cost) }),
      {
        kind: "magicFlower",
        effect: "magnet",
        radius: n.magnet.radius,
        cost: n.magnet.cost,
        per: "job",
      },
    ],
    from: [
      ["arcane", 2],
      ["zephyr", 1],
    ],
    tags: ["functional"],
  },
  feeding_fern: {
    base: "clover",
    light: { value: 1, color: "glow" },
    components: [
      node("consumer", { rate: job(n.feeder.cost) }),
      { kind: "magicFlower", effect: "feed", cost: n.feeder.cost, per: "job" },
    ],
    from: [
      ["grove", 2],
      ["fairy", 1],
    ],
    tags: ["functional"],
  },
  lantern_lily: {
    base: "bluebell",
    light: { value: n.lantern.radius, color: "glow" },
    components: [
      node("consumer", { rate: n.lantern.perSec }),
      { kind: "magicFlower", effect: "light", radius: n.lantern.radius, per: "second" },
    ],
    from: [
      ["stellar", 2],
      ["lunar", 1],
    ],
    tags: ["functional"],
  },
  // Needs no Nectar: it turns a log or a cobblestone beside it, one every 30 s.
  purifying_daisy: {
    base: "daisy",
    light: { value: 1, color: "sky" },
    components: [
      {
        kind: "purifier",
        everySec: n.purifySec,
        turns: [
          { from: "block.heartwood_log", into: "block.livingwood" },
          { from: "block.cobblestone", into: "block.livingstone" },
        ],
      },
    ],
    from: [
      ["grove", 1],
      ["tide", 1],
      ["solar", 1],
    ],
    tags: [],
  },
} as const satisfies Record<string, MagicFlower>;

type MagicFlowerName = keyof typeof MAGIC_FLOWERS;
export const MAGIC_FLOWER_NAMES = Object.keys(MAGIC_FLOWERS) as MagicFlowerName[];

/** A magic flower's look: its wildflower's bloom, recolored. */
const flowerLook = (name: MagicFlowerName) =>
  `crop.${MAGIC_FLOWERS[name].base}.bloom@${name.replaceAll("_", "")}`;

const magicFlowerEntities = MAGIC_FLOWER_NAMES.map((name) => {
  const flower: MagicFlower = MAGIC_FLOWERS[name];
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    // A flower is walked through, as a crop is.
    blocksMovement: false,
    breakable: lifted(`item.${name}`),
    // A flower made of mutated petals keeps the mutation, and gives it back when lifted (5.3).
    keepsItem: true,
    components: [...flower.components, { kind: "light", ...flower.light }],
    sprite: flowerLook(name),
    tags: ["magic_flower", ...flower.tags],
  });
});

const magicFlowerItems = MAGIC_FLOWER_NAMES.map((name) =>
  defineItem({
    ...basic(`item.${name}`, flowerLook(name), ["magic_flower", ...MAGIC_FLOWERS[name].tags]),
    places: `te.${name}`,
  }),
);

// The pieces (5.3): the apothecary, spreaders, pools and the Runic Table.

const SPREADERS = ["copper", "bloomsteel"] as const;

const pieceEntities = [
  defineTileEntity({
    id: "te.petal_apothecary",
    name: "te.petal_apothecary.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...lifted("item.petal_apothecary"), tool: "pickaxe" as const, hardness: 1.5 },
    components: [
      { kind: "processor", station: "station.apothecary" },
      { kind: "light", value: 2, color: "petal" },
    ],
    sprite: "te.birdbath.idle@apothecary",
    tags: ["magic"],
  }),
  ...SPREADERS.map((metal) =>
    defineTileEntity({
      id: `te.${metal}_spreader`,
      name: `te.${metal}_spreader.name`,
      footprint: [1, 1],
      blocksMovement: true,
      breakable: lifted(`item.${metal}_spreader`),
      components: [
        node("conduit", { rate: n.spreader[metal].rate, span: n.spreader[metal].span }),
        { kind: "light", value: 2, color: "petal" },
      ],
      sprite: `te.garden_lantern.idle@${metal === "copper" ? "spreader" : "bloomspreader"}`,
      tags: ["magic", "spreader"],
    }),
  ),
  defineTileEntity({
    id: "te.stone_pool",
    name: "te.stone_pool.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...lifted("item.stone_pool"), tool: "pickaxe" as const, hardness: 1.5 },
    components: [
      node("storage", { capacity: n.pool.stone }),
      { kind: "processor", station: "station.nectar_pool" },
      { kind: "light", value: 2, color: "sky" },
    ],
    sprite: "te.fountain.idle@pool",
    tags: ["magic", "pool"],
  }),
  defineTileEntity({
    id: "te.living_pool",
    name: "te.living_pool.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...lifted("item.living_pool"), tool: "pickaxe" as const, hardness: 1.5 },
    components: [
      node("storage", { capacity: n.pool.living }),
      { kind: "processor", station: "station.nectar_pool" },
      { kind: "light", value: 3, color: "sky" },
    ],
    sprite: "te.fountain.idle@livingpool",
    tags: ["magic", "pool"],
  }),
  defineTileEntity({
    id: "te.runic_table",
    name: "te.runic_table.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { ...lifted("item.runic_table"), tool: "axe" as const, hardness: 1 },
    components: [
      { kind: "processor", station: "station.runic_table" },
      { kind: "light", value: 2, color: "glow" },
    ],
    sprite: "te.grafting_bench.idle@runic",
    tags: ["magic"],
  }),
] as const;

const PIECES: readonly (readonly [string, string])[] = [
  ["petal_apothecary", "te.birdbath.idle@apothecary"],
  ["copper_spreader", "te.garden_lantern.idle@spreader"],
  ["bloomsteel_spreader", "te.garden_lantern.idle@bloomspreader"],
  ["stone_pool", "te.fountain.idle@pool"],
  ["living_pool", "te.fountain.idle@livingpool"],
  ["runic_table", "te.grafting_bench.idle@runic"],
];

/** The eight runes (5.3), inputs of rituals and of the lectern's high enchants. */
export const RUNES = [
  "spring",
  "summer",
  "autumn",
  "winter",
  "flame",
  "water",
  "air",
  "stone",
] as const;

const RUNE_FROM: Record<(typeof RUNES)[number], readonly (readonly [string, number])[]> = {
  spring: [
    ["item.clover", 2],
    ["item.sapling", 1],
  ],
  summer: [
    ["item.buttercup", 2],
    ["item.glass", 1],
  ],
  autumn: [
    ["item.pumpkin", 1],
    ["item.leaves", 4],
  ],
  winter: [
    ["item.rimebell", 2],
    ["item.frost_crystal", 1],
  ],
  flame: [
    ["item.ember_crystal", 1],
    ["item.charcoal", 2],
  ],
  water: [
    ["item.bluebell", 2],
    ["item.clay", 2],
  ],
  air: [
    ["item.windwisp", 2],
    ["item.silk", 1],
  ],
  stone: [
    ["item.cobblestone_x2", 1],
    ["item.flint", 2],
  ],
};

// Livingwood, livingstone and bloomsteel (5.3), tier 6.

const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

export const florabindingBlocks = [
  defineBlock({
    ...cube,
    id: "block.livingwood",
    name: "block.livingwood.name",
    hardness: 2,
    tool: "axe",
    drops: one("item.livingwood"),
    sprite: "block.livingwood",
    faces: {
      top: "block.heartwood_log.top@livingwood",
      front: "block.heartwood_log.front@livingwood",
    },
    tags: ["wood", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.livingwood_planks",
    name: "block.livingwood_planks.name",
    hardness: 1.5,
    tool: "axe",
    drops: one("item.livingwood_planks"),
    sprite: "block.livingwood_planks",
    faces: {
      top: "block.heartwood_planks.top@livingwood",
      front: "block.heartwood_planks.front@livingwood",
    },
    tags: ["wood", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.livingstone",
    name: "block.livingstone.name",
    hardness: 2,
    tool: "pickaxe",
    drops: one("item.livingstone"),
    sprite: "block.livingstone",
    faces: {
      top: "block.cobblestone.top@livingstone",
      front: "block.cobblestone.front@livingstone",
    },
    tags: ["stone", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.livingstone_bricks",
    name: "block.livingstone_bricks.name",
    hardness: 3,
    tool: "pickaxe",
    drops: one("item.livingstone_bricks"),
    sprite: "block.livingstone_bricks",
    faces: {
      top: "block.bricks.top@livingstone",
      front: "block.bricks.front@livingstone",
    },
    tags: ["stone", "living"],
  }),
  // Slabs and stairs of both (D-249), drawn like the cobblestone and plank ones.
  defineBlock({
    ...cube,
    id: "block.livingwood_slab",
    name: "block.livingwood_slab.name",
    shape: "slab",
    hardness: 1,
    tool: "axe",
    drops: one("item.livingwood_slab"),
    sprite: "block.livingwood_slab",
    faces: {
      top: "block.heartwood_planks.top@livingwood",
      front: "block.plank_slab.front@livingwood",
    },
    tags: ["wood", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.livingwood_stairs",
    name: "block.livingwood_stairs.name",
    shape: "stairs",
    rotates: true,
    hardness: 1.5,
    tool: "axe",
    drops: one("item.livingwood_stairs"),
    sprite: "block.livingwood_stairs",
    faces: {
      top: "block.heartwood_planks.top@livingwood",
      front: "block.heartwood_planks.front@livingwood",
    },
    tags: ["wood", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.livingstone_slab",
    name: "block.livingstone_slab.name",
    shape: "slab",
    hardness: 1.5,
    tool: "pickaxe",
    drops: one("item.livingstone_slab"),
    sprite: "block.livingstone_slab",
    faces: {
      top: "block.cobblestone.top@livingstone",
      front: "block.cobble_slab.front@livingstone",
    },
    tags: ["stone", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.livingstone_stairs",
    name: "block.livingstone_stairs.name",
    shape: "stairs",
    rotates: true,
    hardness: 2.5,
    tool: "pickaxe",
    drops: one("item.livingstone_stairs"),
    sprite: "block.livingstone_stairs",
    faces: {
      top: "block.cobblestone.top@livingstone",
      front: "block.cobblestone.front@livingstone",
    },
    tags: ["stone", "living"],
  }),
  defineBlock({
    ...cube,
    id: "block.bloomsteel_block",
    name: "block.bloomsteel_block.name",
    hardness: 4,
    tool: "pickaxe",
    drops: one("item.bloomsteel_block"),
    sprite: "block.bloomsteel_block",
    faces: {
      top: "block.iron_block.top@bloomsteel",
      front: "block.iron_block.front@bloomsteel",
    },
    tags: ["metal"],
  }),
];

/** Bloomsteel's head-slot parts and tools (5.3): a part metal forged at the anvil, never cast. */
const BLOOM_HEADS = ["axe", "pickaxe", "shovel", "hoe", "hammer"] as const;
const BLOOM_TOOLS = [...BLOOM_HEADS, "sickle", "rod"] as const;
const FORGED = { hasQuality: true, instanceSchema: "quality" } as const;
const HAMMERED = { minigame: "hammer", quality: true } as const;

const bloomsteelItems = [
  defineItem(basic("item.bloomsteel_ingot", "item.ingot@bloomsteel", ["ingot", "metal"])),
  defineItem(basic("item.bloomsteel_nugget", "item.nugget@bloomsteel", ["nugget"])),
  defineItem({
    ...basic("item.bloomsteel_block", "item.metal_block@bloomsteel"),
    places: "block.bloomsteel_block",
  }),
  ...BLOOM_HEADS.map((kind) =>
    defineItem({
      ...basic(`item.bloomsteel_${kind}_head`, `item.part.${kind}_head@bloomsteel`, ["part"]),
      maxStack: 16,
      part: { slot: "head", kind, material: "material.bloomsteel" },
      ...FORGED,
    }),
  ),
  defineItem({
    ...basic("item.bloomsteel_sickle_blade", "item.part.sickle_blade@bloomsteel", ["part"]),
    maxStack: 16,
    part: { slot: "head", kind: "sickle", material: "material.bloomsteel" },
    ...FORGED,
  }),
  defineItem({
    ...basic("item.bloomsteel_hook", "item.part.hook@bloomsteel", ["part"]),
    maxStack: 16,
    part: { slot: "head", kind: "rod", material: "material.bloomsteel" },
    ...FORGED,
  }),
  defineItem({
    ...basic("item.bloomsteel_binding", "item.part.binding@bloomsteel", ["part"]),
    maxStack: 16,
    part: { slot: "binding", material: "material.bloomsteel" },
  }),
  defineItem({
    ...basic("item.livingwood_handle", "item.part.handle@livingwood", ["part"]),
    maxStack: 16,
    part: { slot: "handle", material: "material.livingwood" },
  }),
  ...BLOOM_TOOLS.map((kind) =>
    defineItem({
      ...basic(`item.bloomsteel_${kind}`, `item.stone_${kind}@bloomsteel`, [
        "tool",
        "tool_bloomsteel",
        ...(kind === "rod" ? ["fishing_rod"] : []),
      ]),
      maxStack: 1,
      tool: {
        kind,
        parts: {
          head: "material.bloomsteel",
          handle: "material.livingwood",
          binding: "material.bloomsteel",
        },
      },
      instanceSchema: "tool",
      ...(kind === "hoe" ? { use: { kind: "till" } } : {}),
      ...(kind === "sickle" ? { use: { kind: "cut" } } : {}),
    } as const),
  ),
];

export const florabindingItems = [
  ...wildflowerItems,
  ...magicFlowerItems,
  ...PIECES.map(([name, sprite]) =>
    defineItem({ ...basic(`item.${name}`, sprite, ["magic"]), places: `te.${name}` }),
  ),
  defineItem({
    ...basic("item.tending_wand", "item.bloom_staff@wand", ["magic", "wand"]),
    maxStack: 1,
    use: { kind: "wand" },
  }),
  ...RUNES.map((rune) =>
    defineItem(basic(`item.rune_${rune}`, `item.ember_crystal@rune${rune}`, ["rune", "magic"])),
  ),
  defineItem({
    ...basic("item.livingwood", "item.heartwood_log@livingwood", ["wood", "living"]),
    places: "block.livingwood",
  }),
  defineItem({
    ...basic("item.livingwood_planks", "item.heartwood_planks@livingwood", ["wood", "living"]),
    places: "block.livingwood_planks",
  }),
  defineItem({
    ...basic("item.livingstone", "item.cobblestone@livingstone", ["stone", "living"]),
    places: "block.livingstone",
  }),
  defineItem({
    ...basic("item.livingstone_bricks", "item.bricks@livingstone", ["stone", "living"]),
    places: "block.livingstone_bricks",
  }),
  ...(
    [
      ["livingwood_slab", "item.plank_slab@livingwood", "wood"],
      ["livingwood_stairs", "item.plank_stairs@livingwood", "wood"],
      ["livingstone_slab", "item.cobble_slab@livingstone", "stone"],
      ["livingstone_stairs", "item.cobble_stairs@livingstone", "stone"],
    ] as const
  ).map(([name, sprite, tag]) =>
    defineItem({ ...basic(`item.${name}`, sprite, [tag, "living"]), places: `block.${name}` }),
  ),
  ...bloomsteelItems,
  // What a pool turns (5.3): glass and copper steeped in Nectar.
  defineItem(basic("item.nectar_glass", "item.glass@nectar", ["magic"])),
  defineItem(basic("item.nectar_copper", "item.ingot@nectarcopper", ["ingot", "magic"])),
  // Juniper's keepsake (5.2, D-101): the Tender's book of pressed flowers.
  defineItem({
    ...basic("item.tender_herbarium", "item.chart@herbarium", ["keepsake"]),
    maxStack: 1,
    sellPrice: balance.economy.prices.keepsake,
  }),
] as const;

export const florabindingTileEntities = [
  ...wildflowerEntities,
  ...magicFlowerEntities,
  ...pieceEntities,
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
    inputs: from.map(([item, k]) => input(item, k)),
    outputs: output(makes, count),
    timeSec: 2,
    requires: AFTER_GALE,
    xp: ARCANA(2),
  });

const pool = <const Id extends string>(id: Id, from: string, makes: string, nectar: number) =>
  defineRecipe({
    id,
    station: "station.nectar_pool",
    inputs: [input(from, 1)],
    outputs: output(makes),
    timeSec: 1,
    nectar,
    requires: AFTER_GALE,
    xp: ARCANA(4),
  });

export const florabindingRecipes = [
  // The Petal Apothecary: a stone basin with a bucket of water poured in.
  defineRecipe({
    id: "recipe.petal_apothecary",
    station: "station.workbench",
    inputs: [
      input("item.cobblestone", 6),
      input("item.clay", 2),
      { ref: { tag: "bucket_water" }, count: 1, emptied: true },
    ],
    outputs: output("item.petal_apothecary"),
    timeSec: 2,
    requires: AFTER_GALE,
    xp: ARCANA(4),
  }),
  // Magic flowers (5.3): petals by type, and a seed (a dish for the Sweet Tooth).
  ...MAGIC_FLOWER_NAMES.map((name) => {
    const flower: MagicFlower = MAGIC_FLOWERS[name];
    return defineRecipe({
      id: `recipe.${name}`,
      station: "station.apothecary",
      inputs: [
        ...flower.from.map(([type, count]) => typed(type, count)),
        ...(flower.plus ? [{ ref: { tag: flower.plus.tag }, count: 1 }] : []),
      ],
      outputs: output(`item.${name}`),
      timeSec: 3,
      requires: AFTER_GALE,
      xp: ARCANA(6),
    });
  }),
  workbench(
    "recipe.tending_wand",
    [
      ["item.twig", 2],
      ["item.clover", 1],
      ["item.daisy", 1],
    ],
    "item.tending_wand",
  ),
  workbench(
    "recipe.copper_spreader",
    [
      ["item.nectar_copper", 2],
      ["item.heartwood_planks", 2],
      ["item.glass", 1],
    ],
    "item.copper_spreader",
  ),
  workbench(
    "recipe.bloomsteel_spreader",
    [
      ["item.copper_spreader", 1],
      ["item.bloomsteel_ingot", 2],
      ["item.nectar_glass", 1],
    ],
    "item.bloomsteel_spreader",
  ),
  workbench(
    "recipe.stone_pool",
    [
      ["item.cobblestone", 8],
      ["item.glass", 1],
    ],
    "item.stone_pool",
  ),
  workbench(
    "recipe.living_pool",
    [
      ["item.livingstone", 8],
      ["item.nectar_glass", 2],
    ],
    "item.living_pool",
  ),
  workbench(
    "recipe.runic_table",
    [
      ["item.livingwood_planks", 4],
      ["item.livingstone", 2],
      ["item.nectar_glass", 1],
    ],
    "item.runic_table",
  ),
  workbench("recipe.livingwood_planks", [["item.livingwood", 1]], "item.livingwood_planks", 4),
  workbench("recipe.livingstone_bricks", [["item.livingstone", 4]], "item.livingstone_bricks", 4),
  workbench("recipe.livingwood_slab", [["item.livingwood_planks", 3]], "item.livingwood_slab", 6),
  workbench(
    "recipe.livingwood_stairs",
    [["item.livingwood_planks", 6]],
    "item.livingwood_stairs",
    4,
  ),
  workbench("recipe.livingstone_slab", [["item.livingstone", 3]], "item.livingstone_slab", 6),
  workbench("recipe.livingstone_stairs", [["item.livingstone", 6]], "item.livingstone_stairs", 4),
  workbench("recipe.livingwood_handle", [["item.livingwood_planks", 2]], "item.livingwood_handle"),
  // Pool recipes (5.3): an item put in a pool turns, for the pool's Nectar.
  pool("recipe.pool_bloomsteel", "item.iron_ingot", "item.bloomsteel_ingot", n.poolCost.bloomsteel),
  pool("recipe.pool_nectar_glass", "item.glass", "item.nectar_glass", n.poolCost.nectarGlass),
  pool(
    "recipe.pool_nectar_copper",
    "item.copper_ingot",
    "item.nectar_copper",
    n.poolCost.nectarCopper,
  ),
  // Runes (5.3): a livingstone and their materials, and Nectar from a pool bound to the table.
  ...RUNES.map((rune) =>
    defineRecipe({
      id: `recipe.rune_${rune}`,
      station: "station.runic_table",
      inputs: [input("item.livingstone", 1), ...RUNE_FROM[rune].map(([item, k]) => input(item, k))],
      outputs: output(`item.rune_${rune}`),
      timeSec: 4,
      nectar: n.runeCost,
      requires: AFTER_GALE,
      xp: ARCANA(8),
    }),
  ),
  // Bloomsteel (5.3): nuggets and blocks as every metal, parts at the anvil.
  workbench(
    "recipe.bloomsteel_nuggets",
    [["item.bloomsteel_ingot", 1]],
    "item.bloomsteel_nugget",
    9,
  ),
  workbench("recipe.bloomsteel_ingot", [["item.bloomsteel_nugget", 9]], "item.bloomsteel_ingot"),
  workbench("recipe.bloomsteel_block", [["item.bloomsteel_ingot", 9]], "item.bloomsteel_block"),
  workbench(
    "recipe.bloomsteel_from_block",
    [["item.bloomsteel_block", 1]],
    "item.bloomsteel_ingot",
    9,
  ),
  ...[
    ...BLOOM_HEADS.map((kind) => [`${kind}_head`, balance.forge.headIngots] as const),
    ["sickle_blade", balance.forge.bladeIngots] as const,
    ["hook", 1] as const,
  ].map(([part, ingots]) =>
    defineRecipe({
      id: `recipe.forge_bloomsteel_${part}`,
      station: "station.anvil",
      inputs: [input("item.bloomsteel_ingot", ingots)],
      outputs: output(`item.bloomsteel_${part}`),
      timeSec: 3,
      requires: AFTER_GALE,
      xp: { skill: "skill.smithing", amount: 6 },
      ...HAMMERED,
    }),
  ),
  defineRecipe({
    id: "recipe.forge_bloomsteel_binding",
    station: "station.anvil",
    inputs: [input("item.bloomsteel_ingot", 1)],
    outputs: output("item.bloomsteel_binding"),
    timeSec: 3,
    requires: AFTER_GALE,
    xp: { skill: "skill.smithing", amount: 6 },
  }),
] as const;
