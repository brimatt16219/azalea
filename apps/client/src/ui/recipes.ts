import { en, recipes, type RecipeDef } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

export type RecipeInput = RecipeDef["inputs"][number];

const matches = (input: RecipeInput, itemId: string): boolean =>
  "item" in input.ref
    ? itemId === input.ref.item
    : lookups.item(itemId)?.tags.includes(input.ref.tag) === true;

/** A tag in words ("something to burn"), for a recipe that takes any item of a kind. */
export function tagName(tag: string): string {
  return (en as Readonly<Record<string, string>>)[`ui.tag.${tag}`] ?? tag;
}

export function have(inventory: readonly (ItemStack | null)[], input: RecipeInput): number {
  let total = 0;
  for (const stack of inventory) if (stack && matches(input, stack.item)) total += stack.count;
  return total;
}

/** How many times a recipe can be made from a bag, at most 99 (6.7). */
export function craftable(inventory: readonly (ItemStack | null)[], recipe: RecipeDef): number {
  let times = 99;
  for (const input of recipe.inputs) {
    const owned = have(inventory, input);
    times = Math.min(
      times,
      input.consumed === false ? (owned >= input.count ? 99 : 0) : Math.floor(owned / input.count),
    );
  }
  return times;
}

/** Recipes of one station: what can be made now first, the rest greyed with what is missing. */
export function sortedRecipes(
  inventory: readonly (ItemStack | null)[],
  station: string,
): { recipe: RecipeDef; times: number }[] {
  const all: readonly RecipeDef[] = recipes;
  return (
    all
      .filter((recipe) => recipe.station === station && !recipe.requires && !recipe.loot)
      // A bucket that comes back empty needs the machine rules, which are not in yet.
      .filter((recipe) => !recipe.inputs.some((input) => input.emptied))
      .map((recipe) => ({ recipe, times: craftable(inventory, recipe) }))
      .sort((a, b) => Number(b.times > 0) - Number(a.times > 0))
  );
}
