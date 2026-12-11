import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";

/**
 * Stargazing, its third part (docs/30-milestone-v0.9-spec.md 5.3, D-357):
 * night rituals on a ritual pedestal, celestial crystals grown in a
 * lightwell on starmetal ore, stardust from the faint constellations, star
 * charts that teach a traced constellation, and the ten mantles infused at
 * the starlight altar.
 */

const CANOPY = { flag: "bloom.3" } as const;
const roll = (item: string) => ({ item, min: 1, max: 1, chance: 1 });
const tagged = (...tags: string[]): string[] => tags;
const it = (item: string, count = 1) => ({ ref: { item }, count });

/** What a dim constellation does through a ritual pedestal (5.3). */
export const NIGHT_RITUALS = {
  "constellation.herd": "herd",
  "constellation.kiln": "kiln",
  "constellation.tide": "tide",
  "constellation.lode": "lode",
  "constellation.hourglass": "hourglass",
  "constellation.bloom": "bloom",
} as const;
export type NightRitual = (typeof NIGHT_RITUALS)[keyof typeof NIGHT_RITUALS];

/** The ten mantles (5.3): each a traced constellation's one big effect. */
const MANTLES = [
  ["plough", [{ stat: "wetRadius", op: "add", value: 2 }]],
  ["anvil", [{ stat: "oreSight", op: "add", value: 12 }]],
  ["sail", [{ stat: "glide", op: "add", value: 5 }]],
  ["lantern", [{ stat: "compassChests", op: "add", value: 16 }]],
  ["hearth", [{ stat: "dishHeal", op: "mul", value: 1.2 }]],
  ["shield", [{ stat: "wardCharges", op: "add", value: 3 }]],
  ["loom", [{ stat: "buildReach", op: "add", value: 3 }]],
  ["wisp", [{ stat: "light", op: "add", value: 6 }]],
  ["echo", [{ stat: "echoDrop", op: "add", value: 1 }]],
  ["crown", [{ stat: "perkBoost", op: "add", value: 0.5 }]],
] as const;
const FAINT = new Set<string>(["wisp", "echo", "crown"]);

export const nightSkyItems = [
  defineItem({
    id: "item.ritual_pedestal",
    name: "item.ritual_pedestal.name",
    description: "item.ritual_pedestal.desc",
    sprite: "item.ritual_pedestal",
    maxStack: 4,
    tags: tagged("magic"),
    places: "te.ritual_pedestal",
  }),
  defineItem({
    id: "item.stardust",
    name: "item.stardust.name",
    description: "item.stardust.desc",
    sprite: "item.stardust",
    maxStack: 64,
    tags: tagged("magic", "stardust"),
    sellPrice: 60,
  }),
  defineItem({
    id: "item.celestial_crystal",
    name: "item.celestial_crystal.name",
    description: "item.celestial_crystal.desc",
    sprite: "item.celestial_crystal",
    maxStack: 1,
    tags: tagged("magic", "crystal", "celestial"),
    sellPrice: 400,
  }),
  defineItem({
    id: "item.star_chart",
    name: "item.star_chart.name",
    description: "item.star_chart.desc",
    sprite: "item.chart@night",
    maxStack: 1,
    tags: tagged("magic"),
    sellPrice: 20,
  }),
  // Astra's keepsake (5.7): the sky as the Tender drew it before it broke.
  defineItem({
    id: "item.tender_star_map",
    name: "item.tender_star_map.name",
    description: "item.tender_star_map.desc",
    sprite: "item.chart@starmap",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
  ...MANTLES.map(([name, effects]) =>
    defineItem({
      id: `item.mantle_${name}`,
      name: `item.mantle_${name}.name`,
      description: `item.mantle_${name}.desc`,
      sprite: `item.mantle@${name}`,
      maxStack: 1,
      tags: tagged("accessory", "magic", "mantle"),
      accessory: { effects: effects.map((one) => ({ ...one })) },
    }),
  ),
];

export const nightSkyEntities = [
  defineTileEntity({
    id: "te.ritual_pedestal",
    name: "te.ritual_pedestal.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1.5,
      tool: "pickaxe",
      minTier: 0,
      drops: { rolls: [roll("item.ritual_pedestal")] },
    },
    components: [
      { kind: "container", slots: 1, filter: ["crystal"] },
      { kind: "light", value: 2, color: "sky" },
    ],
    sprite: "te.ritual_pedestal",
    tags: tagged("magic", "starlight_store", "ritual_pedestal"),
  }),
];

export const nightSkyRecipes = [
  defineRecipe({
    id: "recipe.ritual_pedestal",
    station: "station.workbench",
    inputs: [it("item.starstone", 3), it("item.rock_crystal"), it("item.starmetal_ingot")],
    outputs: [{ item: "item.ritual_pedestal", count: 1 }],
    timeSec: 3,
    requires: CANOPY,
    xp: { skill: "skill.arcana", amount: 10 },
  }),
  // A mantle is infused at the starlight altar with a constellation the maker has traced.
  ...MANTLES.map(([name]) =>
    defineRecipe({
      id: `recipe.mantle_${name}`,
      station: "station.starlight_altar",
      inputs: [
        it("item.linen", 4),
        it("item.starmetal_ingot"),
        it(FAINT.has(name) ? "item.celestial_crystal" : "item.rock_crystal"),
      ],
      outputs: [{ item: `item.mantle_${name}`, count: 1 }],
      timeSec: 8,
      starlight: balance.starlight.mantle,
      requires: { traced: `constellation.${name}` },
      xp: { skill: "skill.arcana", amount: 40 },
    }),
  ),
];
