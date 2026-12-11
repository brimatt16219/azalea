import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { Condition } from "../schema";

/**
 * v0.7 row 9c (docs/28-milestone-v0.7-spec.md, 5.1, 5.6, 5.11, D-232,
 * D-261): the calling weapons whose stations came with magic, the weapons
 * and accessories made with magic, and thaumium's tool parts and tools.
 * Every look is a ramp swap until Dotquill is back (spec 17).
 */

const AFTER_GALE = { flag: "bloom.3" } as const;
const ALTAR = "station.ritual_altar";
const knows = (entry: string) => ({ research: `research.${entry}` }) as const;
const input = (item: string, count = 1) => ({ ref: { item }, count });
const typed = (type: string, count = 1) => ({ ref: { tag: `flower_${type}` }, count });
const output = (item: string, count = 1) => [{ item, count }];
const ARCANA = (amount: number) => ({ skill: "skill.arcana" as const, amount });
const SMITHING = (amount: number) => ({ skill: "skill.smithing" as const, amount });
const phials = (list: readonly (readonly [string, number])[]) =>
  list.map(([key, amount]) => ({ aspect: `aspect.${key}`, amount }));
/** A calling weapon asks the rank, never the calling active (D-232). */
const rank = (calling: string, at: number, also?: Condition): Condition =>
  also ? { all: [{ calling, rank: at }, also] } : { calling, rank: at };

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

// Thaumium (5.6): tier 7 parts forged at the anvil, and tools with a livingwood handle.
const HEADS = ["axe", "pickaxe", "shovel", "hoe", "hammer"] as const;
const TOOLS = [...HEADS, "sickle", "rod"] as const;
const FORGED = { hasQuality: true, instanceSchema: "quality" } as const;
const HAMMERED = { minigame: "hammer", quality: true } as const;

/** A tier 7 metal's parts and tools, each tool on a livingwood handle (5.6; sapsteel, v0.9 5.2). */
export function metalTools(metal: string, tags: readonly string[]) {
  const material = `material.${metal}`;
  return [
    ...HEADS.map((kind) =>
      defineItem({
        ...basic(`item.${metal}_${kind}_head`, `item.part.${kind}_head@${metal}`, ["part"]),
        maxStack: 16,
        part: { slot: "head", kind, material },
        ...FORGED,
      }),
    ),
    defineItem({
      ...basic(`item.${metal}_sickle_blade`, `item.part.sickle_blade@${metal}`, ["part"]),
      maxStack: 16,
      part: { slot: "head", kind: "sickle", material },
      ...FORGED,
    }),
    defineItem({
      ...basic(`item.${metal}_hook`, `item.part.hook@${metal}`, ["part"]),
      maxStack: 16,
      part: { slot: "head", kind: "rod", material },
      ...FORGED,
    }),
    defineItem({
      ...basic(`item.${metal}_binding`, `item.part.binding@${metal}`, ["part"]),
      maxStack: 16,
      part: { slot: "binding", material },
    }),
    ...TOOLS.map((kind) =>
      defineItem({
        ...basic(`item.${metal}_${kind}`, `item.stone_${kind}@${metal}`, [
          "tool",
          `tool_${metal}`,
          ...tags,
          ...(kind === "rod" ? ["fishing_rod"] : []),
        ]),
        maxStack: 1,
        tool: {
          kind,
          parts: { head: material, handle: "material.livingwood", binding: material },
        },
        instanceSchema: "tool",
        ...(kind === "hoe" ? { use: { kind: "till" } } : {}),
        ...(kind === "sickle" ? { use: { kind: "cut" } } : {}),
      } as const),
    ),
  ];
}

/** A tier 7 metal's parts, hammered at the anvil from its ingots. */
export function metalToolRecipes(metal: string, requires: Condition) {
  return [
    ...[
      ...HEADS.map((kind) => [`${kind}_head`, balance.forge.headIngots] as const),
      ["sickle_blade", balance.forge.bladeIngots] as const,
      ["hook", 1] as const,
    ].map(([part, ingots]) =>
      defineRecipe({
        id: `recipe.forge_${metal}_${part}`,
        station: "station.anvil",
        inputs: [input(`item.${metal}_ingot`, ingots)],
        outputs: output(`item.${metal}_${part}`),
        timeSec: 3,
        requires,
        xp: SMITHING(8),
        ...HAMMERED,
      }),
    ),
    defineRecipe({
      id: `recipe.forge_${metal}_binding`,
      station: "station.anvil",
      inputs: [input(`item.${metal}_ingot`, 1)],
      outputs: output(`item.${metal}_binding`),
      timeSec: 3,
      requires,
      xp: SMITHING(8),
    }),
  ];
}

