import { BEE_SPECIES, type BeeSpecies } from "./bees";
import type {
  CookRecipeDef,
  CreatureDef,
  FishDef,
  IslandDef,
  ItemDef,
  MutationDef,
  SpeciesDef,
} from "./schema";

/**
 * The codex and the museum (docs/29-milestone-v0.8-spec.md, 5.10, calls 39
 * and 40, D-308). Everything here is worked out from the other content, so a
 * new fish, relic or dish joins its section, its set and its wing with no
 * list to keep in step (rule 3).
 */

export const CODEX_SECTIONS = [
  "items",
  "crops",
  "fish",
  "bugs",
  "bees",
  "creatures",
  "relics",
  "dishes",
] as const;
export type CodexSection = (typeof CODEX_SECTIONS)[number];

export const MUSEUM_WINGS = ["garden", "fish", "bugs", "relics", "crafts"] as const;
export type MuseumWing = (typeof MUSEUM_WINGS)[number];

/** The codex section whose percent opens each wing's project (5.10). The garden opens with the museum. */
export const WING_SECTION: { readonly [wing in MuseumWing]: CodexSection } = {
  garden: "crops",
  fish: "fish",
  bugs: "bugs",
  relics: "relics",
  crafts: "items",
};

/** A set of the codex: found whole, it pays its character once (5.10). */
export interface CodexSet {
  readonly id: string;
  readonly section: CodexSection;
  /** The string naming it, `codex.set.<id>`. */
  readonly name: string;
  readonly entries: readonly string[];
  readonly pels: number;
}

/** A set of the museum: shown whole, it gives the world its reward (5.10). */
export interface MuseumSet {
  readonly id: string;
  readonly wing: MuseumWing;
  readonly name: string;
  readonly items: readonly string[];
  /** A modifier the world holds from then on. */
  readonly modifier?: string;
  /** Things put in the lost and found basket, once. */
  readonly reward?: { readonly item: string; readonly count: number };
}

export interface CollectionInput {
  readonly items: readonly ItemDef[];
  readonly species: readonly SpeciesDef[];
  readonly fish: readonly FishDef[];
  readonly creatures: readonly CreatureDef[];
  readonly cookRecipes: readonly CookRecipeDef[];
  readonly islands: readonly IslandDef[];
  readonly mutations: readonly MutationDef[];
  readonly bees?: readonly BeeSpecies[];
}

/** Tag groups of the items section, each a set (5.10). */
const ITEM_GROUPS = [
  "ore",
  "ingot",
  "wood",
  "stone",
  "essence",
  "comb",
  "artisan",
  "keepsake",
  "trophy",
  "rune",
  "creature_drop",
] as const;

/** Where a creature lives, by its first tag of these: a set each. */
const CREATURE_PLACES = [
  "meadow",
  "mosswood",
  "hollow",
  "dune",
  "ruins",
  "frost",
  "ember",
  "storm_reef",
  "machine",
  "spark",
  "reach",
] as const;

/** Creatures that are part of a room rather than someone to meet. */
const NOT_MET = new Set(["bramble"]);

/** Pels a codex set pays: a base and a little more for each thing in it. */
const SET_PELS = { base: 50, each: 10 } as const;

const SEASONS = ["spring", "summer", "autumn", "winter"] as const;

/** What a crop or flower is harvested for: its first roll that is not a seed. */
export function harvestItem(
  species: SpeciesDef,
  itemById: (id: string) => ItemDef | undefined,
): string | undefined {
  if (species.kind === "tree" || !("harvest" in species) || !species.harvest) return undefined;
  for (const roll of species.harvest.rolls) {
    const item = itemById(roll.item);
    if (item && !item.tags.includes("seed")) return item.id;
  }
  return undefined;
}

export interface Codex {
  readonly sections: { readonly [section in CodexSection]: readonly string[] };
  readonly sets: readonly CodexSet[];
  /** The section of every entry. */
  readonly sectionOf: ReadonlyMap<string, CodexSection>;
}

