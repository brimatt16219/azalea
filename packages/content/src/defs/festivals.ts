import { ISLAND_SEEDS } from "./islandCrops";
import { balance } from "../balance";
import {
  defineBlock,
  defineCaravan,
  defineFestival,
  defineItem,
  defineModifier,
  defineRecipe,
  defineTileEntity,
} from "../define";
import type { Condition, StatId } from "../schema";

/**
 * v0.4 stage F (docs/25-milestone-v0.4-spec.md, 5.4 and 5.14): the two
 * festivals, the sky caravan, the prizes, the stalls and the caravan's
 * stock. When a festival runs and who wins is rules in packages/sim (row 18).
 */

const SPROUT_DAY = "festival.sprout_day";
const HARVEST_FAIR = "festival.harvest_fair";
const FISHING_DERBY = "festival.fishing_derby";
const KITE_FAIR = "festival.kite_fair";
const STARFALL = "festival.starfall";
const HOLLOW_EVE = "festival.hollow_eve";
const CARAVAN = "station.caravan";

const prize = (pels: number, items: Record<string, number> = {}) => ({
  pels,
  items: Object.entries(items).map(([item, count]) => ({ item, count })),
});

export const festivals = [
  // Spring 4, from the first petal: a seed hunt at noon (5.14).
  defineFestival({
    id: SPROUT_DAY,
    name: "festival.sprout_day.name",
    text: "festival.sprout_day.text",
    season: "season.spring",
    day: 4,
    from: 9,
    to: 18,
    opensWith: "bloom.1",
    stalls: ["villager.fern", "villager.pip"],
    games: [
      {
        kind: "seed_hunt",
        at: 12,
        pod: "item.hunt_pod",
        prizes: [
          prize(300, { "item.festival_ribbon": 1, "item.garden_bench": 1 }),
          prize(150, { "item.festival_ribbon": 1 }),
          prize(75),
        ],
      },
    ],
  }),
  // Autumn 7, from the second petal: the grange display and the cook-off (5.14).
  defineFestival({
    id: HARVEST_FAIR,
    name: "festival.harvest_fair.name",
    text: "festival.harvest_fair.text",
    season: "season.autumn",
    day: 7,
    from: 9,
    to: 20,
    opensWith: "bloom.2",
    stalls: ["villager.thatch", "villager.hazel", "villager.thimble"],
    games: [
      {
        kind: "grange",
        at: 16,
        judge: "villager.mabel",
        prizes: [
          prize(500, { "item.harvest_trophy": 1, "item.rustic_chair": 1 }),
          prize(250, { "item.festival_ribbon": 1 }),
          prize(100),
        ],
      },
      {
        kind: "cookoff",
        at: 18,
        judge: "villager.mabel",
        prizes: [
          prize(500, { "item.harvest_trophy": 1 }),
          prize(250, { "item.festival_ribbon": 1 }),
          prize(100),
        ],
      },
    ],
  }),
  // Summer 5, from the second petal: five minutes to catch the best fish (v0.5, 5.14, D-198).
  defineFestival({
    id: FISHING_DERBY,
    name: "festival.fishing_derby.name",
    text: "festival.fishing_derby.text",
    season: "season.summer",
    day: 5,
    from: 9,
    to: 17,
    opensWith: "bloom.2",
    stalls: ["villager.coral", "villager.marlow"],
    games: [
      {
        kind: "derby",
        at: 13,
        judge: "villager.coral",
        prizes: [
          prize(500, { "item.festival_ribbon": 1, "item.cloud_bait": 10 }),
          prize(250, { "item.festival_ribbon": 1 }),
          prize(100),
        ],
      },
    ],
  }),
  // Spring 11, from the third petal: a kite course of rings, with a glider loaned (D-198).
  defineFestival({
    id: KITE_FAIR,
    name: "festival.kite_fair.name",
    text: "festival.kite_fair.text",
    season: "season.spring",
    day: 11,
    from: 9,
    to: 18,
    opensWith: "bloom.3",
    stalls: ["villager.ember", "villager.thimble"],
    games: [
      {
        kind: "kite",
        at: 14,
        judge: "villager.atlas",
        pod: "item.cloud_ring",
        prizes: [
          prize(500, { "item.festival_ribbon": 1, "item.glider": 1 }),
          prize(250, { "item.festival_ribbon": 1 }),
          prize(100),
        ],
      },
    ],
  }),
  // Winter 13, from the second bud: a trace contest under a star shower, lanterns at midnight
  // and a scroll of the world's year for everyone who came (v0.9, 5.10, D-367).
  defineFestival({
    id: STARFALL,
    name: "festival.starfall.name",
    text: "festival.starfall.text",
    season: "season.winter",
    day: 13,
    from: 18,
    to: 26,
    opensWith: "bud.2",
    stalls: ["villager.astra", "villager.sable"],
    lanterns: 24,
    keepsake: "item.year_scroll",
    games: [
      {
        kind: "trace",
        at: 21,
        judge: "villager.astra",
        prizes: [
          prize(500, { "item.festival_ribbon": 1, "item.shifting_star": 1 }),
          prize(250, { "item.festival_ribbon": 1 }),
          prize(100),
        ],
      },
    ],
  }),
  // Autumn 14, from the third petal: carved gourds, treats for costumes and a gentle maze
  // of hay at night (v0.9, 5.10, D-367). Halloween-level spooky at most.
  defineFestival({
    id: HOLLOW_EVE,
    name: "festival.hollow_eve.name",
    text: "festival.hollow_eve.text",
    season: "season.autumn",
    day: 14,
    from: 12,
    to: 24,
    opensWith: "bloom.3",
    stalls: ["villager.mabel", "villager.thimble"],
    treat: "item.hollow_treat",
    games: [
      {
        kind: "maze",
        at: 20,
        judge: "villager.mabel",
        prizes: [
          prize(400, { "item.festival_ribbon": 1, "item.carved_gourd": 3 }),
          prize(200, { "item.festival_ribbon": 1 }),
          prize(80),
        ],
      },
    ],
  }),
] as const;

