import { defineItem, defineRecipe } from "../define";

/**
 * v0.8 stage E, bugs (docs/29-milestone-v0.8-spec.md, 5.11, call 41,
 * D-309). A bug is a short-lived thing a zone brings out near its players by
 * season, hour, weather and where it lives; the bug net catches one in
 * reach, and a caught bug is an item. Six a season at home, two in each far
 * region's sky, one on four biome islands and six on the Overgrown Ark. The rules are in packages/sim (bugs.ts).
 */

/** Where a bug is found: on a flower, a tree, water, rock, the ground, or in the air over any ground. */
export const BUG_PLACES = ["flower", "tree", "water", "rock", "ground", "air"] as const;
export type BugPlace = (typeof BUG_PLACES)[number];

export const BUG_RARITIES = ["common", "uncommon", "rare", "legendary"] as const;
export type BugRarity = (typeof BUG_RARITIES)[number];

export interface BugDef {
  readonly id: string;
  readonly item: string;
  readonly where: BugPlace;
  /** Seasons it comes out in; none is every season. */
  readonly seasons?: readonly string[];
  /** Only by day or only at night; none is both. */
  readonly time?: "day" | "night";
  /** Only in this weather. */
  readonly weather?: string;
  /** Only in this sky region (home's, or the island's). */
  readonly region?: string;
  /** Only on this island. */
  readonly island?: string;
  readonly rarity: BugRarity;
  /** 0 to 3: how much harder it is to catch (5.11). */
  readonly skittish: number;
  /** The look: a base bug sprite and its ramp swap. */
  readonly sprite: string;
}

const PRICE: { readonly [rarity in BugRarity]: number } = {
  common: 30,
  uncommon: 60,
  rare: 140,
  legendary: 300,
};

const BUTTERFLY = "item.bug_butterfly";
const DRAGONFLY = "item.bug_dragonfly";
const CRICKET = "item.bug_cricket";
const BEETLE = "item.dew_bug";
const FLIER = "creature.firefly";
const SHELL = "creature.shellbug";
const WORM = "item.compost_worm";

type Spec = Omit<BugDef, "id" | "item" | "sprite"> & { look: string };

const season = (name: string) => [`season.${name}`];