const thaumiumItems = metalTools("thaumium", ["magic"]);

/**
 * Two pieces of Aspectry (5.6, row 9d, D-262): a chest that takes the drops
 * near it into itself, and a door that opens by itself for a player walking
 * up and never for a creature.
 */
export const magicGearTileEntities = [
  defineTileEntity({
    id: "te.hungry_chest",
    name: "te.hungry_chest.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1.5,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [{ item: "item.hungry_chest", min: 1, max: 1, chance: 1 }] },
      requiresEmpty: true,
    },
    components: [
      { kind: "container", slots: balance.storage.chestWood },
      { kind: "light", value: 1, color: "petal" },
    ],
    sprite: "te.hungry_chest.closed",
    looks: { open: "te.hungry_chest.open" },
    tags: ["magic", "hungry"],
  }),
  defineTileEntity({
    id: "te.warded_door",
    name: "te.warded_door.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1.5,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [{ item: "item.warded_door", min: 1, max: 1, chance: 1 }] },
    },
    components: [{ kind: "door" }, { kind: "light", value: 1, color: "sky" }],
    sprite: "te.warded_door.closed",
    looks: { open: "te.warded_door.open" },
    tags: ["magic", "warded"],
  }),
] as const;

/** The two accessories made with magic (5.11). */
const accessories = [
  // The Phial Sling draws from it: at home its phials come from the jars near the wearer (D-268).
  defineItem({
    ...basic("item.phial_belt", "item.phial_belt", ["accessory", "magic"]),
    maxStack: 1,
    accessory: { effects: [{ stat: "phialDraw", op: "add", value: balance.gear.phialBelt }] },
  }),
  defineItem({
    ...basic("item.ring_of_the_garden", "item.garden_ring", ["accessory", "magic"]),
    maxStack: 1,
    accessory: { effects: [{ stat: "gardenGrowth", op: "add", value: balance.gear.gardenRing }] },
  }),
];

export const magicGearItems = [
  ...thaumiumItems,
  ...accessories,
  defineItem({
    ...basic("item.hungry_chest", "item.hungry_chest", ["magic"]),
    places: "te.hungry_chest",
  }),
  defineItem({
    ...basic("item.warded_door", "item.warded_door", ["magic"]),
    places: "te.warded_door",
  }),
] as const;

