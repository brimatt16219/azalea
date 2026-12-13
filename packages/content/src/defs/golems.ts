import { defineItem, defineRecipe, defineTileEntity, defineWeapon } from "../define";
import type { WeaponDef } from "../schema";

/**
 * Golems (docs/30-milestone-v0.9-spec.md 5.5 and 6.5, D-329, D-362): a body
 * and a core set on a bench. The body sets speed, carry, reach and the jobs
 * it may take; the core names the job and the power it runs on (Nectar,
 * Vitality or Starlight). Field flags mark where it works, and its screen
 * picks the chests it takes from and puts into.
 */

export const GOLEM_JOBS = [
  "harvest",
  "plant",
  "water",
  "chop",
  "feed",
  "carry",
  "craft",
  "build",
  "guard",
] as const;
export type GolemJob = (typeof GOLEM_JOBS)[number];

/** The farm jobs every body may take (5.5). */
const FARM: readonly GolemJob[] = ["harvest", "plant", "water", "chop", "feed", "carry"];

export const GOLEM_POWERS = ["nectar", "vitality", "starlight"] as const;
export type GolemPower = (typeof GOLEM_POWERS)[number];

export interface GolemBody {
  readonly name: string;
  /** Tiles a second. */
  readonly speed: number;
  /** Stacks it carries: one more than the spec's table, since a harvest gives two (D-362). */
  readonly carry: number;
  /** Tiles round a field flag it works. */
  readonly reach: number;
  readonly jobs: readonly GolemJob[];
  /** What a body is made of, at the workbench. */
  readonly inputs: readonly (readonly [string, number])[];
  /** The ramp its body item is swapped onto. */
  readonly look: string;
}

/** The six bodies (5.5). */
export const GOLEM_BODIES: readonly GolemBody[] = [
  {
    name: "clay",
    speed: 2.0,
    carry: 2,
    reach: 6,
    jobs: FARM,
    inputs: [["item.clay", 12]],
    look: "clay",
  },
  {
    name: "wood",
    speed: 2.4,
    carry: 2,
    reach: 6,
    jobs: FARM,
    inputs: [["item.heartwood_planks", 12]],
    look: "wood",
  },
  {
    name: "copper",
    speed: 2.6,
    carry: 3,
    reach: 8,
    jobs: [...FARM, "craft", "guard"],
    inputs: [["item.copper_ingot", 8]],
    look: "copper",
  },
  {
    name: "iron",
    speed: 2.8,
    carry: 4,
    reach: 10,
    jobs: [...FARM, "craft", "guard", "build"],
    inputs: [["item.iron_ingot", 8]],
    look: "iron",
  },
  {
    name: "livingstone",
    speed: 3.0,
    carry: 4,
    reach: 12,
    jobs: GOLEM_JOBS,
    inputs: [["item.livingstone", 16]],
    look: "livingstone",
  },
  {
    name: "thaumium",
    speed: 3.4,
    carry: 5,
    reach: 14,
    jobs: GOLEM_JOBS,
    inputs: [["item.thaumium_ingot", 6]],
    look: "thaumium",
  },
];

export const golemBody = (name: string): GolemBody | undefined =>
  GOLEM_BODIES.find((one) => one.name === name);

/** A body item's id, and the body an item is. */
export const bodyItem = (body: string) => `item.golem_body_${body}`;
export const bodyOfItem = (item: string): GolemBody | undefined =>
  item.startsWith("item.golem_body_")
    ? golemBody(item.slice("item.golem_body_".length))
    : undefined;

/** A core item's id, and the job and power a core item names. */
export const coreItem = (job: GolemJob, power: GolemPower) => `item.golem_core_${job}_${power}`;
export function coreOfItem(item: string): { job: GolemJob; power: GolemPower } | undefined {
  const match = /^item\.golem_core_([a-z]+)_([a-z]+)$/.exec(item);
  const job = GOLEM_JOBS.find((one) => one === match?.[1]);
  const power = GOLEM_POWERS.find((one) => one === match?.[2]);
  return job && power ? { job, power } : undefined;
}

/**
 * A program card's steps (call 37, D-363): up to 6, run in a loop. Each may
 * wait on a condition: a signal beside its golem's bench above 0, or fewer
 * of an item than a number in its put chests (a stock kept topped up).
 */
export type ProgramIf =
  | { readonly kind: "signal" }
  | { readonly kind: "count"; readonly item: string; readonly below: number };
export type ProgramStep = { readonly if?: ProgramIf | undefined } & (
  | { readonly op: "go"; readonly flag: number }
  | { readonly op: "take"; readonly item: string; readonly count: number }
  | { readonly op: "put" }
  | { readonly op: "job" }
  | { readonly op: "wait"; readonly sec: number }
);
export const PROGRAM_OPS = ["go", "take", "put", "job", "wait"] as const;
/** The most steps a card holds. */
export const PROGRAM_STEPS = 6;

/** The weapon a guard golem fights with beside its builder (5.5): a heavy slam. */
export const GOLEM_WEAPON = "weapon.golem_slam" as const;

/** What each core asks besides its rock crystal, a token of its job. */
const JOB_TOKEN: Record<GolemJob, readonly [string, number]> = {
  harvest: ["item.turnip", 4],
  plant: ["item.turnip_seeds", 4],
  water: ["item.clay", 4],
  chop: ["item.heartwood_log", 4],
  feed: ["item.hay", 4],
  carry: ["item.heartwood_planks", 8],
  craft: ["item.copper_ingot", 2],
  build: ["item.cobblestone", 16],
  guard: ["item.iron_ingot", 2],
};

