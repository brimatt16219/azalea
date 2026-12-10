import { balance } from "../balance";
import {
  defineAspect,
  defineItem,
  defineRecipe,
  defineResearch,
  defineTileEntity,
} from "../define";
import type { AspectTable } from "../aspects";
import type { Condition } from "../schema";

/**
 * v0.7 stage D, Aspectry (docs/28-milestone-v0.7-spec.md, 5.6, D-236,
 * D-255): the twelve aspects, what each tag gives, the Lens of Inquiry, the
 * Research Desk, the Field Journal's entries and the Shared Note (row 7a);
 * the Alembic, phials, jars, candles, infusion, thaumium and the Rite of
 * Mending (row 7b, D-256). Every look is a ramp swap until Dotquill is back
 * (spec 17).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;

/** The twelve aspects' keys, in the order of 5.6. */
export const ASPECT_KEYS = [
  "stone",
  "water",
  "flame",
  "air",
  "light",
  "shade",
  "growth",
  "life",
  "order",
  "change",
  "craft",
  "dream",
] as const;
const knows = (entry: string) => ({ research: `research.${entry}` }) as const;

/** Names follow the id. */
function aspect<const Key extends string>(
  key: Key,
  ramp: Parameters<typeof defineAspect>[0]["ramp"],
  parents: readonly [] | readonly [string, string] = [],
) {
  return defineAspect({
    id: `aspect.${key}`,
    name: `aspect.${key}.name`,
    parents: (parents.length === 2 ? [`aspect.${parents[0]}`, `aspect.${parents[1]}`] : []) as
      [] | [string, string],
    ramp,
  });
}

export const aspects = [
  aspect("stone", "stone"),
  aspect("water", "water"),
  aspect("flame", "warm"),
  aspect("air", "sky"),
  aspect("light", "glow"),
  aspect("shade", "ink"),
  aspect("growth", "leaf", ["stone", "water"]),
  aspect("life", "grass", ["growth", "light"]),
  aspect("order", "metal", ["stone", "light"]),
  aspect("change", "soil", ["flame", "air"]),
  aspect("craft", "wood", ["order", "flame"]),
  aspect("dream", "petal", ["shade", "air"]),
] as const;

type AspectKey =
  | "stone"
  | "water"
  | "flame"
  | "air"
  | "light"
  | "shade"
  | "growth"
  | "life"
  | "order"
  | "change"
  | "craft"
  | "dream";

const give = (...parts: (readonly [AspectKey, number])[]) =>
  parts.map(([key, amount]) => [`aspect.${key}`, amount] as const);

/**
 * What a tag gives (4, D-236): an item, block, piece or creature sums the
 * aspects of all its tags (the four largest kept). One with no tag here
 * takes its recipe's inputs, or what it drops.
 */
