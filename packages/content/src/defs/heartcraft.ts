import { balance } from "../balance";
import { defineBlock, defineFluid, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { PatternDef } from "../schema";

/**
 * Heartcraft, its first part (docs/30-milestone-v0.9-spec.md, 5.2, D-321,
 * D-350): Vitality given as a heart at the Font, sap from taps on the
 * Heartwood Tree, the Hearth Totem, the Vitality Font with its rings of
 * runes, tablets and orbs. Charms, rites and living armor come in later rows.
 */

const CANOPY = { flag: "bloom.3" } as const;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string) => ({ item, min: 1, max: 1, chance: 1 });
const lifted = (item: string, tool: "axe" | "pickaxe" = "pickaxe") => ({
  hardness: 1,
  tool,
  minTier: 0,
  drops: { rolls: [roll(item)] },
});
const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

/** The eight marked runes; a blank rune counts toward the tier only (5.2). */
export const RUNE_KINDS = [
  "speed",
  "capacity",
  "efficiency",
  "sacrifice",
  "gratitude",
  "charging",
  "orb",
  "flow",
] as const;
export type RuneKind = (typeof RUNE_KINDS)[number];

/** Tablets, tier by tier (5.2). */
export const TABLETS = ["blank", "reinforced", "imbued", "enchanted", "radiant"] as const;
/** Orbs, tier by tier, each setting its binder's Wellspring cap (5.2). */
export const ORBS = ["weak", "apprentice", "adept", "master", "radiant"] as const;

/** The orb item of a tier (1 to 5). */
export const orbItem = (tier: number): string => `item.orb_${ORBS[tier - 1] ?? "weak"}`;
/** The tier (1 to 5) of an orb item, or 0. */
export function orbTier(item: string): number {
  return ORBS.findIndex((name) => item === `item.orb_${name}`) + 1;
}

export const heartcraftFluids = [
  defineFluid({
    id: "fluid.sap",
    name: "fluid.sap.name",
    sprite: "ui.fluid.water@sap",
    gauge: "warm-4",
  }),
];

// The Font's rings (5.2): each tier's pattern lists its own cells around the
// Font, one layer down for runes; a tier stands when it and every tier under it do.
const ring = (cells: readonly (readonly [number, number])[], dz: number, tag: string) =>
  cells.map(([dx, dy]) => ({ dx, dy, dz, tag }));