/** How much of its power each core costs where it is made. */
const CORE_COST = 400;

const tagged = (...tags: string[]): string[] => tags;
const CANOPY = { flag: "bloom.3" } as const;

export const golemEntities = [
  // A golem's bench (5.5): its home, where it is built and sleeps.
  defineTileEntity({
    id: "te.golem_bench",
    name: "te.golem_bench.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [{ item: "item.golem_bench", min: 1, max: 1, chance: 1 }] },
    },
    // Its socket glows softly (D-242).
    components: [{ kind: "light", value: 1, color: "glow" }],
    sprite: "te.golem_bench",
    tags: tagged("magic", "golem_bench"),
  }),
  // A field flag (5.5): a golem works the cells round it, out to its body's reach.
  defineTileEntity({
    id: "te.field_flag",
    name: "te.field_flag.name",
    footprint: [1, 1],
    blocksMovement: false,
    walkThrough: true,
    breakable: {
      hardness: 0,
      tool: "any",
      minTier: 0,
      drops: { rolls: [{ item: "item.field_flag", min: 1, max: 1, chance: 1 }] },
    },
    components: [],
    sprite: "te.field_flag",
    tags: tagged("golem_flag"),
  }),
];

export const golemWeapons: readonly (WeaponDef & { readonly id: typeof GOLEM_WEAPON })[] = [
  defineWeapon({
    id: GOLEM_WEAPON,
    name: "weapon.golem_slam.name",
    description: "weapon.golem_slam.desc",
    class: "sword",
    attacks: [{ pattern: "aura", power: 1.2, range: 1.5, cooldownSec: 1.4, radius: 1.5 }],
  }),
];

export const golemItems = [
  defineItem({
    id: "item.program_card",
    name: "item.program_card.name",
    description: "item.program_card.desc",
    sprite: "item.program_card",
    maxStack: 1,
    tags: tagged("program_card"),
  }),
  defineItem({
    id: "item.golem_bench",
    name: "item.golem_bench.name",
    description: "item.golem_bench.desc",
    sprite: "te.golem_bench",
    maxStack: 8,
    tags: tagged("magic"),
    places: "te.golem_bench",
  }),
  defineItem({
    id: "item.field_flag",
    name: "item.field_flag.name",
    description: "item.field_flag.desc",
    sprite: "te.field_flag",
    maxStack: 16,
    tags: tagged("golem_flag"),
    places: "te.field_flag",
  }),
  ...GOLEM_BODIES.map((body) =>
    defineItem({
      id: bodyItem(body.name),
      name: `item.golem_body_${body.name}.name`,
      description: "item.golem_body.desc",
      sprite: `item.golem_body@${body.look}`,
      maxStack: 4,
      tags: tagged("golem_body"),
    }),
  ),
  ...GOLEM_JOBS.flatMap((job) =>
    GOLEM_POWERS.map((power) =>
      defineItem({
        id: coreItem(job, power),
        name: `item.golem_core_${job}.name`,
        description: `item.golem_core.${power}.desc`,
        sprite: `item.golem_core@${power}`,
        maxStack: 4,
        tags: tagged("golem_core", "magic"),
      }),
    ),
  ),
];

export const golemRecipes = [
  defineRecipe({
    id: "recipe.golem_bench",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.heartwood_planks" }, count: 6 },
      { ref: { item: "item.copper_ingot" }, count: 2 },
    ],
    outputs: [{ item: "item.golem_bench", count: 1 }],
    timeSec: 3,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.field_flag",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.twig" }, count: 2 },
      { ref: { item: "item.linen" }, count: 1 },
    ],
    outputs: [{ item: "item.field_flag", count: 2 }],
    timeSec: 1,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.program_card",
    station: "station.workbench",
    inputs: [
      { ref: { item: "item.paper" }, count: 1 },
      { ref: { item: "item.copper_ingot" }, count: 1 },
    ],
    outputs: [{ item: "item.program_card", count: 1 }],
    timeSec: 1,
    requires: CANOPY,
  }),
  ...GOLEM_BODIES.map((body) =>
    defineRecipe({
      id: `recipe.golem_body_${body.name}`,
      station: "station.workbench",
      inputs: [
        ...body.inputs.map(([item, count]) => ({ ref: { item }, count })),
        { ref: { item: "item.rock_crystal" }, count: 1 },
      ],
      outputs: [{ item: bodyItem(body.name), count: 1 }],
      timeSec: 4,
      requires: CANOPY,
    }),
  ),
  ...GOLEM_JOBS.flatMap((job) => {
    const [token, count] = JOB_TOKEN[job];
    const inputs = [
      { ref: { item: "item.rock_crystal" }, count: 1 },
      { ref: { item: token }, count },
    ];
    const made = (power: GolemPower) => ({
      outputs: [{ item: coreItem(job, power), count: 1 }],
      timeSec: 4,
      requires: CANOPY,
      inputs,
    });
    return [
      defineRecipe({
        id: `recipe.golem_core_${job}_nectar`,
        station: "station.nectar_pool",
        nectar: CORE_COST,
        ...made("nectar"),
      }),
      defineRecipe({
        id: `recipe.golem_core_${job}_vitality`,
        station: "station.font",
        font: { vt: CORE_COST, tier: 1 },
        ...made("vitality"),
      }),
      defineRecipe({
        id: `recipe.golem_core_${job}_starlight`,
        station: "station.starlight_altar",
        starlight: CORE_COST,
        ...made("starlight"),
      }),
    ];
  }),
];