export const aspectsByTag: AspectTable = {
  // The ground and what grows on it.
  stone: give(["stone", 2]),
  ore: give(["stone", 2], ["order", 1]),
  metal: give(["stone", 2], ["order", 1]),
  wood: give(["growth", 2], ["stone", 1]),
  log: give(["growth", 2], ["life", 1]),
  plant: give(["growth", 2]),
  seed: give(["growth", 1], ["life", 1]),
  // A resource crop's essence (v0.8, 5.2), a vial and a charm (5.1).
  resource_essence: give(["growth", 1], ["order", 1]),
  vial: give(["water", 1], ["growth", 1]),
  // Bees and what they make (v0.8, 5.3).
  bee: give(["life", 2], ["air", 1]),
  comb: give(["life", 1], ["growth", 1]),
  honey: give(["life", 1], ["growth", 1]),
  wax: give(["order", 1], ["life", 1]),
  flake: give(["stone", 1], ["order", 1]),
  frame: give(["growth", 1], ["order", 1]),
  scoop: give(["air", 1], ["order", 1]),
  apiary: give(["life", 1], ["growth", 1]),
  charm: give(["life", 1], ["order", 1]),
  crop: give(["growth", 1], ["life", 2]),
  fruit: give(["life", 2], ["water", 1]),
  berry: give(["life", 1], ["water", 1]),
  flower: give(["growth", 1], ["light", 1]),
  magic_flower: give(["growth", 2], ["light", 2], ["change", 1]),
  leaves: give(["growth", 2], ["air", 1]),
  resource_leaves: give(["order", 1]),
  fruit_leaves: give(["life", 1]),
  grass: give(["growth", 2]),
  artisan: give(["craft", 1], ["life", 1]),
  soil: give(["stone", 1], ["growth", 1]),
  farmland: give(["growth", 1], ["water", 1]),
  sand: give(["stone", 1], ["air", 1]),
  water: give(["water", 3]),
  wet: give(["water", 1]),
  glass: give(["light", 2], ["stone", 1]),
  crystal: give(["light", 2], ["order", 1]),
  mushroom: give(["growth", 1], ["shade", 1]),
  spore: give(["growth", 1], ["shade", 1], ["air", 1]),
  sky: give(["air", 2]),
  dust: give(["stone", 1], ["air", 1]),
  salt: give(["water", 1], ["stone", 1]),
  grit: give(["stone", 1], ["change", 1]),
  compressed: give(["stone", 3], ["order", 1]),
  cracked: give(["stone", 1], ["change", 1]),
  living: give(["life", 2], ["growth", 1]),
  dungeon: give(["stone", 2], ["shade", 1]),
  // Food and the kitchen.
  fish: give(["water", 2], ["life", 1]),
  dish: give(["life", 2], ["flame", 1]),
  ingredient: give(["life", 1]),
  fertilizer: give(["growth", 2]),
  feed: give(["growth", 1]),
  bait: give(["life", 1]),
  animal: give(["life", 3]),
  ranch: give(["life", 1], ["growth", 1]),
  creature_drop: give(["life", 1], ["shade", 1]),
  // Fire and the works.
  fuel: give(["flame", 2]),
  ingot: give(["order", 2], ["craft", 1]),
  nugget: give(["order", 1]),
  sheet: give(["order", 1], ["craft", 1]),
  gear: give(["order", 2], ["craft", 1]),
  pattern: give(["stone", 1], ["craft", 1]),
  cast: give(["stone", 1], ["craft", 1]),
  pottery: give(["stone", 1], ["flame", 1], ["craft", 1]),
  cloth: give(["craft", 1], ["growth", 1]),
  tool: give(["craft", 2], ["order", 1]),
  part: give(["craft", 1]),
  mesh: give(["craft", 1], ["order", 1]),
  weapon: give(["craft", 2], ["change", 1]),
  accessory: give(["craft", 1], ["dream", 1]),
  furniture: give(["craft", 2]),
  torque: give(["change", 2], ["craft", 1]),
  spark: give(["change", 2], ["flame", 1]),
  signal: give(["order", 2], ["change", 1]),
  works: give(["craft", 2], ["order", 1]),
  logistics: give(["craft", 1], ["order", 1]),
  rails: give(["order", 1], ["craft", 1]),
  card: give(["order", 1], ["change", 1]),
  // Magic, memory and travel.
  magic: give(["dream", 1], ["light", 1]),
  essence: give(["dream", 1], ["life", 1]),
  brew: give(["water", 1], ["change", 1], ["life", 1]),
  rune: give(["order", 1], ["dream", 1], ["light", 1]),
  dye: give(["change", 1], ["light", 1]),
  relic: give(["order", 1], ["dream", 2]),
  // v0.7 (5.11): a gem is stone that holds light.
  gem: give(["stone", 1], ["light", 2], ["order", 1]),
  trophy: give(["dream", 2], ["life", 1]),
  keepsake: give(["dream", 2]),
  map: give(["dream", 1], ["air", 1]),
  treasure_map: give(["dream", 1], ["air", 1]),
  satchel: give(["craft", 1], ["dream", 1]),
  glider: give(["air", 3]),
  // Creatures, by where they live.
  meadow: give(["growth", 1], ["life", 2]),
  champion: give(["dream", 1]),
  mini_boss: give(["dream", 2]),
  keeper: give(["dream", 3], ["life", 2]),
  ruins: give(["order", 2], ["stone", 1]),
  machine: give(["craft", 2], ["order", 1]),
  dune: give(["stone", 1], ["air", 1], ["flame", 1]),
  frost: give(["water", 2], ["air", 1]),
  ember: give(["flame", 3]),
  storm_reef: give(["air", 2], ["change", 1]),
  mosswood: give(["growth", 2], ["shade", 1]),
  hollow: give(["shade", 2], ["growth", 1]),
  bramble: give(["growth", 2]),
  light: give(["light", 2]),
  eddy: give(["air", 2], ["change", 1]),
};