const RING_3 = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;
const RING_5 = [
  [-2, -1],
  [-2, 1],
  [2, -1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
] as const;
const RING_7 = [
  [-3, -1],
  [-3, 1],
  [3, -1],
  [3, 1],
  [-1, -3],
  [1, -3],
  [-1, 3],
  [1, 3],
] as const;
const CORNERS_9 = [
  [-4, -4],
  [4, -4],
  [-4, 4],
  [4, 4],
] as const;
const PILLARS = [
  [-2, -2],
  [2, -2],
  [-2, 2],
  [2, 2],
] as const;

export const heartcraftPatterns: PatternDef[] = [
  {
    id: "pattern.font_2",
    controller: "te.vitality_font",
    rotates: false,
    cells: ring(RING_3, -1, "rune"),
  },
  {
    id: "pattern.font_3",
    controller: "te.vitality_font",
    rotates: false,
    cells: [
      ...ring(RING_5, -1, "rune"),
      ...ring(PILLARS, 0, "sapwood_pillar"),
      ...ring(PILLARS, 1, "sapwood_pillar"),
    ],
  },
  {
    id: "pattern.font_4",
    controller: "te.vitality_font",
    rotates: false,
    cells: [...ring(RING_7, -1, "rune"), ...ring(PILLARS, 2, "heartglass")],
  },
  {
    id: "pattern.font_5",
    controller: "te.vitality_font",
    rotates: false,
    cells: [...ring(CORNERS_9, -1, "rune"), ...ring(PILLARS, 3, "star_lantern")],
  },
];

const runeName = (kind: RuneKind | "blank") => `heart_rune_${kind}`;

export const heartcraftBlocks = [
  ...(["blank", ...RUNE_KINDS] as const).map((kind) =>
    defineBlock({
      ...cube,
      id: `block.${runeName(kind)}`,
      name: `block.${runeName(kind)}.name`,
      hardness: 2,
      tool: "pickaxe",
      drops: { rolls: [roll(`item.${runeName(kind)}`)] },
      sprite: "block.heart_rune",
      faces: {
        top: kind === "sacrifice" ? "block.heart_rune.top" : `block.heart_rune.top@${kind}`,
        front: kind === "sacrifice" ? "block.heart_rune.front" : `block.heart_rune.front@${kind}`,
      },
      tags: tagged("stone", "rune", `heart_rune_${kind}`),
    }),
  ),
  // The Font's pillars, of heartwood soaked in sap, and the caps of its upper tiers.
  defineBlock({
    ...cube,
    id: "block.sapwood_pillar",
    name: "block.sapwood_pillar.name",
    hardness: 2,
    tool: "axe",
    drops: { rolls: [roll("item.sapwood_pillar")] },
    sprite: "block.heartwood_log",
    faces: {
      top: "block.heartwood_log.top@sapwood",
      front: "block.heartwood_log.front@sapwood",
    },
    tags: tagged("wood", "sapwood_pillar"),
  }),
  defineBlock({
    ...cube,
    id: "block.heartglass",
    name: "block.heartglass.name",
    hardness: 0.5,
    tool: "any",
    drops: { rolls: [roll("item.heartglass")] },
    sprite: "block.glass",
    faces: { top: "block.glass.top@rose", front: "block.glass.front@rose" },
    clear: true,
    light: { value: 1, color: "petal" },
    tags: tagged("glass", "heartglass"),
  }),
  defineBlock({
    ...cube,
    id: "block.star_lantern",
    name: "block.star_lantern.name",
    hardness: 0.5,
    tool: "any",
    drops: { rolls: [roll("item.star_lantern")] },
    sprite: "block.glass",
    faces: { top: "block.glass.top@amber", front: "block.glass.front@amber" },
    clear: true,
    light: { value: 3, color: "glow" },
    tags: tagged("glass", "star_lantern"),
  }),
];

const RUNE_SPRITE = (kind: RuneKind | "blank") =>
  kind === "sacrifice" ? "item.heart_rune" : `item.heart_rune@${kind}`;

const TABLET_PRICE: Record<(typeof TABLETS)[number], number> = {
  blank: 40,
  reinforced: 100,
  imbued: 240,
  enchanted: 600,
  radiant: 1200,
};

export const heartcraftItems = [
  ...(["blank", ...RUNE_KINDS] as const).map((kind) =>
    defineItem({
      id: `item.${runeName(kind)}`,
      name: `item.${runeName(kind)}.name`,
      description: `item.${runeName(kind)}.desc`,
      sprite: RUNE_SPRITE(kind),
      maxStack: 64,
      tags: tagged("heart_rune"),
      sellPrice: kind === "blank" ? 25 : 80,
      places: `block.${runeName(kind)}`,
    }),
  ),
  ...TABLETS.map((tier) =>
    defineItem({
      id: `item.tablet_${tier}`,
      name: `item.tablet_${tier}.name`,
      description: `item.tablet_${tier}.desc`,
      sprite: tier === "blank" ? "item.tablet" : `item.tablet@${tier}`,
      maxStack: 64,
      tags: tagged("tablet"),
      sellPrice: TABLET_PRICE[tier],
    }),
  ),
  ...ORBS.map((tier) =>
    defineItem({
      id: `item.orb_${tier}`,
      name: `item.orb_${tier}.name`,
      description: `item.orb_${tier}.desc`,
      sprite: tier === "weak" ? "item.orb" : `item.orb@${tier}`,
      maxStack: 1,
      tags: tagged("orb"),
    }),
  ),
  defineItem({
    id: "item.thorn_charm",
    name: "item.thorn_charm.name",
    description: "item.thorn_charm.desc",
    sprite: "item.thorn_charm",
    maxStack: 1,
    tags: tagged("tool", "charm"),
  }),
  defineItem({
    id: "item.vitality_font",
    name: "item.vitality_font.name",
    description: "item.vitality_font.desc",
    sprite: "item.vitality_font",
    maxStack: 1,
    tags: tagged("magic"),
    places: "te.vitality_font",
  }),
  defineItem({
    id: "item.sap_tap",
    name: "item.sap_tap.name",
    description: "item.sap_tap.desc",
    sprite: "item.sap_tap",
    maxStack: 16,
    tags: tagged("magic"),
    places: "te.sap_tap",
  }),
  defineItem({
    id: "item.hearth_totem",
    name: "item.hearth_totem.name",
    description: "item.hearth_totem.desc",
    sprite: "item.hearth_totem",
    maxStack: 1,
    tags: tagged("magic"),
    places: "te.hearth_totem",
  }),
  defineItem({
    id: "item.sapwood_pillar",
    name: "item.sapwood_pillar.name",
    description: "item.sapwood_pillar.desc",
    sprite: "item.heartwood_log",
    maxStack: 64,
    tags: tagged("wood"),
    places: "block.sapwood_pillar",
  }),
  defineItem({
    id: "item.heartglass",
    name: "item.heartglass.name",
    description: "item.heartglass.desc",
    sprite: "item.glass@rose",
    maxStack: 64,
    tags: tagged("glass"),
    places: "block.heartglass",
  }),
  defineItem({
    id: "item.star_lantern",
    name: "item.star_lantern.name",
    description: "item.star_lantern.desc",
    sprite: "item.glass@amber",
    maxStack: 64,
    tags: tagged("glass"),
    places: "block.star_lantern",
  }),
  // Buckets of sap, carried from a tap to the Font.
  defineItem({
    id: "item.wood_bucket_sap",
    name: "item.wood_bucket_sap.name",
    description: "item.wood_bucket_sap.desc",
    sprite: "item.wood_bucket_water@sap",
    maxStack: 1,
    tags: tagged("tool", "bucket_sap"),
    charges: { max: 4, emptyItem: "item.wood_bucket" },
    holds: "fluid.sap",
  }),
  defineItem({
    id: "item.clay_bucket_sap",
    name: "item.clay_bucket_sap.name",
    description: "item.clay_bucket_sap.desc",
    sprite: "item.clay_bucket_water@sap",
    maxStack: 1,
    tags: tagged("tool", "bucket_sap"),
    charges: { max: 4, emptyItem: "item.clay_bucket" },
    holds: "fluid.sap",
  }),
  // Rowan's keepsake (5.7): a letter the Tender left in the Heartwood Tree's roots.
  defineItem({
    id: "item.tender_heart_letter",
    name: "item.tender_heart_letter.name",
    description: "item.tender_heart_letter.desc",
    sprite: "item.chart@heartletter",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
];

export const heartcraftEntities = [
  // The Font: a station whose recipes cost the Vitality in its tank, with a
  // slot for an orb that pours into its binder's Wellspring.
  defineTileEntity({
    id: "te.vitality_font",
    name: "te.vitality_font.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.vitality_font"),
    components: [
      { kind: "processor", station: "station.font" },
      { kind: "container", slots: 1, filter: ["orb"] },
      { kind: "font" },
      // Its tiers' rings, read by the Font's own rule (and the ghost of D-226).
      { kind: "multiblockController", pattern: "pattern.font_2" },
      { kind: "multiblockController", pattern: "pattern.font_3" },
      { kind: "multiblockController", pattern: "pattern.font_4" },
      { kind: "multiblockController", pattern: "pattern.font_5" },
      { kind: "light", value: 2, color: "petal" },
    ],
    sprite: "te.vitality_font.idle",
    looks: { working: "te.vitality_font.working" },
    tags: tagged("magic", "vitality_font"),
  }),
  // A tap knocked into the Heartwood Tree: sap drips into its own tank each hour.
  defineTileEntity({
    id: "te.sap_tap",
    name: "te.sap_tap.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.sap_tap", "axe"),
    components: [
      { kind: "tank", capacityMb: balance.vitality.tapMax, accepts: ["fluid.sap"] },
      { kind: "sapTap" },
    ],
    sprite: "te.sap_tap",
    tags: tagged("sap_tap"),
  }),
  // The Hearth Totem: glad of the animals and pets near it, it fills the Font beside it.
  defineTileEntity({
    id: "te.hearth_totem",
    name: "te.hearth_totem.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.hearth_totem", "axe"),
    components: [{ kind: "totem" }, { kind: "light", value: 1, color: "petal" }],
    sprite: "te.hearth_totem",
    tags: tagged("magic", "hearth_totem"),
  }),
];