/** The codex: each section's entries and its sets (5.10). */
export function codexOf(input: CollectionInput): Codex {
  const byId = new Map(input.items.map((item) => [item.id, item]));
  const itemById = (id: string) => byId.get(id);
  const bees = input.bees ?? BEE_SPECIES;
  const sets: CodexSet[] = [];
  const set = (section: CodexSection, id: string, entries: readonly string[]) => {
    const unique = [...new Set(entries)];
    if (unique.length < 2) return;
    sets.push({
      id: `${section}.${id}`,
      section,
      name: `codex.set.${section}.${id}`,
      entries: unique,
      pels: SET_PELS.base + SET_PELS.each * unique.length,
    });
  };

  // Crops and flowers: what each is grown for, and each mutation seen on one.
  const grown = input.species.flatMap((species) => {
    const item = harvestItem(species, itemById);
    return item ? [{ species, item }] : [];
  });
  const crops = [
    ...new Set(grown.map((one) => one.item)),
    ...input.mutations.map((mutation) => mutation.id),
  ];
  for (const season of SEASONS) {
    set(
      "crops",
      season,
      grown
        .filter(
          (one) =>
            one.species.kind === "crop" &&
            "seasons" in one.species &&
            (one.species.seasons ?? []).includes(`season.${season}`),
        )
        .map((one) => one.item),
    );
  }
  set(
    "crops",
    "flowers",
    grown.filter((one) => one.species.kind === "flower").map((one) => one.item),
  );
  set(
    "crops",
    "mutations",
    input.mutations.map((mutation) => mutation.id),
  );

  // Fish, by where they bite.
  const fish = input.fish.map((one) => one.item);
  for (const [id, entries] of fishGroups(input.fish)) set("fish", id, entries);

  // Bugs (row 9b): every item tagged `bug`, by the season it is first named for.
  const bugs = input.items.filter((item) => item.tags.includes("bug")).map((item) => item.id);
  for (const season of SEASONS) {
    set(
      "bugs",
      season,
      input.items
        .filter((item) => item.tags.includes("bug") && item.tags.includes(`bug_${season}`))
        .map((item) => item.id),
    );
  }
  set(
    "bugs",
    "far",
    input.items
      .filter((item) => item.tags.includes("bug") && item.tags.includes("bug_far"))
      .map((item) => item.id),
  );

  // Bees, by species.
  const beeIds = bees.map((one) => one.id);
  set(
    "bees",
    "wild",
    bees.filter((one) => one.wild).map((one) => one.id),
  );
  set(
    "bees",
    "bred",
    bees.filter((one) => !one.wild).map((one) => one.id),
  );

  // Creatures, soothed, by where they live.
  const creatures = input.creatures
    .filter((creature) => !(creature.tags ?? []).some((tag) => NOT_MET.has(tag)))
    .map((creature) => creature.id);
  for (const place of CREATURE_PLACES) {
    set(
      "creatures",
      place,
      input.creatures
        .filter((creature) => creatureOf(creature) === place)
        .map((creature) => creature.id),
    );
  }

  // Relics, by the island they are found on.
  const relics = input.items.filter((item) => item.tags.includes("relic")).map((item) => item.id);
  for (const island of input.islands) {
    set("relics", island.id.replace(/^island\./, ""), island.relics);
  }

  // Dishes, by the station that cooks them.
  const dishes = input.items.filter((item) => item.tags.includes("dish")).map((item) => item.id);
  const stations = [...new Set(input.cookRecipes.map((recipe) => recipe.station))];
  for (const station of stations) {
    set(
      "dishes",
      station.replace(/^station\./, ""),
      input.cookRecipes.filter((recipe) => recipe.station === station).map((recipe) => recipe.dish),
    );
  }

  // Items: the materials of the island, by tag group, leaving what another section has.
  const taken = new Set([...crops, ...fish, ...bugs, ...relics, ...dishes]);
  const items = input.items
    .filter((item) => !taken.has(item.id) && ITEM_GROUPS.some((group) => item.tags.includes(group)))
    .map((item) => item.id);
  for (const group of ITEM_GROUPS) {
    set(
      "items",
      group,
      items.filter((id) => byId.get(id)?.tags.includes(group)),
    );
  }

  const sections = {
    items,
    crops,
    fish,
    bugs,
    bees: beeIds,
    creatures,
    relics,
    dishes,
  } as const;
  const sectionOf = new Map<string, CodexSection>();
  for (const section of CODEX_SECTIONS) {
    for (const entry of sections[section]) sectionOf.set(entry, section);
  }
  return { sections, sets, sectionOf };
}

