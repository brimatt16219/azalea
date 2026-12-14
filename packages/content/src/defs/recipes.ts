import { decorRecipes } from "./decor";
import { districtRecipes } from "./districts";
import { workshopRecipes } from "./workshops";
import { museumRecipes } from "./museum";
import { bugRecipes } from "./bugs";
import { artisanRecipes } from "./artisan";
import { beeRecipes } from "./bees";
import { heartcraftRecipes } from "./heartcraft";
import { stargazingRecipes } from "./stargazing";
import { nightSkyRecipes } from "./nightRituals";
import { spellRecipes } from "./spells";
import { golemRecipes } from "./golems";
import { familiarRecipes } from "./familiars";
import { starlightRecipes } from "./starlight";
import { charmRecipes } from "./charms";
import { riteRecipes } from "./rites";
import { resourceRecipes } from "./resourceCrops";
import { geneticsRecipes } from "./genetics";
import { magicGearRecipes } from "./magicGear";
import { gearRecipes } from "./gear";
import { roostRecipes } from "./galeRoost";
import { combatRecipes } from "./combat";
import { craftsRecipes } from "./crafts";
import { kitchenRecipes } from "./kitchen";
import { watersRecipes } from "./waters";
import { townRecipes } from "./town";
import { DYES, homeRecipes } from "./home";
import { ANIMALS, ranchRecipes } from "./ranch";
import { festivalRecipes } from "./festivals";
import { balance } from "../balance";
import { defineRecipe } from "../define";
import type { Condition } from "../schema";
import { species } from "./growth";
import { harvestPrice } from "./prices";
import { MUSHROOMS, cropsIn, fieldsRecipes } from "./fields";
import { forgeRecipes, oreRoll } from "./forge";
import { foundryRecipes } from "./foundry";
import { torqueRecipes } from "./torque";
import { sparkRecipes } from "./spark";
import { florabindingRecipes, WILDFLOWER_NAMES } from "./florabinding";
import { brewingRecipes } from "./brewing";
import { ritualRecipes } from "./rituals";
import { aspectryRecipes, infusionRecipes } from "./aspectry";
import { bigWorksRecipes } from "./bigWorks";
import { sparkMachineRecipes } from "./sparkMachines";
import { starwatchRecipes } from "./starwatch";
import { logisticsRecipes } from "./logistics";
import { signalRecipes } from "./signals";
import { railRecipes } from "./rails";
import { sailingRecipes } from "./sailing";
import { worksRecipes } from "./works";
import { skyRecipes } from "./sky";
import { eddyRecipes } from "./eddy";
import { TREASURE_ISLANDS } from "./treasure";

const WORKBENCH = "station.workbench";

/** Making a tool teaches a little smithing (docs/23-milestone-v0.2-spec.md, 5.5). */
const TOOL_XP = { skill: "skill.smithing", amount: 8 } as const;

const input = (item: string, count: number) => ({ ref: { item }, count });
const output = (item: string, count = 1) => [{ item, count }];

type Roll = {
  item: string;
  min: number;
  max: number;
  chance: number;
  requires?: { flag: string } | { region: string };
};
/** A loot roll: `chance` of between `min` and `max` of an item. */
const GEM_KEYS = ["ruby", "sapphire", "amethyst", "emerald", "topaz", "opal"] as const;
const roll = (item: string, chance: number, min = 1, max = min): Roll => ({
  item: `item.${item}`,
  min,
  max,
  chance,
});

/** Skysilver in dust sieved while home lies in the Storm Belt (v0.5, 5.11, D-194). */
const stormDust = (chance: number): Roll => ({
  item: "item.skysilver_piece",
  min: 1,
  max: 1,
  chance,
  requires: { region: "region.storm_belt" },
});

/** What dirt and sand hide for the garden, through either mesh (5.6). */
const DIRT_SEEDS = [
  roll("carrot_seeds", 0.08),
  roll("daisy_seeds", 0.08),
  roll("clover_seeds", 0.06),
  roll("flax_seeds", 0.05),
  roll("potato", 0.04),
  // A tiny helper for the compost barrel.
  roll("compost_worm", 0.03),
];
const SAND_SEEDS = [roll("poppy_seeds", 0.1), roll("marigold_seeds", 0.08)];

/** Seeds of each crop of these seasons, once each (docs/24-milestone-v0.3-spec.md, 5.13). */
const seasonSeeds = (...seasons: string[]) =>
  [...new Set(seasons.flatMap((season) => cropsIn(`season.${season}`)))].map((crop) =>
    roll(`${crop}_seeds`, 0.04),
  );
/** Every spore, for dust through a copper mesh (5.13). */
const SPORES = MUSHROOMS.map((kind) => roll(`${kind}_spore`, 0.03));

/**
 * A villager's trade (5.10, D-065): Pels from the wallet for a thing, as a
 * recipe at their own station, made at once and at most `perDay` times a day
 * for the whole world. The id says who trades and what they give.
 */
function trade<const Who extends string, const Gives extends string>(
  who: Who,
  gives: Gives,
  deal: {
    out: readonly [item: string, count: number];
    pels: number;
    perDay: number;
    requires?: Condition;
    /** A later stock tier: offered from this many hearts (5.2). */
    hearts?: number;
  },
) {
  return defineRecipe({
    id: `recipe.trade.${who}.${gives}`,
    station: `station.villager.${who}`,
    inputs: [],
    outputs: output(deal.out[0], deal.out[1]),
    timeSec: 0,
    dailyLimit: deal.perDay,
    pels: deal.pels,
    ...(deal.requires ? { requires: deal.requires } : {}),
    ...(deal.hearts ? { hearts: deal.hearts } : {}),
  });
}

/**
 * The flowers of every type Juniper has seeds for from 4 hearts (5.2): one of
 * each type that is not a wildflower of her own, the first species of it.
 */
const JUNIPER_SEEDS: string[] = [];
{
  const wild = (one: (typeof species)[number]) =>
    (WILDFLOWER_NAMES as readonly string[]).includes(one.id.slice("species.".length));
  // A wildflower's type is hers from the first day, so no other species of it.
  const types = new Set<string>(
    species.flatMap((one) => (one.kind === "flower" && wild(one) ? [one.type] : [])),
  );
  for (const one of species) {
    if (one.kind !== "flower" || types.has(one.type)) continue;
    const name = one.id.slice("species.".length);
    types.add(one.type);
    JUNIPER_SEEDS.push(name);
  }
}

/**
 * Every crop Fern has seeds for, sold only in a season the crop grows in
 * (5.10). An island's crop is found on its island, not in Fern's shop (D-191).
 */
