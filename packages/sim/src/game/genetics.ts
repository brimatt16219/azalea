import { TRAITS, type SpeciesDef } from "@azalea/content";
import { createTileEntity, type Genome, type ItemStack } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { startGrowth } from "./growing";
import { conditionHolds, seasonOf } from "./skills";
import type { Cell, GameReject, Player } from "./state";

/**
 * Crop genetics (docs/29-milestone-v0.8-spec.md, 5.1 and 6.1, D-276): a seed
 * and the crop grown from it carry a genome; crop sticks between two ripe
 * parents sprout a child a little better than both, or the species their
 * pair crosses into; the Analyzer reads what a seed carries.
 */

type Outcome = GameReject | undefined;

/** The genome every seed sold, found or picked wild has. Kept as no genome at all. */
export const PLAIN: Genome = { growth: 1, yield: 1, hardiness: 1, traits: [], known: true };

export const STICKS_TAG = "crop_sticks";
export const ANALYZER_TAG = "analyzer";

const sticksKey = ({ x, y, z }: Cell) => `sticks:${x},${y},${z}`;

export function hasTrait(genome: Genome | undefined, trait: string): boolean {
  return genome?.traits.includes(trait) === true;
}

/** A genome as kept: the plain one is kept as none, so plain seeds still stack with seeds from shops. */
export function kept(genome: Genome): Genome | undefined {
  const plain =
    genome.growth === 1 &&
    genome.yield === 1 &&
    genome.hardiness === 1 &&
    genome.traits.length === 0 &&
    genome.known === true;
  return plain ? undefined : genome;
}

/** A stage takes this share of its time (call 24): 27 percent less at growth 10. */
export function growthMul(draft: Draft, genome: Genome | undefined): number {
  if (!genome) return 1;
  return 1 - draft.balance.breeding.growthStep * (genome.growth - 1);
}

/** The chance a thirsty crop grows its stage anyway (call 24); sturdy counts it twice. */
export function hardinessChance(draft: Draft, genome: Genome | undefined): number {
  if (!genome) return 0;
  const points = (genome.hardiness - 1) * (hasTrait(genome, "sturdy") ? 2 : 1);
  return Math.min(1, draft.balance.breeding.hardinessStep * points);
}

/** The chance of one more of the crop's main produce (call 24). */
export function yieldChance(draft: Draft, genome: Genome | undefined): number {
  if (!genome) return 0;
  return Math.min(1, draft.balance.breeding.yieldStep * (genome.yield - 1));
}

const seedItems = new WeakMap<object, Map<string, Set<string>>>();

/** The items that plant a species: its seeds (a potato is its own). */
export function seedItemsOf(draft: Draft, species: string): ReadonlySet<string> {
  let bySpecies = seedItems.get(draft.lookups);
  if (!bySpecies) {
    bySpecies = new Map();
    for (const item of draft.lookups.items) {
      const te = item.places ? draft.lookups.tileEntityDef(item.places) : undefined;
      const grows = componentOf(te, "growable")?.species;
      if (!grows) continue;
      const set = bySpecies.get(grows) ?? new Set<string>();
      set.add(item.id);
      bySpecies.set(grows, set);
    }
    seedItems.set(draft.lookups, bySpecies);
  }
  return bySpecies.get(species) ?? new Set();
}

/** The tile entity a species grows in, through its seed. */
function plantOf(draft: Draft, species: string): string | undefined {
  for (const item of seedItemsOf(draft, species)) {
    const places = draft.lookups.item(item)?.places;
    if (places) return places;
  }
  return undefined;
}

/** A plant's seeds among what it gave carry its genome (call 28). */
export function markSeeds(
  draft: Draft,
  stacks: ItemStack[],
  species: string,
  genome: Genome | undefined,
): ItemStack[] {
  if (!genome) return stacks;
  const seeds = seedItemsOf(draft, species);
  return stacks.map((stack) =>
    seeds.has(stack.item) && !stack.inst ? { ...stack, inst: { genome } } : stack,
  );
}

/** The genome a stack carries, if it is a seed with one. */
export function genomeOf(stack: ItemStack | null | undefined): Genome | undefined {
  return stack?.inst && "genome" in stack.inst ? stack.inst.genome : undefined;
}

/** A seed's genome read as the stats it stands for, plain when it has none. */
export function statsOf(genome: Genome | undefined): Genome {
  return genome ?? PLAIN;
}

/** True when a species grows outdoors now with its genome's help: frost-hardy grows in winter. */
export function frostHardyNow(draft: Draft, species: SpeciesDef, genome: Genome | undefined) {
  return (
    species.kind === "crop" &&
    hasTrait(genome, "frost_hardy") &&
    seasonOf(draft)?.id === "season.winter"
  );
}

