import { balance } from "../balance";
import { defineItem, defineModifier, defineRecipe, defineTileEntity } from "../define";
import { FLOWER_TYPES, type StatId } from "../schema";

/**
 * v0.7 stage C, Brewing (docs/28-milestone-v0.7-spec.md, 5.4, D-235,
 * D-252): the Essence Press, the twelve essences, the cauldron and its
 * brews (potions, splash tonics, elixirs, transmutations and the Eclipse
 * Tonic), bottles and Juniper's reagents.
 *
 * A brew is a recipe at the cauldron's station: its first input is the base
 * (a bucket of water, milk or a flower tea), the rest are the reagents in
 * the order of the cauldron's slots, and `brew.stirs` is how many stirs it
 * takes. Every look is a ramp swap until Dotquill is back (spec 17).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const ARCANA = (amount: number) => ({ skill: "skill.arcana", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];
const b = balance.brewing;

type FlowerType = (typeof FLOWER_TYPES)[number];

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

/** The essence of a flower type: what the press makes of one of its flowers. */
export const essenceOf = (type: FlowerType) => `item.essence_${type}`;

const essences = FLOWER_TYPES.map((type) =>
  defineItem(basic(essenceOf(type), `item.essence_vial@essence${type}`, ["essence", "magic"])),
);

// Potions, tonics and elixirs (5.4): what each holds, does and is made of.

interface Brew {
  /** What it is, as an item: `item.<name>`. */
  readonly kind: "potion" | "elixir" | "splash" | "eclipse";
  /** A potion's or an elixir's effects, held as `modifier.<name>`. */
  readonly effects?: readonly { stat: StatId; op: "add" | "mul"; value: number }[];
  readonly heal?: number;
  readonly grow?: true;
  readonly clears?: readonly string[];
  /** The base and the reagents in order, and the stirs. */
  readonly base: "water" | "milk" | "tea";
  readonly reagents: readonly string[];
  readonly stirs: number;
}

const E = (type: FlowerType) => essenceOf(type);

