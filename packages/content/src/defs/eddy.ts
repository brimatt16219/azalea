import {
  defineCreature,
  defineEddy,
  defineItem,
  defineModifier,
  defineRecipe,
  defineTileEntity,
  defineZoneTemplate,
} from "../define";

/**
 * v0.5 stage D, the Eddy (docs/26-milestone-v0.5-spec.md, 5.10 and 6.8,
 * D-072, D-150, D-179): a small islet that docks once a biome boss has been
 * soothed, with a whirl stone at its heart and a shrine that trades for its
 * tokens, and the arena a run is fought in. The rules are the sim's (eddy.ts).
 */

const COMBAT = (amount: number) => ({ skill: "skill.combat", amount }) as const;
const SHRINE = "station.eddy_shrine";
const TOKEN = "item.eddy_token";

// The islet a run starts from, and the walled arena it is fought in. Both are
// small enough to write as fills: a round of grass is a few boxes.
export const eddyZoneTemplates = [
  defineZoneTemplate({
    id: "zone.eddy_isle",
    kind: "islet",
    bounds: { minX: 0, minY: 0, maxX: 12, maxY: 12 },
    spawn: { x: 1.5, y: 6.5, h: 18 },
    fills: [
      { block: "block.cobblestone", from: [3, 3, 6], to: [9, 9, 6] },
      { block: "block.dirt", from: [2, 2, 7], to: [10, 10, 7] },
      { block: "block.grass", from: [2, 1, 8], to: [10, 11, 8] },
      { block: "block.grass", from: [1, 2, 8], to: [11, 10, 8] },
      { block: "block.grass", from: [0, 5, 8], to: [0, 7, 8] },
    ],
    structures: [],
    tileEntities: [
      { def: "te.whirl_stone", at: [6, 6, 9] },
      { def: "te.eddy_shrine", at: [9, 3, 9] },
    ],
    gifts: [],
  }),
  defineZoneTemplate({
    id: "zone.eddy",
    kind: "eddy",
    bounds: { minX: 0, minY: 0, maxX: 20, maxY: 20 },
    spawn: { x: 10.5, y: 10.5, h: 18 },
    fills: [
      { block: "block.dirt", from: [0, 0, 7], to: [20, 20, 7] },
      { block: "block.grass", from: [0, 0, 8], to: [20, 20, 8] },
      // The edge is a wall two high, so nobody falls out of a run (6.9).
      { block: "block.cobblestone", from: [0, 0, 9], to: [20, 0, 10] },
      { block: "block.cobblestone", from: [0, 20, 9], to: [20, 20, 10] },
      { block: "block.cobblestone", from: [0, 1, 9], to: [0, 19, 10] },
      { block: "block.cobblestone", from: [20, 1, 9], to: [20, 19, 10] },
    ],
    structures: [],
    tileEntities: [],
    gifts: [],
  }),
] as const;

export const eddyTileEntities = [
  // Standing in its circle and using it starts a run (5.10).
  defineTileEntity({
    id: "te.whirl_stone",
    name: "te.whirl_stone.name",
    footprint: [1, 1],
    blocksMovement: true,
    components: [],
    sprite: "te.whirl_stone.idle",
    tags: ["eddy"] as string[],
  }),
  // Tokens buy here: its trades are recipes at its station (engine 3).
  defineTileEntity({
    id: "te.eddy_shrine",
    name: "te.eddy_shrine.name",
    footprint: [1, 1],
    blocksMovement: true,
    components: [{ kind: "processor", station: SHRINE }],
    sprite: "te.eddy_shrine.idle",
    tags: ["eddy"] as string[],
  }),
] as const;

export const eddyItems = [
  defineItem({
    id: TOKEN,
    name: "item.eddy_token.name",
    description: "item.eddy_token.desc",
    maxStack: 999,
    sprite: "item.eddy_token",
    tags: ["eddy"] as string[],
  }),
] as const;

// The small boss of wave ten (5.10): a gust that took a shape, quick and windy.
export const eddyCreatures = [
  defineCreature({
    id: "creature.gustling",
    name: "creature.gustling.name",
    health: 180,
    defense: 1,
    speed: 2.4,
    size: [2, 2],
    behavior: "boss",
    attacks: [],
    phases: [
      {
        below: 1,
        attacks: [
          { kind: "leap", windupSec: 0.9, cooldownSec: 3.5, range: 6, damage: 10, radius: 1.5 },
          { kind: "fan", windupSec: 0.7, cooldownSec: 3, range: 6, damage: 6, count: 5 },
        ],
      },
      {
        below: 0.5,
        attacks: [
          { kind: "leap", windupSec: 0.8, cooldownSec: 3, range: 6, damage: 10, radius: 1.5 },
          { kind: "fan", windupSec: 0.6, cooldownSec: 2.5, range: 6, damage: 6, count: 7 },
          {
            kind: "summon",
            windupSec: 1,
            cooldownSec: 12,
            range: 0,
            damage: 0,
            count: 2,
            summons: "creature.gust_sprite",
          },
        ],
      },
    ],
    drops: { rolls: [] },
    // It blows itself out in a puff of tokens.
    soothed: { gives: [{ item: TOKEN, count: 5 }], stays: false },
    xp: COMBAT(15),
    sprite: "creature.old_prickle@gust",
    tags: ["eddy", "mini_boss"],
  }),
] as const;