/** The glider loaned for the kite course (D-198): it glides as if held, for the course's length. */
export const festivalModifiers = [
  defineModifier({
    id: "modifier.kite_glider",
    name: "modifier.kite_glider.name",
    effects: [
      { stat: "glide", op: "add", value: 2 },
      { stat: "glideDrop", op: "add", value: 3 },
    ],
  }),
] as const;

// The caravan comes on days 3 and 10 of each season and on a windy day (5.4).
export const caravans = [
  defineCaravan({
    id: "caravan.sky",
    name: "caravan.sky.name",
    station: CARAVAN,
    dock: "te.caravan_dock",
    days: [...balance.caravan.days],
    weather: "weather.windy",
    from: balance.caravan.from,
    to: balance.caravan.to,
    stock: balance.caravan.stock,
  }),
] as const;

/** A thing of the festivals. Names and descriptions follow the id. */
const item = <const Name extends string>(
  name: Name,
  sprite: string,
  tags: string[],
  maxStack = 99,
) =>
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    maxStack,
    sprite,
    tags,
  });

const accessory = <const Name extends string>(
  name: Name,
  sprite: string,
  effect: { stat: StatId; op: "add" | "mul"; value: number },
) =>
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    maxStack: 1,
    sprite,
    tags: ["accessory"] as string[],
    accessory: { effects: [effect] },
  });

export const festivalItems = [
  item("festival_ribbon", "item.festival_ribbon", ["keepsake"], 9),
  item("harvest_trophy", "item.harvest_trophy", ["keepsake", "trophy"], 1),
  // The seed hunt's pods (6.12): found as drops during the hunt, counted and kept.
  item("hunt_pod", "item.mystery_pod@hunt", ["keepsake"]),
  // The kite course's rings (D-198): flown through, counted and kept.
  item("cloud_ring", "item.thistle_ring@cloud", ["keepsake"]),
  // v0.9 (5.10): Hollow Eve's treat and carved gourd, and Starfall's scroll of the year.
  defineItem({
    id: "item.hollow_treat",
    name: "item.hollow_treat.name",
    description: "item.hollow_treat.desc",
    maxStack: 99,
    sprite: "item.hollow_treat",
    tags: ["sweet", "ingredient"] as string[],
    sellPrice: 10,
    food: { group: "sweet", flavors: { sweet: 2 }, heal: 8 },
  }),
  defineItem({
    id: "item.carved_gourd",
    name: "item.carved_gourd.name",
    description: "item.carved_gourd.desc",
    maxStack: 16,
    sprite: "item.carved_gourd",
    tags: ["decor"] as string[],
    sellPrice: 30,
    places: "te.carved_gourd",
  }),
  defineItem({
    id: "item.carving_stand",
    name: "item.carving_stand.name",
    description: "item.carving_stand.desc",
    maxStack: 1,
    sprite: "te.workbench.idle@carving",
    tags: [] as string[],
    places: "te.carving_stand",
  }),
  item("year_scroll", "item.glyph_scroll@year", ["keepsake"], 1),
  accessory("flower_crown", "item.flower_crown", { stat: "luck", op: "add", value: 1 }),
  accessory("glow_bead", "item.puff_charm@glow", { stat: "light", op: "add", value: 2 }),
  defineItem({
    id: "item.caravan_dock",
    name: "item.caravan_dock.name",
    description: "item.caravan_dock.desc",
    maxStack: 1,
    sprite: "te.caravan_dock.idle",
    tags: [] as string[],
    places: "te.caravan_dock",
  }),
  defineItem({
    id: "item.display_box",
    name: "item.display_box.name",
    description: "item.display_box.desc",
    maxStack: 9,
    sprite: "te.display_box.idle",
    tags: [] as string[],
    places: "te.display_box",
  }),
] as const;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

