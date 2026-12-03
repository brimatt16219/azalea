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

/** Small plants: anything breaks them, quickly. */
const plant = (drops: { rolls: { item: string; min: number; max: number; chance: number }[] }) => ({
  hardness: 0.2,
  tool: "any" as const,
  minTier: 0,
  drops,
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
  defineTileEntity({
    id: "te.azalea_bud",
    name: "te.azalea_bud.name",
    footprint: [1, 1],
    blocksMovement: true,
    components: [],
    sprite: "te.azalea_bud.idle",
    tags: [],
  }),
] as const;
