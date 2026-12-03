import type { BlockDef, ItemDef, ItemRef, RecipeDef, TileEntityDef } from "./schema";

export interface ReachabilityInput {
  blocks: readonly BlockDef[];
  items: readonly ItemDef[];
  recipes: readonly RecipeDef[];
  tileEntities: readonly TileEntityDef[];
  /** What exists in a brand new world before the player does anything. */
  starter: {
    blocks: readonly string[];
    tileEntities: readonly string[];
    items: readonly string[];
  };
}

export interface ReachabilityResult {
  unreachableItems: string[];
  unreachableRecipes: string[];
}

/**
 * Pillar 2, "something from nothing": every item must be obtainable from the
 * starter island through block drops, placing things, and recipes.
 *
 * This is a fixed point over what the player can hold and what can stand in
 * the world. It ignores chance, quantity and unlock conditions on purpose: it
 * answers "is there any path at all", not "how long does it take". Sources
 * from later engines (growth, fishing, loot from creatures) get added here
 * when those engines arrive.
 */
export function checkReachability(input: ReachabilityInput): ReachabilityResult {
  const haveItems = new Set(input.starter.items);
  const worldBlocks = new Set(input.starter.blocks);
  const worldTileEntities = new Set(input.starter.tileEntities);
  const doneRecipes = new Set<string>();

  const itemsById = new Map(input.items.map((item) => [item.id, item]));
  const tileEntitiesById = new Map(input.tileEntities.map((te) => [te.id, te]));

  const hasRef = (ref: ItemRef): boolean => {
    if ("item" in ref) return haveItems.has(ref.item);
    for (const id of haveItems) {
      if (itemsById.get(id)?.tags.includes(ref.tag)) return true;
    }
    return false;
  };

  const stationAvailable = (station: string): boolean => {
    if (station === "hand") return true;
    for (const id of worldTileEntities) {
      const te = tileEntitiesById.get(id);
      if (te?.components.some((c) => c.kind === "processor" && c.station === station)) return true;
    }
    return false;
  };

  let changed = true;
  const add = (set: Set<string>, id: string) => {
    if (!set.has(id)) {
      set.add(id);
      changed = true;
    }
  };

  while (changed) {
    changed = false;

    for (const block of input.blocks) {
      if (!worldBlocks.has(block.id)) continue;
      for (const roll of block.drops.rolls) add(haveItems, roll.item);
    }

    for (const id of [...haveItems]) {
      const places = itemsById.get(id)?.places;
      if (places === undefined) continue;
      add(places.startsWith("block.") ? worldBlocks : worldTileEntities, places);
    }

    for (const recipe of input.recipes) {
      if (doneRecipes.has(recipe.id)) continue;
      if (!stationAvailable(recipe.station)) continue;
      if (!recipe.inputs.every((input) => hasRef(input.ref))) continue;
      add(doneRecipes, recipe.id);
      for (const output of recipe.outputs) add(haveItems, output.item);
    }
  }

  return {
    unreachableItems: input.items.map((i) => i.id).filter((id) => !haveItems.has(id)),
    unreachableRecipes: input.recipes.map((r) => r.id).filter((id) => !doneRecipes.has(id)),
  };
}