/**
 * What a thing with no tag of its own gives, by id: the plain materials of
 * the starter island and a few one-of-a-kind things. Everything made of
 * these takes them through its recipe.
 */
export const aspectsById: AspectTable = {
  "item.dirt": give(["stone", 1], ["growth", 1]),
  "item.rich_soil": give(["stone", 1], ["growth", 2]),
  "item.grass": give(["growth", 2]),
  "item.gravel": give(["stone", 2]),
  "item.sand": give(["stone", 1], ["air", 1]),
  "item.dust": give(["air", 1], ["stone", 1]),
  "item.pebble": give(["stone", 1]),
  "item.flint": give(["stone", 1], ["flame", 1]),
  "item.clay": give(["stone", 1], ["water", 1]),
  "item.bone_meal": give(["growth", 1], ["life", 1]),
  "item.land_seed": give(["growth", 2], ["stone", 2], ["dream", 1]),
  "item.mystery_pod": give(["growth", 1], ["dream", 1]),
  "item.silk_moth_cocoon": give(["life", 1], ["craft", 1]),
  "item.silk": give(["craft", 1], ["air", 1]),
  "item.compost_worm": give(["life", 1], ["growth", 1]),
  "item.dew_bug": give(["life", 1], ["water", 1]),
  "item.ember_crystal": give(["flame", 2], ["light", 1]),
  "item.puff_nose": give(["life", 1], ["air", 1]),
  "item.stormglass": give(["light", 2], ["air", 2], ["change", 1]),
  "item.heap_plating": give(["order", 1], ["stone", 1]),
  "item.overseers_cog": give(["order", 3], ["craft", 2], ["dream", 1]),
  "item.tenders_ink": give(["shade", 2], ["dream", 2], ["water", 1]),
  "item.loose_thread": give(["change", 3], ["dream", 3], ["craft", 1]),
  "item.sprout_keystone": give(["life", 3], ["dream", 3]),
  "item.hearth_keystone": give(["life", 3], ["dream", 3]),
  "item.gale_keystone": give(["air", 3], ["dream", 3]),
  "item.pet_basket": give(["life", 2], ["craft", 1]),
  "item.wrench": give(["order", 2], ["craft", 2]),
  "item.pollen_brush": give(["growth", 2], ["life", 1]),
  "item.scrying_lens": give(["light", 2], ["dream", 2]),
  "item.font_key": give(["life", 2], ["dream", 2]),
  "item.shepherds_bell": give(["life", 2], ["order", 1]),
  "item.chefs_knife": give(["craft", 2], ["life", 1]),
  "item.compass": give(["air", 2], ["order", 1]),
  "item.trowel": give(["stone", 2], ["craft", 2]),
  "item.ash": give(["flame", 1], ["stone", 1]),
  "item.glow_moss": give(["light", 2], ["growth", 1]),
  "item.glass_window": give(["light", 2], ["stone", 1], ["craft", 1]),
  "item.stormglass_window": give(["light", 2], ["air", 2], ["craft", 1]),
  "item.copper_chest": give(["craft", 2], ["order", 2]),
  "item.iron_chest": give(["craft", 2], ["order", 3]),
  "item.skysilver_chest": give(["craft", 2], ["order", 3], ["air", 1]),
  "item.caravan_dock": give(["craft", 2], ["air", 2]),
  "item.display_box": give(["craft", 2], ["light", 1]),
  "item.kit_cottage": give(["craft", 3], ["life", 1]),
  "item.kit_room": give(["craft", 3]),
  "item.kit_porch": give(["craft", 2], ["growth", 1]),
  "te.azalea": give(["life", 4], ["dream", 4], ["growth", 3]),
  "te.project_site": give(["craft", 2]),
  "te.communal_oven": give(["flame", 2], ["stone", 2], ["craft", 1]),
  "te.bread_basket": give(["life", 2], ["craft", 1]),
  "te.town_clock": give(["order", 3], ["craft", 2]),
  "te.warm_bath": give(["water", 2], ["flame", 1]),
  "te.pier_post": give(["growth", 1], ["craft", 1]),
};