// Boons (5.10): run-only, held until the run ends.
export const eddyModifiers = [
  defineModifier({
    id: "modifier.boon_might",
    name: "modifier.boon_might.name",
    effects: [{ stat: "attackPower", op: "add", value: 0.2 }],
  }),
  defineModifier({
    id: "modifier.boon_reach",
    name: "modifier.boon_reach.name",
    effects: [{ stat: "attackRange", op: "add", value: 1 }],
  }),
  defineModifier({
    id: "modifier.boon_swift",
    name: "modifier.boon_swift.name",
    effects: [{ stat: "moveSpeed", op: "mul", value: 1.15 }],
  }),
  defineModifier({
    id: "modifier.boon_quick",
    name: "modifier.boon_quick.name",
    effects: [{ stat: "attackCooldown", op: "mul", value: 0.85 }],
  }),
  defineModifier({
    id: "modifier.boon_guard",
    name: "modifier.boon_guard.name",
    effects: [{ stat: "defense", op: "add", value: 1 }],
  }),
] as const;

interface BoonDoes {
  modifier?: string;
  heal?: true;
  weapon?: string;
}
const boon = (id: string, icon: string, does: BoonDoes) => ({
  id,
  name: `eddy.boon.${id}.name`,
  text: `eddy.boon.${id}.text`,
  icon,
  ...does,
});

export const eddies = [
  defineEddy({
    id: "eddy.gale",
    name: "eddy.gale.name",
    text: "eddy.gale.text",
    // It drifts in once a biome boss has been soothed (5.10).
    docksAfter: ["quest.gale.a_keeper_far_away"],
    dock: { at: [2, 24], pier: "block.heartwood_planks" },
    islet: "zone.eddy_isle",
    arena: "zone.eddy",
    stone: "te.whirl_stone",
    token: TOKEN,
    waves: [
      {
        depth: 1,
        creatures: ["creature.puffbun", "creature.thistle_imp", "creature.gust_sprite"],
      },
      {
        depth: 2,
        creatures: [
          "creature.thistle_imp",
          "creature.gust_sprite",
          "creature.moss_mite",
          "creature.root_nibbler",
        ],
      },
      {
        depth: 3,
        creatures: [
          "creature.gust_sprite",
          "creature.root_nibbler",
          "creature.sporeling",
          "creature.snapdragon",
        ],
      },
    ],
    boss: "creature.gustling",
    boons: [
      boon("might", "item.twig_blade", { modifier: "modifier.boon_might" }),
      boon("reach", "item.gale_longbow", { modifier: "modifier.boon_reach" }),
      boon("swift", "item.wind_charm", { modifier: "modifier.boon_swift" }),
      boon("quick", "item.storm_feather", { modifier: "modifier.boon_quick" }),
      boon("guard", "item.captains_sash", { modifier: "modifier.boon_guard" }),
      boon("mend", "item.eddy_token", { heal: true }),
      boon("borrow", "item.stormcaller", { weapon: "item.stormcaller" }),
    ],
    chest: {
      rolls: [
        { item: "item.satchel_fine", min: 1, max: 1, chance: 1 },
        { item: TOKEN, min: 5, max: 10, chance: 1 },
      ],
    },
  }),
] as const;

const trade = <const Id extends string>(id: Id, item: string, tokens: number) =>
  defineRecipe({
    id,
    station: SHRINE,
    inputs: [{ ref: { item: TOKEN }, count: tokens }],
    outputs: [{ item, count: 1 }],
    timeSec: 0,
  });

// What tokens buy (5.10): accessories, weapons and satchels.
export const eddyRecipes = [
  trade("recipe.eddy_wind_kunai", "item.wind_kunai", 40),
  trade("recipe.eddy_book_of_breezes", "item.book_of_breezes", 50),
  trade("recipe.eddy_gale_longbow", "item.gale_longbow", 50),
  trade("recipe.eddy_storm_feather", "item.storm_feather", 60),
  trade("recipe.eddy_rangers_quiver", "item.rangers_quiver", 60),
  trade("recipe.eddy_captains_sash", "item.captains_sash", 120),
  trade("recipe.eddy_satchel_fine", "item.satchel_fine", 15),
] as const;
