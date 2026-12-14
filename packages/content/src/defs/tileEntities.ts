import { decorTileEntities } from "./decor";
import { districtTileEntities } from "./districts";
import { workshopTileEntities } from "./workshops";
import { museumTileEntities } from "./museum";
import { artisanTileEntities } from "./artisan";
import { beeEntities } from "./bees";
import { heartcraftEntities } from "./heartcraft";
import { stargazingEntities } from "./stargazing";
import { nightSkyEntities } from "./nightRituals";
import { spellEntities } from "./spells";
import { golemEntities } from "./golems";
import { familiarEntities } from "./familiars";
import { starlightEntities } from "./starlight";
import { riteEntities } from "./rites";
import { resourceEntities, resourceItems } from "./resourceCrops";
import { geneticsEntities, geneticsItems } from "./genetics";
import { magicGearTileEntities } from "./magicGear";
import { gearTileEntities } from "./gear";
import { craftsTileEntities } from "./crafts";
import { townTileEntities } from "./town";
import { kitchenTileEntities } from "./kitchen";
import { homeTileEntities } from "./home";
import { ranchTileEntities } from "./ranch";
import { watersTileEntities } from "./waters";
import { balance } from "../balance";
import { defineTileEntity } from "../define";
import { FIELD_CROPS, FRUITS, MUSHROOMS, fieldsTileEntities } from "./fields";
import { forgeTileEntities } from "./forge";
import { dungeonTileEntities } from "./dungeons";
import { mosswoodTileEntities } from "./mosswood";
import { ruinsTileEntities } from "./ancientRuins";
import { emberTileEntities } from "./emberCrag";
import { roostTileEntities } from "./galeRoost";
import { frostTileEntities } from "./frostSpire";
import { treasureTileEntities } from "./treasure";
import { duneTileEntities } from "./duneAtoll";
import { hollowTileEntities } from "./mushroomHollow";
import { festivalTileEntities } from "./festivals";
import { foundryTileEntities } from "./foundry";
import { torqueTileEntities } from "./torque";
import { sparkTileEntities } from "./spark";
import { florabindingTileEntities, WILDFLOWER_NAMES } from "./florabinding";
import { brewingTileEntities } from "./brewing";
import { ritualTileEntities } from "./rituals";
import { aspectryTileEntities } from "./aspectry";
import { bigWorksTileEntities } from "./bigWorks";
import { foundryPieces } from "./silentFoundry";
import { reachPieces } from "./wisteriaReach";
import { arkPieces } from "./overgrownArk";
import { starwatchPieces } from "./starwatch";
import { sparkMachineTileEntities } from "./sparkMachines";
import { logisticsTileEntities } from "./logistics";
import { signalTileEntities } from "./signals";
import { railTileEntities } from "./rails";
import { sailingTileEntities } from "./sailing";
import { islandCropEntities, islandCropItems } from "./islandCrops";
import type { LootTable } from "../schema";
import { worksTileEntities } from "./works";
import { skyTileEntities } from "./sky";
import { eddyTileEntities } from "./eddy";

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });

/** Furniture-like things: an axe is the right tool, and they give themselves back. */
const furniture = (item: string, requiresEmpty = false) => ({
  hardness: 1,
  tool: "axe" as const,
  minTier: 0,
  drops: one(item),
  ...(requiresEmpty ? { requiresEmpty: true } : {}),
});

/** Things of stone and clay: a pickaxe is the right tool, and they give themselves back. */
const stonework = (item: string, requiresEmpty = false) => ({
  ...furniture(item, requiresEmpty),
  hardness: 1.5,
  tool: "pickaxe" as const,
});