export const magicGearRecipes = [
  // Thaumium's parts, hammered at the anvil once its tools are researched.
  ...metalToolRecipes("thaumium", knows("thaumium_tools")),
  // The hungry chest and the warded door (5.6, D-262).
  defineRecipe({
    id: "recipe.hungry_chest",
    station: "station.workbench",
    inputs: [input("item.wood_chest", 1), input("item.thaumium_ingot", 1)],
    outputs: output("item.hungry_chest"),
    timeSec: 2,
    requires: knows("hungry_chest"),
    xp: ARCANA(6),
  }),
  defineRecipe({
    id: "recipe.warded_door",
    station: "station.workbench",
    inputs: [input("item.door", 1), input("item.thaumium_ingot", 1), input("item.ink", 1)],
    outputs: output("item.warded_door"),
    timeSec: 2,
    requires: knows("warded_door"),
    xp: ARCANA(6),
  }),
  // The weapons made with magic (5.11).
  defineRecipe({
    id: "recipe.bloomsteel_blade",
    station: "station.tool_bench",
    inputs: [input("item.bloomsteel_ingot", 3), input("item.livingwood_handle", 1)],
    outputs: output("item.bloomsteel_blade"),
    timeSec: 4,
    requires: AFTER_GALE,
    xp: SMITHING(10),
  }),
  defineRecipe({
    id: "recipe.nectar_bow",
    station: "station.runic_table",
    inputs: [input("item.livingwood_planks", 3), input("item.silk", 3), input("item.rune_air", 1)],
    outputs: output("item.nectar_bow"),
    timeSec: 4,
    nectar: balance.gear.nectarBow,
    requires: AFTER_GALE,
    xp: ARCANA(10),
  }),
  defineRecipe({
    id: "recipe.ritual_thaumium_focus",
    station: ALTAR,
    inputs: [
      input("item.thaumium_ingot", 1),
      input("item.livingwood_planks", 2),
      input("item.nectar_glass", 1),
    ],
    outputs: output("item.thaumium_focus"),
    timeSec: 12,
    requires: knows("thaumium"),
    xp: ARCANA(balance.ritual.infusionXp),
    ritual: {
      phials: phials([
        ["dream", 6],
        ["light", 6],
      ]),
      instability: 4,
    },
  }),
  defineRecipe({
    id: "recipe.phial_belt",
    station: "station.tool_bench",
    inputs: [input("item.linen", 3), input("item.bottle", 4), input("item.thaumium_ingot", 1)],
    outputs: output("item.phial_belt"),
    timeSec: 3,
    requires: knows("phial_belt"),
    xp: ARCANA(8),
  }),
  defineRecipe({
    id: "recipe.ritual_ring_of_the_garden",
    station: ALTAR,
    inputs: [
      input("item.thaumium_ingot", 1),
      input("item.bone_meal", 4),
      input("item.livingwood_planks", 2),
    ],
    outputs: output("item.ring_of_the_garden"),
    timeSec: 12,
    requires: knows("thaumium"),
    xp: ARCANA(balance.ritual.infusionXp),
    ritual: {
      phials: phials([
        ["growth", 6],
        ["life", 4],
      ]),
      instability: 3,
    },
  }),
  // The calling weapons whose stations came with magic (5.1, D-232).
  defineRecipe({
    id: "recipe.thorn_rapier",
    station: "station.apothecary",
    inputs: [input("item.bloomsteel_ingot", 2), typed("grove", 3), typed("shadow", 1)],
    outputs: output("item.thorn_rapier"),
    timeSec: 4,
    requires: rank("calling.florist", 3, AFTER_GALE),
    xp: ARCANA(8),
  }),
  defineRecipe({
    id: "recipe.bouquet_staff",
    station: "station.apothecary",
    inputs: [
      input("item.livingwood_planks", 3),
      typed("solar", 2),
      typed("fairy", 2),
      typed("tide", 2),
    ],
    outputs: output("item.bouquet_staff"),
    timeSec: 4,
    requires: rank("calling.florist", 7, AFTER_GALE),
    xp: ARCANA(10),
  }),
  defineRecipe({
    id: "recipe.ink_dagger",
    station: "station.tool_bench",
    inputs: [input("item.iron_ingot", 2), input("item.ink", 2), input("item.paper", 2)],
    outputs: output("item.ink_dagger"),
    timeSec: 4,
    requires: rank("calling.arcanist", 3),
    xp: ARCANA(8),
  }),
  defineRecipe({
    id: "recipe.ritual_prism_orb",
    station: ALTAR,
    inputs: [
      input("item.nectar_glass", 2),
      input("item.glass", 4),
      input("item.skysilver_nugget", 2),
    ],
    outputs: output("item.prism_orb"),
    timeSec: 12,
    requires: rank("calling.arcanist", 7, knows("infusion")),
    xp: ARCANA(balance.ritual.infusionXp),
    ritual: {
      phials: phials([
        ["light", 8],
        ["change", 4],
      ]),
      instability: 3,
    },
  }),
  defineRecipe({
    id: "recipe.ritual_hearth_mace",
    station: ALTAR,
    inputs: [
      input("item.iron_ingot", 3),
      input("item.heartwood_planks", 2),
      input("item.livingwood_handle", 1),
    ],
    outputs: output("item.hearth_mace"),
    timeSec: 10,
    nectar: balance.gear.heartwrightNectar[0],
    requires: rank("calling.heartwright", 3, AFTER_GALE),
    xp: ARCANA(balance.ritual.xp),
    ritual: {},
  }),
  defineRecipe({
    id: "recipe.ritual_kindred_bow",
    station: ALTAR,
    inputs: [
      input("item.livingwood_planks", 3),
      input("item.silk", 3),
      input("item.bloomsteel_ingot", 1),
    ],
    outputs: output("item.kindred_bow"),
    timeSec: 15,
    nectar: balance.gear.heartwrightNectar[1],
    requires: rank("calling.heartwright", 7, AFTER_GALE),
    xp: ARCANA(balance.ritual.xp),
    ritual: {},
  }),
  defineRecipe({
    id: "recipe.cleaver",
    station: "station.tool_bench",
    inputs: [input("item.steel_ingot", 2), input("item.heartwood_planks", 1)],
    outputs: output("item.cleaver"),
    timeSec: 4,
    requires: rank("calling.chef", 3),
    xp: SMITHING(6),
  }),
  defineRecipe({
    id: "recipe.pepper_flask",
    station: "station.tool_bench",
    inputs: [input("item.bottle", 2), input("item.pepper", 4), input("item.steel_ingot", 1)],
    outputs: output("item.pepper_flask"),
    timeSec: 4,
    requires: rank("calling.chef", 7),
    xp: SMITHING(6),
  }),
  defineRecipe({
    id: "recipe.masons_chisel",
    station: "station.workbench",
    inputs: [input("item.steel_ingot", 2), input("item.heartwood_planks", 1)],
    outputs: output("item.masons_chisel"),
    timeSec: 4,
    requires: rank("calling.mason", 7),
    xp: SMITHING(6),
  }),
] as const;
