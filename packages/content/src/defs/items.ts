import { decorItems } from "./decor";
import { districtItems } from "./districts";
import { workshopItems } from "./workshops";
import { museumItems } from "./museum";
import { bugItems } from "./bugs";
import { artisanItems } from "./artisan";
import { beeItems } from "./bees";
import { heartcraftItems } from "./heartcraft";
import { stargazingItems } from "./stargazing";
import { nightSkyItems } from "./nightRituals";
import { spellItems } from "./spells";
import { golemItems } from "./golems";
import { familiarItems } from "./familiars";
import { starlightItems } from "./starlight";
import { charmItems } from "./charms";
import { riteItems } from "./rites";
import { resourceItems } from "./resourceCrops";
import { geneticsItems } from "./genetics";
import { magicGearItems } from "./magicGear";
import { gearItems, gemItems } from "./gear";
import { combatItems } from "./combat";
import { craftsItems } from "./crafts";
import { townItems } from "./town";
import { homeItems } from "./home";
import { ranchItems } from "./ranch";
import { kitchenItems } from "./kitchen";
import { priced } from "./prices";
import { watersItems } from "./waters";
import { defineItem } from "../define";
import { balance } from "../balance";
import { fieldsItems } from "./fields";
import { FOOD } from "./food";
import { forgeItems } from "./forge";
import { foundryItems } from "./foundry";
import { meadowItems } from "./meadowShelf";
import { mosswoodItems } from "./mosswood";
import { ruinsItems } from "./ancientRuins";
import { emberItems } from "./emberCrag";
import { silentItems } from "./silentFoundry";
import { reachItems } from "./wisteriaReach";
import { arkItems } from "./overgrownArk";
import { starwatchItems } from "./starwatch";
import { roostItems } from "./galeRoost";
import { frostItems } from "./frostSpire";
import { treasureItems } from "./treasure";
import { duneItems } from "./duneAtoll";
import { hollowItems } from "./mushroomHollow";
import { festivalItems } from "./festivals";
import { torqueItems } from "./torque";
import { sparkItems } from "./spark";
import { florabindingItems } from "./florabinding";
import { brewingItems } from "./brewing";
import { ritualItems } from "./rituals";
import { aspectryItems } from "./aspectry";
import { bigWorksItems } from "./bigWorks";
import { sparkMachineItems } from "./sparkMachines";
import { logisticsItems } from "./logistics";
import { signalItems } from "./signals";
import { railItems } from "./rails";
import { sailingItems } from "./sailing";
import { islandCropItems } from "./islandCrops";
import { worksItems } from "./works";
import { skyItems } from "./sky";
import { eddyItems } from "./eddy";
import { callingTools } from "./callings";

/** A plain stackable item. Names and descriptions follow the id. */
function basic<const Id extends string>(id: Id, tags: readonly string[] = []) {
  const key = id.slice("item.".length);
  return {
    id,
    name: `item.${key}.name`,
    description: `item.${key}.desc`,
    maxStack: 99,
    sprite: id,
    tags: [...tags],
  };
}

/** The parts a tool from a workbench recipe is made of: a head of its material, a wood handle and binding (D-076). */
const parts = (head: "wood" | "stone") =>
  ({ head: `material.${head}`, handle: "material.wood", binding: "material.wood" }) as const;

const tool = <const Id extends string>(
  id: Id,
  kind: "axe" | "pickaxe" | "shovel" | "hoe" | "hammer",
  head: "wood" | "stone",
) => ({
  ...basic(id, ["tool"]),
  maxStack: 1,
  tool: { kind, parts: parts(head) },
  instanceSchema: "tool" as const,
});

/** The materials that can be packed tight (5.1). */
const COMPRESSED = ["cobblestone", "dirt", "gravel", "sand", "dust"] as const;

/** The six wildflowers (5.4). */
const FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"] as const;