const SPECS: Record<string, Spec> = {
  // Spring at home.
  meadow_butterfly: {
    where: "flower",
    seasons: season("spring"),
    rarity: "common",
    skittish: 1,
    look: BUTTERFLY,
  },
  ladybug: {
    where: "flower",
    seasons: season("spring"),
    rarity: "common",
    skittish: 0,
    look: `${BEETLE}@red`,
  },
  garden_snail: {
    where: "ground",
    seasons: season("spring"),
    weather: "weather.rain",
    rarity: "common",
    skittish: 0,
    look: SHELL,
  },
  green_caterpillar: {
    where: "tree",
    seasons: season("spring"),
    rarity: "common",
    skittish: 0,
    look: `${WORM}@green`,
  },
  spring_cricket: {
    where: "ground",
    seasons: season("spring"),
    rarity: "uncommon",
    skittish: 1,
    look: CRICKET,
  },
  jewel_beetle: {
    where: "tree",
    seasons: season("spring"),
    rarity: "rare",
    skittish: 2,
    look: `${BEETLE}@green`,
  },
  // Summer.
  sun_butterfly: {
    where: "flower",
    seasons: season("summer"),
    rarity: "common",
    skittish: 1,
    look: `${BUTTERFLY}@sun`,
  },
  blue_dragonfly: {
    where: "water",
    seasons: season("summer"),
    rarity: "common",
    skittish: 2,
    look: DRAGONFLY,
  },
  glimmerfly: {
    where: "air",
    seasons: season("summer"),
    time: "night",
    rarity: "uncommon",
    skittish: 1,
    look: FLIER,
  },
  golden_beetle: {
    where: "tree",
    seasons: season("summer"),
    rarity: "rare",
    skittish: 2,
    look: `${BEETLE}@gold`,
  },
  field_cricket: {
    where: "ground",
    seasons: season("summer"),
    time: "night",
    rarity: "common",
    skittish: 1,
    look: `${CRICKET}@brown`,
  },
  red_dragonfly: {
    where: "water",
    seasons: season("summer"),
    rarity: "uncommon",
    skittish: 2,
    look: `${DRAGONFLY}@red`,
  },
  // Autumn.
  russet_butterfly: {
    where: "flower",
    seasons: season("autumn"),
    rarity: "common",
    skittish: 1,
    look: `${BUTTERFLY}@ember`,
  },
  leaf_moth: {
    where: "tree",
    seasons: season("autumn"),
    time: "night",
    rarity: "common",
    skittish: 1,
    look: `${FLIER}@moth`,
  },
  pill_bug: {
    where: "rock",
    seasons: season("autumn"),
    rarity: "common",
    skittish: 0,
    look: `${SHELL}@root`,
  },
  acorn_weevil: {
    where: "tree",
    seasons: season("autumn"),
    rarity: "uncommon",
    skittish: 1,
    look: `${BEETLE}@brown`,
  },
  stone_cricket: {
    where: "rock",
    seasons: season("autumn"),
    rarity: "uncommon",
    skittish: 2,
    look: `${CRICKET}@stone`,
  },
  mist_dragonfly: {
    where: "water",
    seasons: season("autumn"),
    weather: "weather.rain",
    rarity: "rare",
    skittish: 2,
    look: `${DRAGONFLY}@green`,
  },
  // Winter.
  snow_moth: {
    where: "air",
    seasons: season("winter"),
    rarity: "common",
    skittish: 1,
    look: `${FLIER}@ash`,
  },
  frost_beetle: {
    where: "rock",
    seasons: season("winter"),
    rarity: "uncommon",
    skittish: 1,
    look: BEETLE,
  },
  ice_butterfly: {
    where: "flower",
    seasons: season("winter"),
    rarity: "rare",
    skittish: 3,
    look: `${BUTTERFLY}@sky`,
  },
  hearth_cricket: {
    where: "ground",
    seasons: season("winter"),
    time: "night",
    rarity: "common",
    skittish: 0,
    look: `${CRICKET}@ember`,
  },
  woolly_bear: {
    where: "ground",
    seasons: season("winter"),
    rarity: "common",
    skittish: 0,
    look: `${WORM}@ember`,
  },
  starlight_beetle: {
    where: "rock",
    seasons: season("winter"),
    time: "night",
    rarity: "legendary",
    skittish: 3,
    look: `${BEETLE}@ink`,
  },
  // The far skies, any season (home's region, or an island's).
  gilded_dragonfly: {
    where: "air",
    region: "region.trade_winds",
    rarity: "uncommon",
    skittish: 2,
    look: `${DRAGONFLY}@gold`,
  },
  sand_snail: {
    where: "ground",
    region: "region.trade_winds",
    rarity: "common",
    skittish: 0,
    look: `${SHELL}@sand`,
  },
  pale_skimmer: {
    where: "air",
    region: "region.shallows",
    rarity: "uncommon",
    skittish: 2,
    look: `${DRAGONFLY}@pale`,
  },
  dusk_butterfly: {
    where: "air",
    region: "region.shallows",
    time: "night",
    rarity: "rare",
    skittish: 2,
    look: `${BUTTERFLY}@ink`,
  },
  spark_moth: {
    where: "air",
    region: "region.storm_belt",
    rarity: "uncommon",
    skittish: 1,
    look: `${FLIER}@spark`,
  },
  static_moth: {
    where: "air",
    region: "region.storm_belt",
    weather: "weather.rain",
    rarity: "rare",
    skittish: 2,
    look: `${FLIER}@static`,
  },
  // The biome islands.
  cap_snail: {
    where: "ground",
    island: "island.mushroom_hollow",
    rarity: "uncommon",
    skittish: 0,
    look: `${SHELL}@cap`,
  },
  tide_snail: {
    where: "ground",
    island: "island.dune_atoll",
    rarity: "uncommon",
    skittish: 1,
    look: `${SHELL}@reef`,
  },
  blossom_inchworm: {
    where: "ground",
    island: "island.ancient_ruins",
    rarity: "uncommon",
    skittish: 0,
    look: WORM,
  },
  leafwing: {
    where: "air",
    island: "island.wisteria_reach",
    rarity: "rare",
    skittish: 2,
    look: `${BUTTERFLY}@leaf`,
  },
  // The Overgrown Ark's six (5.15, D-312): its greenhouse, meadow and glade.
  glasswing: {
    where: "flower",
    island: "island.overgrown_ark",
    rarity: "uncommon",
    skittish: 2,
    look: `${BUTTERFLY}@glasswing`,
  },
  hothouse_mantis: {
    where: "flower",
    island: "island.overgrown_ark",
    rarity: "rare",
    skittish: 2,
    look: `${CRICKET}@mantis`,
  },
  honey_beetle: {
    where: "flower",
    island: "island.overgrown_ark",
    rarity: "common",
    skittish: 0,
    look: `${BEETLE}@honey`,
  },
  seed_weevil: {
    where: "ground",
    island: "island.overgrown_ark",
    rarity: "common",
    skittish: 1,
    look: `${SHELL}@weevil`,
  },
  hold_dragonfly: {
    where: "water",
    island: "island.overgrown_ark",
    rarity: "uncommon",
    skittish: 2,
    look: `${DRAGONFLY}@hold`,
  },
  lantern_fly: {
    where: "air",
    island: "island.overgrown_ark",
    time: "night",
    rarity: "legendary",
    skittish: 3,
    look: `${FLIER}@lanternfly`,
  },
};

export const BUGS: readonly BugDef[] = Object.entries(SPECS).map(([name, { look, ...spec }]) => ({
  id: `bug.${name}`,
  item: `item.${name}`,
  sprite: look,
  ...spec,
}));

/** The season a bug is set under in the codex, or `far` for the skies and islands. */
function setTag(bug: BugDef): string {
  const first = bug.seasons?.[0];
  return first ? `bug_${first.replace(/^season\./, "")}` : "bug_far";
}

export const bugItems = [
  ...BUGS.map((bug) =>
    defineItem({
      id: bug.item,
      name: `${bug.item}.name`,
      description: `${bug.item}.desc`,
      sprite: bug.sprite,
      maxStack: 16,
      tags: ["bug", setTag(bug), `bug_${bug.rarity}`],
      sellPrice: PRICE[bug.rarity],
      aspects: [
        { aspect: "aspect.life", amount: 2 },
        { aspect: bug.where === "air" ? "aspect.air" : "aspect.growth", amount: 1 },
      ],
    }),
  ),
  defineItem({
    id: "item.bug_net",
    name: "item.bug_net.name",
    description: "item.bug_net.desc",
    sprite: "item.bee_scoop@net",
    maxStack: 1,
    tags: ["bug_net"] as string[],
    aspects: [
      { aspect: "aspect.craft", amount: 1 },
      { aspect: "aspect.air", amount: 1 },
    ],
  }),
];

export const bugRecipes = [
  defineRecipe({
    id: "recipe.bug_net",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.rope" }, count: 2 },
      { ref: { item: "item.linen" }, count: 1 },
      { ref: { item: "item.twig" }, count: 2 },
    ],
    outputs: [{ item: "item.bug_net", count: 1 }],
    timeSec: 2,
    requires: { flag: "bud.1" },
  }),
];