/** Hollow Eve's maze walls (5.10): hay laid only in empty cells and taken away at its end. */
export const festivalBlocks = [
  defineBlock({
    solid: true,
    walkableTop: false,
    shape: "cube",
    minTier: 0,
    id: "block.hay_bale",
    name: "block.hay_bale.name",
    hardness: 0.4,
    tool: "any",
    drops: { rolls: [] },
    sprite: "block.heartwood_planks",
    faces: {
      top: "block.heartwood_planks.top@hay",
      front: "block.heartwood_planks.front@hay",
    },
    tags: ["hay", "plant", "festival"],
  }),
] as const;

export const festivalTileEntities = [
  // Hollow Eve (v0.9, 5.10): a gourd carved at the stand lights the lantern trail.
  defineTileEntity({
    id: "te.carved_gourd",
    name: "te.carved_gourd.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: { hardness: 0.2, tool: "any", minTier: 0, drops: one("item.carved_gourd") },
    components: [{ kind: "light", value: 4, color: "warm" }],
    sprite: "item.carved_gourd",
    tags: ["decor"],
  }),
  defineTileEntity({
    id: "te.carving_stand",
    name: "te.carving_stand.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.carving_stand") },
    components: [{ kind: "processor", station: "station.carving_stand" }],
    sprite: "te.workbench.idle@carving",
    tags: [],
  }),
  // The maze's middle (5.10): opened once by each player who gets there.
  defineTileEntity({
    id: "te.maze_chest",
    name: "te.maze_chest.name",
    footprint: [1, 1],
    blocksMovement: true,
    components: [],
    sprite: "te.wood_chest.closed@hollow",
    tags: ["maze_chest", "furniture"],
  }),
  // Placed once from the Adventure chapter's reward (5.13): where the caravan docks.
  defineTileEntity({
    id: "te.caravan_dock",
    name: "te.caravan_dock.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.caravan_dock") },
    components: [],
    sprite: "te.caravan_dock.idle",
    tags: ["caravan_dock"],
  }),
  // The grange display (5.14): what a player shows at the Harvest Fair.
  defineTileEntity({
    id: "te.display_box",
    name: "te.display_box.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.display_box") },
    components: [{ kind: "container", slots: balance.festival.displaySlots }],
    sprite: "te.display_box.idle",
    tags: ["display_box"],
  }),
] as const;

/** A stall's trade (5.14): a villager's trade that is offered only while the festival is on. */
function stall<const Who extends string, const Gives extends string>(
  who: Who,
  gives: Gives,
  festival: string,
  out: string,
  pels: number,
  perDay: number,
) {
  return defineRecipe({
    id: `recipe.trade.${who}.${gives}`,
    station: `station.villager.${who}`,
    inputs: [],
    outputs: [{ item: out, count: 1 }],
    timeSec: 0,
    dailyLimit: perDay,
    pels,
    requires: { festival },
  });
}

/** A caravan trade that comes only while home lies in a region (D-190). */
function inRegion<const R extends { requires?: Condition }>(recipe: R, region: string) {
  const requires: Condition = recipe.requires ? { all: [recipe.requires, { region }] } : { region };
  return { ...recipe, requires };
}

/** One of the caravan's trades, from the tier its rating gives (5.4). */
function wares<const Gives extends string>(
  gives: Gives,
  out: string,
  pels: number,
  rating: number,
  count = 1,
) {
  const requires: Condition | undefined = rating > 0 ? { islandRating: rating } : undefined;
  return defineRecipe({
    id: `recipe.trade.caravan.${gives}`,
    station: CARAVAN,
    inputs: [],
    outputs: [{ item: out, count }],
    timeSec: 0,
    dailyLimit: 1,
    pels,
    ...(requires ? { requires } : {}),
  });
}