/** Where a fish bites, as a set each: the pond, the sky, an island, a region, the void. */
function fishGroups(fish: readonly FishDef[]): [string, string[]][] {
  const groups: [string, string[]][] = [
    ["pond", fish.filter((one) => one.where.includes("pond") && !one.island && !one.region)],
    ["sky", fish.filter((one) => one.where.includes("cloud") && !one.island && !one.region)],
    ["islands", fish.filter((one) => one.island !== undefined)],
    ["regions", fish.filter((one) => one.region !== undefined)],
    ["void", fish.filter((one) => (one.where as readonly string[]).includes("void"))],
  ].map(([id, list]) => [id as string, (list as FishDef[]).map((one) => one.item)]);
  return groups;
}

/** A creature's place, by its first tag of `CREATURE_PLACES`. */
function creatureOf(creature: CreatureDef): string | undefined {
  if ((creature.tags ?? []).some((tag) => NOT_MET.has(tag))) return undefined;
  return CREATURE_PLACES.find((place) => (creature.tags ?? []).includes(place));
}

/**
 * The codex entries a stack opens when held (5.10): its item, the mutation
 * it carries and, for a bee, its species.
 */
export function codexEntriesOf(stack: {
  readonly item: string;
  readonly inst?: unknown;
}): string[] {
  const entries = [stack.item];
  const inst = stack.inst as
    { mutation?: string; bee?: { genes?: { species?: readonly string[] } } } | undefined;
  if (inst?.mutation) entries.push(inst.mutation);
  for (const species of inst?.bee?.genes?.species ?? []) entries.push(species);
  return entries;
}

export interface Museum {
  /** The things each wing takes. */
  readonly wings: { readonly [wing in MuseumWing]: readonly string[] };
  readonly wingOf: ReadonlyMap<string, MuseumWing>;
  readonly sets: readonly MuseumSet[];
}

/** What the craft wing takes, a set each: artisan goods, keepsakes, rugs and pottery. */
const CRAFT_TAGS = ["artisan", "keepsake", "rug", "pottery"] as const;

/** What the world gives for a set of each wing (5.10). */
const WING_REWARDS: {
  readonly [wing in MuseumWing]: Pick<MuseumSet, "modifier" | "reward">;
} = {
  garden: { modifier: "modifier.museum_garden" },
  fish: { modifier: "modifier.museum_fish" },
  bugs: { modifier: "modifier.museum_bugs" },
  relics: { reward: { item: "item.relic_stand", count: 2 } },
  crafts: { reward: { item: "item.museum_frame", count: 2 } },
};

/** The museum: what each wing takes and its sets (5.10, D-280). */
export function museumOf(input: CollectionInput, codex = codexOf(input)): Museum {
  const crafts = input.items
    .filter((item) => CRAFT_TAGS.some((tag) => item.tags.includes(tag)))
    .map((item) => item.id);
  const garden = codex.sections.crops.filter((entry) => entry.startsWith("item."));
  const wings = {
    garden,
    fish: codex.sections.fish,
    bugs: codex.sections.bugs,
    relics: codex.sections.relics,
    crafts,
  } as const;
  const wingOf = new Map<string, MuseumWing>();
  for (const wing of MUSEUM_WINGS) for (const item of wings[wing]) wingOf.set(item, wing);

  const sets: MuseumSet[] = [];
  // A wing's sets are its codex section's sets of things a display can hold.
  for (const wing of MUSEUM_WINGS) {
    if (wing === "crafts") continue;
    for (const one of codex.sets) {
      if (one.section !== WING_SECTION[wing]) continue;
      const items = one.entries.filter((entry) => wingOf.get(entry) === wing);
      if (items.length < 2) continue;
      sets.push({
        id: `${wing}.${one.id.split(".")[1]}`,
        wing,
        name: one.name,
        items,
        ...WING_REWARDS[wing],
      });
    }
  }
  const byId = new Map(input.items.map((item) => [item.id, item]));
  for (const tag of CRAFT_TAGS) {
    const items = crafts.filter((id) => byId.get(id)?.tags.includes(tag));
    if (items.length < 2) continue;
    sets.push({
      id: `crafts.${tag}`,
      wing: "crafts",
      name: `codex.set.crafts.${tag}`,
      items,
      ...WING_REWARDS.crafts,
    });
  }
  return { wings, wingOf, sets };
}
