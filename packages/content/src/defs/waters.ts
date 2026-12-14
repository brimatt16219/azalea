import { balance } from "../balance";
import { defineFish, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { Food } from "../schema";

/**
 * v0.3 stage D, Waters and Pels (docs/24-milestone-v0.3-spec.md, 5.3, 5.7
 * and 6.9): fifteen fish, bait and the shipping crate. The rod and its hooks
 * are modular tools in `forge.ts`. Casting, reeling and the crate's payout
 * are rules in packages/sim.
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;

const SPRING = "season.spring";
const SUMMER = "season.summer";
const AUTUMN = "season.autumn";
const WINTER = "season.winter";
const ALL = [SPRING, SUMMER, AUTUMN, WINTER];

/** Hours of the day, from the first to the second (it may pass midnight). */
const DAY = [6, 20] as const;
const NIGHT = [20, 2] as const;
/** The void bites from 20:00 to 4:00 (v0.8, 5.12). */
const VOID_HOURS = [20, 4] as const;

type Rarity = "common" | "uncommon" | "rare" | "legendary";

interface FishSpec {
  where: "pond" | "cloud" | "void";
  seasons: readonly string[];
  weather?: "weather.rain" | "weather.windy" | "weather.clear";
  hours?: readonly [number, number];
  rarity: Rarity;
  difficulty: 1 | 2 | 3 | 4 | 5;
  /** Only off this island's shores (v0.5, 5.6). */
  island?: string;
  /** Only where the place fished lies in this region (5.11, D-190). */
  region?: string;
  /** Its drawing: one of the fish shapes, or a ramp swap of one. */
  sprite: string;
  flavors: Food["flavors"];
}

/** What a fish gives raw, by rarity (5.6: fish 10 to 20). */
const HEAL: Record<Rarity, number> = { common: 10, uncommon: 14, rare: 18, legendary: 20 };

const FISH = {
  pond_minnow: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 1,
    sprite: "item.fish",
    flavors: { savory: 1 },
  },
  reed_perch: {
    where: "pond",
    seasons: [SPRING, SUMMER],
    hours: DAY,
    rarity: "common",
    difficulty: 2,
    sprite: "item.fish@perch",
    flavors: { savory: 1, fresh: 1 },
  },
  mud_loach: {
    where: "pond",
    seasons: [AUTUMN, WINTER],
    rarity: "common",
    difficulty: 2,
    sprite: "item.fish_long@loach",
    flavors: { savory: 1, earthy: 1 },
  },
  bubble_carp: {
    where: "pond",
    seasons: ALL,
    weather: "weather.rain",
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish@carp",
    flavors: { savory: 2 },
  },
  lantern_fish: {
    where: "pond",
    seasons: ALL,
    hours: NIGHT,
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish@lantern",
    flavors: { savory: 1, fresh: 1 },
  },
  frost_char: {
    where: "pond",
    seasons: [WINTER],
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish@char",
    flavors: { fresh: 2 },
  },
  petal_koi: {
    where: "pond",
    seasons: [SPRING],
    hours: DAY,
    rarity: "rare",
    difficulty: 4,
    sprite: "item.fish@koi",
    flavors: { sweet: 1, fresh: 1 },
  },
  cloud_sprat: {
    where: "cloud",
    seasons: ALL,
    rarity: "common",
    difficulty: 1,
    sprite: "item.fish@sprat",
    flavors: { fresh: 1 },
  },
  mist_herring: {
    where: "cloud",
    seasons: [SPRING, AUTUMN],
    hours: [6, 10],
    rarity: "common",
    difficulty: 2,
    sprite: "item.fish@herring",
    flavors: { savory: 1, fresh: 1 },
  },
  puff_trout: {
    where: "cloud",
    seasons: [SUMMER],
    rarity: "common",
    difficulty: 2,
    sprite: "item.fish@trout",
    flavors: { savory: 1, fresh: 1 },
  },
  drift_eel: {
    where: "cloud",
    seasons: [AUTUMN, WINTER],
    weather: "weather.windy",
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish_long",
    flavors: { savory: 2, earthy: 1 },
  },
  sunfin: {
    where: "cloud",
    seasons: [SUMMER],
    hours: [10, 16],
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish@sunfin",
    flavors: { fresh: 1, sweet: 1 },
  },
  gale_pike: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.windy",
    rarity: "rare",
    difficulty: 4,
    sprite: "item.fish_long@pike",
    flavors: { savory: 2, fresh: 1 },
  },
  moon_ray: {
    where: "cloud",
    seasons: ALL,
    hours: [22, 2],
    rarity: "rare",
    difficulty: 4,
    sprite: "item.fish_ray",
    flavors: { fresh: 2, savory: 1 },
  },
  starscale: {
    where: "cloud",
    seasons: [WINTER],
    weather: "weather.clear",
    hours: NIGHT,
    rarity: "legendary",
    difficulty: 5,
    sprite: "item.fish_ray@star",
    flavors: { fresh: 2, sweet: 1 },
  },
  // Mushroom Hollow's three, off its edges (v0.5, 5.6).
  cap_carp: {
    where: "cloud",
    seasons: ALL,
    rarity: "common",
    difficulty: 2,
    island: "island.mushroom_hollow",
    sprite: "item.fish@capcarp",
    flavors: { earthy: 1, savory: 1 },
  },
  glow_eel: {
    where: "cloud",
    seasons: ALL,
    hours: NIGHT,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.mushroom_hollow",
    sprite: "item.fish_long@glow",
    flavors: { savory: 2 },
  },
  spore_ray: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.rain",
    rarity: "rare",
    difficulty: 4,
    island: "island.mushroom_hollow",
    sprite: "item.fish_ray@spore",
    flavors: { earthy: 2, fresh: 1 },
  },
  // Dune Atoll's (5.6): the Oasis is its fishing spot, and its sky has a ray of its own.
  oasis_minnow: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 1,
    island: "island.dune_atoll",
    sprite: "item.fish@minnow",
    flavors: { fresh: 2 },
  },
  mirage_koi: {
    where: "pond",
    seasons: ALL,
    hours: DAY,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.dune_atoll",
    sprite: "item.fish@mirage",
    flavors: { sweet: 1, fresh: 1 },
  },
  sun_ray: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.windy",
    rarity: "rare",
    difficulty: 4,
    island: "island.dune_atoll",
    sprite: "item.fish_ray@sun",
    flavors: { savory: 1, spicy: 1 },
  },
  // Frost Spire's (5.6): a char of the Hot Springs, and two of its cold sky.
  spring_char: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 2,
    island: "island.frost_spire",
    sprite: "item.fish@springchar",
    flavors: { fresh: 1, savory: 1 },
  },
  ice_cod: {
    where: "cloud",
    seasons: ALL,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.frost_spire",
    sprite: "item.fish@icecod",
    flavors: { fresh: 2, savory: 1 },
  },
  aurora_eel: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.clear",
    hours: NIGHT,
    rarity: "rare",
    difficulty: 4,
    island: "island.frost_spire",
    sprite: "item.fish_long@aurora",
    flavors: { sweet: 1, fresh: 2 },
  },
  // Ember Crag's (5.6): a koi of the pool under the Lava Falls, and two of its hot sky.
  ember_koi: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 2,
    island: "island.ember_crag",
    sprite: "item.fish@emberkoi",
    flavors: { savory: 2 },
  },
  cinderfin: {
    where: "cloud",
    seasons: ALL,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.ember_crag",
    sprite: "item.fish_long@cinderfin",
    flavors: { spicy: 2, savory: 1 },
  },
  magma_ray: {
    where: "cloud",
    seasons: ALL,
    hours: NIGHT,
    rarity: "rare",
    difficulty: 4,
    island: "island.ember_crag",
    sprite: "item.fish_ray@magma",
    flavors: { spicy: 2, savory: 2 },
  },
  // The Silent Foundry's (5.8): a carp of the slag pond, and two of the sky round the works.
  rust_carp: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 2,
    island: "island.silent_foundry",
    sprite: "item.fish@rustcarp",
    flavors: { savory: 2 },
  },
  spark_eel: {
    where: "cloud",
    seasons: ALL,
    hours: NIGHT,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.silent_foundry",
    sprite: "item.fish_long@sparkeel",
    flavors: { savory: 1, fresh: 2 },
  },
  gear_crab: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.rain",
    rarity: "rare",
    difficulty: 4,
    island: "island.silent_foundry",
    sprite: "item.fish_ray@gearcrab",
    flavors: { savory: 3 },
  },
  // Wisteria Reach's (v0.7, 5.9): the Reading Pond's koi, and two of the sky round the spire.
  // The Overgrown Ark's (v0.8, 5.15): two of the hold pond.
  hold_carp: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 2,
    island: "island.overgrown_ark",
    sprite: "item.fish@holdcarp",
    flavors: { fresh: 2, savory: 1 },
  },
  honey_minnow: {
    where: "pond",
    seasons: ALL,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.overgrown_ark",
    sprite: "item.fish@honeyminnow",
    flavors: { sweet: 2, fresh: 1 },
  },
  // Starwatch's (v0.9, 5.8): two of the Sap Spring's pool, by night.
  star_minnow: {
    where: "pond",
    seasons: ALL,
    hours: NIGHT,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.starwatch",
    sprite: "item.fish@starminnow",
    flavors: { fresh: 2, sweet: 1 },
  },
  moon_eel: {
    where: "pond",
    seasons: ALL,
    hours: NIGHT,
    rarity: "rare",
    difficulty: 4,
    island: "island.starwatch",
    sprite: "item.fish_long@mooneel",
    flavors: { savory: 2, fresh: 1 },
  },
  lilac_koi: {
    where: "pond",
    seasons: ALL,
    rarity: "common",
    difficulty: 2,
    island: "island.wisteria_reach",
    sprite: "item.lilac_koi",
    flavors: { fresh: 2, sweet: 1 },
  },
  ink_eel: {
    where: "cloud",
    seasons: ALL,
    hours: NIGHT,
    rarity: "uncommon",
    difficulty: 3,
    island: "island.wisteria_reach",
    sprite: "item.ink_eel",
    flavors: { savory: 2, earthy: 1 },
  },
  prism_trout: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.rain",
    rarity: "rare",
    difficulty: 4,
    island: "island.wisteria_reach",
    sprite: "item.prism_trout",
    flavors: { fresh: 3 },
  },
  // Each outer region's own sky fish (5.11): home must sail there, or a boat must land there.
  breezefin: {
    where: "cloud",
    seasons: ALL,
    rarity: "uncommon",
    difficulty: 3,
    region: "region.trade_winds",
    sprite: "item.fish@breezefin",
    flavors: { sweet: 1, fresh: 1 },
  },
  mist_trout: {
    where: "cloud",
    seasons: ALL,
    weather: "weather.rain",
    rarity: "uncommon",
    difficulty: 3,
    region: "region.shallows",
    sprite: "item.fish@misttrout",
    flavors: { fresh: 2 },
  },
  thunder_eel: {
    where: "cloud",
    seasons: ALL,
    rarity: "rare",
    difficulty: 4,
    region: "region.storm_belt",
    sprite: "item.fish_long@thunder",
    flavors: { spicy: 1, savory: 1 },
  },
  // The void, off the edge at night with a void lure (v0.8, 5.12).
  starless_carp: {
    where: "void",
    seasons: ALL,
    hours: VOID_HOURS,
    rarity: "common",
    difficulty: 2,
    sprite: "item.fish@starless",
    flavors: { savory: 1 },
  },
  dusk_minnow: {
    where: "void",
    seasons: ALL,
    hours: VOID_HOURS,
    rarity: "common",
    difficulty: 1,
    sprite: "item.fish@duskvoid",
    flavors: { fresh: 1 },
  },
  echo_cod: {
    where: "void",
    seasons: ALL,
    hours: VOID_HOURS,
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish@echo",
    flavors: { savory: 2 },
  },
  hollow_eel: {
    where: "void",
    seasons: ALL,
    hours: VOID_HOURS,
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish_long@hollow",
    flavors: { savory: 1, spicy: 1 },
  },
  lantern_eye: {
    where: "void",
    seasons: [SUMMER, AUTUMN],
    hours: VOID_HOURS,
    rarity: "uncommon",
    difficulty: 3,
    sprite: "item.fish@lanterneye",
    flavors: { fresh: 1, sweet: 1 },
  },
  nebula_ray: {
    where: "void",
    seasons: ALL,
    hours: VOID_HOURS,
    rarity: "rare",
    difficulty: 4,
    sprite: "item.fish@nebula",
    flavors: { sweet: 2 },
  },
  drift_angler: {
    where: "void",
    seasons: [WINTER, SPRING],
    hours: VOID_HOURS,
    rarity: "rare",
    difficulty: 4,
    sprite: "item.fish@angler",
    flavors: { savory: 2 },
  },
  abyss_koi: {
    where: "void",
    seasons: ALL,
    hours: VOID_HOURS,
    rarity: "legendary",
    difficulty: 5,
    sprite: "item.fish@abyss",
    flavors: { sweet: 1, fresh: 2 },
  },
} as const satisfies Record<string, FishSpec>;

