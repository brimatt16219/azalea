import { balance } from "../balance";
import { defineEnchant, defineItem, defineQuirk, defineRecipe, defineTileEntity } from "../define";
import type { EnchantDef, FLOWER_TYPES, GEAR_KINDS, StatId } from "../schema";

/**
 * v0.7 stage E, gear (docs/28-milestone-v0.7-spec.md, 5.7, 5.8, D-238,
 * D-240, D-259): the Enchanting Lectern, bookshelves and essence shelves,
 * the eighteen enchants, and armor in three slots in six materials. Every
 * look is a ramp swap until Dotquill is back (spec 17).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const knows = (entry: string) => ({ research: `research.${entry}` }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count = 1) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];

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
  tool: "axe" as const,
  minTier: 0,
  drops: one(item),
  requiresEmpty: true,
});

export const gearTileEntities = [
  defineTileEntity({
    id: "te.enchanting_lectern",
    name: "te.enchanting_lectern.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.enchanting_lectern"),
    components: [
      // The item to enchant rests on it.
      { kind: "container", slots: 1 },
      { kind: "lectern" },
      { kind: "light", value: 3, color: "glow" },
    ],
    sprite: "te.lectern.idle",
    tags: ["magic"],
  }),
  defineTileEntity({
    id: "te.bookshelf",
    name: "te.bookshelf.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.bookshelf"),
    components: [{ kind: "shelf" }],
    sprite: "te.bookshelf",
    tags: ["furniture"],
  }),
  defineTileEntity({
    id: "te.essence_shelf",
    name: "te.essence_shelf.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: piece("item.essence_shelf"),
    components: [
      { kind: "container", slots: 1, filter: ["essence"] },
      { kind: "shelf", essence: true },
      { kind: "light", value: 2, color: "petal" },
    ],
    sprite: "te.essence_shelf",
    tags: ["magic"],
  }),
] as const;

type Slot = "hat" | "top" | "boots";
type Effect = { stat: StatId; op: "add" | "mul"; value: number };

/** The six armor materials (5.8): defense a piece by slot, its look, and what each piece adds. */
const ARMOR = [
  { material: "wool", from: "item.wool", defense: [1, 1, 1], station: "station.loom" },
  { material: "copper", from: "item.copper_ingot", defense: [1, 2, 1] },
  { material: "iron", from: "item.iron_ingot", defense: [2, 3, 2] },
  {
    material: "skysilver",
    from: "item.skysilver_ingot",
    defense: [2, 4, 2],
    effects: [{ stat: "moveSpeed", op: "mul", value: 1 + balance.armor.airyPerPiece }],
  },
  {
    material: "bloomsteel",
    from: "item.bloomsteel_ingot",
    defense: [2, 4, 2],
    effects: [{ stat: "regen", op: "add", value: balance.armor.bloomRegenPerPiece }],
  },
  {
    material: "thaumium",
    from: "item.thaumium_ingot",
    defense: [3, 5, 3],
    research: "thaumium_armor",
  },
  // Living armor (v0.9, 5.2, D-353): it learns from its wearer.
  { material: "sapsteel", from: "item.sapsteel_ingot", defense: [3, 5, 3], tags: ["living"] },
] as const satisfies readonly {
  material: string;
  from: string;
  defense: readonly [number, number, number];
  station?: string;
  effects?: readonly Effect[];
  research?: string;
  tags?: readonly string[];
}[];

const SLOTS: readonly Slot[] = ["hat", "top", "boots"];
/** What a piece of each slot takes of its material, and the sprite it is a look of. */
const SLOT_COST: Record<Slot, number> = { hat: 3, top: 5, boots: 3 };
const SLOT_SPRITE: Record<Slot, string> = {
  hat: "item.armor_hat",
  top: "item.armor_top",
  boots: "item.armor_boots",
};

/** The id of a piece of armor. Thaumium's boots are the travel boots (5.8). */
export const armorId = (material: string, slot: Slot) =>
  material === "thaumium" && slot === "boots" ? "item.travel_boots" : `item.${material}_${slot}`;

/** Each piece is one drawing in iron, recolored per material; the travel boots are their own. */
const armorSprite = (id: string, material: string, slot: Slot): string =>
  id === "item.travel_boots"
    ? id
    : material === "iron"
      ? SLOT_SPRITE[slot]
      : `${SLOT_SPRITE[slot]}@${material}`;