/** Names follow the id; the puzzle's ends and the points it costs. */
function entry<const Key extends string>(
  key: Key,
  ends: readonly AspectKey[],
  cost: readonly (readonly [AspectKey, number])[],
  needs: readonly string[] = [],
) {
  return defineResearch({
    id: `research.${key}`,
    name: `research.${key}.name`,
    description: `research.${key}.desc`,
    ends: ends.map((one) => `aspect.${one}`),
    cost: cost.map(([one, amount]) => ({ aspect: `aspect.${one}`, amount })),
    needs: needs.map((one) => `research.${one}`),
    requires: AFTER_GALE,
  });
}

/**
 * The Field Journal (5.6): about twenty entries. What each opens asks for it
 * with `{ research }`; the entries of the Alembic, infusion and thaumium open
 * their recipes in row 7b, enchanting in row 9.
 */
export const researchEntries = [
  entry(
    "first_steps",
    ["stone", "light"],
    [
      ["stone", 4],
      ["light", 4],
    ],
  ),
  entry(
    "aspect_lore",
    ["growth", "order"],
    [
      ["growth", 4],
      ["order", 4],
    ],
    ["first_steps"],
  ),
  entry(
    "infusion",
    ["order", "flame"],
    [
      ["order", 6],
      ["flame", 6],
    ],
    ["first_steps"],
  ),
  entry(
    "stabilizers",
    ["flame", "order", "light"],
    [
      ["flame", 6],
      ["light", 6],
    ],
    ["infusion"],
  ),
  entry(
    "thaumium",
    ["craft", "change"],
    [
      ["craft", 8],
      ["change", 8],
    ],
    ["infusion"],
  ),
  entry(
    "thaumium_tools",
    ["craft", "stone", "order"],
    [
      ["craft", 10],
      ["stone", 8],
    ],
    ["thaumium"],
  ),
  entry(
    "thaumium_armor",
    ["stone", "craft", "light"],
    [
      ["stone", 10],
      ["craft", 8],
    ],
    ["thaumium"],
  ),
  entry(
    "travel_boots",
    ["air", "change"],
    [
      ["air", 10],
      ["change", 8],
    ],
    ["thaumium_armor"],
  ),
  entry(
    "hungry_chest",
    ["growth", "craft"],
    [
      ["craft", 8],
      ["growth", 6],
    ],
    ["infusion"],
  ),
  entry(
    "warded_door",
    ["order", "shade"],
    [
      ["order", 8],
      ["shade", 6],
    ],
    ["infusion"],
  ),
  entry(
    "mending",
    ["order", "life"],
    [
      ["order", 8],
      ["life", 8],
    ],
    ["infusion"],
  ),
  entry(
    "enchanting",
    ["light", "dream"],
    [
      ["light", 8],
      ["dream", 8],
    ],
    ["first_steps"],
  ),
  entry(
    "essence_shelves",
    ["growth", "light"],
    [
      ["growth", 8],
      ["dream", 6],
    ],
    ["enchanting"],
  ),
  entry(
    "lens_upgrades",
    ["air", "light"],
    [
      ["air", 6],
      ["light", 6],
    ],
    ["first_steps"],
  ),
  entry(
    "lens_distilling",
    ["flame", "water"],
    [
      ["flame", 6],
      ["water", 6],
    ],
    ["lens_upgrades"],
  ),
  entry(
    "aspect_lamps",
    ["light", "flame"],
    [
      ["light", 6],
      ["flame", 4],
    ],
    ["first_steps"],
  ),
  entry(
    "phial_belt",
    ["water", "air"],
    [
      ["water", 8],
      ["air", 8],
    ],
    ["infusion"],
  ),
  entry(
    "nectar_windows",
    ["growth", "light"],
    [
      ["light", 6],
      ["life", 4],
    ],
    ["aspect_lore"],
  ),
  entry(
    "jar_labels",
    ["order", "water"],
    [
      ["order", 4],
      ["water", 4],
    ],
    ["aspect_lore"],
  ),
  entry(
    "scrying_mantle",
    ["dream", "light"],
    [
      ["dream", 10],
      ["light", 8],
    ],
    ["lens_upgrades"],
  ),
  entry(
    "thaum_core",
    ["life", "craft", "dream"],
    [
      ["life", 16],
      ["craft", 16],
      ["dream", 16],
    ],
    ["thaumium", "stabilizers"],
  ),
] as const;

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

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