const FONT = "station.font";
const it = (item: string, count = 1) => ({ ref: { item }, count });
const fontRecipe = (
  id: string,
  out: string,
  inputs: { ref: { item: string }; count: number }[],
  vt: number,
  tier: number,
  count = 1,
) =>
  defineRecipe({
    id: `recipe.${id}`,
    station: FONT,
    inputs,
    outputs: [{ item: out, count }],
    timeSec: 4,
    font: { vt, tier },
    xp: { skill: "skill.arcana", amount: 6 + tier * 4 },
  });

const TABLET_INPUT: Record<(typeof TABLETS)[number], { ref: { item: string }; count: number }[]> = {
  blank: [it("item.cobblestone", 4)],
  reinforced: [it("item.tablet_blank"), it("item.iron_ingot", 2)],
  imbued: [it("item.tablet_reinforced"), it("item.livingstone", 2)],
  enchanted: [it("item.tablet_imbued"), it("item.skysilver_ingot")],
  radiant: [it("item.tablet_enchanted"), it("item.thaumium_ingot")],
};
const TABLET_VT = [1000, 2500, 6000, 15000, 30000] as const;
const ORB_VT = [2000, 5000, 15000, 40000, 100000] as const;

/** What each rune is marked with, beside its blank rune and a reinforced tablet. */
const RUNE_MARK: Record<RuneKind, string> = {
  speed: "item.sugar",
  capacity: "item.glass",
  efficiency: "item.copper_gear",
  sacrifice: "item.poppy",
  gratitude: "item.wheat",
  charging: "item.spark_dust",
  orb: "item.glow_moss",
  flow: "item.copper_ingot",
};