/**
 * A child of two parents (call 25): each stat the parents' average, rounded
 * down (the higher parent's with a charm), then up one at the up chance; a
 * brushed parent adds to it. Each parent's traits pass at the trait chance,
 * two at most, and a new one rolls now and then. A child is unknown.
 */
export function crossGenomes(
  draft: Draft,
  a: Genome | undefined,
  b: Genome | undefined,
  charmed: boolean,
  brushed: boolean,
): Genome {
  const rules = draft.balance.breeding;
  const pa = statsOf(a);
  const pb = statsOf(b);
  const up = rules.upChance + (brushed ? rules.brushUp : 0);
  const stat = (x: number, y: number): number => {
    const base = charmed ? Math.max(x, y) : Math.max(Math.min(x, y), Math.floor((x + y) / 2));
    return Math.min(rules.maxStat, base + (draft.rng.chance(up) ? 1 : 0));
  };
  const traits: string[] = [];
  for (const trait of [...pa.traits, ...pb.traits]) {
    if (traits.length >= rules.maxTraits || traits.includes(trait)) continue;
    if (draft.rng.chance(rules.traitChance)) traits.push(trait);
  }
  if (traits.length < rules.maxTraits && draft.rng.chance(rules.newTrait)) {
    const fresh = TRAITS.filter((trait) => !traits.includes(trait));
    if (fresh.length > 0) traits.push(draft.rng.pick(fresh));
  }
  return {
    growth: stat(pa.growth, pb.growth),
    yield: stat(pa.yield, pb.yield),
    hardiness: stat(pa.hardiness, pb.hardiness),
    traits: traits.sort(),
  };
}

// Crop sticks (5.1)

/** Crop sticks set down look at their neighbors every growth day, through banked time too. */
export function startSticks(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  zone.schedule({
    atTick: zone.after(draft.balance.breeding.checkSec),
    key: sticksKey(cell),
    kind: "sticks",
    ...cell,
  });
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

interface Parent {
  cell: Cell;
  species: SpeciesDef;
  genome: Genome | undefined;
  charmed: boolean;
  brushed: boolean;
}

/** The ripe crops and flowers in bloom on the four sides of a cell. */
function ripeAround(draft: Draft, zone: ZoneDraft, cell: Cell): Parent[] {
  const parents: Parent[] = [];
  for (const [dx, dy] of SIDES) {
    const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z);
    const state = entity?.state.growable;
    if (!entity || !state || entity.x !== cell.x + dx || entity.y !== cell.y + dy) continue;
    const id = componentOf(zone.entityDef(entity), "growable")?.species;
    const species = id ? draft.lookups.species(id) : undefined;
    if (!species || species.kind === "tree") continue;
    const ripe = species.kind === "crop" ? state.stage >= species.stages : state.stage >= 2;
    if (!ripe) continue;
    parents.push({
      cell: { x: entity.x, y: entity.y, z: entity.z },
      species,
      genome: state.genome,
      charmed: state.charmed === true,
      brushed: state.brushed === true,
    });
  }
  return parents;
}

/** The species a pair crosses into here and now, with its chance, if any. */
function crossOf(
  draft: Draft,
  a: SpeciesDef,
  b: SpeciesDef,
): { result: SpeciesDef; chance: number } | undefined {
  for (const species of draft.lookups.allSpecies) {
    if (species.kind === "tree" || !species.crosses) continue;
    for (const cross of species.crosses) {
      const pair = (cross.a === a.id && cross.b === b.id) || (cross.a === b.id && cross.b === a.id);
      if (!pair) continue;
      if (cross.condition && !conditionHolds(draft, cross.condition)) continue;
      return { result: species, chance: cross.chance };
    }
  }
  return undefined;
}

function sumOf(parent: Parent): number {
  const g = statsOf(parent.genome);
  return g.growth + g.yield + g.hardiness;
}

/** The pair to breed from: one with a cross first, then the best by summed stats. */
function pairOf(draft: Draft, parents: Parent[]): [Parent, Parent] | undefined {
  let best: [Parent, Parent] | undefined;
  let bestScore = -1;
  for (let i = 0; i < parents.length; i++) {
    for (let j = i + 1; j < parents.length; j++) {
      const a = parents[i] as Parent;
      const b = parents[j] as Parent;
      const same = a.species.id === b.species.id;
      const crosses = !same && crossOf(draft, a.species, b.species) !== undefined;
      if (!same && !crosses) continue;
      const score = (crosses ? 1000 : 0) + sumOf(a) + sumOf(b);
      if (score > bestScore) {
        best = [a, b];
        bestScore = score;
      }
    }
  }
  return best;
}