export const aspectryTileEntities = [
  // The Research Desk (5.6): the Field Journal's entries are worked out here.
  defineTileEntity({
    id: "te.research_desk",
    name: "te.research_desk.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.research_desk") },
    components: [{ kind: "light", value: 2, color: "petal" }],
    sprite: "te.grafting_bench.idle@desk",
    tags: ["magic", "research_desk"],
  }),
  // The Alembic (5.6, D-256): one item at a time to its aspects as phials, over a fire.
  defineTileEntity({
    id: "te.alembic",
    name: "te.alembic.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1.5,
      tool: "pickaxe",
      minTier: 0,
      drops: one("item.alembic"),
      requiresEmpty: true,
    },
    components: [
      {
        kind: "processor",
        station: "station.alembic",
        auto: { inSlots: 1, outSlots: 4 },
        needsHeat: 1,
        distills: true,
        sides: true,
      },
      { kind: "light", value: 2, color: "petal", when: "working" },
    ],
    sprite: "te.kiln.idle@alembic",
    looks: { working: "te.kiln.working@alembic" },
    tags: ["magic"],
  }),
  // A jar keeps up to 256 phials of one aspect (5.6).
  defineTileEntity({
    id: "te.aspect_jar",
    name: "te.aspect_jar.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 0.5,
      tool: "any",
      minTier: 0,
      drops: one("item.aspect_jar"),
      requiresEmpty: true,
    },
    components: [
      { kind: "jar", capacity: balance.alembic.jar },
      { kind: "light", value: 1, color: "sky" },
    ],
    sprite: "te.crucible.empty@jar",
    tags: ["magic", "jar"],
  }),
  // A lamp the Phial Sling leaves where a shot of Light lands at home (5.10, D-268): it
  // lights until 6:00, gives nothing and breaks at a touch, so it never stands in a build's way.
  defineTileEntity({
    id: "te.phial_lamp",
    name: "te.phial_lamp.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: { hardness: 0, tool: "any", minTier: 0, drops: { rolls: [] } },
    components: [{ kind: "light", value: balance.phialSling.lampLight, color: "glow" }],
    sprite: "te.light_crystal.idle@phiallamp",
    tags: ["magic", "light"],
  }),
  // A candle near the altar steadies an infusion (5.6, Stabilizers).
  defineTileEntity({
    id: "te.candle",
    name: "te.candle.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: { hardness: 0.1, tool: "any", minTier: 0, drops: one("item.candle") },
    components: [{ kind: "candle" }, { kind: "light", value: 3, color: "warm" }],
    sprite: "te.torch.idle@candle",
    tags: ["magic", "candle"],
  }),
] as const;

