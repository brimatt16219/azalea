import { FLOWER_TYPES } from "./schema";

/**
 * Bees (docs/29-milestone-v0.8-spec.md, 5.3, D-275): seven genes of two
 * alleles each, with dominance, the sixteen species, their mutations and the
 * pure breeding rule the sim and the reachability check share.
 */

export const BEE_GENES = [
  "species",
  "speed",
  "lifespan",
  "flower",
  "tolerance",
  "nocturnal",
  "rainproof",
] as const;
export type BeeGene = (typeof BEE_GENES)[number];

/** A bee's two alleles per gene. */
export type BeeGenes = { readonly [gene in BeeGene]: readonly [string, string] };

export const BEE_SPEEDS = { slowest: 0.6, slow: 0.8, normal: 1, fast: 1.3, fastest: 1.6 } as const;
export const BEE_LIFESPANS = { short: 20, normal: 40, long: 70 } as const;
export const BEE_TOLERANCES = { none: 0, one: 1, two: 2, both: 3 } as const;

/** The climates in their order: a tolerance of n steps reaches n climates either way. */
export const CLIMATES = ["cold", "temperate", "warm", "stormy"] as const;
export type Climate = (typeof CLIMATES)[number];

/** Each sky region's climate (5.3). */
export const REGION_CLIMATE: Readonly<Record<string, Climate>> = {
  "region.home_skies": "temperate",
  "region.trade_winds": "warm",
  "region.shallows": "cold",
  "region.storm_belt": "stormy",
};

/** The dominant allele of each gene but species (a species says its own). */
const DOMINANT: { readonly [gene in Exclude<BeeGene, "species">]: readonly string[] } = {
  speed: ["normal"],
  lifespan: ["short"],
  // Every type is dominant over `any`.
  flower: [...FLOWER_TYPES],
  tolerance: ["none"],
  nocturnal: ["no"],
  rainproof: ["no"],
};

export interface BeeSpecies {
  readonly id: string;
  readonly name: string;
  /** Wild species come from a hive; the rest are bred (5.3). */
  readonly wild: boolean;
  readonly dominant: boolean;
  readonly climate: Climate;
  /** The other genes a pure bee of this species carries. */
  readonly speed: keyof typeof BEE_SPEEDS;
  readonly lifespan: keyof typeof BEE_LIFESPANS;
  readonly flower: (typeof FLOWER_TYPES)[number] | "any";
  readonly tolerance: keyof typeof BEE_TOLERANCES;
  readonly nocturnal?: boolean;
  readonly rainproof?: boolean;
  /** What a comb gives beside its honey and wax, one a comb. */
  readonly product?: string;
  /** Honey a comb gives (1 unless said). */
  readonly honey?: number;
}

const bee = (
  name: string,
  rest: Omit<BeeSpecies, "id" | "name" | "wild" | "dominant"> & {
    wild?: boolean;
    dominant?: boolean;
  },
): BeeSpecies => ({ id: `bee.${name}`, name, wild: false, dominant: true, ...rest });