export const heartcraftRecipes = [
  defineRecipe({
    id: "recipe.vitality_font",
    station: "station.workbench",
    inputs: [it("item.cobblestone", 16), it("item.copper_ingot", 2)],
    outputs: [{ item: "item.vitality_font", count: 1 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.thorn_charm",
    station: "station.workbench",
    inputs: [it("item.fiber", 4), it("item.twig", 2)],
    outputs: [{ item: "item.thorn_charm", count: 1 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.sap_tap",
    station: "station.workbench",
    inputs: [it("item.heartwood_planks", 4), it("item.copper_ingot")],
    outputs: [{ item: "item.sap_tap", count: 1 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.hearth_totem",
    station: "station.workbench",
    inputs: [it("item.heartwood_planks", 6), it("item.tablet_blank")],
    outputs: [{ item: "item.hearth_totem", count: 1 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.heart_rune_blank",
    station: "station.workbench",
    inputs: [it("item.cobblestone", 4), it("item.tablet_blank")],
    outputs: [{ item: "item.heart_rune_blank", count: 2 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.sapwood_pillar",
    station: "station.workbench",
    inputs: [it("item.heartwood_log", 2), { ref: { tag: "bucket_sap" }, count: 1, emptied: true }],
    outputs: [{ item: "item.sapwood_pillar", count: 2 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  ...TABLETS.map((tier, i) =>
    fontRecipe(
      `tablet_${tier}`,
      `item.tablet_${tier}`,
      TABLET_INPUT[tier],
      TABLET_VT[i] ?? 0,
      i + 1,
    ),
  ),
  ...ORBS.map((tier, i) =>
    fontRecipe(
      `orb_${tier}`,
      `item.orb_${tier}`,
      i === 0
        ? [it("item.glass"), it("item.tablet_blank")]
        : [it(`item.orb_${ORBS[i - 1]}`), it(`item.tablet_${TABLETS[i]}`)],
      ORB_VT[i] ?? 0,
      i + 1,
    ),
  ),
  ...RUNE_KINDS.map((kind) =>
    fontRecipe(
      runeName(kind),
      `item.${runeName(kind)}`,
      [it("item.heart_rune_blank"), it("item.tablet_reinforced"), it(RUNE_MARK[kind])],
      1000,
      2,
    ),
  ),
  fontRecipe(
    "heartglass",
    "item.heartglass",
    [it("item.glass", 4), it("item.tablet_imbued")],
    3000,
    3,
    4,
  ),
  fontRecipe(
    "star_lantern",
    "item.star_lantern",
    [it("item.heartglass"), it("item.tablet_enchanted"), it("item.glow_moss")],
    8000,
    4,
  ),
];