export const aspectryItems = [
  defineItem({
    ...basic("item.lens_of_inquiry", "item.glass_lens@inquiry", ["magic"]),
    maxStack: 1,
    light: { value: 1, color: "petal" },
    use: { kind: "lens", reach: balance.research.lensReach },
  }),
  defineItem({
    ...basic("item.research_desk", "te.grafting_bench.idle@desk", ["magic"]),
    places: "te.research_desk",
  }),
  defineItem(basic("item.paper", "item.linen@paper", ["paper"])),
  defineItem(basic("item.ink", "item.poison_flask@ink", ["reagent"])),
  // Quill's keepsake (5.2): how the Tender read aspects in Wisteria Reach.
  defineItem({
    ...basic("item.tender_notebook", "item.chart@notebook", ["keepsake"]),
    maxStack: 1,
  }),
  // Copied from a known entry, it teaches the entry on its stack to whoever reads it.
  defineItem({
    ...basic("item.shared_note", "item.chart@note", ["magic", "keepsake"]),
    maxStack: 1,
    instanceSchema: "note",
    use: { kind: "note" },
  }),
  // Wick lifts an enchant onto one; the lectern puts it on another piece (5.7, D-267).
  defineItem({
    ...basic("item.enchanted_page", "item.chart@page", ["magic", "enchanted_page"]),
    maxStack: 1,
    instanceSchema: "page",
  }),
  defineItem({ ...basic("item.alembic", "te.kiln.idle@alembic", ["magic"]), places: "te.alembic" }),
  defineItem({
    ...basic("item.aspect_jar", "te.crucible.empty@jar", ["magic"]),
    places: "te.aspect_jar",
  }),
  defineItem({ ...basic("item.candle", "te.torch.idle@candle", ["magic"]), places: "te.candle" }),
  // A phial of each aspect, what the Alembic makes and an infusion spends (5.6).
  ...ASPECT_KEYS.map((key) =>
    defineItem({
      ...basic(`item.phial_${key}`, `item.poison_flask@phial${key}`, ["magic", "phial"]),
      maxStack: 64,
      aspects: [{ aspect: `aspect.${key}`, amount: 1 }],
    }),
  ),
  // Thaumium (5.6): an iron ingot infused with Craft and Change.
  defineItem({
    ...basic("item.thaumium_ingot", "item.ingot@thaumium", ["magic", "ingot"]),
    aspects: [
      { aspect: "aspect.craft", amount: 4 },
      { aspect: "aspect.change", amount: 4 },
      { aspect: "aspect.stone", amount: 2 },
    ],
  }),
  // The Thaum Core (5.6, 5.13, D-270): the Aspectry chapter's capstone, every aspect bound in one.
  defineItem({
    ...basic("item.thaum_core", "item.ember_crystal@thaumcore", ["magic"]),
    maxStack: 1,
    aspects: ASPECT_KEYS.map((key) => ({ aspect: `aspect.${key}`, amount: 2 })),
  }),
] as const;

const input = (item: string, count = 1) => ({ ref: { item }, count });

const workbench = <const Id extends string>(
  id: Id,
  from: readonly (readonly [string, number])[],
  makes: string,
  count = 1,
  requires: Condition = AFTER_GALE,
) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, n]) => input(item, n)),
    outputs: [{ item: makes, count }],
    timeSec: 3,
    requires,
  });

