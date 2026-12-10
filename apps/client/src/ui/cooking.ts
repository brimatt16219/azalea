import type { CookNeed, StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { bestRecipe, ingredientOf, namesOf, type Ingredient } from "@azalea/sim";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { plainDishName } from "./quality";

/**
 * What the cooking screen shows (docs/24-milestone-v0.3-spec.md, 11.4): what
 * a mix will make, read with the same matching rules the host cooks by.
 */

const LOOKS = { lookups };

/** "any vegetable", "Onion": one need of a recipe, as a player reads it. */
export function needText(need: CookNeed): string {
  // A prepped ingredient (v0.8, call 33): "sliced Onion", "minced any fish".
  if (need.prep) {
    const { prep, ...plain } = need;
    return t(`ui.food.prep.${prep}`, { what: needText(plain as CookNeed) });
  }
  if ("item" in need) {
    const key = lookups.item(need.item)?.name;
    return key ? t(key as StringKey) : need.item;
  }
  if ("group" in need) return t(`ui.food.group.${need.group}` as StringKey);
  return need.tag === "berry" ? t("ui.food.tag.berry") : t("ui.food.tag.other", { tag: need.tag });
}

export const needsText = (needs: readonly CookNeed[]) => needs.map(needText).join(", ");

export type MixPreview =
  | { readonly kind: "empty" }
  /** Something in the slots is not food. */
  | { readonly kind: "notFood" }
  /** A dish made here waits in the slots: it comes out before the next. */
  | { readonly kind: "ready" }
  /** A named recipe: its dish, and whether we have cooked it before. */
  | { readonly kind: "named"; readonly dish: string; readonly known: boolean }
  /** The station's plain dish, with the name it will carry. */
  | { readonly kind: "plain"; readonly dish: string; readonly name: string };

/** What the stacks in a station's slots will make there: one of each stack goes in. */
export function previewMix(
  slots: readonly (ItemStack | null)[],
  station: string,
  plain: string,
  cookbook: readonly string[],
): MixPreview {
  const ingredients: Ingredient[] = [];
  if (slots.some((stack) => stack?.inst !== undefined && "dish" in stack.inst)) {
    return { kind: "ready" };
  }
  for (const stack of slots) {
    if (!stack) continue;
    const one = ingredientOf(LOOKS, stack);
    if (!one) return { kind: "notFood" };
    ingredients.push(one);
  }
  if (ingredients.length === 0) return { kind: "empty" };
  const found = bestRecipe(LOOKS, station, ingredients);
  if (found) {
    const { dish } = found.recipe;
    return { kind: "named", dish, known: cookbook.includes(dish) };
  }
  return { kind: "plain", dish: plain, name: plainDishName(plain, namesOf(ingredients)) };
}
