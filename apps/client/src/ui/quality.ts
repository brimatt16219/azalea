import { mutationLook, type MutationDef, type StringKey } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";

/**
 * How a harvest is shown (docs/24-milestone-v0.3-spec.md, 6.5 and 5.4): its
 * stars as a badge, its mutation as a look of the item's own sprite.
 */
export interface Quality {
  readonly stars: 0 | 1 | 2 | 3;
  readonly mutation?: MutationDef;
}

/** Mutations that twinkle where they are shown. */
const TWINKLES = new Set(["mutation.golden", "mutation.rainbow"]);
/** A Giant is the same picture, one size up. */
const GIANT = "mutation.giant";

export function qualityOf(stack: ItemStack): Quality {
  const inst = stack.inst;
  // A cooked dish carries its stars with its numbers (6.7).
  if (inst && "dish" in inst) return { stars: inst.dish.stars };
  if (!inst || !("stars" in inst)) return { stars: 0 };
  const mutation =
    "mutation" in inst && inst.mutation ? lookups.mutation(inst.mutation) : undefined;
  return { stars: inst.stars, ...(mutation ? { mutation } : {}) };
}

/** The sprite that draws a stack: the mutation's look of the item's sprite, when it has one. */
export function stackSprite(stack: ItemStack, quality = qualityOf(stack)): string {
  const sprite = lookups.item(stack.item)?.sprite ?? stack.item;
  return quality.mutation ? mutationLook(sprite, quality.mutation.variant) : sprite;
}

export const isGiant = (quality: Quality) => quality.mutation?.id === GIANT;
export const twinkles = (quality: Quality) =>
  quality.mutation !== undefined && TWINKLES.has(quality.mutation.id);

const nameOf = (item: string): string => {
  const key = lookups.item(item)?.name;
  return key ? t(key as StringKey) : item;
};

/** A plain dish named after what went in: "Potato and bean soup" (6.7). */
export function plainDishName(dish: string, from: readonly string[]): string {
  const [a, b] = from;
  const kind = nameOf(dish).toLocaleLowerCase();
  if (!a) return nameOf(dish);
  if (!b) return t("ui.dish.plainOne", { a: nameOf(a), dish: kind });
  return t("ui.dish.plainTwo", { a: nameOf(a), b: nameOf(b).toLocaleLowerCase(), dish: kind });
}

/** "Dewy Turnip": the item's name with its mutation, if any. */
export function stackName(stack: ItemStack, quality = qualityOf(stack)): string {
  const from = stack.inst && "dish" in stack.inst ? stack.inst.dish.from : undefined;
  if (from) return plainDishName(stack.item, from);
  const name = nameOf(stack.item);
  return quality.mutation
    ? t("ui.item.mutated", { mutation: t(quality.mutation.name as StringKey), name })
    : name;
}

/** "Dewy Turnip, 2 stars", for a label read aloud. */
export function stackLabel(stack: ItemStack, quality = qualityOf(stack)): string {
  const name = stackName(stack, quality);
  return quality.stars > 0 ? t("ui.item.starred", { name, stars: quality.stars }) : name;
}