const BREWS = {
  // Potions: a timed modifier, drunk.
  potion_swiftness: {
    kind: "potion",
    effects: [{ stat: "moveSpeed", op: "add", value: 0.15 }],
    base: "water",
    reagents: [E("zephyr"), "item.sugar"],
    stirs: 2,
  },
  potion_delving: {
    kind: "potion",
    effects: [{ stat: "breakSpeed", op: "add", value: 0.25 }],
    base: "water",
    reagents: [E("blaze"), "item.ash"],
    stirs: 3,
  },
  potion_glow: {
    kind: "potion",
    effects: [{ stat: "light", op: "add", value: 3 }],
    base: "water",
    reagents: ["item.glow_moss", E("stellar")],
    stirs: 1,
  },
  potion_lucky: {
    kind: "potion",
    effects: [{ stat: "luck", op: "add", value: 2 }],
    base: "water",
    reagents: [E("fairy"), "item.sugar", E("stellar")],
    stirs: 2,
  },
  potion_featherstep: {
    kind: "potion",
    effects: [{ stat: "stepUp", op: "add", value: 1 }],
    base: "water",
    reagents: [E("zephyr"), E("fairy")],
    stirs: 3,
  },
  potion_fireward: {
    kind: "potion",
    effects: [{ stat: "resist.singed", op: "add", value: 1 }],
    base: "water",
    reagents: [E("frost"), "item.ash"],
    stirs: 2,
  },
  potion_warmth: {
    kind: "potion",
    effects: [{ stat: "resist.chilled", op: "add", value: 1 }],
    base: "milk",
    reagents: [E("blaze"), "item.sugar"],
    stirs: 2,
  },
  potion_green_thumb: {
    kind: "potion",
    effects: [{ stat: "cropYield", op: "add", value: 0.1 }],
    base: "water",
    reagents: [E("grove"), E("solar"), "item.sugar"],
    stirs: 3,
  },
  potion_angler: {
    kind: "potion",
    effects: [{ stat: "fishingBite", op: "mul", value: 0.8 }],
    base: "water",
    reagents: [E("tide"), "item.salt"],
    stirs: 2,
  },
  potion_calm: {
    kind: "potion",
    effects: [{ stat: "calm", op: "add", value: 0.2 }],
    base: "milk",
    reagents: [E("lunar"), "item.sugar"],
    stirs: 1,
  },
  // The waking draught (5.2): Wisteria Reach's Distillery brews it to wake Wick.
  potion_waking: {
    kind: "potion",
    effects: [{ stat: "workSpeed", op: "mul", value: 1.1 }],
    base: "water",
    reagents: ["item.glow_moss", "item.sugar", "item.ash"],
    stirs: 2,
  },
  // Splash tonics: thrown, an area of 3 round where they land.
  splash_mending: {
    kind: "splash",
    heal: 2 * balance.character.hpPerHeart,
    base: "tea",
    reagents: [E("grove"), E("solar"), "item.salt"],
    stirs: 2,
  },
  splash_growth: {
    kind: "splash",
    grow: true,
    base: "tea",
    reagents: [E("grove"), E("tide"), "item.ash"],
    stirs: 3,
  },
  splash_clearing: {
    kind: "splash",
    clears: ["status.poisoned", "status.slowed", "status.chilled", "status.singed"],
    base: "tea",
    reagents: [E("tide"), E("frost"), "item.salt"],
    stirs: 1,
  },
  // Elixirs: for good, each kind once a character. The Green elixir gives
  // `cropYield`, since crops grow by the world's pace (D-252).
  elixir_hearty: {
    kind: "elixir",
    effects: [{ stat: "maxHealth", op: "add", value: 10 }],
    base: "milk",
    reagents: [E("grove"), E("blaze"), E("solar"), E("stellar")],
    stirs: 4,
  },
  elixir_nimble: {
    kind: "elixir",
    effects: [{ stat: "moveSpeed", op: "add", value: 0.02 }],
    base: "tea",
    reagents: [E("zephyr"), E("storm"), "item.sugar", E("stellar")],
    stirs: 4,
  },
  elixir_keen: {
    kind: "elixir",
    effects: [{ stat: "critChance", op: "add", value: 0.02 }],
    base: "water",
    reagents: [E("shadow"), E("storm"), E("arcane"), "item.salt"],
    stirs: 5,
  },
  elixir_steady: {
    kind: "elixir",
    effects: [{ stat: "instability", op: "mul", value: 0.95 }],
    base: "tea",
    reagents: [E("arcane"), E("lunar"), E("frost"), "item.glow_moss"],
    stirs: 4,
  },
  elixir_green: {
    kind: "elixir",
    effects: [{ stat: "cropYield", op: "add", value: 0.02 }],
    base: "water",
    reagents: [E("grove"), E("tide"), E("solar"), E("fairy")],
    stirs: 5,
  },
  elixir_deep: {
    kind: "elixir",
    effects: [{ stat: "reach", op: "add", value: 0.25 }],
    base: "milk",
    reagents: [E("shadow"), E("arcane"), E("zephyr"), "item.glow_moss"],
    stirs: 5,
  },
  // The Eclipse Tonic: drunk at the Azalea, home grows a day. Once a week.
  eclipse_tonic: {
    kind: "eclipse",
    base: "tea",
    reagents: [E("lunar"), E("solar"), E("shadow"), E("stellar")],
    stirs: 5,
  },
} as const satisfies Record<string, Brew>;

type BrewName = keyof typeof BREWS;
const BREW_NAMES = Object.keys(BREWS) as BrewName[];

/** The look of each brew: the flask in a ramp of its own (spec 17). */
export const BREW_LOOKS: Readonly<Record<BrewName, string>> = {
  potion_swiftness: "swiftness",
  potion_delving: "delving",
  potion_glow: "glow",
  potion_lucky: "lucky",
  potion_featherstep: "featherstep",
  potion_fireward: "fireward",
  potion_warmth: "warmth",
  potion_green_thumb: "greenthumb",
  potion_angler: "angler",
  potion_calm: "calm",
  potion_waking: "waking",
  splash_mending: "mending",
  splash_growth: "growth",
  splash_clearing: "clearing",
  elixir_hearty: "hearty",
  elixir_nimble: "nimble",
  elixir_keen: "keen",
  elixir_steady: "steady",
  elixir_green: "green",
  elixir_deep: "deep",
  eclipse_tonic: "eclipse",
};