const armorItems = ARMOR.flatMap((one) =>
  SLOTS.map((slot, at) => {
    const id = armorId(one.material, slot);
    const effects: Effect[] = [...("effects" in one ? one.effects : [])];
    // The travel boots carry a traveller a little quicker (5.6).
    if (id === "item.travel_boots") {
      effects.push({ stat: "moveSpeed", op: "mul", value: 1 + balance.armor.travelBoots });
    }
    return defineItem({
      ...basic(id, armorSprite(id, one.material, slot), [
        "armor",
        `armor_${slot}`,
        ...("tags" in one ? one.tags : []),
      ]),
      maxStack: 1,
      armor: {
        slot,
        defense: one.defense[at] ?? 0,
        ...(effects.length > 0 ? { effects } : {}),
      },
    });
  }),
);

export const gearItems = [
  defineItem({
    ...basic("item.enchanting_lectern", "te.lectern.idle", ["magic"]),
    places: "te.enchanting_lectern",
  }),
  defineItem({
    ...basic("item.bookshelf", "te.bookshelf", ["magic", "furniture"]),
    places: "te.bookshelf",
  }),
  defineItem({
    ...basic("item.essence_shelf", "te.essence_shelf", ["magic"]),
    places: "te.essence_shelf",
  }),
  ...armorItems,
] as const;

export const gearRecipes = [
  defineRecipe({
    id: "recipe.enchanting_lectern",
    station: "station.runic_table",
    inputs: [
      input("item.livingwood_planks", 4),
      input("item.paper", 6),
      input("item.bloomsteel_ingot", 1),
    ],
    outputs: output("item.enchanting_lectern"),
    timeSec: 2,
    requires: knows("enchanting"),
  }),
  defineRecipe({
    id: "recipe.bookshelf",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 6), input("item.paper", 3)],
    outputs: output("item.bookshelf"),
    timeSec: 1,
    requires: knows("enchanting"),
  }),
  defineRecipe({
    id: "recipe.essence_shelf",
    station: "station.runic_table",
    inputs: [input("item.livingwood_planks", 4), input("item.glass", 2)],
    outputs: output("item.essence_shelf"),
    timeSec: 1,
    requires: knows("essence_shelves"),
  }),
  ...ARMOR.flatMap((one) =>
    SLOTS.map((slot) => {
      const id = armorId(one.material, slot);
      const research =
        id === "item.travel_boots" ? "travel_boots" : "research" in one ? one.research : undefined;
      return defineRecipe({
        id: `recipe.${id.slice("item.".length)}`,
        station: "station" in one ? one.station : "station.tool_bench",
        inputs: [
          input(one.from, SLOT_COST[slot]),
          ...(one.material === "wool" ? [] : [input("item.linen", 1)]),
        ],
        outputs: output(id),
        timeSec: 3,
        requires: research ? knows(research) : AFTER_GALE,
      });
    }),
  ),
] as const;

// Enchants (5.7): each level's effects, written from one number a level.
type Family = (typeof FLOWER_TYPES)[number];
type Fits = (typeof GEAR_KINDS)[number];

/** A level's effect: `add` grows by `per` a level, `mul` by `per` a level from 1. */
const lv = (stat: StatId, op: "add" | "mul", per: number, level: number): Effect => ({
  stat,
  op,
  value: op === "add" ? per * level : 1 + per * level,
});

function enchant<const Key extends string>(
  key: Key,
  families: readonly Family[],
  fits: readonly Fits[],
  rune: string,
  effect: [StatId, "add" | "mul", number],
  levels = 3,
) {
  return defineEnchant({
    id: `enchant.${key}`,
    name: `enchant.${key}.name`,
    description: `enchant.${key}.desc`,
    families: [...families],
    fits: [...fits],
    rune: `item.rune_${rune}`,
    levels: Array.from({ length: levels }, (_, at) => [lv(...effect, at + 1)]),
  });
}

const GEAR: readonly Fits[] = ["tool", "weapon", "armor", "accessory"];

