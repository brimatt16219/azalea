import type {
  BlockDef,
  ItemDef,
  ItemRef,
  LootTable,
  RecipeDef,
  SpeciesDef,
  StructureDef,
  TileEntityDef,
} from "./schema";

export interface ReachabilityInput {
  blocks: readonly BlockDef[];
  items: readonly ItemDef[];
  recipes: readonly RecipeDef[];
  tileEntities: readonly TileEntityDef[];
  species?: readonly SpeciesDef[];
  structures?: readonly StructureDef[];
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
 * starter island.
 *
 * This is a fixed point over what the player can hold and what can stand in
 * the world. It ignores chance, quantity and unlock conditions on purpose: it
 * answers "is there any path at all", not "how long does it take".
 *
 * Sources it follows: block drops, breaking tile entities, placing things
 * (on a block with the right tag), recipes, tools turning one block into
 * another, blocks changing by themselves, things sprouting, trees growing
 * into their structure, crop harvests, accumulator outputs, and items that
 * fill up or run empty. Sources from later engines (fishing, creature loot)
 * get added here when those engines arrive.
 */
export function checkReachability(input: ReachabilityInput): ReachabilityResult {
  const haveItems = new Set(input.starter.items);
  const worldBlocks = new Set(input.starter.blocks);
  const worldTileEntities = new Set(input.starter.tileEntities);
  const doneRecipes = new Set<string>();

  const itemsById = new Map(input.items.map((item) => [item.id, item]));
  const blocksById = new Map(input.blocks.map((block) => [block.id, block]));
  const tileEntitiesById = new Map(input.tileEntities.map((te) => [te.id, te]));
  const speciesById = new Map((input.species ?? []).map((s) => [s.id, s]));
  const structuresById = new Map((input.structures ?? []).map((s) => [s.id, s]));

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

  const holdsUse = (kind: "till" | "fill" | "water"): boolean => {
    for (const id of haveItems) if (itemsById.get(id)?.use?.kind === kind) return true;
    return false;
  };

  const worldHasTag = (tags: readonly string[] | undefined): boolean => {
    if (!tags) return worldBlocks.size > 0;
    for (const id of worldBlocks) {
      if (blocksById.get(id)?.tags.some((tag) => tags.includes(tag))) return true;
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
  const addLoot = (table: LootTable) => {
    for (const roll of table.rolls) add(haveItems, roll.item);
  };

  while (changed) {
    changed = false;

    for (const id of [...worldBlocks]) {
      const block = blocksById.get(id);
      if (!block) continue;
      if (!block.unbreakable) addLoot(block.drops);
      const becomes = block.becomes;
      if (becomes?.hoe && holdsUse("till")) add(worldBlocks, becomes.hoe);
      if (becomes?.water && holdsUse("water")) add(worldBlocks, becomes.water);
      if (becomes?.dry) add(worldBlocks, becomes.dry);
      if (becomes?.idle) add(worldBlocks, becomes.idle.block);
      if (becomes?.spread && worldBlocks.has(becomes.spread)) add(worldBlocks, becomes.spread);
      if (block.sprouts) add(worldTileEntities, block.sprouts);
    }

    for (const id of [...worldTileEntities]) {
      const te = tileEntitiesById.get(id);
      if (!te) continue;
      if (te.breakable) addLoot(te.breakable.drops);
      for (const component of te.components) {
        if (component.kind === "accumulator") {
          if (Object.keys(component.values).some((item) => haveItems.has(item))) {
            add(haveItems, component.output.item);
          }
        } else if (component.kind === "growable") {
          const grown = speciesById.get(component.species);
          if (grown?.kind === "tree") {
            for (const cell of structuresById.get(grown.structure)?.cells ?? []) {
              add(worldBlocks, cell.block);
            }
          } else if (grown?.kind === "crop") {
            addLoot(grown.unripeDrops);
            // A thirsty crop only ripens if it can be watered.
            if (!grown.needsWater || holdsUse("water")) addLoot(grown.harvest);
          }
        }
      }
    }

    for (const id of [...haveItems]) {
      const item = itemsById.get(id);
      if (!item) continue;
      if (item.use?.kind === "fill") add(haveItems, item.use.becomes);
      if (item.charges) add(haveItems, item.charges.emptyItem);
      const places = item.places;
      if (places === undefined) continue;
      if (places.startsWith("block.")) {
        // A block needs something to be placed against.
        if (worldBlocks.size > 0) add(worldBlocks, places);
      } else if (worldHasTag(tileEntitiesById.get(places)?.placeOn)) {
        add(worldTileEntities, places);
      }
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
