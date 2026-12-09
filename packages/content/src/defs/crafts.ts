import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity } from "../define";
import type { ComponentDef } from "../schema";

/**
 * v0.3 stage E, Crafts and storage (docs/24-milestone-v0.3-spec.md, 5.2,
 * 5.3, 5.5, 6.10 and 6.11): the pottery wheel and the loom, linen, rugs and
 * pottery, the copper and iron chests and their upgrade kits, the drawer
 * and the backpack. The minigames, the upgrade, the drawer and the backpack
 * are rules in packages/sim (PR 16). Crafts are goods to keep, sell or cook
 * with (D-088), and from v0.4 a rug or a fired piece can also be set down as
 * decor that keeps its stars (D-132).
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;
const { storage } = balance;

/** A rug for each flower, in its color (5.5). */
const RUG_FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"] as const;
/** Thrown on the wheel, then fired in the kiln (5.5). */
const POTTERY = ["clay_pot", "plate", "bowl"] as const;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });

const basic = <const Id extends string>(id: Id, sprite: string, tags: string[] = []) => ({
  id,
  name: `${id}.name`,
  description: `${id}.desc`,
  maxStack: 99,
  sprite,
  tags,
});

/** Something wooden that stands in the world and comes back whole when broken. */
function placed<const Name extends string>(
  name: Name,
  sprite: string,
  components: ComponentDef[],
  options: { looks?: Record<string, string>; requiresEmpty?: boolean; hardness?: number } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: options.hardness ?? 1,
      tool: "axe",
      minTier: 0,
      drops: one(`item.${name}`),
      ...(options.requiresEmpty ? { requiresEmpty: true } : {}),
    },
    components,
    sprite,
    ...(options.looks ? { looks: options.looks } : {}),
    tags: [],
  });
}

/** A rug or a fired piece set down as decor (v0.4, 5.10): it keeps its stars and gives them back. */
function decor<const Name extends string>(name: Name, sprite: string, rug: boolean) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `item.${name}.name`,
    footprint: [1, 1],
    blocksMovement: !rug,
    keepsItem: true,
    breakable: { hardness: 0.5, tool: "axe", minTier: 0, drops: one(`item.${name}`) },
    components: [{ kind: "furniture", comfort: rug ? 2 : 1 }],
    sprite,
    tags: ["furniture"],
  });
}

export const craftsTileEntities = [
  ...RUG_FLOWERS.map((flower) => decor(`rug_${flower}`, `item.rug@${flower}`, true)),
  ...POTTERY.map((piece) => decor(piece, `item.${piece}`, false)),
  // Stations a player works at, each with its minigame (6.10).
  placed(
    "pottery_wheel",
    "te.pottery_wheel.idle",
    [{ kind: "processor", station: "station.pottery_wheel" }],
    { looks: { working: "te.pottery_wheel.working" } },
  ),
  placed("loom", "te.loom.idle", [{ kind: "processor", station: "station.loom" }], {
    looks: { working: "te.loom.working" },
  }),
  // A kit turns a chest into the next one in place (6.11). Broken, each
  // comes back as itself, so nothing is lost and no kit is spent again.
  placed(
    "copper_chest",
    "te.copper_chest.closed",
    [
      { kind: "container", slots: storage.chestCopper },
      { kind: "cardSlots", slots: balance.cards.chest.copper, fits: "chest" },
    ],
    { looks: { open: "te.copper_chest.open" }, requiresEmpty: true, hardness: 1.5 },
  ),
  placed(
    "iron_chest",
    "te.copper_chest.closed@iron",
    [
      { kind: "container", slots: storage.chestIron },
      { kind: "cardSlots", slots: balance.cards.chest.iron, fits: "chest" },
    ],
    { looks: { open: "te.copper_chest.open@iron" }, requiresEmpty: true, hardness: 2 },
  ),
  placed(
    "skysilver_chest",
    "te.copper_chest.closed@skysilver",
    [
      { kind: "container", slots: storage.chestSkysilver },
      { kind: "cardSlots", slots: balance.cards.chest.skysilver, fits: "chest" },
    ],
    { looks: { open: "te.copper_chest.open@skysilver" }, requiresEmpty: true, hardness: 2.5 },
  ),
  placed("drawer", "te.drawer.idle", [{ kind: "drawer", stacks: storage.drawerStacks }], {
    requiresEmpty: true,
  }),
] as const;