const FERN_SEEDS = species.flatMap((one) => {
  if (one.kind === "crop" && "region" in one) return [];
  // A crossed crop is bred, and a resource crop is infused (v0.8, 5.1, 5.2): Fern sells neither.
  if (one.kind === "crop" && ("crosses" in one || one.id.startsWith("species.res_"))) return [];
  const seed = one.kind === "crop" ? one.unripeDrops?.rolls[0]?.item : undefined;
  const harvest = one.kind === "crop" ? one.harvest.rolls[0]?.item : undefined;
  if (!seed || !harvest || one.kind !== "crop") return [];
  const { mul, min, max } = balance.economy.seedPrice;
  const pels = Math.min(max, Math.max(min, Math.round((harvestPrice(harvest) ?? min) * mul)));
  const seasons = (one.seasons ?? []).map((season) => ({ season }));
  const requires: Condition | undefined =
    seasons.length === 1 ? seasons[0] : seasons.length > 1 ? { any: seasons } : undefined;
  return [{ seed, pels, requires }];
});
const FERN_FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"] as const;
const WREN_GRAFTS = ["claybark", "flintthorn", "sandwillow"] as const;
const WREN_FRUIT = ["apple", "pear", "cherry"] as const;

/** Packing nine into one and unpacking it again, with nothing gained or lost (5.5). */
const packing = <const Material extends string>(material: Material) =>
  ([1, 2] as const).flatMap((tier) => {
    const loose = tier === 1 ? `item.${material}` : `item.${material}_x1`;
    const packed = `item.${material}_x${tier}`;
    return [
      defineRecipe({
        id: `recipe.compress_${material}_x${tier}`,
        station: WORKBENCH,
        inputs: [input(loose, 9)],
        outputs: output(packed),
        timeSec: 1,
      }),
      defineRecipe({
        id: `recipe.uncompress_${material}_x${tier}`,
        station: WORKBENCH,
        inputs: [input(packed, 1)],
        outputs: output(loose, 9),
        timeSec: 1,
      }),
    ];
  });

/** Grafting (5.5): a sapling and four of a material make that material's tree. */
const graft = <const Name extends string>(name: Name, material: string) =>
  defineRecipe({
    id: `recipe.graft_${name}`,
    station: "station.grafting",
    inputs: [input("item.sapling", 1), input(material, 4)],
    outputs: output(`item.sapling_${name}`),
    timeSec: 5,
    xp: { skill: "skill.foraging", amount: 10 },
  });

/**
 * One shake of a sieve (5.6): a block goes in, the mesh stays, and the table
 * is rolled. The mesh is an input that is not used up.
 */
function sieving<const Id extends string>(id: Id, block: string, mesh: string, rolls: Roll[]) {
  return defineRecipe({
    id,
    station: "station.sieve",
    inputs: [input(block, 1), { ref: { item: mesh }, count: 1, consumed: false }],
    outputs: [],
    loot: { rolls },
    timeSec: balance.sieve.workSec,
    xp: { skill: "skill.foraging", amount: 2 },
  });
}

/** Baking in the kiln (5.5): one thing and one piece of fuel, and a little smithing. */
const firing = <const Id extends string>(id: Id, from: string, makes: string) =>
  defineRecipe({
    id,
    station: "station.kiln",
    inputs: [input(from, 1), { ref: { tag: "fuel" }, count: 1 }],
    outputs: output(makes),
    timeSec: 12,
    xp: { skill: "skill.smithing", amount: 3 },
  });

/** Cutting a block into a shape at the workbench. */
const shaped = <const Id extends string>(
  id: Id,
  from: Parameters<typeof input>[],
  makes: string,
  count: number,
) =>
  defineRecipe({
    id,
    station: WORKBENCH,
    inputs: from.map((part) => input(...part)),
    outputs: output(makes, count),
    timeSec: 1,
  });

const stoneTool = <const Id extends string>(id: Id, item: string, cobblestone: number) =>
  defineRecipe({
    id,
    station: WORKBENCH,
    inputs: [input("item.cobblestone", cobblestone), input("item.twig", 2)],
    outputs: output(item),
    timeSec: 2,
    xp: TOOL_XP,
  });