/** Small lights: anything picks them up, at once. */
const light = (item: string) => ({
  hardness: 0.2,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

/** Small plants: anything breaks them, quickly. */
const plant = (drops: LootTable) => ({
  hardness: 0.2,
  tool: "any" as const,
  minTier: 0,
  drops,
});

/** The six wildflowers (5.4). */
const FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"] as const;

/** A crop on farmland, like the turnip: a look for every stage, and a mark when it is thirsty. */
function crop<const Name extends string>(name: Name, stages: 3 | 4, needsWater: boolean) {
  const looks: Record<string, string> = {};
  for (let stage = 2; stage <= stages; stage++)
    looks[`stage${stage}`] = `crop.${name}.stage${stage}`;
  if (needsWater) looks["thirsty"] = "te.thirsty_mark";
  return defineTileEntity({
    id: `te.crop_${name}`,
    name: `te.crop_${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["farmland"],
    // What it gives depends on how grown it is, so the drops come from the species.
    breakable: plant({ rolls: [] }),
    components: [{ kind: "growable", species: `species.${name}` }],
    sprite: `crop.${name}.stage1`,
    looks,
    tags: ["plant", "crop"],
  });
}

/** The sapling of a resource tree (5.2). It also takes root in sand. */
const graftedSapling = <const Name extends string>(name: Name) =>
  defineTileEntity({
    id: `te.sapling_${name}`,
    name: `te.sapling_${name}.name`,
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["soil", "sand"],
    breakable: plant(one(`item.sapling_${name}`)),
    components: [{ kind: "growable", species: `species.${name}` }],
    sprite: `te.sapling_${name}.idle`,
    tags: ["plant"],
  });

/** What drifts by on the wind (5.7). A net takes one of these each time it catches. */
const DRIFT = {
  entries: (
    [
      ["twig", 30],
      ["fiber", 20],
      ["leaves", 15],
      ["pebble", 10],
      // "A random seed", 12 in all.
      ["turnip_seeds", 2],
      ["carrot_seeds", 2],
      ["flax_seeds", 2],
      ["daisy_seeds", 2],
      ["clover_seeds", 2],
      ["poppy_seeds", 1],
      ["marigold_seeds", 1],
      ["sapling", 4],
      ["rope", 3],
      ["bean_seeds", 3],
      ["bluebell_seeds", 2],
      ["mystery_pod", 1],
    ] as const
  ).map(([name, weight]) => ({ item: `item.${name}`, min: 1, max: 1, weight })),
};

/** A sky net (5.2): it wants an open side, and catches faster in wind and when it faces the current. */
const skyNet = <const Name extends string>(name: Name, everySec: number, slots: number) =>
  defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture(`item.${name}`, true),
    components: [
      {
        kind: "generator",
        table: DRIFT,
        everySec,
        xp: { skill: "skill.foraging", amount: 1 },
        boosts: [
          { weather: "weather.windy", factor: balance.drift.windyFactor },
          { facingCurrent: true, factor: balance.drift.facingFactor },
        ],
      },
      { kind: "container", slots },
    ],
    needsOpenSide: true,
    sprite: `te.${name}.empty`,
    looks: { full: `te.${name}.full` },
    tags: ["net"],
  });

/** v0.1 tile entities (docs/20-milestone-v0.1-spec.md, 5.2). */
export const tileEntities = [
  defineTileEntity({
    id: "te.workbench",
    name: "te.workbench.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.workbench"),
    components: [{ kind: "processor", station: "station.workbench" }],
    sprite: "te.workbench.idle",
    tags: [],
  }),
  defineTileEntity({
    id: "te.wood_chest",
    name: "te.wood_chest.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.wood_chest", true),
    components: [{ kind: "container", slots: balance.storage.chestWood }],
    sprite: "te.wood_chest.closed",
    looks: { open: "te.wood_chest.open" },
    tags: [],
  }),
  defineTileEntity({
    id: "te.compost_barrel",
    name: "te.compost_barrel.name",
    footprint: [1, 1],
    blocksMovement: true,
    // Can be picked up once its finished dirt has been taken. Half-made compost is lost.
    breakable: furniture("item.compost_barrel", true),
    components: [
      {
        kind: "accumulator",
        values: {
          "item.leaves": 1,
          "item.twig": 1,
          "item.fiber": 1,
          "item.turnip_seeds": 1,
          "item.sapling": 2,
          "item.turnip": 2,
          // The garden (5.3): seeds are worth 1, what grew from them 2.
          "item.carrot_seeds": 1,
          "item.bean_seeds": 1,
          "item.flax_seeds": 1,
          "item.carrot": 2,
          "item.potato": 2,
          "item.bean": 2,
          // The Fields (v0.3): the same, and fruit and mushrooms are worth 2.
          ...Object.fromEntries(
            FIELD_CROPS.flatMap((name) => [
              [`item.${name}_seeds`, 1],
              [`item.${name}`, 2],
            ]),
          ),
          ...Object.fromEntries([...FRUITS, ...MUSHROOMS].map((name) => [`item.${name}`, 2])),
          ...Object.fromEntries(
            FLOWERS.flatMap((name) => [
              [`item.${name}_seeds`, 1],
              [`item.${name}`, 2],
            ]),
          ),
          // The four wildflowers of v0.7 (D-248).
          ...Object.fromEntries(
            WILDFLOWER_NAMES.flatMap((name) => [
              [`item.${name}_seeds`, 1],
              [`item.${name}`, 2],
            ]),
          ),
          // The islands' crops and flowers (v0.5, D-191).
          ...Object.fromEntries(
            islandCropItems.map((item) => [item.id, item.tags.includes("seed") ? 1 : 2]),
          ),
          // The crossed crops and flowers (v0.8, 5.1).
          ...Object.fromEntries(
            [...geneticsItems, ...resourceItems]
              .filter((item) => item.tags.includes("seed") || item.tags.includes("flower"))
              .map((item) => [item.id, item.tags.includes("seed") ? 1 : 2]),
          ),
        },
        threshold: 8,
        timeSec: 10,
        output: { item: "item.dirt", count: 1 },
      },
      // A compost worm moves in here and halves the wait (5.2).
      { kind: "helperSlot", accepts: ["item.compost_worm"] },
    ],
    sprite: "te.compost_barrel.empty",
    looks: {
      filling: "te.compost_barrel.filling",
      working: "te.compost_barrel.working",
      ready: "te.compost_barrel.ready",
    },
    tags: [],
  }),
  defineTileEntity({
    id: "te.sapling",
    name: "te.sapling.name",
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["soil"],
    breakable: plant(one("item.sapling")),
    components: [{ kind: "growable", species: "species.heartwood" }],
    sprite: "te.sapling.idle",
    tags: ["plant"],
  }),
  defineTileEntity({
    id: "te.tall_grass",
    name: "te.tall_grass.name",
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["grass"],
    breakable: {
      ...plant({
        rolls: [
          { item: "item.fiber", min: 1, max: 1, chance: 0.6 },
          { item: "item.turnip_seeds", min: 1, max: 1, chance: 0.15 },
          { item: "item.flax_seeds", min: 1, max: 1, chance: 0.05 },
          // Hay for the barn (5.9).
          { item: "item.hay", min: 1, max: 1, chance: balance.animals.hayFromGrass },
          // Dew bugs come out in the rain.
          {
            item: "item.dew_bug",
            min: 1,
            max: 1,
            chance: 0.02,
            requires: { weather: "weather.rain" },
          },
        ],
      }),
      xp: { skill: "skill.foraging", amount: 1 },
    },
    components: [],
    sprite: "te.tall_grass.idle",
    // A sickle cuts it (spec 6.3).
    tags: ["plant", "cut"],
  }),
  defineTileEntity({
    id: "te.crop_turnip",
    name: "te.crop_turnip.name",
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["farmland"],
    // What it gives depends on how grown it is, so the drops come from the species.
    breakable: plant({ rolls: [] }),
    components: [{ kind: "growable", species: "species.turnip" }],
    sprite: "crop.turnip.stage1",
    looks: {
      stage2: "crop.turnip.stage2",
      stage3: "crop.turnip.stage3",
      stage4: "crop.turnip.stage4",
      thirsty: "te.thirsty_mark",
    },
    tags: ["plant", "crop"],
  }),
  // v0.2 stage B (docs/23-milestone-v0.2-spec.md, 5.2).
  defineTileEntity({
    id: "te.sieve",
    name: "te.sieve.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.sieve", true),
    components: [
      { kind: "processor", station: "station.sieve" },
      // The mesh sits in the sieve, so anyone can use it.
      { kind: "container", slots: 1, filter: ["mesh"] },
    ],
    sprite: "te.sieve.idle",
    // Two frames of the tray shaking.
    looks: { working: "te.sieve.working" },
    tags: [],
  }),
  // Water and fire. These are machines (D-056): they work by themselves once
  // they hold what a recipe needs.
  defineTileEntity({
    id: "te.rain_barrel",
    name: "te.rain_barrel.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.rain_barrel", true),
    components: [
      {
        kind: "tank",
        capacityMb: 4000,
        accepts: ["fluid.water"],
        rain: { fluid: "fluid.water", mbPerMin: 1000 },
      },
      { kind: "processor", station: "station.barrel", auto: { inSlots: 1, outSlots: 1 } },
      // A dew bug lives on the rim and tops it up each morning.
      { kind: "helperSlot", accepts: ["item.dew_bug"] },
    ],
    sprite: "te.rain_barrel.empty",
    looks: { low: "te.rain_barrel.low", half: "te.rain_barrel.half", full: "te.rain_barrel.full" },
    // A claybark tree likes water close by, and a barrel counts.
    tags: ["water"],
  }),
  defineTileEntity({
    id: "te.kiln",
    name: "te.kiln.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.kiln", true),
    components: [
      { kind: "processor", station: "station.kiln", auto: { inSlots: 2, outSlots: 1 } },
      { kind: "light", value: 2, color: "warm", when: "working" },
    ],
    sprite: "te.kiln.idle",
    looks: { working: "te.kiln.working", ready: "te.kiln.ready" },
    tags: [],
  }),
  defineTileEntity({
    id: "te.campfire",
    name: "te.campfire.name",
    footprint: [1, 1],
    // It does not wall anyone in: the rules nudge a player around it instead.
    blocksMovement: false,
    breakable: stonework("item.campfire"),
    components: [
      { kind: "heat", value: 1 },
      { kind: "light", value: 4, color: "warm" },
    ],
    sprite: "te.campfire.idle",
    tags: [],
  }),
  defineTileEntity({
    id: "te.crucible",
    name: "te.crucible.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.crucible", true),
    components: [
      {
        kind: "processor",
        station: "station.crucible",
        auto: { inSlots: 1, outSlots: 0 },
        needsHeat: 1,
      },
      { kind: "tank", capacityMb: 1000, accepts: ["fluid.magma"] },
    ],
    sprite: "te.crucible.empty",
    looks: { low: "te.crucible.low", half: "te.crucible.half", full: "te.crucible.full" },
    tags: [],
  }),
  defineTileEntity({
    id: "te.stone_spring",
    name: "te.stone_spring.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.stone_spring", true),
    components: [
      {
        kind: "generator",
        loot: one("item.cobblestone"),
        everySec: 20,
        xp: { skill: "skill.mining", amount: 2 },
      },
      // One slot, so it rests once it holds a full stack.
      { kind: "container", slots: 1, filter: ["stone"] },
    ],
    sprite: "te.stone_spring.idle",
    tags: [],
  }),
  defineTileEntity({
    id: "te.torch",
    name: "te.torch.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: light("item.torch"),
    components: [{ kind: "light", value: 3, color: "warm" }],
    sprite: "te.torch.idle",
    tags: [],
  }),
  defineTileEntity({
    id: "te.lantern",
    name: "te.lantern.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: light("item.lantern"),
    components: [{ kind: "light", value: 5, color: "warm" }],
    sprite: "te.lantern.idle",
    tags: [],
  }),
  // Closed, it is a wall. Opening it arrives with the shape rules.
  defineTileEntity({
    id: "te.door",
    name: "te.door.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.door"),
    components: [{ kind: "door" }],
    sprite: "te.door.closed",
    looks: { open: "te.door.open" },
    tags: [],
  }),
  // Lying down in it makes it yours: where you wake, and where a fall brings you back.
  defineTileEntity({
    id: "te.bed",
    name: "te.bed.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.bed"),
    components: [{ kind: "bed" }, { kind: "furniture", comfort: 2, set: "rustic" }],
    sprite: "te.bed.idle",
    tags: ["furniture", "set.rustic"],
  }),
  // A seat makes a room comfortable: one of the things a villager's home needs (6.11).
  defineTileEntity({
    id: "te.stool",
    name: "te.stool.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.stool"),
    components: [{ kind: "seat" }, { kind: "furniture", comfort: 1, set: "rustic" }],
    sprite: "te.stool.idle",
    tags: ["furniture", "set.rustic"],
  }),
  // v0.2 stage D, the garden (5.2).
  crop("carrot", 4, true),
  crop("potato", 4, true),
  crop("bean", 4, true),
  crop("flax", 3, false),
  ...FLOWERS.map((name) =>
    defineTileEntity({
      id: `te.flower_${name}`,
      name: `te.flower_${name}.name`,
      footprint: [1, 1],
      blocksMovement: false,
      placeOn: ["grass", "soil"],
      // Broken, it gives its seeds back. Picked in bloom, it stays and blooms again.
      breakable: plant(one(`item.${name}_seeds`)),
      components: [{ kind: "growable", species: `species.${name}` }],
      sprite: `crop.${name}.sprout`,
      looks: { bloom: `crop.${name}.bloom` },
      tags: ["plant", "decor"],
    }),
  ),
  defineTileEntity({
    id: "te.azalea",
    name: "te.azalea.name",
    footprint: [1, 1],
    blocksMovement: true,
    // Walked through, never around (issue #187): it is the island's heart, not a wall.
    walkThrough: true,
    // The lost and found basket (D-058): what would fade from the ground waits here.
    components: [{ kind: "container", slots: 27, lostAndFound: true }],
    // A closed bud. `ready` when a Bloom's capstone is done, then one more petal open per Bloom.
    sprite: "te.azalea.bud",
    looks: {
      ready: "te.azalea.ready",
      petal1: "te.azalea.petal1",
      petal2: "te.azalea.petal2",
      petal3: "te.azalea.petal3",
      petal4: "te.azalea.petal4",
      petal5: "te.azalea.petal5",
      // Canopy's first bud (v0.7, 6.10): the third petal with a bud beside it.
      bud1: "te.azalea.petal3_bud",
    },
    tags: [],
  }),
  // v0.2 stage D, the orchard and the sky (5.2).
  defineTileEntity({
    id: "te.grafting_bench",
    name: "te.grafting_bench.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: furniture("item.grafting_bench"),
    components: [{ kind: "processor", station: "station.grafting" }],
    sprite: "te.grafting_bench.idle",
    tags: [],
  }),
  graftedSapling("claybark"),
  graftedSapling("flintthorn"),
  graftedSapling("sandwillow"),
  skyNet("twine_net", 90, 6),
  skyNet("silk_net", 60, 9),
  defineTileEntity({
    id: "te.silk_moth",
    name: "te.silk_moth.name",
    footprint: [1, 1],
    blocksMovement: false,
    placeOn: ["leaves"],
    // Picked up, it is a cocoon again. Nothing ever happens to the moth.
    breakable: { ...plant(one("item.silk_moth_cocoon")), requiresEmpty: true },
    components: [
      { kind: "generator", loot: one("item.silk"), everySec: 300 },
      { kind: "container", slots: 1 },
      // It eats anything green. With nothing to eat it naps.
      { kind: "upkeep", food: "plant", secPerItem: 1200, maxSec: 3600 },
    ],
    sprite: "te.silk_moth.idle",
    looks: { napping: "te.silk_moth.napping" },
    tags: ["helper"],
  }),
  defineTileEntity({
    id: "te.bonsai_pot",
    name: "te.bonsai_pot.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: stonework("item.bonsai_pot", true),
    components: [{ kind: "planter", timeFactor: 1.5, yieldFactor: 0.5 }],
    sprite: "te.bonsai_pot.empty",
    looks: { growing: "te.bonsai_pot.growing", ready: "te.bonsai_pot.ready" },
    tags: [],
  }),
  // v0.3 stage A, the Forge.
  ...forgeTileEntities,
  ...foundryTileEntities,
  // v0.3 stage B, Fields in Season.
  ...fieldsTileEntities,
  ...kitchenTileEntities,
  ...watersTileEntities,
  ...craftsTileEntities,
  ...dungeonTileEntities,
  ...mosswoodTileEntities,
  ...hollowTileEntities,
  ...duneTileEntities,
  ...ruinsTileEntities,
  ...frostTileEntities,
  ...emberTileEntities,
  ...roostTileEntities,
  ...treasureTileEntities,
  ...festivalTileEntities,
  ...townTileEntities,
  // v0.4 stage E, Home.
  ...homeTileEntities,
  ...ranchTileEntities,
  ...torqueTileEntities,
  ...sparkTileEntities,
  ...bigWorksTileEntities,
  ...foundryPieces,
  ...reachPieces,
  ...arkPieces,
  ...starwatchPieces,
  ...sparkMachineTileEntities,
  ...logisticsTileEntities,
  ...signalTileEntities,
  ...railTileEntities,
  ...sailingTileEntities,
  ...islandCropEntities,
  ...geneticsEntities,
  ...heartcraftEntities,
  ...stargazingEntities,
  ...starlightEntities,
  ...nightSkyEntities,
  ...spellEntities,
  ...golemEntities,
  ...familiarEntities,
  ...riteEntities,
  ...resourceEntities,
  ...beeEntities,
  ...artisanTileEntities,
  ...districtTileEntities,
  ...workshopTileEntities,
  ...museumTileEntities,
  ...decorTileEntities,
  ...florabindingTileEntities,
  ...brewingTileEntities,
  ...ritualTileEntities,
  ...gearTileEntities,
  ...magicGearTileEntities,
  ...aspectryTileEntities,
  ...worksTileEntities,
  ...skyTileEntities,
  ...eddyTileEntities,
] as const;