/** The bottle each kind of brew comes in, recolored per brew (v0.9 row 6c). */
const BREW_BOTTLES: Readonly<Record<Brew["kind"], string>> = {
  potion: "item.potion",
  splash: "item.splash_flask",
  elixir: "item.elixir_phial",
  eclipse: "item.elixir_phial",
};

const brewItems = BREW_NAMES.map((name) => {
  const brew: Brew = BREWS[name];
  const modifier = brew.effects ? { modifier: `modifier.${name}` } : {};
  return defineItem({
    ...basic(`item.${name}`, `${BREW_BOTTLES[brew.kind]}@${BREW_LOOKS[name]}`, ["brew", brew.kind]),
    maxStack: brew.kind === "elixir" ? 10 : 20,
    use: {
      kind: "brew" as const,
      brew: brew.kind,
      ...modifier,
      ...(brew.heal !== undefined ? { heal: brew.heal } : {}),
      ...(brew.grow ? { grow: true as const } : {}),
      ...(brew.clears ? { clears: [...brew.clears] } : {}),
    },
  });
});

export const brewingModifiers = BREW_NAMES.flatMap((name) => {
  const brew: Brew = BREWS[name];
  if (!brew.effects) return [];
  return [
    defineModifier({
      id: `modifier.${name}`,
      name: `item.${name}.name`,
      effects: brew.effects.map((effect) => ({ ...effect })),
    }),
  ];
});

// The pieces: the press and the cauldron.

const piece = (item: string, tool: "pickaxe" | "axe") => ({
  hardness: 1.5,
  tool,
  minTier: 0,
  drops: one(item),
  requiresEmpty: true,
});

export const brewingTileEntities = [
  defineTileEntity({
    id: "te.essence_press",
    name: "te.essence_press.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.essence_press", "axe"),
    components: [
      { kind: "processor", station: "station.essence_press", auto: { inSlots: 1, outSlots: 1 } },
      { kind: "light", value: 2, color: "petal" },
    ],
    sprite: "te.essence_press.idle",
    looks: { working: "te.essence_press.working" },
    tags: ["magic", "machine"],
  }),
  defineTileEntity({
    id: "te.cauldron",
    name: "te.cauldron.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.cauldron", "pickaxe"),
    components: [
      // A base, four reagents in order, the empty bottles and what it made.
      { kind: "container", slots: 7 },
      { kind: "cauldron", station: "station.cauldron", cloudy: "item.cloudy_brew" },
      { kind: "light", value: 2, color: "petal" },
    ],
    sprite: "te.cauldron.idle",
    looks: { working: "te.cauldron.working" },
    tags: ["magic"],
  }),
] as const;

export const brewingItems = [
  ...essences,
  ...brewItems,
  defineItem({
    ...basic("item.essence_press", "te.essence_press.idle", ["magic"]),
    places: "te.essence_press",
  }),
  defineItem({
    ...basic("item.cauldron", "te.cauldron.idle", ["magic"]),
    places: "te.cauldron",
  }),
  defineItem(basic("item.bottle", "item.potion@bottle", ["bottle"])),
  // Juniper's reagents (5.2): salt is the mixer's, sugar the kitchen's.
  defineItem(basic("item.ash", "item.ash", ["reagent"])),
  defineItem(basic("item.glow_moss", "item.glow_moss", ["reagent"])),
  // A brew that matched nothing (call 37): it heals a little, and sells for a little.
  defineItem({
    ...basic("item.cloudy_brew", "item.potion@cloudy", ["brew"]),
    maxStack: 20,
    use: { kind: "brew" as const, brew: "cloudy" as const, heal: b.cloudyHeal },
  }),
] as const;

// Recipes

const BASES = {
  water: { ref: { tag: "bucket_water" }, count: 1, emptied: true },
  milk: { ref: { item: "item.milk" }, count: 1 },
  tea: { ref: { item: "item.flower_tea" }, count: 1 },
} as const;