/** v0.1 recipes (docs/20-milestone-v0.1-spec.md, 5.5). */
export const recipes = [
  defineRecipe({
    id: "recipe.planks",
    station: "hand",
    inputs: [input("item.heartwood_log", 1)],
    outputs: output("item.heartwood_planks", 4),
    timeSec: 0,
  }),
  // The Overgrown Ark's wood (v0.8, 5.15).
  defineRecipe({
    id: "recipe.arkwood_planks",
    station: "hand",
    inputs: [input("item.arkwood", 1)],
    outputs: output("item.arkwood_planks", 4),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.twigs",
    station: "hand",
    inputs: [input("item.heartwood_planks", 1)],
    outputs: output("item.twig", 4),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.workbench",
    station: "hand",
    inputs: [input("item.heartwood_planks", 4)],
    outputs: output("item.workbench"),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.rope",
    station: "hand",
    inputs: [input("item.fiber", 3)],
    outputs: output("item.rope"),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.wood_axe",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3), input("item.twig", 2)],
    outputs: output("item.wood_axe"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.wood_shovel",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 1), input("item.twig", 2)],
    outputs: output("item.wood_shovel"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.wood_hoe",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 2), input("item.twig", 2)],
    outputs: output("item.wood_hoe"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.wood_bucket",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3), input("item.rope", 1)],
    outputs: output("item.wood_bucket"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  defineRecipe({
    id: "recipe.compost_barrel",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 6), input("item.plank_slab", 1)],
    outputs: output("item.compost_barrel"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.wood_chest",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 8)],
    outputs: output("item.wood_chest"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.plank_slab",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3)],
    outputs: output("item.plank_slab", 6),
    timeSec: 1,
  }),
  // v0.2 stage B, the stone chain (docs/23-milestone-v0.2-spec.md, 5.5 and 5.6).
  defineRecipe({
    id: "recipe.sieve",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 4), input("item.twig", 4)],
    outputs: output("item.sieve"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.string_mesh",
    station: WORKBENCH,
    inputs: [input("item.rope", 2), input("item.twig", 4)],
    outputs: output("item.string_mesh"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.flint_mesh",
    station: WORKBENCH,
    inputs: [input("item.flint", 4), input("item.rope", 2), input("item.twig", 4)],
    outputs: output("item.flint_mesh"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.cobblestone",
    station: "hand",
    inputs: [input("item.pebble", 4)],
    outputs: output("item.cobblestone"),
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.wood_pickaxe",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 3), input("item.twig", 2)],
    outputs: output("item.wood_pickaxe"),
    timeSec: 2,
    xp: TOOL_XP,
  }),
  stoneTool("recipe.stone_axe", "item.stone_axe", 3),
  stoneTool("recipe.stone_pickaxe", "item.stone_pickaxe", 3),
  stoneTool("recipe.stone_shovel", "item.stone_shovel", 1),
  stoneTool("recipe.stone_hoe", "item.stone_hoe", 2),
  stoneTool("recipe.stone_hammer", "item.stone_hammer", 2),
  // The tables only name things that exist so far. The garden's seeds are in.
  // Worms, dew bugs and pods join later in stage D.
  sieving("recipe.sieve_dirt_string", "item.dirt", "item.string_mesh", [
    roll("pebble", 1, 2, 4),
    roll("flint", 0.15),
    roll("bone_meal", 0.1),
    ...DIRT_SEEDS,
  ]),
  sieving("recipe.sieve_dirt_flint", "item.dirt", "item.flint_mesh", [
    roll("pebble", 1, 3, 5),
    roll("flint", 0.25),
    roll("bone_meal", 0.1),
    ...DIRT_SEEDS,
    roll("bean_seeds", 0.06),
    roll("mystery_pod", 0.01),
    ...seasonSeeds("spring"),
  ]),
  sieving("recipe.sieve_gravel_string", "item.gravel", "item.string_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.3),
  ]),
  sieving("recipe.sieve_gravel_flint", "item.gravel", "item.flint_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.45),
    roll("clay", 0.05),
    // Ore from the first Blooming on (docs/24-milestone-v0.3-spec.md, 5.13).
    oreRoll("copper", 0.12),
    oreRoll("tin", 0.06),
  ]),
  sieving("recipe.sieve_gravel_copper", "item.gravel", "item.copper_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.45),
    roll("clay", 0.05),
    oreRoll("copper", 0.18),
    oreRoll("tin", 0.09),
    oreRoll("iron", 0.08),
  ]),
  sieving("recipe.sieve_sand_string", "item.sand", "item.string_mesh", [
    roll("pebble", 0.3),
    ...SAND_SEEDS,
    roll("dew_bug", 0.03),
  ]),
  sieving("recipe.sieve_sand_flint", "item.sand", "item.flint_mesh", [
    roll("pebble", 0.3),
    ...SAND_SEEDS,
    roll("bluebell_seeds", 0.06),
    roll("dew_bug", 0.06),
    oreRoll("copper", 0.05),
  ]),
  sieving("recipe.sieve_sand_copper", "item.sand", "item.copper_mesh", [
    roll("pebble", 0.3),
    ...SAND_SEEDS,
    roll("bluebell_seeds", 0.06),
    roll("dew_bug", 0.06),
    oreRoll("copper", 0.08),
    oreRoll("tin", 0.1),
    ...seasonSeeds("summer"),
  ]),
  sieving("recipe.sieve_dust_string", "item.dust", "item.string_mesh", [
    roll("bone_meal", 0.2),
    roll("clay", 0.15),
  ]),
  sieving("recipe.sieve_dust_flint", "item.dust", "item.flint_mesh", [
    roll("bone_meal", 0.3),
    roll("clay", 0.25),
  ]),
  sieving("recipe.sieve_dust_copper", "item.dust", "item.copper_mesh", [
    roll("bone_meal", 0.3),
    roll("clay", 0.25),
    oreRoll("iron", 0.08),
    // The Haste modifier's crystal (docs/24-milestone-v0.3-spec.md, 5.13).
    roll("ember_crystal", 0.01),
    ...SPORES,
  ]),
  sieving("recipe.sieve_dirt_copper", "item.dirt", "item.copper_mesh", [
    roll("pebble", 1, 3, 5),
    roll("flint", 0.25),
    roll("bone_meal", 0.1),
    ...DIRT_SEEDS,
    roll("bean_seeds", 0.06),
    roll("mystery_pod", 0.01),
    ...seasonSeeds("spring", "autumn"),
  ]),
  // The iron mesh (v0.5, D-194): the copper mesh's finds, a quarter as often again, and in
  // the Storm Belt its dust gives skysilver.
  sieving("recipe.sieve_gravel_iron", "item.gravel", "item.iron_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.48),
    roll("clay", 0.06),
    oreRoll("copper", 0.22),
    oreRoll("tin", 0.11),
    oreRoll("iron", 0.1),
    // Gems (v0.7, 5.11), one chance shared by the six.
    ...GEM_KEYS.map((gem) => roll(gem, balance.sieve.gemIron / GEM_KEYS.length)),
    // Rock crystal (v0.9, 5.3), only once the third petal opens, so no earlier roll moves.
    { ...roll("rock_crystal", balance.sieve.rockCrystal), requires: { flag: "bloom.3" } },
  ]),
  sieving("recipe.sieve_sand_iron", "item.sand", "item.iron_mesh", [
    roll("pebble", 0.3),
    // Salt (v0.6, 5.3), for brine.
    roll("salt", balance.sieve.salt),
    ...SAND_SEEDS,
    roll("bluebell_seeds", 0.075),
    roll("dew_bug", 0.075),
    oreRoll("copper", 0.1),
    oreRoll("tin", 0.12),
    ...seasonSeeds("summer"),
  ]),
  sieving("recipe.sieve_dust_iron", "item.dust", "item.iron_mesh", [
    roll("bone_meal", 0.35),
    roll("clay", 0.3),
    oreRoll("iron", 0.1),
    stormDust(balance.sieve.stormSkysilver),
    // Spark dust (v0.6, 5.3), for conductive alloy and capacitors.
    roll("spark_dust", balance.sieve.sparkDust),
    roll("ember_crystal", 0.015),
    ...SPORES,
  ]),
  sieving("recipe.sieve_dirt_iron", "item.dirt", "item.iron_mesh", [
    roll("pebble", 1, 3, 5),
    roll("flint", 0.28),
    roll("bone_meal", 0.12),
    ...DIRT_SEEDS,
    roll("bean_seeds", 0.075),
    roll("mystery_pod", 0.012),
    ...seasonSeeds("spring", "autumn"),
  ]),
  // The skysilver mesh (v0.5, D-188): the copper mesh's finds, half as often again.
  sieving("recipe.sieve_gravel_skysilver", "item.gravel", "item.skysilver_mesh", [
    roll("pebble", 0.6, 1, 2),
    roll("flint", 0.5),
    roll("clay", 0.08),
    oreRoll("copper", 0.27),
    oreRoll("tin", 0.14),
    oreRoll("iron", 0.12),
    ...GEM_KEYS.map((gem) => roll(gem, balance.sieve.gemSkysilver / GEM_KEYS.length)),
    { ...roll("rock_crystal", balance.sieve.rockCrystal * 1.5), requires: { flag: "bloom.3" } },
  ]),
  sieving("recipe.sieve_sand_skysilver", "item.sand", "item.skysilver_mesh", [
    roll("pebble", 0.3),
    roll("salt", balance.sieve.salt * 1.5),
    ...SAND_SEEDS,
    roll("bluebell_seeds", 0.09),
    roll("dew_bug", 0.09),
    oreRoll("copper", 0.12),
    oreRoll("tin", 0.15),
    ...seasonSeeds("summer"),
  ]),
  sieving("recipe.sieve_dust_skysilver", "item.dust", "item.skysilver_mesh", [
    roll("bone_meal", 0.4),
    roll("clay", 0.35),
    oreRoll("iron", 0.12),
    stormDust(balance.sieve.stormSkysilver * 1.5),
    roll("spark_dust", balance.sieve.sparkDust * 1.5),
    roll("ember_crystal", 0.02),
    ...SPORES,
  ]),
  sieving("recipe.sieve_dirt_skysilver", "item.dirt", "item.skysilver_mesh", [
    roll("pebble", 1, 3, 5),
    roll("flint", 0.3),
    roll("bone_meal", 0.15),
    ...DIRT_SEEDS,
    roll("bean_seeds", 0.09),
    roll("mystery_pod", 0.015),
    ...seasonSeeds("spring", "autumn"),
  ]),
  // Water and fire (5.5). The barrel, kiln and crucible recipes run by themselves.
  defineRecipe({
    id: "recipe.rain_barrel",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 6), input("item.rope", 1)],
    outputs: output("item.rain_barrel"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.clay",
    station: "station.barrel",
    inputs: [input("item.dust", 1)],
    fluidIn: { fluid: "fluid.water", mb: balance.fluids.chargeMb },
    outputs: output("item.clay"),
    timeSec: 10,
  }),
  defineRecipe({
    id: "recipe.clay_block",
    station: WORKBENCH,
    inputs: [input("item.clay", 4)],
    outputs: output("item.clay_block"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.kiln",
    station: WORKBENCH,
    inputs: [input("item.cobblestone", 8), input("item.clay", 4)],
    outputs: output("item.kiln"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.campfire",
    station: WORKBENCH,
    inputs: [input("item.cobblestone", 4), input("item.heartwood_log", 2)],
    outputs: output("item.campfire"),
    timeSec: 3,
  }),
  firing("recipe.brick", "item.clay", "item.brick"),
  firing("recipe.glass", "item.sand", "item.glass"),
  firing("recipe.charcoal", "item.heartwood_log", "item.charcoal"),
  firing("recipe.clay_bucket", "item.clay_bucket_raw", "item.clay_bucket"),
  firing("recipe.crucible", "item.crucible_raw", "item.crucible"),
  defineRecipe({
    id: "recipe.clay_bucket_raw",
    station: WORKBENCH,
    inputs: [input("item.clay", 3)],
    outputs: output("item.clay_bucket_raw"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.crucible_raw",
    station: WORKBENCH,
    inputs: [input("item.clay", 6)],
    outputs: output("item.crucible_raw"),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.magma",
    station: "station.crucible",
    inputs: [input("item.cobblestone", 1)],
    outputs: [],
    fluidOut: { fluid: "fluid.magma", mb: balance.fluids.chargeMb },
    timeSec: 20,
  }),
  // Magma meets water, forever. Both buckets come back empty.
  defineRecipe({
    id: "recipe.stone_spring",
    station: WORKBENCH,
    inputs: [
      { ref: { item: "item.clay_bucket_magma" }, count: 1, emptied: true },
      { ref: { tag: "bucket_water" }, count: 1, emptied: true },
      input("item.cobblestone", 4),
    ],
    outputs: output("item.stone_spring"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.bricks",
    station: WORKBENCH,
    inputs: [input("item.brick", 4)],
    outputs: output("item.bricks", 4),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.torch",
    station: WORKBENCH,
    inputs: [input("item.charcoal", 1), input("item.twig", 1)],
    outputs: output("item.torch", 4),
    timeSec: 1,
  }),
  defineRecipe({
    id: "recipe.lantern",
    station: WORKBENCH,
    inputs: [input("item.torch", 1), input("item.glass", 2)],
    outputs: output("item.lantern"),
    timeSec: 1,
  }),
  // Shapes (5.5).
  shaped("recipe.cobble_slab", [["item.cobblestone", 3]], "item.cobble_slab", 6),
  shaped("recipe.brick_slab", [["item.bricks", 3]], "item.brick_slab", 6),
  shaped("recipe.plank_stairs", [["item.heartwood_planks", 6]], "item.plank_stairs", 4),
  shaped("recipe.cobble_stairs", [["item.cobblestone", 6]], "item.cobble_stairs", 4),
  shaped(
    "recipe.ladder",
    [
      ["item.twig", 6],
      ["item.rope", 1],
    ],
    "item.ladder",
    3,
  ),
  shaped(
    "recipe.plank_fence",
    [
      ["item.heartwood_planks", 4],
      ["item.twig", 2],
    ],
    "item.plank_fence",
    3,
  ),
  shaped("recipe.door", [["item.heartwood_planks", 6]], "item.door", 1),
  // Days (5.5).
  shaped(
    "recipe.bed",
    [
      ["item.heartwood_planks", 6],
      ["item.fiber", 6],
    ],
    "item.bed",
    1,
  ),
  // Homes (6.11): a seat for a villager's room.
  shaped("recipe.stool", [["item.heartwood_planks", 3]], "item.stool", 1),
  // v0.2 stage D, the orchard and the sky (5.5).
  defineRecipe({
    id: "recipe.grafting_bench",
    station: WORKBENCH,
    inputs: [input("item.heartwood_planks", 6), input("item.flint", 2), input("item.rope", 1)],
    outputs: output("item.grafting_bench"),
    timeSec: 3,
  }),
  graft("claybark", "item.clay"),
  graft("flintthorn", "item.flint"),
  graft("sandwillow", "item.sand"),
  defineRecipe({
    id: "recipe.twine_net",
    station: WORKBENCH,
    inputs: [input("item.rope", 4), input("item.twig", 4)],
    outputs: output("item.twine_net"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.silk_net",
    station: WORKBENCH,
    inputs: [input("item.silk", 4), input("item.rope", 2), input("item.twig", 4)],
    outputs: output("item.silk_net"),
    timeSec: 3,
  }),
  defineRecipe({
    id: "recipe.bonsai_pot",
    station: WORKBENCH,
    inputs: [input("item.brick", 2), input("item.dirt", 1)],
    outputs: output("item.bonsai_pot"),
    timeSec: 3,
  }),
  // v0.2 stage D, compressed blocks (5.5).
  ...packing("cobblestone"),
  ...packing("dirt"),
  ...packing("gravel"),
  ...packing("sand"),
  ...packing("dust"),
  // The villagers' trades, in Pels since v0.3 (5.10, D-065). Each thing is a trade of its own.
  ...FERN_SEEDS.map(({ seed, pels, requires }) =>
    trade("fern", seed.slice("item.".length), {
      out: [seed, 1],
      pels,
      perDay: 12,
      ...(requires ? { requires } : {}),
    }),
  ),
  ...FERN_FLOWERS.map((flower) =>
    trade("fern", `${flower}_seeds`, { out: [`item.${flower}_seeds`, 1], pels: 30, perDay: 6 }),
  ),
  trade("fern", "bone_meal", { out: ["item.bone_meal", 1], pels: 10, perDay: 10 }),
  trade("fern", "speed_feed", { out: ["item.speed_feed", 1], pels: 80, perDay: 4, hearts: 1 }),
  trade("bram", "brick", { out: ["item.brick", 1], pels: 8, perDay: 32 }),
  trade("bram", "clay", { out: ["item.clay", 1], pels: 6, perDay: 32 }),
  trade("bram", "glass", { out: ["item.glass", 1], pels: 12, perDay: 16 }),
  trade("bram", "seared_clay", { out: ["item.seared_clay", 1], pels: 15, perDay: 16, hearts: 1 }),
  trade("bram", "land_seed", { out: ["item.land_seed", 1], pels: 1500, perDay: 1 }),
  trade("pip", "satchel_common", { out: ["item.satchel_common", 1], pels: 120, perDay: 2 }),
  trade("pip", "satchel_fine", { out: ["item.satchel_fine", 1], pels: 400, perDay: 1, hearts: 6 }),
  // Weapons in the shops' later tiers (5.11).
  trade("pip", "seedshot", { out: ["item.seedshot", 1], pels: 300, perDay: 1, hearts: 1 }),
  trade("pip", "bait", { out: ["item.bait", 1], pels: 10, perDay: 20 }),
  ...WREN_GRAFTS.map((tree) =>
    trade("wren", `sapling_${tree}`, { out: [`item.sapling_${tree}`, 1], pels: 250, perDay: 1 }),
  ),
  ...WREN_FRUIT.map((tree) =>
    trade("wren", `sapling_${tree}`, { out: [`item.sapling_${tree}`, 1], pels: 400, perDay: 1 }),
  ),
  trade("wren", "bonsai_pot", { out: ["item.bonsai_pot", 1], pels: 200, perDay: 2, hearts: 1 }),
  // v0.4 (docs/25-milestone-v0.4-spec.md, 5.1): the neighbors who come during Hearth,
  // each selling what their craft uses.
  trade("odette", "copper_ingot", { out: ["item.copper_ingot", 1], pels: 40, perDay: 8 }),
  trade("odette", "tin_ingot", { out: ["item.tin_ingot", 1], pels: 50, perDay: 4, hearts: 1 }),
  trade("odette", "charcoal", { out: ["item.charcoal", 1], pels: 6, perDay: 16 }),
  trade("odette", "brambleguard", {
    out: ["item.brambleguard", 1],
    pels: 900,
    perDay: 1,
    hearts: 6,
  }),
  trade("hazel", "flour", { out: ["item.flour", 1], pels: 10, perDay: 10 }),
  trade("hazel", "sugar", { out: ["item.sugar", 1], pels: 12, perDay: 10, hearts: 1 }),
  trade("hazel", "onion_seeds", { out: ["item.onion_seeds", 1], pels: 20, perDay: 6 }),
  // Eggs and dairy until the ranch has animals and a churn (stage E).
  ...(["egg", "milk", "butter"] as const).map((id) =>
    trade("hazel", id, {
      out: [`item.${id}`, 1],
      pels: id === "butter" ? 45 : 25,
      perDay: 6,
      requires: { flag: "bloom.2" },
    }),
  ),
  trade("coral", "bait", { out: ["item.bait", 1], pels: 8, perDay: 20 }),
  trade("coral", "twine_net", { out: ["item.twine_net", 1], pels: 60, perDay: 2, hearts: 1 }),
  trade("coral", "void_lure", { out: ["item.void_lure", 1], pels: 600, perDay: 1, hearts: 4 }),
  trade("posy", "clay", { out: ["item.clay", 1], pels: 5, perDay: 32 }),
  trade("posy", "flax_seeds", { out: ["item.flax_seeds", 1], pels: 15, perDay: 8, hearts: 1 }),
  trade("linden", "glass", { out: ["item.glass", 1], pels: 12, perDay: 16 }),
  trade("linden", "door", { out: ["item.door", 1], pels: 40, perDay: 4 }),
  trade("linden", "bed", { out: ["item.bed", 1], pels: 120, perDay: 2, hearts: 1 }),
  trade("linden", "stool", { out: ["item.stool", 1], pels: 30, perDay: 4 }),
  // Tally keeps things safe (5.18): a locker for everyone's spare things.
  trade("tally", "locker", { out: ["item.locker", 1], pels: 150, perDay: 1 }),
  // v0.4 stage F (5.1): the four who come with the second Blooming.
  trade("basil", "cafe_table", { out: ["item.cafe_table", 1], pels: 90, perDay: 2 }),
  trade("basil", "cafe_counter", { out: ["item.cafe_counter", 1], pels: 160, perDay: 1 }),
  trade("basil", "sugar", { out: ["item.sugar", 1], pels: 12, perDay: 10, hearts: 1 }),
  // Animals in baskets (5.9): Thatch took them over from Fern (D-131).
  ...ANIMALS.map((animal) => {
    const name = animal.id.slice("animal.".length);
    return trade("thatch", `${name}_basket`, {
      out: [`item.${name}_basket`, 1],
      pels: animal.price,
      perDay: 1,
      // The truffle snuffler waits for a friend of Thatch's (v0.8, 5.4).
      ...(animal.id === "animal.truffle_snuffler" ? { hearts: 4 } : {}),
    });
  }),
  trade("thatch", "hay", { out: ["item.hay", 1], pels: 5, perDay: 32 }),
  trade("thatch", "trough", { out: ["item.trough", 1], pels: 80, perDay: 1, hearts: 1 }),
  trade("thatch", "feeder", { out: ["item.feeder", 1], pels: 80, perDay: 1, hearts: 1 }),
  trade("mabel", "berry_juice", { out: ["item.berry_juice", 1], pels: 30, perDay: 6 }),
  trade("mabel", "pear_cooler", { out: ["item.pear_cooler", 1], pels: 45, perDay: 4, hearts: 1 }),
  trade("mabel", "game_table", { out: ["item.game_table", 1], pels: 220, perDay: 1 }),
  ...DYES.map(([, look]) =>
    trade("thimble", `dye_${look}`, { out: [`item.dye_${look}`, 1], pels: 40, perDay: 4 }),
  ),
  trade("thimble", "linen", { out: ["item.linen", 1], pels: 30, perDay: 8 }),
  trade("thimble", "mirror", { out: ["item.mirror", 1], pels: 180, perDay: 1, hearts: 1 }),
  // v0.5 stage A (5.1): Ember the tinkerer sells the pieces of a Torque line.
  trade("ember", "shaft", { out: ["item.shaft", 2], pels: 40, perDay: 8 }),
  trade("ember", "copper_gear", { out: ["item.copper_gear", 1], pels: 30, perDay: 8 }),
  trade("ember", "belt", { out: ["item.belt", 4], pels: 60, perDay: 4 }),
  trade("ember", "gearbox", { out: ["item.gearbox", 1], pels: 120, perDay: 2, hearts: 1 }),
  trade("ember", "funnel", { out: ["item.funnel", 1], pels: 70, perDay: 2, hearts: 1 }),
  trade("ember", "hand_crank", { out: ["item.hand_crank", 1], pels: 90, perDay: 1 }),
  // v0.5 stage B (5.1): glue, track and a hand cart from her shelf too.
  trade("ember", "glue", { out: ["item.glue", 1], pels: 150, perDay: 1, hearts: 1 }),
  trade("ember", "track", { out: ["item.track_straight", 8], pels: 80, perDay: 4 }),
  trade("ember", "hand_cart", { out: ["item.hand_cart", 1], pels: 200, perDay: 1, hearts: 2 }),
  // v0.5 stage C (5.1): Atlas the cartographer sells charts, a spare boat and the hook.
  ...(["trade_winds", "shallows", "storm_belt"] as const).map((region) =>
    trade("atlas", `chart_${region}`, { out: [`item.chart_${region}`, 1], pels: 120, perDay: 1 }),
  ),
  trade("atlas", "rope_bridge_kit", { out: ["item.rope_bridge_kit", 2], pels: 60, perDay: 4 }),
  trade("atlas", "sky_dock", { out: ["item.sky_dock", 1], pels: 240, perDay: 1, hearts: 1 }),
  trade("atlas", "sky_boat", { out: ["item.sky_boat", 1], pels: 320, perDay: 1, hearts: 1 }),
  trade("atlas", "grappling_hook", {
    out: ["item.grappling_hook", 1],
    pels: 400,
    perDay: 1,
    hearts: 3,
  }),
  // v0.5 stage D (5.1): Fennick the treasure hunter sells shovels, relic stands and treasure maps.
  trade("fennick", "stone_shovel", { out: ["item.stone_shovel", 1], pels: 60, perDay: 1 }),
  trade("fennick", "relic_stand", { out: ["item.relic_stand", 1], pels: 120, perDay: 2 }),
  // An island's treasure map, from 2 hearts (D-186).
  ...TREASURE_ISLANDS.map((island) =>
    trade("fennick", `treasure_map_${island}`, {
      out: [`item.treasure_map_${island}`, 1],
      pels: 200,
      perDay: 1,
      hearts: 2,
    }),
  ),
  // v0.5 stage E (5.1): Marlow the sky sailor sells sails, mast bearings and cloud bait.
  trade("marlow", "sail", { out: ["item.sail", 2], pels: 90, perDay: 4 }),
  trade("marlow", "mast_bearing", {
    out: ["item.mast_bearing", 1],
    pels: 240,
    perDay: 1,
    hearts: 1,
  }),
  trade("marlow", "cloud_bait", { out: ["item.cloud_bait", 4], pels: 30, perDay: 4 }),
  // v0.5 stage D (5.1): Tansy the glassblower sells colored glass and lanterns.
  // Stormglass windows join her shelf with the Roost (D-189).
  ...(["rose", "leaf", "amber", "sea"] as const).map((color) =>
    trade("tansy", `glass_${color}`, { out: [`item.glass_${color}`, 4], pels: 40, perDay: 8 }),
  ),
  trade("tansy", "lantern", { out: ["item.lantern", 1], pels: 80, perDay: 2, hearts: 1 }),
  // Volt (v0.6, 5.1): cables, connectors, spools and capacitors. Upgrade cards join with stage B.
  trade("volt", "copper_cable", { out: ["item.copper_cable", 8], pels: 60, perDay: 8 }),
  trade("volt", "copper_connector", { out: ["item.copper_connector", 2], pels: 50, perDay: 4 }),
  trade("volt", "copper_spool", { out: ["item.copper_spool", 1], pels: 60, perDay: 4 }),
  trade("volt", "spark_dust", { out: ["item.spark_dust", 4], pels: 80, perDay: 4 }),
  trade("volt", "copper_capacitor", {
    out: ["item.copper_capacitor", 1],
    pels: 300,
    perDay: 1,
    hearts: 1,
  }),
  trade("volt", "iron_cable", { out: ["item.iron_cable", 8], pels: 160, perDay: 4, hearts: 1 }),
  trade("cog", "item_duct", { out: ["item.item_duct", 16], pels: 60, perDay: 4 }),
  trade("cog", "extractor", { out: ["item.extractor", 1], pels: 90, perDay: 4 }),
  trade("cog", "filter_duct", { out: ["item.filter_duct", 2], pels: 70, perDay: 4, hearts: 1 }),
  trade("volt", "iron_spool", { out: ["item.iron_spool", 1], pels: 140, perDay: 2, hearts: 6 }),
  // v0.6 stage G (5.8, 5.10): Nell sells the backpack and chest cards.
  trade("nell", "magnet_card", { out: ["item.magnet_card", 1], pels: 160, perDay: 2 }),
  trade("nell", "sorting_card", { out: ["item.sorting_card", 1], pels: 140, perDay: 2 }),
  trade("nell", "filter_card", { out: ["item.filter_card", 1], pels: 140, perDay: 2 }),
  trade("nell", "restock_card", { out: ["item.restock_card", 1], pels: 180, perDay: 2, hearts: 1 }),
  trade("nell", "compacting_card", {
    out: ["item.compacting_card", 1],
    pels: 200,
    perDay: 2,
    hearts: 1,
  }),
  trade("nell", "feeding_card", { out: ["item.feeding_card", 1], pels: 220, perDay: 1, hearts: 6 }),
  // v0.7 stage B (5.2, D-248): Juniper sells the seeds of the four new wildflowers
  // from the first day, and of every other type from 4 hearts. Her bottles,
  // reagents, cauldron and shelves join with Brewing.
  ...WILDFLOWER_NAMES.map((name) =>
    trade("juniper", `${name}_seeds`, { out: [`item.${name}_seeds`, 2], pels: 40, perDay: 4 }),
  ),
  ...JUNIPER_SEEDS.map((name) =>
    trade("juniper", `${name}_seeds`, {
      out: [`item.${name}_seeds`, 2],
      pels: 30,
      perDay: 4,
      hearts: 4,
    }),
  ),
  trade("juniper", "tending_wand", { out: ["item.tending_wand", 1], pels: 60, perDay: 1 }),
  // v0.7 stage C (5.2, D-252): her bottles, reagents, cauldron and press.
  trade("juniper", "bottle", { out: ["item.bottle", 3], pels: 15, perDay: 6 }),
  trade("juniper", "salt", { out: ["item.salt", 4], pels: 20, perDay: 4 }),
  trade("juniper", "sugar", { out: ["item.sugar", 4], pels: 20, perDay: 4 }),
  trade("juniper", "ash", { out: ["item.ash", 4], pels: 20, perDay: 4 }),
  trade("juniper", "glow_moss", { out: ["item.glow_moss", 2], pels: 40, perDay: 4, hearts: 1 }),
  trade("juniper", "cauldron", { out: ["item.cauldron", 1], pels: 400, perDay: 1 }),
  trade("juniper", "essence_press", { out: ["item.essence_press", 1], pels: 500, perDay: 1 }),
  // Sorrel (v0.8, 5.14): crop sticks and the Analyzer.
  trade("sorrel", "crop_sticks", { out: ["item.crop_sticks", 4], pels: 30, perDay: 4 }),
  trade("sorrel", "analyzer", { out: ["item.analyzer", 1], pels: 300, perDay: 1 }),
  trade("sorrel", "base_seed", { out: ["item.base_seed", 4], pels: 60, perDay: 4 }),
  trade("sorrel", "seed_infuser", {
    out: ["item.seed_infuser", 1],
    pels: 400,
    perDay: 1,
    hearts: 2,
  }),
  trade("sorrel", "rich_soil", { out: ["item.rich_soil", 4], pels: 40, perDay: 4, hearts: 4 }),
  trade("sorrel", "bone_meal", { out: ["item.bone_meal", 4], pels: 30, perDay: 4, hearts: 1 }),
  // Clover (v0.8, 5.14): the scoop, bee houses, apiaries, frames and the hand centrifuge.
  trade("clover", "bee_scoop", { out: ["item.bee_scoop", 1], pels: 80, perDay: 2 }),
  trade("clover", "bee_house", { out: ["item.bee_house", 1], pels: 120, perDay: 2 }),
  trade("clover", "apiary", { out: ["item.apiary", 1], pels: 350, perDay: 2, hearts: 2 }),
  trade("clover", "frame_plain", { out: ["item.frame_plain", 2], pels: 60, perDay: 4 }),
  // Brie the artisan (v0.8, 5.14): hoops and the presses and the smoker.
  trade("brie", "hoop", { out: ["item.hoop", 2], pels: 30, perDay: 8 }),
  // Hollis (v0.8, 5.14): the Ark's rare seeds, Heirloom Charms and mutation vials.
  trade("hollis", "sky_rice_seeds", { out: ["item.sky_rice_seeds", 4], pels: 40, perDay: 4 }),
  trade("hollis", "tea_leaf_seeds", { out: ["item.tea_leaf_seeds", 4], pels: 40, perDay: 4 }),
  trade("hollis", "cocoa_seeds", { out: ["item.cocoa_seeds", 2], pels: 80, perDay: 2, hearts: 1 }),
  trade("hollis", "vanilla_seeds", {
    out: ["item.vanilla_seeds", 2],
    pels: 90,
    perDay: 2,
    hearts: 2,
  }),
  trade("hollis", "olive_seeds", { out: ["item.olive_seeds", 2], pels: 70, perDay: 2, hearts: 1 }),
  trade("hollis", "heirloom_charm", {
    out: ["item.heirloom_charm", 1],
    pels: 300,
    perDay: 1,
    hearts: 3,
  }),
  trade("hollis", "vial_golden", { out: ["item.vial_golden", 1], pels: 400, perDay: 1, hearts: 4 }),
  trade("hollis", "vial_giant", { out: ["item.vial_giant", 1], pels: 400, perDay: 1, hearts: 4 }),
  // Otis the clockmaker (v0.9, 5.7): golem bodies, cores, benches, flags and program cards.
  trade("otis", "golem_bench", { out: ["item.golem_bench", 1], pels: 200, perDay: 2 }),
  trade("otis", "field_flag", { out: ["item.field_flag", 4], pels: 40, perDay: 4 }),
  trade("otis", "program_card", { out: ["item.program_card", 1], pels: 80, perDay: 2 }),
  trade("otis", "golem_body_clay", { out: ["item.golem_body_clay", 1], pels: 150, perDay: 2 }),
  trade("otis", "golem_body_wood", {
    out: ["item.golem_body_wood", 1],
    pels: 200,
    perDay: 2,
    hearts: 1,
  }),
  trade("otis", "golem_body_copper", {
    out: ["item.golem_body_copper", 1],
    pels: 320,
    perDay: 1,
    hearts: 3,
  }),
  trade("otis", "golem_core_harvest_nectar", {
    out: ["item.golem_core_harvest_nectar", 1],
    pels: 250,
    perDay: 1,
    hearts: 2,
  }),
  trade("otis", "golem_core_carry_nectar", {
    out: ["item.golem_core_carry_nectar", 1],
    pels: 250,
    perDay: 1,
    hearts: 2,
  }),
  // Rowan, the heartwright (v0.9, 5.7): runes, the Font's pieces and the Thorn Charm.
  trade("rowan", "heart_rune_blank", { out: ["item.heart_rune_blank", 2], pels: 60, perDay: 8 }),
  trade("rowan", "thorn_charm", { out: ["item.thorn_charm", 1], pels: 80, perDay: 1 }),
  trade("rowan", "sap_tap", { out: ["item.sap_tap", 1], pels: 150, perDay: 2 }),
  trade("rowan", "hearth_totem", {
    out: ["item.hearth_totem", 1],
    pels: 400,
    perDay: 1,
    hearts: 2,
  }),
  trade("rowan", "sapwood_pillar", {
    out: ["item.sapwood_pillar", 4],
    pels: 200,
    perDay: 2,
    hearts: 2,
  }),
  // The charm pouch and the first charms (v0.9, 5.7).
  trade("rowan", "charm_pouch", { out: ["item.charm_pouch", 1], pels: 300, perDay: 1, hearts: 1 }),
  trade("rowan", "charm_water", { out: ["item.charm_water", 1], pels: 250, perDay: 1, hearts: 3 }),
  trade("rowan", "charm_magnet", {
    out: ["item.charm_magnet", 1],
    pels: 250,
    perDay: 1,
    hearts: 3,
  }),
  // Astra, the astronomer (v0.9, 5.7): the Starlight pieces, star charts and, at 6 hearts, a shifting star.
  trade("astra", "linking_wand", { out: ["item.linking_wand", 1], pels: 200, perDay: 1 }),
  trade("astra", "star_lens", { out: ["item.star_lens", 2], pels: 160, perDay: 4 }),
  trade("astra", "collector_crystal", { out: ["item.collector_crystal", 1], pels: 240, perDay: 2 }),
  trade("astra", "star_chart", { out: ["item.star_chart", 1], pels: 40, perDay: 3 }),
  trade("astra", "ritual_pedestal", {
    out: ["item.ritual_pedestal", 1],
    pels: 600,
    perDay: 1,
    hearts: 3,
  }),
  trade("astra", "shifting_star", {
    out: ["item.shifting_star", 1],
    pels: 800,
    perDay: 1,
    hearts: 6,
  }),
  // Sable, the spellwright (v0.9, 5.7): the first five scrolls, parchments, foci and books.
  ...["touch", "projectile", "self", "harvest", "light"].map((name) =>
    trade("sable", `glyph_${name}`, { out: [`item.glyph_${name}`, 1], pels: 150, perDay: 1 }),
  ),
  trade("sable", "spell_parchment", { out: ["item.spell_parchment", 2], pels: 60, perDay: 4 }),
  trade("sable", "focus_apprentice", { out: ["item.focus_apprentice", 1], pels: 400, perDay: 1 }),
  trade("sable", "spellbook_apprentice", {
    out: ["item.spellbook_apprentice", 1],
    pels: 400,
    perDay: 1,
  }),
  // The Archivist sells museum pieces and, from 4 hearts, the void lure (5.14).
  trade("archivist", "museum_pedestal", { out: ["item.museum_pedestal", 1], pels: 120, perDay: 4 }),
  trade("archivist", "museum_frame", { out: ["item.museum_frame", 1], pels: 100, perDay: 4 }),
  trade("archivist", "void_lure", { out: ["item.void_lure", 1], pels: 600, perDay: 1, hearts: 4 }),
  trade("brie", "cheese_press", { out: ["item.cheese_press", 1], pels: 400, perDay: 1 }),
  trade("brie", "oil_press", { out: ["item.oil_press", 1], pels: 350, perDay: 1, hearts: 1 }),
  trade("brie", "smoker", { out: ["item.smoker", 1], pels: 300, perDay: 1, hearts: 2 }),
  trade("clover", "hand_centrifuge", { out: ["item.hand_centrifuge", 1], pels: 300, perDay: 1 }),
  // Quill (v0.7, 5.2): paper, ink and the Research Desk; jars join in row 7b, bookshelves in row 9.
  trade("quill", "paper", { out: ["item.paper", 4], pels: 12, perDay: 8 }),
  trade("quill", "ink", { out: ["item.ink", 2], pels: 20, perDay: 6 }),
  trade("quill", "research_desk", { out: ["item.research_desk", 1], pels: 300, perDay: 1 }),
  // v0.7 stage F (5.2): Wick the chandler, freed from the Distillery, sells candles and books.
  trade("wick", "candle", { out: ["item.candle", 2], pels: 30, perDay: 6 }),
  trade("wick", "paper", { out: ["item.paper", 4], pels: 12, perDay: 8 }),
  trade("wick", "ink", { out: ["item.ink", 2], pels: 20, perDay: 6 }),
  trade("wick", "bookshelf", { out: ["item.bookshelf", 1], pels: 120, perDay: 2, hearts: 1 }),
  trade("quill", "lens_of_inquiry", {
    out: ["item.lens_of_inquiry", 1],
    pels: 250,
    perDay: 1,
    hearts: 4,
  }),
  // v0.5 stage D (5.1, 5.9): Greta the guard captain sells Gale weapons and accessories.
  trade("greta", "wind_kunai", { out: ["item.wind_kunai", 1], pels: 360, perDay: 1 }),
  trade("greta", "stormcaller", { out: ["item.stormcaller", 1], pels: 480, perDay: 1, hearts: 1 }),
  trade("greta", "storm_feather", { out: ["item.storm_feather", 1], pels: 300, perDay: 1 }),
  trade("greta", "rangers_quiver", {
    out: ["item.rangers_quiver", 1],
    pels: 320,
    perDay: 1,
    hearts: 1,
  }),
  trade("greta", "wind_charm", { out: ["item.wind_charm", 1], pels: 400, perDay: 1, hearts: 3 }),
  trade("greta", "captains_sash", {
    out: ["item.captains_sash", 1],
    pels: 600,
    perDay: 1,
    hearts: 6,
  }),
  // v0.3 stage A, the Forge.
  ...forgeRecipes,
  ...foundryRecipes,
  // v0.3 stage B, Fields in Season.
  ...fieldsRecipes,
  ...geneticsRecipes,
  ...resourceRecipes,
  ...beeRecipes,
  ...heartcraftRecipes,
  ...stargazingRecipes,
  ...starlightRecipes,
  ...nightSkyRecipes,
  ...spellRecipes,
  ...golemRecipes,
  ...familiarRecipes,
  ...charmRecipes,
  ...riteRecipes,
  ...artisanRecipes,
  ...districtRecipes,
  ...workshopRecipes,
  ...museumRecipes,
  ...bugRecipes,
  ...decorRecipes,
  ...kitchenRecipes,
  // v0.3 stage D, Waters and Pels.
  ...watersRecipes,
  ...craftsRecipes,
  ...combatRecipes,
  ...townRecipes,
  ...homeRecipes,
  ...ranchRecipes,
  ...festivalRecipes,
  ...torqueRecipes,
  ...sparkRecipes,
  ...bigWorksRecipes,
  ...sparkMachineRecipes,
  ...starwatchRecipes,
  ...logisticsRecipes,
  ...signalRecipes,
  ...railRecipes,
  ...sailingRecipes,
  ...florabindingRecipes,
  ...brewingRecipes,
  ...ritualRecipes,
  ...gearRecipes,
  ...magicGearRecipes,
  ...aspectryRecipes,
  ...infusionRecipes,
  ...worksRecipes,
  ...skyRecipes,
  ...eddyRecipes,
  ...roostRecipes,
] as const;