export const festivalRecipes = [
  // Hollow Eve (v0.9, 5.10): the carving stand, and a gourd carved at it.
  defineRecipe({
    id: "recipe.carving_stand",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 6 },
      { ref: { item: "item.flint" }, count: 1 },
    ],
    outputs: [{ item: "item.carving_stand", count: 1 }],
    timeSec: 4,
    requires: { flag: "bloom.3" },
  }),
  defineRecipe({
    id: "recipe.carved_gourd",
    station: "station.carving_stand",
    inputs: [{ ref: { item: "item.pumpkin" }, count: 1 }],
    outputs: [{ item: "item.carved_gourd", count: 1 }],
    timeSec: 3,
  }),
  stall("mabel", "eve_treats", HOLLOW_EVE, "item.hollow_treat", 15, 10),
  stall("thimble", "eve_dye_orange", HOLLOW_EVE, "item.dye_orange", 25, 4),
  stall("astra", "starfall_lens", STARFALL, "item.looking_glass", 300, 1),
  stall("sable", "starfall_scroll", STARFALL, "item.spell_parchment", 40, 4),
  // Sprout Day stalls: Fern's rare seeds, Pip's satchels, a flower crown.
  stall("fern", "fair_tomato_seeds", SPROUT_DAY, "item.tomato_seeds", 60, 4),
  stall("fern", "fair_flower_crown", SPROUT_DAY, "item.flower_crown", 200, 1),
  stall("pip", "fair_satchel_fine", SPROUT_DAY, "item.satchel_fine", 300, 1),
  // Harvest Fair stalls: Thatch, Hazel and Thimble.
  stall("thatch", "fair_hay", HARVEST_FAIR, "item.hay", 4, 20),
  stall("hazel", "fair_pumpkin_seeds", HARVEST_FAIR, "item.pumpkin_seeds", 30, 6),
  stall("thimble", "fair_display_box", HARVEST_FAIR, "item.display_box", 60, 2),
  // Fishing Derby stalls: Coral's bait and Marlow's charts (D-198).
  stall("coral", "derby_bait", FISHING_DERBY, "item.bait", 15, 10),
  stall("coral", "derby_cloud_bait", FISHING_DERBY, "item.cloud_bait", 30, 6),
  stall("marlow", "derby_chart", FISHING_DERBY, "item.chart_shallows", 400, 1),
  // Kite and Cloud Fair stalls: Ember's gliders and Thimble's sky blue (D-198).
  stall("ember", "fair_glider", KITE_FAIR, "item.glider", 900, 1),
  stall("thimble", "fair_dye_blue", KITE_FAIR, "item.dye_blue", 25, 4),
  // The caravan's stock: seeds of every season, rare saplings, dyes, furniture, a glow bead.
  wares("strawberry_seeds", "item.strawberry_seeds", 40, 0, 2),
  wares("tomato_seeds", "item.tomato_seeds", 40, 0, 2),
  wares("pumpkin_seeds", "item.pumpkin_seeds", 40, 0, 2),
  wares("sugar_beet_seeds", "item.sugar_beet_seeds", 40, 0, 2),
  wares("dye_red", "item.dye_red", 30, 0),
  wares("dye_blue", "item.dye_blue", 30, 0),
  wares("sapling_cherry", "item.sapling_cherry", 450, 2),
  wares("rustic_chair", "item.rustic_chair", 120, 2),
  wares("garden_bench", "item.garden_bench", 160, 3),
  wares("glow_bead", "item.glow_bead", 600, 3),
  wares("satchel_fine", "item.satchel_fine", 450, 4),
  // What a region's caravan brings (5.11, D-190): while home lies there.
  inRegion(wares("region_sunstone", "item.sunstone", 300, 0), "region.trade_winds"),
  inRegion(wares("region_frost_crystal", "item.frost_crystal", 120, 0, 2), "region.shallows"),
  inRegion(wares("region_old_gear", "item.old_gear", 150, 0, 2), "region.storm_belt"),
  // And the seeds of its islands' crops and flowers (D-191).
  ...Object.entries(ISLAND_SEEDS).flatMap(([region, seeds]) =>
    seeds.map((seed) => inRegion(wares(`region_${seed.slice(5)}`, seed, 40, 0, 4), region)),
  ),
] as const;