/**
 * Crop sticks look at their neighbors (6.1): with a ripe pair, a child may
 * sprout in their place. Without one, they wait; nothing grows on them.
 */
export function sticksEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes(STICKS_TAG)) return;
  startSticks(draft, zone, cell);
  const pair = pairOf(draft, ripeAround(draft, zone, cell));
  if (!pair) return;
  const rules = draft.balance.breeding;
  if (!draft.rng.chance(rules.sproutChance)) return;
  const [a, b] = pair;
  const brushed = a.brushed || b.brushed;
  let species = a.species;
  let crossed = false;
  if (a.species.id !== b.species.id) {
    const cross = crossOf(draft, a.species, b.species);
    if (!cross) return;
    const chance = Math.min(1, cross.chance * (brushed ? rules.brushCross : 1));
    if (draft.rng.chance(chance)) {
      species = cross.result;
      crossed = true;
    } else {
      species = draft.rng.chance(0.5) ? a.species : b.species;
    }
  }
  const genome = crossGenomes(draft, a.genome, b.genome, a.charmed || b.charmed, brushed);
  sprout(draft, zone, cell, species, genome);
  // A charm is used up when its child sprouts (5.1).
  for (const parent of pair) {
    if (!parent.charmed) continue;
    const at = zone.entity(parent.cell.x, parent.cell.y, parent.cell.z);
    const state = at?.state.growable;
    if (at && state) {
      zone.putEntity({ ...at, state: { ...at.state, growable: { ...state, charmed: false } } });
    }
  }
  draft.count("bred", species.id);
  if (crossed) draft.count("crossed", species.id);
  const best = Math.max(genome.growth, genome.yield, genome.hardiness);
  for (let n = 2; n <= best; n++) draft.count("bred_stat", String(n));
  for (const trait of genome.traits) draft.count("bred_trait", trait);
  draft.out.push({ type: "bred", zoneId: zone.id, ...cell, species: species.id, crossed });
}

/** The child takes the sticks' place, as a crop just planted with its genome. */
function sprout(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  species: SpeciesDef,
  genome: Genome,
): void {
  const te = plantOf(draft, species.id);
  const def = te ? draft.lookups.tileEntityDef(te) : undefined;
  if (!def) return;
  zone.cancel(sticksKey(cell));
  zone.removeEntity(cell.x, cell.y, cell.z);
  const made = createTileEntity(def, cell.x, cell.y, cell.z);
  const growable = made.state.growable;
  const entity = growable
    ? { ...made, state: { ...made.state, growable: { ...growable, genome } } }
    : made;
  zone.putEntity(entity);
  startGrowth(draft, zone, entity);
}

/** How long until crop sticks next look, for tests and the client. */
export function sticksWaitTicks(draft: Draft): number {
  return ticks(draft.balance.breeding.checkSec);
}

// The Analyzer (5.1)

/**
 * `work` at an Analyzer with seeds in hand (5.1, D-288): the stack's genome
 * is read and known from now on. Plain seeds are known already.
 */
export function analyze(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes(ANALYZER_TAG)) return "wrong_target";
  const held = player.inventory[player.selected];
  const genome = genomeOf(held);
  if (!held) return "missing";
  if (!genome) {
    return draft.lookups.item(held.item)?.tags.includes("seed") ? "already_known" : "wrong_target";
  }
  if (genome.known) return "already_known";
  const inventory = player.inventory.slice();
  inventory[player.selected] = { ...held, inst: { genome: { ...genome, known: true } } };
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("analyzed", held.item);
  return undefined;
}

// Mutation vials (5.1)

/** The vials within reach of a harvest, by mutation: their points to add. */
export function vialsNear(draft: Draft, zone: ZoneDraft, cell: Cell): Record<string, number> {
  const reach = draft.balance.alchemy.vialTiles;
  const points: Record<string, number> = {};
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z + dz);
        if (!entity || entity.x !== cell.x + dx || entity.y !== cell.y + dy) continue;
        const tags = zone.entityDef(entity)?.tags ?? [];
        if (!tags.includes("vial")) continue;
        const mutation = tags.find((tag) => tag.startsWith("mutation."));
        if (mutation) points[mutation] = draft.balance.alchemy.vialPoints;
      }
    }
  }
  return points;
}