/** The sixteen species (5.3, D-287). */
export const BEE_SPECIES: readonly BeeSpecies[] = [
  // Wild, each from its own hive.
  bee("meadow", {
    wild: true,
    climate: "temperate",
    speed: "slow",
    lifespan: "short",
    flower: "solar",
    tolerance: "none",
  }),
  bee("forest", {
    wild: true,
    climate: "temperate",
    speed: "slow",
    lifespan: "normal",
    flower: "grove",
    tolerance: "none",
    product: "item.twig",
  }),
  bee("rocky", {
    wild: true,
    dominant: false,
    climate: "temperate",
    speed: "slowest",
    lifespan: "normal",
    flower: "any",
    tolerance: "one",
    product: "item.gravel",
  }),
  bee("sandy", {
    wild: true,
    climate: "warm",
    speed: "slow",
    lifespan: "short",
    flower: "blaze",
    tolerance: "one",
    product: "item.sand",
  }),
  bee("frost", {
    wild: true,
    climate: "cold",
    speed: "slow",
    lifespan: "normal",
    flower: "frost",
    tolerance: "one",
    product: "item.frost_crystal",
  }),
  bee("ember", {
    wild: true,
    climate: "stormy",
    speed: "normal",
    lifespan: "short",
    flower: "blaze",
    tolerance: "two",
    product: "item.charcoal",
  }),
  bee("tidal", {
    wild: true,
    climate: "temperate",
    speed: "slow",
    lifespan: "normal",
    flower: "tide",
    tolerance: "none",
    rainproof: true,
  }),
  // Bred.
  bee("common", {
    climate: "temperate",
    speed: "normal",
    lifespan: "short",
    flower: "any",
    tolerance: "none",
  }),
  bee("cultivated", {
    climate: "temperate",
    speed: "fast",
    lifespan: "short",
    flower: "any",
    tolerance: "none",
    honey: 2,
  }),
  bee("diligent", {
    dominant: false,
    climate: "temperate",
    speed: "normal",
    lifespan: "normal",
    flower: "any",
    tolerance: "one",
    honey: 2,
  }),
  bee("blossom", {
    climate: "temperate",
    speed: "normal",
    lifespan: "normal",
    flower: "fairy",
    tolerance: "none",
    product: "item.poppy",
  }),
  bee("glow", {
    dominant: false,
    climate: "temperate",
    speed: "slow",
    lifespan: "normal",
    flower: "lunar",
    tolerance: "one",
    nocturnal: true,
    product: "item.glow_moss",
  }),
  bee("copper", {
    climate: "temperate",
    speed: "slow",
    lifespan: "normal",
    flower: "any",
    tolerance: "none",
    product: "item.copper_flake",
  }),
  bee("tin", {
    climate: "temperate",
    speed: "slow",
    lifespan: "normal",
    flower: "any",
    tolerance: "none",
    product: "item.tin_flake",
  }),
  // Tolerant of two climates, so an iron queen works in the Storm Belt, where
  // the skysilver bee is bred (D-313).
  bee("iron", {
    dominant: false,
    climate: "temperate",
    speed: "slowest",
    lifespan: "normal",
    flower: "any",
    tolerance: "two",
    product: "item.iron_flake",
  }),
  bee("skysilver", {
    dominant: false,
    climate: "stormy",
    speed: "slowest",
    lifespan: "long",
    flower: "storm",
    tolerance: "two",
    product: "item.skysilver_flake",
  }),
];

export interface BeeMutation {
  readonly a: string;
  readonly b: string;
  readonly result: string;
  readonly chance: number;
  /** Only with the apiary's zone in this region (the skysilver bee, 5.3). */
  readonly region?: string;
}

/** The bred species and the pairs they come from (5.3). */
export const BEE_MUTATIONS: readonly BeeMutation[] = [
  { a: "bee.meadow", b: "bee.forest", result: "bee.common", chance: 0.15 },
  { a: "bee.common", b: "bee.meadow", result: "bee.cultivated", chance: 0.12 },
  { a: "bee.cultivated", b: "bee.common", result: "bee.diligent", chance: 0.1 },
  { a: "bee.cultivated", b: "bee.tidal", result: "bee.blossom", chance: 0.1 },
  { a: "bee.diligent", b: "bee.ember", result: "bee.glow", chance: 0.08 },
  { a: "bee.rocky", b: "bee.cultivated", result: "bee.copper", chance: 0.1 },
  { a: "bee.rocky", b: "bee.sandy", result: "bee.tin", chance: 0.1 },
  { a: "bee.copper", b: "bee.diligent", result: "bee.iron", chance: 0.08 },
  {
    a: "bee.iron",
    b: "bee.frost",
    result: "bee.skysilver",
    chance: 0.05,
    region: "region.storm_belt",
  },
];

/** Where each wild species' hive appears: home, or an island (5.3). */
export const WILD_HIVES: Readonly<Record<string, string>> = {
  "bee.meadow": "home",
  "bee.forest": "island.mushroom_hollow",
  "bee.rocky": "island.ancient_ruins",
  "bee.sandy": "island.dune_atoll",
  "bee.frost": "island.frost_spire",
  "bee.ember": "island.ember_crag",
  // On the Overgrown Ark's hold pond (v0.8, 5.15).
  "bee.tidal": "island.overgrown_ark",
};

