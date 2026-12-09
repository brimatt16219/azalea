import { en, type RecipeDef, type StringKey } from "@azalea/content";
import type { BrewBookView, ItemStack } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { itemName } from "./ItemSlot";
import { tagName } from "./recipes";

/**
 * Brewing and rituals on screen (docs/28-milestone-v0.7-spec.md, 11.1,
 * D-252, D-253, D-254): what the cauldron's and the altar's screens show,
 * worked out from the content and what the host sends.
 */

/** The cauldron's station (5.4). */
export const CAULDRON_STATION = "station.cauldron";

/** The string table, to check a key exists before asking for it. */
const STRING_GUARD: Readonly<Record<string, string>> = en;

/** The Heartwright's Font key: carried, a ritual is asked and begun from anywhere in the zone. */
export const FONT_KEY = "item.font_key";

/** The cauldron's slots, as the sim keeps them (D-252). */
export const BREW_SLOTS = { base: 0, reagents: [1, 2, 3, 4], bottles: 5, out: 6 } as const;

type Ref = RecipeDef["inputs"][number]["ref"];

const fits = (ref: Ref | undefined, item: string): boolean =>
  ref !== undefined &&
  ("item" in ref ? ref.item === item : lookups.item(item)?.tags.includes(ref.tag) === true);

/** Every brew a base makes in the cauldron, by id. */
export function brewsOfBase(base: string): RecipeDef[] {
  return lookups
    .recipesAt(CAULDRON_STATION)
    .filter((recipe) => recipe.brew && fits(recipe.inputs[0]?.ref, base))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** A recipe input's name: an item, or "any <tag>". */
export function refName(ref: Ref): string {
  return "item" in ref ? itemName(ref.item) : tagName(ref.tag);
}

/** What a brew recipe makes, by name ("Swiftness potion x3"). */
export function brewName(recipe: RecipeDef): string {
  const out = recipe.outputs[0];
  return out ? itemName(out.item) : recipe.id;
}

export type BrewHint = BrewBookView["hints"][number];

/** The brew book's page for a base: the brews known with it, and the hints toward the rest (D-235). */
export function pageOf(
  book: BrewBookView,
  base: string,
): { known: RecipeDef[]; hints: BrewHint[]; unknown: number } {
  const brews = brewsOfBase(base);
  const known = brews.filter((recipe) => book.known.includes(recipe.id));
  const hints = book.hints
    .filter((hint) => hint.base === base || brews.some((one) => one.id === hint.recipe))
    .filter((hint) => !book.known.includes(hint.recipe))
    .sort((a, b) => a.recipe.localeCompare(b.recipe));
  return { known, hints, unknown: brews.length - known.length };
}

/** The bases of every brew there is: the first input of each, as an item id or a tag's first item. */
export function allBases(): string[] {
  const bases = new Set<string>();
  for (const recipe of lookups.recipesAt(CAULDRON_STATION)) {
    const ref = recipe.brew ? recipe.inputs[0]?.ref : undefined;
    if (!ref) continue;
    if ("item" in ref) bases.add(ref.item);
    else {
      const first = lookups.items.find((item) => item.tags.includes(ref.tag));
      if (first) bases.add(first.id);
    }
  }
  return [...bases].sort();
}

/** The color of a mark (11.1): green right, amber moved, grey none. */
export function markClass(mark: "right" | "moved" | "none"): string {
  if (mark === "right") return "bg-leaf-3";
  if (mark === "moved") return "bg-warm-4";
  return "bg-stone-3";
}

/** What a cloudy try said of the stirs. */
export function stirsKey(stirs: "right" | "more" | "fewer"): StringKey {
  return stirs === "right"
    ? "ui.cauldron.stirsRight"
    : stirs === "more"
      ? "ui.cauldron.stirsMore"
      : "ui.cauldron.stirsFewer";
}

/**
 * Why the cauldron cannot be stirred yet, as the host would say (6.4), or
 * null when it can. Heat is left to the host, which knows the fire.
 */
export function stirBlock(slots: readonly (ItemStack | null)[], bottles: number): StringKey | null {
  if (!slots[BREW_SLOTS.base]) return "ui.cauldron.needBase";
  if (!BREW_SLOTS.reagents.some((slot) => slots[slot])) return "ui.cauldron.needReagent";
  if (slots[BREW_SLOTS.out]) return "ui.cauldron.takeOut";
  if ((slots[BREW_SLOTS.bottles]?.count ?? 0) < bottles) return "ui.cauldron.needBottles";
  return null;
}

/** A ritual's name: `recipe.ritual_<key>` is `ritual.<key>.name` (5.5). */
export function ritualName(recipeId: string): string {
  const key = recipeId.replace(/^recipe\.ritual_/, "");
  const name = `ritual.${key}.name`;
  return name in STRING_GUARD ? t(name as StringKey) : recipeId;
}

/** A ritual's line on what it does. */
export function ritualText(recipeId: string): string {
  const key = recipeId.replace(/^recipe\.ritual_/, "");
  const text = `ritual.${key}.text`;
  return text in STRING_GUARD ? t(text as StringKey) : "";
}

/** What a ritual lacks, in words (6.6): an item, a tag, or one of the host's words. */
export function lackText(lack: string): string {
  if (lack.startsWith("tag:")) return tagName(lack.slice(4));
  if (lack.startsWith("item.")) return itemName(lack);
  const key = `ui.altar.lack.${lack}`;
  return key in STRING_GUARD ? t(key as StringKey) : lack;
}

/** How far along a ritual is, from 0 to 1, from its seconds left. */
export function ritualDone(recipeId: string, left: number): number {
  const total = lookups.recipe(recipeId)?.timeSec ?? 0;
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - left / total));
}

/** True when a brew is thrown rather than drunk. */
export function isSplash(itemId: string): boolean {
  const use = lookups.item(itemId)?.use;
  return use?.kind === "brew" && use.brew === "splash";
}
