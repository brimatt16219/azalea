import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import { FLOWER_TYPES } from "../schema";
import { essenceOf } from "./brewing";

/**
 * v0.7 stage C, rituals (docs/28-milestone-v0.7-spec.md, 5.5, 6.6, D-237,
 * D-253): the ritual altar and its pedestals, the shared circle every
 * school's rituals use, the Florabinding rituals and the Verdant Conclave,
 * the chapter's capstone. The Rite of Mending waits for Order phials
 * (row 7), and every infusion comes with Aspectry.
 *
 * A ritual is a recipe at the altar's station: its first input is the
 * catalyst on the altar, the rest stand on the pedestals, and its Nectar
 * comes from the pool nearest the altar. Every look is a ramp swap until
 * Dotquill is back (spec 17).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const ARCANA = (amount: number) => ({ skill: "skill.arcana", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count = 1) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];
const ALTAR = "station.ritual_altar";
const RUNIC = "station.runic_table";
const r = balance.ritual;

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

const piece = (item: string) => ({
  hardness: 1.5,
  tool: "pickaxe" as const,
  minTier: 0,
  drops: one(item),
  requiresEmpty: true,
});

export const ritualTileEntities = [
  defineTileEntity({
    id: "te.ritual_altar",
    name: "te.ritual_altar.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.ritual_altar"),
    components: [
      // The catalyst, and what a ritual leaves.
      { kind: "container", slots: 1 },
      { kind: "altar", station: ALTAR },
      { kind: "light", value: 3, color: "petal" },
    ],
    sprite: "te.ritual_altar.idle",
    looks: { working: "te.ritual_altar.working" },
    tags: ["magic"],
  }),
  defineTileEntity({
    id: "te.pedestal",
    name: "te.pedestal.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.pedestal"),
    components: [
      { kind: "container", slots: 1 },
      { kind: "pedestal" },
      { kind: "light", value: 1, color: "glow" },
    ],
    sprite: "te.pedestal",
    tags: ["magic"],
  }),
] as const;

export const ritualItems = [
  defineItem({
    ...basic("item.ritual_altar", "te.ritual_altar.idle", ["magic"]),
    places: "te.ritual_altar",
  }),
  defineItem({
    ...basic("item.pedestal", "te.pedestal", ["magic"]),
    places: "te.pedestal",
  }),
  // The twelve essences pressed into one, for the Verdant Conclave's pedestal.
  defineItem(basic("item.verdant_blend", "item.verdant_blend", ["magic", "essence"])),
  // The school's capstone product, a Full Bloom ingredient.
  defineItem(basic("item.verdant_ingot", "item.verdant_ingot", ["magic", "metal"])),
] as const;

const ritual = (
  id: string,
  catalyst: string,
  pedestals: readonly (readonly [string, number])[],
  nectar: number,
  timeSec: number,
  extra: {
    effect?: "blossoming" | "gentle_rain" | "seasons";
    outputs?: { item: string; count: number }[];
    livingstone?: true;
    livingPool?: true;
  } = {},
) =>
  defineRecipe({
    id,
    station: ALTAR,
    inputs: [input(catalyst), ...pedestals.map(([item, count]) => input(item, count))],
    outputs: extra.outputs ?? [],
    timeSec,
    nectar,
    requires: AFTER_GALE,
    xp: ARCANA(r.xp),
    ritual: {
      ...(extra.effect ? { effect: extra.effect } : {}),
      ...(extra.livingstone ? { livingstone: true as const } : {}),
      ...(extra.livingPool ? { livingPool: true as const } : {}),
    },
  });

export const ritualRecipes = [
  defineRecipe({
    id: "recipe.ritual_altar",
    station: RUNIC,
    inputs: [
      input("item.livingstone", 6),
      input("item.bloomsteel_ingot", 1),
      input("item.rune_stone", 1),
    ],
    outputs: output("item.ritual_altar"),
    timeSec: 2,
    requires: AFTER_GALE,
  }),
  defineRecipe({
    id: "recipe.pedestal",
    station: RUNIC,
    inputs: [input("item.livingstone", 3), input("item.livingwood_planks", 2)],
    outputs: output("item.pedestal"),
    timeSec: 1,
    requires: AFTER_GALE,
  }),
  defineRecipe({
    id: "recipe.verdant_blend",
    station: RUNIC,
    inputs: FLOWER_TYPES.map((type) => input(essenceOf(type))),
    outputs: output("item.verdant_blend"),
    timeSec: 2,
    nectar: 10_000,
    requires: AFTER_GALE,
  }),
  // The Florabinding rituals (5.5).
  ritual(
    "recipe.ritual_blossoming",
    essenceOf("grove"),
    [
      ["item.bone_meal", 4],
      [essenceOf("solar"), 1],
      [essenceOf("fairy"), 1],
    ],
    20_000,
    10,
    { effect: "blossoming" },
  ),
  ritual(
    "recipe.ritual_gentle_rain",
    essenceOf("tide"),
    [
      ["item.rune_water", 1],
      [essenceOf("storm"), 2],
    ],
    30_000,
    10,
    { effect: "gentle_rain" },
  ),
  ritual(
    "recipe.ritual_seasons",
    essenceOf("arcane"),
    [
      ["item.rune_spring", 1],
      ["item.rune_summer", 1],
      ["item.rune_autumn", 1],
      ["item.rune_winter", 1],
    ],
    40_000,
    15,
    { effect: "seasons" },
  ),
  // The chapter's capstone (5.3).
  ritual(
    "recipe.ritual_verdant_conclave",
    "item.bloomsteel_ingot",
    [
      ["item.skysilver_ingot", 1],
      ["item.verdant_blend", 1],
    ],
    200_000,
    30,
    { outputs: output("item.verdant_ingot"), livingstone: true, livingPool: true },
  ),
] as const;
