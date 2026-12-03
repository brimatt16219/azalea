import type { BlockDef, ItemDef, RecipeDef, TileEntityDef } from "./schema";
import { en } from "./strings/en";

/**
 * Every shipped definition, by family. Empty in M0: the first real content
 * arrives with milestone v0.1. Add definitions with the defineX helpers so the
 * id unions below pick them up.
 */
export const blocks = [] as const satisfies readonly BlockDef[];
export const items = [] as const satisfies readonly ItemDef[];
export const recipes = [] as const satisfies readonly RecipeDef[];
export const tileEntities = [] as const satisfies readonly TileEntityDef[];

/** String literal unions of every shipped id. `never` while a family is empty. */
export type BlockId = (typeof blocks)[number]["id"];
export type ItemId = (typeof items)[number]["id"];
export type RecipeId = (typeof recipes)[number]["id"];
export type TileEntityId = (typeof tileEntities)[number]["id"];

/** What a brand new world contains. Seeds the reachability check. */
export const starter = {
  blocks: [] as readonly string[],
  tileEntities: [] as readonly string[],
  items: [] as readonly string[],
};

export const content = { blocks, items, recipes, tileEntities, strings: en, starter };
