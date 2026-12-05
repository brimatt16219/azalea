import {
  content,
  type BlockDef,
  type Condition,
  type ItemDef,
  type QuestDef,
  type RecipeDef,
  type SpeciesDef,
  type TileEntityDef,
} from "@azalea/content";
import type { SkillState } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * The recipe lookup (docs/23-milestone-v0.2-spec.md, 11.1): how a thing is
 * made and what it is used in, read straight from content: recipes and their
 * loot (a sieve), drops (a hammer's too), harvests, satchels and rewards.
 * Trades join in when their stage arrives.
 */

// Read as the plain definitions: the literal types of each entry say too much to loop over.
const recipes: readonly RecipeDef[] = content.recipes;
const blocks: readonly BlockDef[] = content.blocks;
const tileEntities: readonly TileEntityDef[] = content.tileEntities;
const allSpecies: readonly SpeciesDef[] = content.species;
const items: readonly ItemDef[] = content.items;

export type Way =
  | { kind: "recipe"; recipe: RecipeDef }
  /** Breaking a block or a thing that stands on one. */
  | { kind: "drop"; from: string; sure: boolean; tool?: string }
  | { kind: "harvest"; species: string; ripe: boolean }
  /** A thing that turns what it is fed into this (the compost barrel). */
  | { kind: "accumulator"; entity: string }
  /** A thing that makes this by itself (a stone spring). */
  | { kind: "generator"; entity: string }
  /** An empty bucket filled from a tank. */
  | { kind: "fill"; from: string; fluid: string }
  | { kind: "satchel"; item: string }
  | { kind: "reward"; quest: string };

export type Use =
  | { kind: "recipe"; recipe: RecipeDef }
  | { kind: "feeds"; entity: string }
  /** A full bucket poured into a tank. */
  | { kind: "pours"; entity: string };

const gives = (table: { rolls: readonly { item: string; chance: number }[] }, item: string) =>
  table.rolls.find((roll) => roll.item === item);

/** Every way to come by an item, the surest kinds first. */
/**
 * Whether a recipe only takes apart something packed from this very item
 * (one packed block back into its nine). Like a thing that drops itself, no news.
 */
function unpacks(recipe: (typeof recipes)[number], item: string): boolean {
  const [only, ...more] = recipe.inputs;
  if (!only || more.length > 0 || only.count !== 1 || !("item" in only.ref)) return false;
  const packed = only.ref.item;
  return recipes.some(
    (other) =>
      other.outputs.some((output) => output.item === packed) &&
      other.inputs.every((input) => "item" in input.ref && input.ref.item === item),
  );
}

export function waysToGet(item: string): Way[] {
  const ways: Way[] = [];
  const placed = lookups.item(item)?.places;
  for (const recipe of recipes) {
    if (
      (recipe.outputs.some((output) => output.item === item) ||
        (recipe.loot && gives(recipe.loot, item))) &&
      !unpacks(recipe, item)
    ) {
      ways.push({ kind: "recipe", recipe });
    }
  }
  for (const block of blocks) {
    const roll = gives(block.drops, item);
    // What gives itself back when broken is no news.
    if (roll && placed !== block.id) {
      ways.push({ kind: "drop", from: block.id, sure: roll.chance >= 1 });
    }
    for (const [tool, table] of Object.entries(block.dropsWith ?? {})) {
      const other = gives(table, item);
      if (other) ways.push({ kind: "drop", from: block.id, sure: other.chance >= 1, tool });
    }
  }
  for (const entity of tileEntities) {
    const roll = entity.breakable ? gives(entity.breakable.drops, item) : undefined;
    if (roll && placed !== entity.id) {
      ways.push({ kind: "drop", from: entity.id, sure: roll.chance >= 1 });
    }
    for (const component of entity.components) {
      if (component.kind === "accumulator" && component.output.item === item) {
        ways.push({ kind: "accumulator", entity: entity.id });
      }
      if (
        component.kind === "generator" &&
        ((component.loot && gives(component.loot, item)) ||
          component.table?.entries.some((entry) => entry.item === item))
      ) {
        ways.push({ kind: "generator", entity: entity.id });
      }
    }
  }
  for (const species of allSpecies) {
    if (species.kind === "tree") continue;
    if (gives(species.harvest, item))
      ways.push({ kind: "harvest", species: species.id, ripe: true });
    else if (species.kind === "crop" && gives(species.unripeDrops, item)) {
      ways.push({ kind: "harvest", species: species.id, ripe: false });
    }
  }
  for (const other of items) {
    for (const [fluid, filled] of Object.entries(other.fills ?? {})) {
      if (filled === item) ways.push({ kind: "fill", from: other.id, fluid });
    }
    if (
      other.use?.kind === "open" &&
      other.use.table.entries.some((entry) => entry.item === item)
    ) {
      ways.push({ kind: "satchel", item: other.id });
    }
  }
  for (const quest of lookups.quests) {
    if (quest.rewards.items?.some((reward) => reward.item === item)) {
      ways.push({ kind: "reward", quest: quest.id });
    }
  }
  return ways;
}

/** Everything an item goes into. */
export function usesOf(item: string): Use[] {
  const tags = lookups.item(item)?.tags ?? [];
  const holds = lookups.item(item)?.holds;
  const uses: Use[] = [];
  for (const recipe of recipes) {
    const wanted = recipe.inputs.some(({ ref }) =>
      "item" in ref ? ref.item === item : tags.includes(ref.tag),
    );
    if (wanted) uses.push({ kind: "recipe", recipe });
  }
  for (const entity of tileEntities) {
    for (const component of entity.components) {
      if (component.kind === "accumulator" && item in component.values) {
        uses.push({ kind: "feeds", entity: entity.id });
      }
      if (component.kind === "tank" && holds !== undefined && component.accepts.includes(holds)) {
        uses.push({ kind: "pours", entity: entity.id });
      }
    }
  }
  return uses;
}

export interface Known {
  flags: readonly string[];
  skills: Readonly<Record<string, SkillState>>;
}

/**
 * Whether a condition holds as far as this side can tell. Only flags and
 * skills are known here: anything else is the host's to judge and does not
 * lock a recipe in the lookup.
 */
function holds(condition: Condition, known: Known): boolean {
  if ("all" in condition) return condition.all.every((one) => holds(one, known));
  if ("any" in condition) return condition.any.some((one) => holds(one, known));
  if ("not" in condition) return !holds(condition.not, known);
  if ("flag" in condition) return known.flags.includes(condition.flag);
  if ("skill" in condition) {
    return (known.skills[condition.skill]?.level ?? 1) >= condition.level;
  }
  return true;
}

function flagsIn(condition: Condition): string[] {
  if ("all" in condition) return condition.all.flatMap(flagsIn);
  if ("any" in condition) return condition.any.flatMap(flagsIn);
  if ("flag" in condition) return [condition.flag];
  return [];
}

/**
 * Why a recipe cannot be made yet: the quest whose completion opens it, when
 * there is one. `null` means it is open.
 */
export function lockOf(
  recipe: RecipeDef,
  known: Known,
  quests: readonly QuestDef[] = lookups.quests,
): { quest: QuestDef | undefined } | null {
  if (!recipe.requires || holds(recipe.requires, known)) return null;
  const missing = flagsIn(recipe.requires).filter((flag) => !known.flags.includes(flag));
  return { quest: quests.find((quest) => quest.rewards.flags?.some((f) => missing.includes(f))) };
}

/** Whether the station only works with a fire beside it (a crucible). */
export function stationNeedsHeat(station: string): boolean {
  return tileEntities.some((entity) =>
    entity.components.some(
      (c) => c.kind === "processor" && c.station === station && (c.needsHeat ?? 0) > 0,
    ),
  );
}

/** The thing that stands in the world and works as a station. */
export function stationEntity(station: string): string | undefined {
  return tileEntities.find((entity) =>
    entity.components.some((c) => c.kind === "processor" && c.station === station),
  )?.id;
}
