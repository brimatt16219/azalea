import type { BlockDef, ItemDef, RecipeDef, TileEntityDef } from "./schema";

/**
 * Definition helpers. They return the definition unchanged but keep the literal
 * type of `id`, which is what the generated id unions (BlockId, ItemId, ...)
 * are built from.
 */
export function defineBlock<const T extends BlockDef>(def: T): T {
  return def;
}
export function defineItem<const T extends ItemDef>(def: T): T {
  return def;
}
export function defineRecipe<const T extends RecipeDef>(def: T): T {
  return def;
}
export function defineTileEntity<const T extends TileEntityDef>(def: T): T {
  return def;
}
