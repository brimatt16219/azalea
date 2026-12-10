import { balance } from "../balance";
import type { CookNeed, ItemDef } from "../schema";
import { species } from "./growth";
import { cookRecipes } from "./kitchen";

/**
 * Sell prices in Pels (docs/24-milestone-v0.3-spec.md, 5.11 and 6.9), set
 * from rules rather than one by one, so a new crop or dish is priced the day
 * it is added:
 *
 * - a crop by the growth days of its first harvest,
 * - a flower by its rarity, a fruit and a mushroom by their group,
 * - a fish by its rarity (set beside it in `waters.ts`),
 * - a named dish by what its needs are worth, times `dishMul`,
 * - a plain dish at one price, whatever went in,
 * - everything else from the short table in `balance.economy.prices.items`.
 *
 * Nothing else sells. The crate takes only what has a price.
 */

const rules = balance.economy.prices;
const PLAIN_DISHES = new Set([
  "item.plain_soup",
  "item.plain_fry",
  "item.plain_bake",
  "item.plain_salad",
  // v0.8 (5.6).
  "item.grilled_plate",
  "item.smoked_bites",
  "item.steamed_bun",
  "item.plain_sweet",
  "item.house_tea",
]);

/** What a crop or flower is worth, by the item its harvest gives first. */
const FROM_SPECIES = new Map<string, number>();
for (const grown of species) {
  if (grown.kind !== "crop" && grown.kind !== "flower") continue;
  const first = grown.harvest.rolls[0]?.item;
  if (!first || FROM_SPECIES.has(first)) continue;
  if (grown.kind === "crop") {
    const days = (grown.stages * grown.stageSec) / balance.farming.growthDaySec;
    const { perDay, min, max } = rules.crop;
    FROM_SPECIES.set(first, Math.min(max, Math.max(min, Math.round(perDay * days))));
  } else {
    FROM_SPECIES.set(
      first,
      grown.rarity === "common" ? rules.flower.common : rules.flower.uncommon,
    );
  }
}

/**
 * A flower's type as a tag, `flower_<type>`, by the species that gives it
 * (D-248), so a recipe at the Petal Apothecary can ask for "2 solar".
 */
const FLOWER_TYPE = new Map<string, string>();
for (const grown of species) {
  if (grown.kind !== "flower") continue;
  const first = grown.harvest.rolls[0]?.item;
  if (first && !FLOWER_TYPE.has(first)) FLOWER_TYPE.set(first, grown.type);
}

const EXPLICIT: Readonly<Record<string, number>> = rules.items;

/** What the first harvest of a crop or flower sells for (Fern prices seeds from it). */
export function harvestPrice(itemId: string): number | undefined {
  return FROM_SPECIES.get(itemId);
}

/** What the price rules say an item sells for, before any dish is worked out. */
function basePrice(item: Pick<ItemDef, "id" | "food" | "sellPrice" | "tags">): number | undefined {
  if (item.sellPrice !== undefined) return item.sellPrice;
  if (item.tags.includes("relic")) return rules.relic;
  if (item.tags.includes("gem")) return rules.gem;
  const explicit = EXPLICIT[item.id];
  if (explicit !== undefined) return explicit;
  const grown = FROM_SPECIES.get(item.id);
  // A crop's harvest that is not food (flax gives fiber) is priced in the table, if at all.
  if (grown !== undefined && item.food) return grown;
  if (item.food?.group === "fruit") return rules.fruit;
  if (item.food?.group === "fungus") return rules.mushroom;
  if (PLAIN_DISHES.has(item.id)) return rules.plainDish;
  return undefined;
}

/**
 * Gives every item its sell price (and a flower its type tag), keeping each definition's literal type.
 * A named dish is priced from its needs, which may be any other priced item.
 */
export function priced<const T extends readonly ItemDef[]>(
  list: T,
): { readonly [K in keyof T]: T[K] & { readonly sellPrice?: number } } {
  const byId = new Map(list.map((item) => [item.id, item]));
  const needPrice = (need: CookNeed): number => {
    if ("item" in need) {
      const item = byId.get(need.item);
      return item ? (basePrice(item) ?? 0) : 0;
    }
    if ("group" in need) return rules.group[need.group];
    // A tagged need (any berry) is a fruit.
    return rules.fruit;
  };
  const dishPrices = new Map<string, number>(
    cookRecipes.map((recipe) => {
      const worth = recipe.needs.reduce((sum, need) => sum + needPrice(need), 0);
      return [recipe.dish, Math.max(1, Math.round(worth * rules.dishMul))] as const;
    }),
  );
  return list.map((item) => {
    const price = dishPrices.get(item.id) ?? basePrice(item);
    const type = FLOWER_TYPE.get(item.id);
    const typed = type ? { ...item, tags: [...item.tags, `flower_${type}`] } : item;
    return price === undefined ? typed : { ...typed, sellPrice: price };
  }) as unknown as { readonly [K in keyof T]: T[K] & { readonly sellPrice?: number } };
}
