import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { StatId } from "../schema";

/**
 * Familiars (docs/30-milestone-v0.9-spec.md 5.5, D-330, D-364): the echo of
 * a creature kind its character's world has soothed 25 times, bound in a
 * ritual on the circle without using the creature up. One is active beside
 * the pet, swapped at a Calling Stone. Each has a passive (effects counted by
 * `statOf` while it is active) and a small trick, once a day.
 */

/** What a familiar's trick does (5.5). */
export const FAMILIAR_TRICKS = [
  "bounce",
  "chest",
  "mushroom",
  "treasure",
  "secret",
  "snowball",
  "campfire",
  "capacitor",
  "aspect",
  "bloom",
] as const;
export type FamiliarTrick = (typeof FAMILIAR_TRICKS)[number];

export interface FamiliarDef {
  readonly id: string;
  /** The creature kind it echoes. */
  readonly from: string;
  readonly name: string;
  readonly description: string;
  /** Its look: its creature's sprite, swapped onto the spirit ramps. */
  readonly sprite: string;
  readonly effects: readonly { stat: StatId; op: "add" | "mul"; value: number }[];
  readonly trick: FamiliarTrick;
}

const familiar = (
  name: string,
  from: string,
  base: string,
  effects: FamiliarDef["effects"],
  trick: FamiliarTrick,
): FamiliarDef => ({
  id: `familiar.${name}`,
  from,
  name: `familiar.${name}.name`,
  description: `familiar.${name}.desc`,
  sprite: `${base}@spirit`,
  effects,
  trick,
});

/** The ten familiars of v0.9 (5.5). */
export const FAMILIARS: readonly FamiliarDef[] = [
  familiar(
    "puffbun",
    "creature.puffbun",
    "creature.puffbun",
    [{ stat: "dodgeCooldown", op: "mul", value: 0.9 }],
    "bounce",
  ),
  familiar(
    "glowmoth",
    "creature.glowmoth",
    "creature.firefly",
    [{ stat: "light", op: "add", value: 3 }],
    "chest",
  ),
  familiar(
    "sporeling",
    "creature.sporeling",
    "creature.gust_sprite",
    [{ stat: "gardenGrowth", op: "add", value: 0.03 }],
    "mushroom",
  ),
  familiar(
    "scarab",
    "creature.sand_skitter",
    "creature.shellbug",
    [{ stat: "treasureSight", op: "add", value: 1 }],
    "treasure",
  ),
  familiar(
    "owl",
    "creature.mirror_owl",
    "creature.mirror_owl",
    [{ stat: "mapSight", op: "add", value: 1 }],
    "secret",
  ),
  familiar(
    "frost_hare",
    "creature.snow_puff",
    "creature.puff_queen",
    [{ stat: "iceGrip", op: "add", value: 1 }],
    "snowball",
  ),
  familiar(
    "ember_newt",
    "creature.cinder_pup",
    "creature.ashback",
    [{ stat: "resist.singed", op: "add", value: 1 }],
    "campfire",
  ),
  familiar(
    "static_eel",
    "creature.static_eel",
    "creature.static_eel",
    [{ stat: "shockTime", op: "mul", value: 1.5 }],
    "capacitor",
  ),
  familiar(
    "thread_wisp",
    "creature.thread_wisp",
    "creature.thread_wisp",
    [{ stat: "aetherRegen", op: "mul", value: 1.1 }],
    "aspect",
  ),
  familiar(
    "bumble",
    "creature.worker_bee",
    "creature.worker_bee",
    [{ stat: "beeSpeed", op: "mul", value: 1.05 }],
    "bloom",
  ),
];

export const familiarDef = (id: string): FamiliarDef | undefined =>
  FAMILIARS.find((one) => one.id === id);

/** The ritual that binds a familiar, by its power: Vitality or Nectar (5.5). */
export const bindRecipe = (id: string, power: "vitality" | "nectar") =>
  `recipe.bind_${id.slice("familiar.".length)}_${power}`;

const ALTAR = "station.ritual_altar";
const CHARM = "item.familiar_charm";
/** Soothed of a kind before it can be bound. */
const SOOTHED = 25;
const BIND_VT = 5000;
const BIND_NECTAR = 2000;
const CANOPY = { flag: "bloom.3" } as const;
const tagged = (...tags: string[]): string[] => tags;

export const familiarItems = [
  defineItem({
    id: CHARM,
    name: "item.familiar_charm.name",
    description: "item.familiar_charm.desc",
    sprite: "item.charm@familiar",
    maxStack: 8,
    tags: tagged("magic"),
  }),
  defineItem({
    id: "item.nectar_dynamo",
    name: "item.nectar_dynamo.name",
    description: "item.nectar_dynamo.desc",
    sprite: "te.dynamo.idle@nectar",
    maxStack: 8,
    tags: tagged("magic", "spark"),
    places: "te.nectar_dynamo",
  }),
];

export const familiarEntities = [
  // The Nectar Dynamo (5.6): Nectar into Spark and back, at a loss.
  defineTileEntity({
    id: "te.nectar_dynamo",
    name: "te.nectar_dynamo.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 2,
      tool: "pickaxe",
      minTier: 1,
      drops: { rolls: [{ item: "item.nectar_dynamo", min: 1, max: 1, chance: 1 }] },
    },
    components: [
      { kind: "networkNode", network: "network.spark", role: "consumer", rate: 0 },
      { kind: "light", value: 1, color: "petal" },
    ],
    sprite: "te.dynamo.idle@nectar",
    tags: tagged("magic", "spark", "nectar_dynamo"),
  }),
];

export const familiarRecipes = [
  defineRecipe({
    id: "recipe.familiar_charm",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.rock_crystal" }, count: 1 },
      { ref: { item: "item.linen" }, count: 2 },
    ],
    outputs: [{ item: CHARM, count: 1 }],
    timeSec: 2,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.nectar_dynamo",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.conductive_alloy" }, count: 4 },
      { ref: { item: "item.nectar_copper" }, count: 2 },
      { ref: { item: "item.steel_ingot" }, count: 2 },
    ],
    outputs: [{ item: "item.nectar_dynamo", count: 1 }],
    timeSec: 4,
    requires: CANOPY,
  }),
  ...FAMILIARS.flatMap((one) => {
    const base = {
      station: ALTAR,
      inputs: [{ ref: { item: CHARM }, count: 1 }],
      outputs: [],
      timeSec: 10,
      requires: { all: [CANOPY, { defeated: one.from, count: SOOTHED }] },
    };
    return [
      defineRecipe({
        ...base,
        id: bindRecipe(one.id, "vitality"),
        ritual: { effect: "familiar", familiar: one.id, vitality: BIND_VT },
      }),
      defineRecipe({
        ...base,
        id: bindRecipe(one.id, "nectar"),
        nectar: BIND_NECTAR,
        ritual: { effect: "familiar", familiar: one.id },
      }),
    ];
  }),
];