/** v0.1 items (docs/20-milestone-v0.1-spec.md, 5.3). */
export const items = priced([
  defineItem({ ...basic("item.heartwood_log", ["wood", "fuel"]), places: "block.heartwood_log" }),
  defineItem({
    ...basic("item.heartwood_planks", ["wood", "fuel"]),
    places: "block.heartwood_planks",
  }),
  defineItem({ ...basic("item.plank_slab", ["wood"]), places: "block.plank_slab" }),
  defineItem({ ...basic("item.dirt"), places: "block.dirt" }),
  defineItem({ ...basic("item.leaves", ["plant"]), places: "block.heartwood_leaves" }),
  defineItem(basic("item.twig", ["plant", "fuel"])),
  defineItem(basic("item.fiber", ["plant"])),
  defineItem(basic("item.rope")),
  defineItem({
    ...basic("item.turnip", ["plant", "crop"]),
    hasQuality: true,
    food: { group: "veg", flavors: { earthy: 2, fresh: 1 }, heal: 8 },
  }),
  defineItem({ ...basic("item.sapling", ["plant"]), places: "te.sapling" }),
  defineItem({ ...basic("item.turnip_seeds", ["plant", "seed"]), places: "te.crop_turnip" }),
  defineItem({ ...basic("item.workbench"), places: "te.workbench" }),
  defineItem({ ...basic("item.wood_chest"), places: "te.wood_chest" }),
  defineItem({ ...basic("item.compost_barrel"), places: "te.compost_barrel" }),
  defineItem({
    ...tool("item.wood_axe", "axe", "wood"),
  }),
  defineItem({
    ...tool("item.wood_shovel", "shovel", "wood"),
  }),
  defineItem({
    ...tool("item.wood_hoe", "hoe", "wood"),
    use: { kind: "till" },
  }),
  defineItem({
    ...basic("item.wood_bucket", ["tool"]),
    maxStack: 1,
    use: { kind: "fill", becomes: "item.wood_bucket_water" },
    fills: { "fluid.water": "item.wood_bucket_water", "fluid.sap": "item.wood_bucket_sap" },
  }),
  defineItem({
    ...basic("item.wood_bucket_water", ["tool", "bucket_water"]),
    maxStack: 1,
    charges: { max: 4, emptyItem: "item.wood_bucket" },
    use: { kind: "water" },
    holds: "fluid.water",
  }),
  // v0.2 stage A (docs/23-milestone-v0.2-spec.md, 5.3 and 5.7). The table grows with each stage.
  defineItem({
    ...basic("item.satchel_common", ["satchel"]),
    use: {
      kind: "open",
      picks: 1,
      table: {
        entries: [
          { item: "item.twig", min: 6, max: 8, weight: 3 },
          { item: "item.fiber", min: 4, max: 6, weight: 3 },
          { item: "item.turnip_seeds", min: 3, max: 3, weight: 1 },
          { item: "item.carrot_seeds", min: 3, max: 3, weight: 1 },
          { item: "item.flax_seeds", min: 3, max: 3, weight: 1 },
          { item: "item.bone_meal", min: 2, max: 2, weight: 2 },
          { item: "item.rope", min: 2, max: 2, weight: 2 },
          { item: "item.dirt", min: 2, max: 2, weight: 2 },
          { item: "item.sapling", min: 1, max: 1, weight: 1 },
          { item: "item.pebble", min: 8, max: 8, weight: 3 },
          { item: "item.cobblestone", min: 4, max: 4, weight: 2 },
        ],
      },
    },
  }),
  // v0.2 stage B, the stone chain (5.1, 5.3).
  defineItem({ ...basic("item.cobblestone", ["stone"]), places: "block.cobblestone" }),
  defineItem({ ...basic("item.gravel"), places: "block.gravel" }),
  defineItem({ ...basic("item.sand"), places: "block.sand" }),
  defineItem({ ...basic("item.dust"), places: "block.dust" }),
  defineItem(basic("item.pebble")),
  defineItem(basic("item.flint")),
  defineItem(basic("item.clay")),
  defineItem({ ...basic("item.bone_meal"), use: { kind: "fertilize" } }),
  defineItem({ ...basic("item.string_mesh", ["mesh"]), maxStack: 1 }),
  defineItem({ ...basic("item.flint_mesh", ["mesh"]), maxStack: 1 }),
  defineItem({ ...basic("item.sieve"), places: "te.sieve" }),
  defineItem(tool("item.wood_pickaxe", "pickaxe", "wood")),
  defineItem(tool("item.stone_axe", "axe", "stone")),
  defineItem(tool("item.stone_pickaxe", "pickaxe", "stone")),
  defineItem(tool("item.stone_shovel", "shovel", "stone")),
  defineItem({ ...tool("item.stone_hoe", "hoe", "stone"), use: { kind: "till" } }),
  defineItem(tool("item.stone_hammer", "hammer", "stone")),
  // Raises a land plot once plots arrive in stage D. Until then it is kept safe in the bag.
  defineItem({ ...basic("item.land_seed"), use: { kind: "plot" } }),
  // v0.2 stage B, water and fire (5.1 to 5.3).
  defineItem({ ...basic("item.clay_block"), places: "block.clay" }),
  defineItem({ ...basic("item.bricks", ["stone"]), places: "block.bricks" }),
  defineItem({ ...basic("item.glass", ["glass"]), places: "block.glass" }),
  // Tansy's glass (5.1, D-189): four colors, a framed window and a keepsake blown from a flower.
  ...(["rose", "leaf", "amber", "sea"] as const).map((color) =>
    defineItem({
      ...basic(`item.glass_${color}`, ["glass"]),
      sprite: `item.glass@${color}`,
      places: `block.glass_${color}`,
    }),
  ),
  defineItem({ ...basic("item.glass_window"), places: "block.glass_window" }),
  defineItem({
    ...basic("item.glass_keepsake", ["keepsake"]),
    sellPrice: balance.economy.prices.keepsake,
  }),
  defineItem(basic("item.brick")),
  defineItem(basic("item.charcoal", ["fuel"])),
  defineItem({ ...basic("item.clay_bucket_raw"), maxStack: 1 }),
  // Fired clay does not mind heat, so this one carries magma as well as water.
  defineItem({
    ...basic("item.clay_bucket", ["tool"]),
    maxStack: 1,
    use: { kind: "fill", becomes: "item.clay_bucket_water" },
    fills: {
      "fluid.water": "item.clay_bucket_water",
      "fluid.magma": "item.clay_bucket_magma",
      "fluid.molten_copper": "item.clay_bucket_molten_copper",
      "fluid.molten_tin": "item.clay_bucket_molten_tin",
      "fluid.molten_bronze": "item.clay_bucket_molten_bronze",
      "fluid.molten_iron": "item.clay_bucket_molten_iron",
      "fluid.molten_skysilver": "item.clay_bucket_molten_skysilver",
      "fluid.brine": "item.clay_bucket_brine",
      "fluid.sap": "item.clay_bucket_sap",
    },
  }),
  defineItem({
    ...basic("item.clay_bucket_water", ["tool", "bucket_water"]),
    maxStack: 1,
    charges: { max: 4, emptyItem: "item.clay_bucket" },
    use: { kind: "water" },
    holds: "fluid.water",
  }),
  defineItem({
    ...basic("item.clay_bucket_magma", ["tool"]),
    maxStack: 1,
    charges: { max: 4, emptyItem: "item.clay_bucket" },
    use: { kind: "pour" },
    holds: "fluid.magma",
  }),
  defineItem({ ...basic("item.crucible_raw"), maxStack: 1 }),
  defineItem({ ...basic("item.rain_barrel"), places: "te.rain_barrel" }),
  defineItem({ ...basic("item.kiln"), places: "te.kiln" }),
  defineItem({ ...basic("item.campfire"), places: "te.campfire" }),
  defineItem({ ...basic("item.crucible"), places: "te.crucible" }),
  defineItem({ ...basic("item.stone_spring"), places: "te.stone_spring" }),
  defineItem({
    ...basic("item.torch"),
    places: "te.torch",
    light: { value: 2, color: "warm" },
  }),
  defineItem({ ...basic("item.lantern"), places: "te.lantern" }),
  // Shapes (5.1, 5.2).
  defineItem({ ...basic("item.cobble_slab", ["stone"]), places: "block.cobble_slab" }),
  defineItem({ ...basic("item.brick_slab", ["stone"]), places: "block.brick_slab" }),
  defineItem({ ...basic("item.plank_stairs", ["wood"]), places: "block.plank_stairs" }),
  defineItem({ ...basic("item.cobble_stairs", ["stone"]), places: "block.cobble_stairs" }),
  defineItem({ ...basic("item.ladder"), places: "block.ladder" }),
  defineItem({ ...basic("item.plank_fence"), places: "block.plank_fence" }),
  defineItem({ ...basic("item.door"), places: "te.door" }),
  // Days (5.2).
  defineItem({ ...basic("item.bed"), places: "te.bed" }),
  // Homes (6.11).
  defineItem({ ...basic("item.stool"), places: "te.stool" }),
  // v0.2 stage D, the garden (5.3). Everything grown is a `plant`, so the compost barrel takes it.
  defineItem({
    ...basic("item.carrot", ["plant", "crop"]),
    hasQuality: true,
    food: { group: "veg", flavors: { sweet: 1, earthy: 1 }, heal: 8 },
  }),
  defineItem({ ...basic("item.carrot_seeds", ["plant", "seed"]), places: "te.crop_carrot" }),
  // Planted as it is.
  defineItem({
    ...basic("item.potato", ["plant", "crop"]),
    places: "te.crop_potato",
    food: { group: "veg", flavors: { earthy: 2 }, heal: 10 },
  }),
  defineItem({
    ...basic("item.bean", ["plant", "crop"]),
    hasQuality: true,
    food: { group: "veg", flavors: { savory: 1, fresh: 1 }, heal: 6 },
  }),
  defineItem({ ...basic("item.bean_seeds", ["plant", "seed"]), places: "te.crop_bean" }),
  defineItem({ ...basic("item.flax_seeds", ["plant", "seed"]), places: "te.crop_flax" }),
  ...FLOWERS.flatMap((name) => [
    // Produce and flowers carry stars from v0.3 (6.5). The potato is its own seed, so it does not.
    defineItem({
      ...basic(`item.${name}`, ["plant", "flower"]),
      hasQuality: true,
      food: FOOD.flower,
    }),
    defineItem({
      ...basic(`item.${name}_seeds`, ["plant", "seed"]),
      places: `te.flower_${name}`,
    }),
  ]),
  // The orchard and the sky (5.3).
  defineItem({ ...basic("item.grafting_bench"), places: "te.grafting_bench" }),
  ...(["claybark", "flintthorn", "sandwillow"] as const).map((name) =>
    defineItem({ ...basic(`item.sapling_${name}`, ["plant"]), places: `te.sapling_${name}` }),
  ),
  defineItem({ ...basic("item.twine_net"), places: "te.twine_net" }),
  defineItem({ ...basic("item.silk_net"), places: "te.silk_net" }),
  defineItem({ ...basic("item.silk_moth_cocoon"), places: "te.silk_moth" }),
  defineItem(basic("item.silk")),
  // Tiny helpers (D-026): used on their home, they move in and work there.
  defineItem({ ...basic("item.compost_worm"), helper: { speed: 2 } }),
  defineItem({ ...basic("item.dew_bug"), helper: { fillMb: 1000, at: "morning" } }),
  defineItem({ ...basic("item.bonsai_pot"), places: "te.bonsai_pot" }),
  // Land and surprises (5.3).
  defineItem({ ...basic("item.mystery_pod"), use: { kind: "pod" } }),
  ...COMPRESSED.flatMap((material) => [
    defineItem({ ...basic(`item.${material}_x1`), places: `block.${material}_x1` }),
    defineItem({ ...basic(`item.${material}_x2`), places: `block.${material}_x2` }),
  ]),
  defineItem({
    ...basic("item.satchel_fine", ["satchel"]),
    use: {
      kind: "open",
      picks: 2,
      table: {
        entries: [
          { item: "item.cobblestone", min: 8, max: 8, weight: 2 },
          { item: "item.clay", min: 6, max: 6, weight: 2 },
          { item: "item.flint", min: 4, max: 4, weight: 2 },
          { item: "item.charcoal", min: 2, max: 2, weight: 2 },
          { item: "item.mystery_pod", min: 1, max: 1, weight: 1 },
        ],
      },
      // Something new to grow, while the world has not grown everything (5.7).
      unseenSeeds: { weight: 2, count: 4 },
    },
  }),
  // A rare satchel (the Rootcellar and the Hearth capstone, 5.12): copper, fuel and something to grow.
  defineItem({
    ...basic("item.satchel_rare", ["satchel"]),
    sprite: "item.satchel_fine@rare",
    use: {
      kind: "open",
      picks: 2,
      table: {
        entries: [
          { item: "item.copper_ingot", min: 4, max: 4, weight: 2 },
          { item: "item.charcoal", min: 6, max: 6, weight: 2 },
          { item: "item.speed_feed", min: 4, max: 4, weight: 1 },
          { item: "item.rich_loam", min: 4, max: 4, weight: 2 },
          { item: "item.mystery_pod", min: 2, max: 2, weight: 1 },
        ],
      },
      unseenSeeds: { weight: 2, count: 4 },
    },
  }),
  // A radiant satchel (v0.7, 6.10, D-270): each member's gift when Canopy's first bud opens.
  defineItem({
    ...basic("item.satchel_radiant", ["satchel"]),
    sprite: "item.radiant_satchel",
    use: {
      kind: "open",
      picks: 3,
      table: {
        entries: [
          { item: "item.bloomsteel_ingot", min: 2, max: 2, weight: 2 },
          { item: "item.thaumium_ingot", min: 2, max: 2, weight: 2 },
          { item: "item.livingwood", min: 8, max: 8, weight: 2 },
          { item: "item.nectar_glass", min: 4, max: 4, weight: 1 },
          { item: "item.essence_solar", min: 4, max: 4, weight: 1 },
          { item: "item.essence_lunar", min: 4, max: 4, weight: 1 },
          { item: "item.mystery_pod", min: 3, max: 3, weight: 1 },
        ],
      },
      unseenSeeds: { weight: 1, count: 4 },
    },
  }),
  // v0.3 stage A, the Forge.
  ...forgeItems,
  ...foundryItems,
  // v0.3 stage B, Fields in Season.
  ...fieldsItems,
  ...kitchenItems,
  // v0.3 stage D, Waters and Pels.
  ...watersItems,
  ...craftsItems,
  // v0.4 stage B, Adventure.
  ...combatItems,
  ...meadowItems,
  ...mosswoodItems,
  ...hollowItems,
  ...duneItems,
  ...ruinsItems,
  ...frostItems,
  ...emberItems,
  ...roostItems,
  ...silentItems,
  ...reachItems,
  ...arkItems,
  ...starwatchItems,
  ...treasureItems,
  ...festivalItems,
  // v0.4 stage C, the Town.
  ...townItems,
  // v0.4 stage E, Home.
  ...homeItems,
  ...ranchItems,
  ...torqueItems,
  ...sparkItems,
  ...bigWorksItems,
  ...sparkMachineItems,
  ...logisticsItems,
  ...signalItems,
  ...railItems,
  ...sailingItems,
  ...islandCropItems,
  ...geneticsItems,
  ...resourceItems,
  ...beeItems,
  ...heartcraftItems,
  ...stargazingItems,
  ...starlightItems,
  ...nightSkyItems,
  ...spellItems,
  ...golemItems,
  ...familiarItems,
  ...charmItems,
  ...riteItems,
  ...artisanItems,
  ...districtItems,
  ...workshopItems,
  ...museumItems,
  ...bugItems,
  ...decorItems,
  ...worksItems,
  ...skyItems,
  ...eddyItems,
  ...callingTools,
  ...florabindingItems,
  ...brewingItems,
  ...ritualItems,
  ...gearItems,
  ...gemItems,
  ...magicGearItems,
  ...aspectryItems,
] as const);