export const enchants = [
  // Grove
  enchant("swift", ["grove"], ["tool"], "spring", ["breakSpeed", "add", 0.1]),
  enchant("plenty", ["grove"], ["tool"], "autumn", ["extraDrop", "add", 0.05]),
  enchant("green", ["grove"], ["hoe", "sickle"], "summer", ["cropYield", "add", 0.04]),
  // Tide
  enchant("lure", ["tide"], ["rod"], "water", ["fishingBite", "mul", -0.1]),
  enchant("mending", ["tide"], ["armor"], "water", ["regen", "add", 0.2]),
  enchant("sturdy", ["tide"], ["tool"], "stone", ["toolWear", "add", -0.2]),
  // Blaze
  enchant("mighty", ["blaze"], ["weapon"], "flame", ["attackPower", "add", 0.05]),
  enchant("fireproof", ["blaze"], ["armor"], "flame", ["resist.singed", "add", 1], 1),
  // Frost
  enchant("warm", ["frost"], ["armor"], "winter", ["resist.chilled", "add", 1], 1),
  enchant("keen", ["frost"], ["weapon"], "winter", ["critChance", "add", 0.03]),
  // Zephyr
  enchant("light_footed", ["zephyr"], ["boots"], "air", ["dodgeCooldown", "mul", -0.08]),
  enchant("quick", ["zephyr"], ["weapon"], "air", ["attackCooldown", "mul", -0.04]),
  // Solar and Lunar
  enchant("lantern", ["solar", "lunar"], ["hat"], "summer", ["light", "add", 1]),
  // Stellar
  enchant("far", ["stellar"], ["weapon"], "air", ["attackRange", "mul", 0.06]),
  enchant("reach", ["stellar"], ["tool"], "stone", ["reach", "add", 0.25]),
  // Arcane, Fairy, Shadow and Storm: each costs the first of its family.
  enchant("guarded", ["arcane", "fairy", "shadow", "storm"], ["armor"], "stone", [
    "defense",
    "add",
    1,
  ]),
  enchant("lucky", ["fairy", "arcane", "shadow", "storm"], GEAR, "spring", ["luck", "add", 1]),
  enchant("thrifty", ["shadow", "arcane", "fairy", "storm"], ["accessory", "armor"], "autumn", [
    "thrifty",
    "add",
    0.1,
  ]),
  enchant("shocking", ["storm", "arcane", "fairy", "shadow"], ["weapon"], "flame", [
    "shockOnHit",
    "add",
    0.05,
  ]),
] as const satisfies readonly EnchantDef[];

// Rarity, quirks and gems (5.11, D-239): flavor, never power.

/** The six gems, each one small stat, set in a socket of found gear. */
const GEMS = [
  ["ruby", { stat: "attackPower", op: "add", value: 0.04 }, "warm"],
  ["sapphire", { stat: "attackCooldown", op: "mul", value: 0.96 }, "water"],
  ["amethyst", { stat: "regen", op: "add", value: 0.3 }, "petal"],
  ["emerald", { stat: "luck", op: "add", value: 1 }, "leaf"],
  ["topaz", { stat: "light", op: "add", value: 1 }, "glow"],
  ["opal", { stat: "moveSpeed", op: "mul", value: 1.03 }, "sky"],
] as const;

export const GEM_IDS = GEMS.map(([key]) => `item.${key}` as const);

export const gemItems = GEMS.map(([key, effect]) =>
  defineItem({
    ...basic(`item.${key}`, key === "ruby" ? "item.gem" : `item.gem@${key}`, ["gem"]),
    gem: { effects: [effect] },
  }),
);

/** The quirks a found weapon or accessory may roll (5.11). */
export const quirks = [
  defineQuirk({
    id: "quirk.glowing",
    name: "quirk.glowing.name",
    description: "quirk.glowing.desc",
    fits: ["weapon", "accessory"],
    effects: [{ stat: "light", op: "add", value: 1 }],
  }),
  defineQuirk({
    id: "quirk.homebody",
    name: "quirk.homebody.name",
    description: "quirk.homebody.desc",
    fits: ["accessory"],
    effects: [{ stat: "moveSpeed", op: "mul", value: 1.04 }],
    home: true,
  }),
  defineQuirk({
    id: "quirk.petal_trail",
    name: "quirk.petal_trail.name",
    description: "quirk.petal_trail.desc",
    fits: ["weapon", "accessory"],
    look: "petal_trail",
  }),
  defineQuirk({
    id: "quirk.fond",
    name: "quirk.fond.name",
    description: "quirk.fond.desc",
    fits: ["accessory"],
    effects: [{ stat: "friendship", op: "mul", value: 1.05 }],
  }),
  defineQuirk({
    id: "quirk.hoarder",
    name: "quirk.hoarder.name",
    description: "quirk.hoarder.desc",
    fits: ["weapon", "accessory"],
    magnet: 3,
  }),
  defineQuirk({
    id: "quirk.lucky_find",
    name: "quirk.lucky_find.name",
    description: "quirk.lucky_find.desc",
    fits: ["weapon", "accessory"],
    effects: [{ stat: "luck", op: "add", value: 1 }],
  }),
  defineQuirk({
    id: "quirk.light_step",
    name: "quirk.light_step.name",
    description: "quirk.light_step.desc",
    fits: ["accessory"],
    effects: [{ stat: "stepUp", op: "add", value: 0.25 }],
  }),
  defineQuirk({
    id: "quirk.chiming",
    name: "quirk.chiming.name",
    description: "quirk.chiming.desc",
    fits: ["weapon"],
    look: "chime",
  }),
] as const;