export const craftsItems = [
  defineItem({
    ...basic("item.pottery_wheel", "te.pottery_wheel.idle"),
    places: "te.pottery_wheel",
  }),
  defineItem({ ...basic("item.loom", "te.loom.idle"), places: "te.loom" }),
  defineItem({
    ...basic("item.copper_chest", "te.copper_chest.closed"),
    places: "te.copper_chest",
  }),
  defineItem({
    ...basic("item.iron_chest", "te.copper_chest.closed@iron"),
    places: "te.iron_chest",
  }),
  defineItem({
    ...basic("item.skysilver_chest", "te.copper_chest.closed@skysilver"),
    places: "te.skysilver_chest",
  }),
  defineItem({ ...basic("item.drawer", "te.drawer.idle"), places: "te.drawer" }),
  defineItem({
    ...basic("item.copper_chest_kit", "item.chest_kit"),
    use: { kind: "upgrade", from: "te.wood_chest", into: "te.copper_chest" },
  }),
  defineItem({
    ...basic("item.iron_chest_kit", "item.chest_kit@iron"),
    use: { kind: "upgrade", from: "te.copper_chest", into: "te.iron_chest" },
  }),
  defineItem({
    ...basic("item.skysilver_chest_kit", "item.chest_kit@skysilver"),
    use: { kind: "upgrade", from: "te.iron_chest", into: "te.skysilver_chest" },
  }),
  defineItem({
    ...basic("item.backpack", "item.backpack"),
    maxStack: 1,
    use: { kind: "backpack" },
  }),
  defineItem({
    ...basic("item.linen", "item.linen", ["cloth"]),
    hasQuality: true,
    instanceSchema: "quality",
  }),
  ...RUG_FLOWERS.map((flower) =>
    defineItem({
      ...basic(`item.rug_${flower}`, `item.rug@${flower}`, ["rug"]),
      places: `te.rug_${flower}`,
      hasQuality: true,
      instanceSchema: "quality",
      sellPrice: balance.economy.prices.rug,
    }),
  ),
  ...POTTERY.flatMap((piece) => [
    // The stars from the wheel stay on the piece through the kiln (PR 16).
    defineItem({
      ...basic(`item.unfired_${piece}`, `item.${piece}@unfired`, ["unfired"]),
      hasQuality: true,
      instanceSchema: "quality",
    }),
    defineItem({
      ...basic(`item.${piece}`, `item.${piece}`, ["pottery"]),
      places: `te.${piece}`,
      hasQuality: true,
      instanceSchema: "quality",
    }),
  ]),
] as const;

const workbench = <const Id extends string>(
  id: Id,
  from: readonly (readonly [string, number])[],
  makes: string,
) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, n]) => input(item, n)),
    outputs: [{ item: makes, count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  });

export const craftsRecipes = [
  workbench(
    "recipe.pottery_wheel",
    [
      ["item.heartwood_planks", 4],
      ["item.cobblestone", 2],
      ["item.copper_ingot", 1],
    ],
    "item.pottery_wheel",
  ),
  workbench(
    "recipe.loom",
    [
      ["item.heartwood_planks", 6],
      ["item.rope", 4],
    ],
    "item.loom",
  ),
  workbench(
    "recipe.drawer",
    [
      ["item.heartwood_planks", 6],
      ["item.wood_chest", 1],
      ["item.copper_nugget", 1],
    ],
    "item.drawer",
  ),
  workbench("recipe.copper_chest_kit", [["item.copper_ingot", 8]], "item.copper_chest_kit"),
  workbench("recipe.iron_chest_kit", [["item.iron_ingot", 8]], "item.iron_chest_kit"),
  workbench(
    "recipe.skysilver_chest_kit",
    [["item.skysilver_ingot", 8]],
    "item.skysilver_chest_kit",
  ),
  workbench(
    "recipe.backpack",
    [
      ["item.linen", 6],
      ["item.rope", 2],
      ["item.bronze_ingot", 1],
    ],
    "item.backpack",
  ),
  // A fired bowl is a mixing bowl already, nearly (5.3).
  workbench("recipe.mixing_bowl_from_bowl", [["item.bowl", 1]], "item.mixing_bowl"),
  defineRecipe({
    id: "recipe.linen",
    station: "station.loom",
    inputs: [input("item.fiber", 4)],
    outputs: [{ item: "item.linen", count: 1 }],
    timeSec: 3,
    requires: AFTER_BLOOM,
    minigame: "loom",
    quality: true,
  }),
  ...RUG_FLOWERS.map((flower) =>
    defineRecipe({
      id: `recipe.rug_${flower}`,
      station: "station.loom",
      inputs: [input("item.linen", 6), input(`item.${flower}`, 2)],
      outputs: [{ item: `item.rug_${flower}`, count: 1 }],
      timeSec: 5,
      requires: AFTER_BLOOM,
      minigame: "loom",
      quality: true,
    }),
  ),
  ...POTTERY.flatMap((piece) => [
    defineRecipe({
      id: `recipe.throw_${piece}`,
      station: "station.pottery_wheel",
      inputs: [input("item.clay", 2)],
      outputs: [{ item: `item.unfired_${piece}`, count: 1 }],
      timeSec: 3,
      requires: AFTER_BLOOM,
      minigame: "wheel",
      quality: true,
    }),
    defineRecipe({
      id: `recipe.fire_${piece}`,
      station: "station.kiln",
      inputs: [input(`item.unfired_${piece}`, 1), { ref: { tag: "fuel" }, count: 1 }],
      outputs: [{ item: `item.${piece}`, count: 1 }],
      timeSec: 12,
      requires: AFTER_BLOOM,
      xp: { skill: "skill.smithing", amount: 2 },
    }),
  ]),
] as const;