type FishName = keyof typeof FISH;
const FISH_NAMES = Object.keys(FISH) as FishName[];

export const fish = FISH_NAMES.map((name) => {
  const spec: FishSpec = FISH[name];
  return defineFish({
    id: `fish.${name}`,
    item: `item.${name}`,
    where: [spec.where],
    seasons: [...spec.seasons],
    ...(spec.weather ? { weather: spec.weather } : {}),
    ...(spec.hours ? { hours: [spec.hours[0], spec.hours[1]] as [number, number] } : {}),
    ...(spec.island ? { island: spec.island } : {}),
    ...(spec.region ? { region: spec.region } : {}),
    rarity: spec.rarity,
    difficulty: spec.difficulty,
  });
});

const basic = <const Id extends string>(id: Id, sprite: string, tags: string[] = []) => ({
  id,
  name: `${id}.name`,
  description: `${id}.desc`,
  maxStack: 99,
  sprite,
  tags,
});

export const watersItems = [
  ...FISH_NAMES.map((name) => {
    const spec: FishSpec = FISH[name];
    return defineItem({
      ...basic(`item.${name}`, spec.sprite, ["fish"]),
      food: { group: "fish", flavors: spec.flavors, heal: HEAL[spec.rarity] },
      hasQuality: true,
      instanceSchema: "quality",
      sellPrice: balance.economy.prices.fish[spec.rarity],
    });
  }),
  // In the bag, a line cast off the edge from 20:00 to 4:00 fishes the void (v0.8, 5.12).
  defineItem({
    ...basic("item.void_lure", "item.bait@void", ["void_lure"]),
    maxStack: 1,
    aspects: [
      { aspect: "aspect.shade", amount: 2 },
      { aspect: "aspect.water", amount: 1 },
    ],
  }),
  // The void's finds (5.12): fragments the Archivist restores, notes, and a rare trinket.
  defineItem({
    ...basic("item.relic_fragment", "item.pebble@fragment", ["void_find"]),
    sellPrice: 40,
    aspects: [
      { aspect: "aspect.stone", amount: 1 },
      { aspect: "aspect.dream", amount: 1 },
    ],
  }),
  defineItem({
    ...basic("item.bottled_note", "item.poison_flask@note", ["void_find"]),
    sellPrice: 60,
    aspects: [
      { aspect: "aspect.dream", amount: 1 },
      { aspect: "aspect.water", amount: 1 },
    ],
  }),
  defineItem({
    ...basic("item.old_trinket", "item.copper_gear@trinket", ["void_find", "keepsake"]),
    maxStack: 1,
    sellPrice: 400,
  }),
  // Halves the wait for a bite, and is used up only on a catch (6.8).
  defineItem(basic("item.bait", "item.bait", ["bait"])),
  defineItem({
    ...basic("item.shipping_crate", "te.shipping_crate.idle"),
    places: "te.shipping_crate",
  }),
] as const;

export const watersTileEntities = [
  defineTileEntity({
    id: "te.shipping_crate",
    name: "te.shipping_crate.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [{ item: "item.shipping_crate", min: 1, max: 1, chance: 1 }] },
      requiresEmpty: true,
    },
    components: [{ kind: "container", slots: balance.economy.shippingCrateSlots, sells: true }],
    sprite: "te.shipping_crate.idle",
    tags: [],
  }),
] as const;

export const watersRecipes = [
  // Two of anything grown makes bait (5.3).
  defineRecipe({
    id: "recipe.bait",
    station: "station.workbench",
    inputs: [{ ref: { tag: "crop" }, count: 2 }],
    outputs: [{ item: "item.bait", count: 4 }],
    timeSec: 1,
    requires: AFTER_BLOOM,
  }),
  defineRecipe({
    id: "recipe.shipping_crate",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 8 },
      { ref: { item: "item.rope" }, count: 1 },
    ],
    outputs: [{ item: "item.shipping_crate", count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  }),
] as const;