export const aspectryRecipes = [
  workbench(
    "recipe.lens_of_inquiry",
    [
      ["item.glass_lens", 1],
      ["item.copper_ingot", 2],
      ["item.livingwood", 1],
    ],
    "item.lens_of_inquiry",
  ),
  workbench(
    "recipe.research_desk",
    [
      ["item.heartwood_planks", 8],
      ["item.glass_lens", 1],
      ["item.paper", 4],
    ],
    "item.research_desk",
  ),
  // Paper is linen pressed thin (D-255): the island has no paper of its own.
  workbench("recipe.paper", [["item.linen", 1]], "item.paper", 3),
  workbench(
    "recipe.ink",
    [
      ["item.ash", 2],
      ["item.bottle", 1],
    ],
    "item.ink",
    2,
  ),
  workbench(
    "recipe.alembic",
    [
      ["item.glass", 4],
      ["item.copper_ingot", 2],
      ["item.bottle", 2],
    ],
    "item.alembic",
    1,
    knows("first_steps"),
  ),
  workbench(
    "recipe.aspect_jar",
    [
      ["item.glass", 3],
      ["item.heartwood_planks", 1],
    ],
    "item.aspect_jar",
    1,
    knows("first_steps"),
  ),
  workbench(
    "recipe.candle",
    [
      ["item.glow_moss", 1],
      ["item.linen", 1],
    ],
    "item.candle",
    2,
    knows("stabilizers"),
  ),
] as const;

const ALTAR = "station.ritual_altar";
const aspectAmounts = (list: readonly (readonly [string, number])[]) =>
  list.map(([key, amount]) => ({ aspect: `aspect.${key}`, amount }));

/**
 * Aspectry's rituals on the shared circle (5.6, D-237, D-256): the Alembic
 * times its distilling with a recipe of its own, and an infusion takes its
 * phials from the jars near the altar.
 */
export const infusionRecipes = [
  defineRecipe({
    id: "recipe.distill",
    station: "station.alembic",
    inputs: [],
    outputs: [],
    timeSec: balance.alembic.sec,
    distill: true,
    requires: knows("first_steps"),
  }),
  defineRecipe({
    id: "recipe.ritual_thaumium",
    station: ALTAR,
    inputs: [input("item.iron_ingot", 1)],
    outputs: [{ item: "item.thaumium_ingot", count: 1 }],
    timeSec: 10,
    xp: { skill: "skill.arcana", amount: balance.ritual.infusionXp },
    requires: knows("thaumium"),
    ritual: {
      phials: aspectAmounts([
        ["craft", 4],
        ["change", 4],
      ]),
      instability: 2,
    },
  }),
  // The Thaum Core (5.13, D-270): thaumium on the altar, the Loose Thread, the Tender's ink and
  // a verdant ingot on the pedestals, and one phial of each of the twelve aspects.
  defineRecipe({
    id: "recipe.ritual_thaum_core",
    station: ALTAR,
    inputs: [
      input("item.thaumium_ingot", 1),
      input("item.loose_thread", 1),
      input("item.tenders_ink", 1),
      input("item.verdant_ingot", 1),
    ],
    outputs: [{ item: "item.thaum_core", count: 1 }],
    timeSec: 20,
    xp: { skill: "skill.arcana", amount: balance.ritual.infusionXp },
    requires: knows("thaumium"),
    ritual: {
      phials: ASPECT_KEYS.map((key) => ({ aspect: `aspect.${key}`, amount: 1 })),
      instability: 8,
    },
  }),
  // The Rite of Mending (5.5): every tool in the bag of whoever begins it is whole again.
  defineRecipe({
    id: "recipe.ritual_mending",
    station: ALTAR,
    inputs: [],
    outputs: [],
    timeSec: 15,
    nectar: 8_000,
    xp: { skill: "skill.arcana", amount: balance.ritual.xp },
    requires: knows("mending"),
    ritual: { effect: "mending", phials: aspectAmounts([["order", 8]]) },
  }),
] as const;