export const beeSpecies = (id: string): BeeSpecies | undefined =>
  BEE_SPECIES.find((one) => one.id === id);

/** A pure bee of a species: both alleles of every gene its own. */
export function pureBee(species: BeeSpecies): BeeGenes {
  const pair = (value: string) => [value, value] as const;
  return {
    species: pair(species.id),
    speed: pair(species.speed),
    lifespan: pair(species.lifespan),
    flower: pair(species.flower),
    tolerance: pair(species.tolerance),
    nocturnal: pair(species.nocturnal ? "yes" : "no"),
    rainproof: pair(species.rainproof ? "yes" : "no"),
  };
}

/** The allele that shows: the dominant one, or the first when both or neither are. */
export function activeAllele(genes: BeeGenes, gene: BeeGene): string {
  const [a, b] = genes[gene];
  const strong =
    gene === "species"
      ? (id: string) => beeSpecies(id)?.dominant !== false
      : (value: string) => DOMINANT[gene].includes(value);
  return strong(a) || !strong(b) ? a : b;
}

/** The numbers a bee works by, from its active alleles. */
export function beeTraits(genes: BeeGenes) {
  const active = (gene: BeeGene) => activeAllele(genes, gene);
  return {
    species: active("species"),
    speed: BEE_SPEEDS[active("speed") as keyof typeof BEE_SPEEDS] ?? 1,
    lifespan: BEE_LIFESPANS[active("lifespan") as keyof typeof BEE_LIFESPANS] ?? 20,
    flower: active("flower"),
    tolerance: BEE_TOLERANCES[active("tolerance") as keyof typeof BEE_TOLERANCES] ?? 0,
    nocturnal: active("nocturnal") === "yes",
    rainproof: active("rainproof") === "yes",
  };
}

/** True when a bee of this climate and tolerance can work in a region's climate. */
export function suitsClimate(own: Climate, tolerance: number, here: Climate): boolean {
  return Math.abs(CLIMATES.indexOf(own) - CLIMATES.indexOf(here)) <= tolerance;
}

/** What `breedBees` rolls with: a source of numbers in [0, 1). */
export interface BeeDice {
  next(): number;
}

/**
 * One offspring of a queen and her mate (5.3): one allele per gene from each,
 * then each mutation of the two species that holds may turn it (both of its
 * species and tolerance alleles), at its chance times `mutationMul`. A result
 * that `sure` names turns it whatever the roll, which is still taken, so no
 * other roll moves (the pity of D-313). `tried` names the mutation that could
 * have turned it and did not.
 */
export function breedBees(
  queen: BeeGenes,
  mate: BeeGenes,
  dice: BeeDice,
  options: {
    region?: string | undefined;
    mutationMul?: number;
    sure?: (result: string) => boolean;
  } = {},
): { genes: BeeGenes; mutated: boolean; tried?: string } {
  const child = {} as Record<BeeGene, readonly [string, string]>;
  for (const gene of BEE_GENES) {
    const fromQueen = queen[gene][dice.next() < 0.5 ? 0 : 1];
    const fromMate = mate[gene][dice.next() < 0.5 ? 0 : 1];
    child[gene] = [fromQueen, fromMate];
  }
  let mutated = false;
  let tried: string | undefined;
  const a = activeAllele(queen, "species");
  const b = activeAllele(mate, "species");
  for (const mutation of BEE_MUTATIONS) {
    const pair = (mutation.a === a && mutation.b === b) || (mutation.a === b && mutation.b === a);
    if (!pair || (mutation.region !== undefined && mutation.region !== options.region)) continue;
    const rolled = dice.next() < mutation.chance * (options.mutationMul ?? 1);
    if (rolled || options.sure?.(mutation.result)) {
      const result = beeSpecies(mutation.result);
      if (result) {
        const pure = pureBee(result);
        // The mutation brings its species and the climates it bears (D-313); the
        // other genes stay as rolled.
        child.species = pure.species;
        child.tolerance = pure.tolerance;
        mutated = true;
      }
      break;
    }
    tried = mutation.result;
  }
  return { genes: child, mutated, ...(tried && !mutated ? { tried } : {}) };
}
