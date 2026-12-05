import { defineTileEntity } from "../define";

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
const plant = (drops: { rolls: { item: string; min: number; max: number; chance: number }[] }) => ({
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
    components: [{ kind: "container", slots: 18 }],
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
          ...Object.fromEntries(
            FLOWERS.flatMap((name) => [
              [`item.${name}_seeds`, 1],
              [`item.${name}`, 2],
            ]),
          ),
        },
        threshold: 8,
        timeSec: 10,
        output: { item: "item.dirt", count: 1 },
      },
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
        ],
      }),
      xp: { skill: "skill.foraging", amount: 1 },
    },
    components: [],
    sprite: "te.tall_grass.idle",
    tags: ["plant"],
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
    components: [{ kind: "bed" }],
    sprite: "te.bed.idle",
    tags: [],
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
    id: "te.azalea_bud",
    name: "te.azalea_bud.name",
    footprint: [1, 1],
    blocksMovement: true,
    // The lost and found basket (D-058): what would fade from the ground waits here.
    components: [{ kind: "container", slots: 27, lostAndFound: true }],
    sprite: "te.azalea_bud.idle",
    tags: [],
  }),
] as const;