/** A cauldron brew: its base, then each reagent in its slot's order. */
function brewRecipe<const Id extends string>(
  id: Id,
  base: keyof typeof BASES,
  reagents: readonly (readonly [string, number])[],
  stirs: number,
  makes: readonly [string, number],
  bottled = true,
) {
  return defineRecipe({
    id,
    station: "station.cauldron",
    inputs: [{ ...BASES[base] }, ...reagents.map(([item, count]) => input(item, count))],
    outputs: output(makes[0], makes[1]),
    timeSec: 0,
    requires: AFTER_GALE,
    xp: ARCANA(b.xp),
    brew: bottled ? { stirs } : { stirs, bottled: false },
  });
}

/** The transmutations (5.4): one material to another of its tier, at a loss. No bottles. */
const TRANSMUTES: readonly {
  id: string;
  reagents: readonly (readonly [string, number])[];
  stirs: number;
  makes: readonly [string, number];
}[] = [
  {
    id: "copper_to_iron",
    reagents: [
      ["item.copper_nugget", 8],
      [E("arcane"), 1],
    ],
    stirs: 3,
    makes: ["item.iron_nugget", 1],
  },
  {
    id: "sand_to_clay",
    reagents: [
      ["item.sand", 4],
      [E("tide"), 1],
    ],
    stirs: 1,
    makes: ["item.clay", 1],
  },
  {
    id: "gravel_to_flint",
    reagents: [
      ["item.gravel", 4],
      ["item.ash", 1],
    ],
    stirs: 1,
    makes: ["item.flint", 1],
  },
  {
    id: "cobble_to_livingstone",
    reagents: [
      ["item.cobblestone", 3],
      [E("grove"), 1],
      [E("arcane"), 1],
    ],
    stirs: 4,
    makes: ["item.livingstone", 1],
  },
  // Two flowers of a type to one of another of its type: the islands' own.
  {
    id: "daisy_to_sun_daisy",
    reagents: [
      ["item.daisy", 2],
      [E("solar"), 1],
    ],
    stirs: 2,
    makes: ["item.sun_daisy", 1],
  },
  {
    id: "poppy_to_ember_bloom",
    reagents: [
      ["item.poppy", 2],
      [E("blaze"), 1],
    ],
    stirs: 2,
    makes: ["item.ember_bloom", 1],
  },
  {
    id: "lily_to_temple_rose",
    reagents: [
      ["item.soldering_lily", 2],
      [E("arcane"), 1],
    ],
    stirs: 2,
    makes: ["item.temple_rose", 1],
  },
];

export const brewingRecipes = [
  defineRecipe({
    id: "recipe.essence_press",
    station: "station.workbench",
    inputs: [
      input("item.heartwood_planks", 4),
      input("item.iron_ingot", 1),
      input("item.cobblestone", 2),
    ],
    outputs: output("item.essence_press"),
    timeSec: 2,
    requires: AFTER_GALE,
    xp: ARCANA(4),
  }),
  defineRecipe({
    id: "recipe.cauldron",
    station: "station.workbench",
    inputs: [input("item.iron_ingot", 3), input("item.cobblestone", 2)],
    outputs: output("item.cauldron"),
    timeSec: 2,
    requires: AFTER_GALE,
    xp: ARCANA(4),
  }),
  defineRecipe({
    id: "recipe.bottle",
    station: "station.workbench",
    inputs: [input("item.glass", 1)],
    outputs: output("item.bottle", 3),
    timeSec: 1,
    requires: AFTER_GALE,
  }),
  // The press (5.4): one flower to essences of its type, more with a mutation.
  ...FLOWER_TYPES.map((type) =>
    defineRecipe({
      id: `recipe.press_${type}`,
      station: "station.essence_press",
      inputs: [{ ref: { tag: `flower_${type}` }, count: 1 }],
      outputs: output(essenceOf(type), balance.press.essences),
      timeSec: balance.press.sec,
      mutated: balance.press.mutated,
      requires: AFTER_GALE,
    }),
  ),
  ...BREW_NAMES.map((name) => {
    const brew: Brew = BREWS[name];
    return brewRecipe(
      `recipe.brew_${name}`,
      brew.base,
      brew.reagents.map((item) => [item, 1] as const),
      brew.stirs,
      [`item.${name}`, b.bottles],
    );
  }),
  ...TRANSMUTES.map((one) =>
    brewRecipe(`recipe.brew_${one.id}`, "water", one.reagents, one.stirs, one.makes, false),
  ),
] as const;