/** Every vial within reach of a harvest spends a charge; an empty one leaves its bottle. */
export function spendVials(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const reach = draft.balance.alchemy.vialTiles;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z + dz);
        if (!entity || entity.x !== cell.x + dx || entity.y !== cell.y + dy) continue;
        if (!zone.entityDef(entity)?.tags.includes("vial")) continue;
        const kept = entity.state.kept;
        const charges =
          kept && "charges" in kept ? kept.charges : draft.balance.alchemy.vialCharges;
        if (charges <= 1) {
          zone.removeEntity(entity.x, entity.y, entity.z);
          zone.spawnDrops(
            draft.stacksOf("item.bottle", 1),
            entity.x + 0.5,
            entity.y + 0.5,
            2 * entity.z,
          );
        } else {
          zone.putEntity({ ...entity, state: { ...entity.state, kept: { charges: charges - 1 } } });
        }
      }
    }
  }
}

// Heirloom Charms (5.1)

/** `charm` on a crop with an Heirloom Charm in hand: a child it parents takes the higher stats. */
export function charm(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  if (!held || draft.lookups.item(held.item)?.use?.kind !== "charm") return "missing";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.growable;
  const species = entity ? componentOf(zone.entityDef(entity), "growable")?.species : undefined;
  if (!entity || !state || draft.lookups.species(species ?? "")?.kind === "tree") {
    return "wrong_target";
  }
  if (state.charmed) return "already_claimed";
  zone.putEntity({ ...entity, state: { ...entity.state, growable: { ...state, charmed: true } } });
  const inventory = player.inventory.slice();
  inventory[player.selected] = held.count > 1 ? { ...held, count: held.count - 1 } : null;
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("charmed", species ?? "");
  return undefined;
}

// The Alchemy Bench (5.1)

/**
 * `work` at an Alchemy Bench: with flowers in hand and a vial in the bag,
 * the flowers take the vial's mutation, a charge a flower; with a tool in
 * hand and an essence in the bag, the tool is attuned to the essence's type.
 */
export function attune(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes("alchemy_bench")) return "wrong_target";
  const held = player.inventory[player.selected];
  if (!held) return "missing";
  const def = draft.lookups.item(held.item);
  const inventory = player.inventory.slice();
  if (def?.tags.includes("flower") && def.hasQuality) {
    const at = inventory.findIndex((stack) => {
      const vial = stack ? draft.lookups.item(stack.item) : undefined;
      return vial?.tags.includes("vial") === true;
    });
    const vial = inventory[at];
    if (!vial) return "missing";
    const mutation = draft.lookups
      .tileEntityDef(draft.lookups.item(vial.item)?.places ?? "")
      ?.tags.find((tag) => tag.startsWith("mutation."));
    if (!mutation) return "wrong_target";
    const charges =
      vial.inst && "charges" in vial.inst ? vial.inst.charges : draft.balance.alchemy.vialCharges;
    const inst = held.inst && "stars" in held.inst ? held.inst : { stars: 0 as const };
    if ("mutation" in inst && inst.mutation === mutation) return "already_known";
    const count = Math.min(held.count, charges);
    const done = { ...held, count, inst: { stars: inst.stars, mutation } };
    inventory[player.selected] = held.count > count ? { ...held, count: held.count - count } : null;
    inventory[at] =
      charges > count
        ? { ...vial, inst: { charges: charges - count } }
        : { item: "item.bottle", count: 1 };
    draft.setPlayer({ ...player, inventory });
    draft.give(player.profileId, [done]);
    draft.out.push({ type: "inventory", profileId: player.profileId });
    draft.count("attuned", mutation);
    return undefined;
  }
  if (held.inst && "tool" in held.inst) {
    const at = inventory.findIndex((stack) => stack?.item.startsWith("item.essence_") === true);
    const essence = inventory[at];
    if (!essence) return "missing";
    const type = essence.item.slice("item.essence_".length);
    if (!(type in draft.balance.alchemy.attune)) return "wrong_target";
    if (held.inst.tool.attuned === type) return "already_known";
    inventory[at] = essence.count > 1 ? { ...essence, count: essence.count - 1 } : null;
    inventory[player.selected] = {
      ...held,
      inst: { ...held.inst, tool: { ...held.inst.tool, attuned: type } },
    };
    draft.setPlayer({ ...player, inventory });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    draft.count("attuned", type);
    return undefined;
  }
  return "wrong_target";
}

/** The held tool's attunement, as an effect `statOf` counts (5.1). */
export function attunedEffect(
  draft: Draft,
  held: ItemStack | null | undefined,
): { stat: string; op: "add" | "mul"; value: number } | undefined {
  const type = held?.inst && "tool" in held.inst ? held.inst.tool.attuned : undefined;
  if (!type) return undefined;
  return (
    draft.balance.alchemy.attune as Record<
      string,
      { stat: string; op: "add" | "mul"; value: number }
    >
  )[type];
}
