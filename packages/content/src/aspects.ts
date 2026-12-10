import type {
  AspectAmount,
  AspectDef,
  BlockDef,
  CreatureDef,
  ItemDef,
  RecipeDef,
  TileEntityDef,
} from "./schema";

/**
 * Where aspects come from (docs/28-milestone-v0.7-spec.md, 4 and 5.6, D-236).
 * Pure, and worked out once per content set: an item's own `aspects`, else
 * the sum of what its tags give (`aspectsByTag`), else its first recipe's
 * inputs (their sum times `RECIPE_SHARE`, the three largest kept, each at
 * least 1). A block takes its tags, else what it drops; a piece takes the
 * item that places it, else its tags; a creature takes its tags, else what
 * it drops. A new item needs no aspects written (rule 3).
 */

export type AspectTable = Readonly<Record<string, readonly (readonly [string, number])[]>>;

/** What an item made by a recipe keeps of its inputs' aspects. */
export const RECIPE_SHARE = 0.75;
/** The most aspects a thing carries. */
const MOST_FROM_TAGS = 4;
const MOST_FROM_RECIPE = 3;
/** What a creature with nothing else to read carries. */
const CREATURE_FALLBACK = "aspect.life";

export interface AspectSources {
  readonly items: readonly ItemDef[];
  readonly recipes: readonly RecipeDef[];
  readonly blocks: readonly BlockDef[];
  readonly tileEntities: readonly TileEntityDef[];
  readonly creatures: readonly CreatureDef[];
  readonly byTag: AspectTable;
  /** What a thing with no tag of its own gives, by its id. */
  readonly byId?: AspectTable;
}

/** Every def id that carries aspects, with them, largest first. */
export type AspectsById = ReadonlyMap<string, readonly AspectAmount[]>;

function sorted(sums: Map<string, number>, most: number): AspectAmount[] {
  return [...sums]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, most)
    .map(([aspect, amount]) => ({ aspect, amount }));
}

function fromTags(tags: readonly string[], byTag: AspectTable): AspectAmount[] {
  const sums = new Map<string, number>();
  for (const tag of tags) {
    for (const [aspect, amount] of byTag[tag] ?? []) {
      sums.set(aspect, (sums.get(aspect) ?? 0) + amount);
    }
  }
  return sorted(sums, MOST_FROM_TAGS);
}

/** Sums what a list of things carries, each so many times. */
function summed(parts: readonly (readonly [readonly AspectAmount[], number])[], share: number) {
  const sums = new Map<string, number>();
  for (const [aspects, times] of parts) {
    for (const one of aspects)
      sums.set(one.aspect, (sums.get(one.aspect) ?? 0) + one.amount * times);
  }
  for (const [aspect, amount] of sums) sums.set(aspect, Math.max(1, Math.round(amount * share)));
  return sums;
}

/** Works out the aspects of every item, block, piece and creature that has any. */
export function deriveAspects(sources: AspectSources): AspectsById {
  const items = new Map(sources.items.map((item) => [item.id, item]));
  const madeBy = new Map<string, RecipeDef>();
  for (const recipe of sources.recipes) {
    // A villager's trade, a ritual's effect or a pure loot roll says nothing of what it gives.
    if (recipe.station.startsWith("station.villager.")) continue;
    for (const output of recipe.outputs) {
      if (!madeBy.has(output.item)) madeBy.set(output.item, recipe);
    }
  }
  const fromId = (id: string): AspectAmount[] =>
    sorted(new Map((sources.byId?.[id] ?? []).map(([a, n]) => [a, n] as const)), MOST_FROM_TAGS);
  const memo = new Map<string, readonly AspectAmount[]>();
  const working = new Set<string>();

  const ofItem = (id: string): readonly AspectAmount[] => {
    const known = memo.get(id);
    if (known) return known;
    const item = items.get(id);
    if (!item || working.has(id)) return [];
    working.add(id);
    let found: readonly AspectAmount[] = item.aspects ?? fromTags(item.tags, sources.byTag);
    if (found.length === 0) found = fromId(id);
    if (found.length === 0) {
      const recipe = madeBy.get(id);
      if (recipe) {
        const parts = recipe.inputs.flatMap((input) =>
          "item" in input.ref ? [[ofItem(input.ref.item), input.count] as const] : [],
        );
        const made = recipe.outputs.find((output) => output.item === id)?.count ?? 1;
        found = sorted(summed(parts, RECIPE_SHARE / made), MOST_FROM_RECIPE);
      }
    }
    working.delete(id);
    memo.set(id, found);
    return found;
  };

  const all = new Map<string, readonly AspectAmount[]>();
  for (const item of sources.items) {
    const found = ofItem(item.id);
    if (found.length > 0) all.set(item.id, found);
  }
  const fromDrops = (rolls: readonly { item: string }[]) =>
    sorted(
      summed(
        rolls.map((roll) => [ofItem(roll.item), 1] as const),
        1,
      ),
      MOST_FROM_RECIPE,
    );
  for (const block of sources.blocks) {
    let found = fromTags(block.tags, sources.byTag);
    if (found.length === 0) found = fromId(block.id);
    if (found.length === 0) found = fromDrops(block.drops.rolls);
    if (found.length > 0) all.set(block.id, found);
  }
  const placedBy = new Map<string, string>();
  for (const item of sources.items) {
    if (item.places && !placedBy.has(item.places)) placedBy.set(item.places, item.id);
  }
  for (const te of sources.tileEntities) {
    const by = placedBy.get(te.id);
    let found = by ? ofItem(by) : [];
    if (found.length === 0) found = fromTags(te.tags, sources.byTag);
    if (found.length === 0) found = fromId(te.id);
    if (found.length > 0) all.set(te.id, found);
  }
  for (const creature of sources.creatures) {
    let found = fromTags(creature.tags ?? [], sources.byTag);
    if (found.length === 0) found = fromDrops(creature.drops?.rolls ?? []);
    // Every creature is alive, whatever else it is.
    if (found.length === 0) found = [{ aspect: CREATURE_FALLBACK, amount: 2 }];
    all.set(creature.id, found);
  }
  return all;
}

/** True when one of two aspects is a parent of the other (5.6). */
export function aspectsLinked(
  aspects: ReadonlyMap<string, AspectDef> | readonly AspectDef[],
  a: string,
  b: string,
): boolean {
  const byId =
    aspects instanceof Map
      ? aspects
      : new Map((aspects as readonly AspectDef[]).map((one) => [one.id, one]));
  const parentsOf = (id: string): readonly string[] => byId.get(id)?.parents ?? [];
  return parentsOf(a).includes(b) || parentsOf(b).includes(a);
}
