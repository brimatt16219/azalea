import { hashOf, seeded } from "./research";
import type { EnchantDef, GEAR_KINDS, ItemDef } from "./schema";

/**
 * The Enchanting Lectern's roll (docs/28-milestone-v0.7-spec.md, 4 and 5.7,
 * D-238). Pure, as `makePuzzle`: the sim works the offers out again when an
 * enchant is taken, so a client can never choose its own, and the client
 * shows the same three. The seed moves on only with an enchant, so reopening
 * the lectern changes nothing.
 */

export type GearKind = (typeof GEAR_KINDS)[number];

/** The kinds of gear an item is, which enchants go on (5.7). None: it takes no enchant. */
export function gearKindsOf(item: ItemDef | undefined): GearKind[] {
  if (!item) return [];
  const kinds: GearKind[] = [];
  if (item.tool) {
    kinds.push("tool");
    if (item.tool.kind === "rod" || item.tool.kind === "hoe" || item.tool.kind === "sickle") {
      kinds.push(item.tool.kind);
    }
  }
  if (item.weapon) kinds.push("weapon");
  if (item.armor) kinds.push("armor", item.armor.slot);
  if (item.accessory) kinds.push("accessory");
  return kinds;
}

/** True when an enchant goes on an item. */
export function enchantFits(enchant: EnchantDef, item: ItemDef | undefined): boolean {
  const kinds = gearKindsOf(item);
  return enchant.fits.some((kind) => kinds.includes(kind));
}

/** What the shelves round a lectern add up to: power, and weight by essence family. */
export interface Shelves {
  readonly power: number;
  readonly weights: Readonly<Record<string, number>>;
}

export interface LecternRules {
  readonly levelTwo: number;
  readonly levelThree: number;
  readonly offers: number;
  readonly essencesPerLevel: number;
  readonly nectarPerLevel: number;
  readonly runeFrom: number;
}

/** One offer: an enchant, its level and what it costs. */
export interface Offer {
  readonly enchant: string;
  readonly level: number;
  /** Essences of the enchant's family (the first of its families). */
  readonly essence: string;
  readonly essences: number;
  readonly nectar: number;
  /** A rune from `runeFrom` up. */
  readonly rune?: string;
}

/** The highest level the shelves allow (5.7): power 0 to 4 is I, 5 to 9 II, from 10 III. */
export function levelCap(power: number, rules: LecternRules): number {
  if (power >= rules.levelThree) return 3;
  if (power >= rules.levelTwo) return 2;
  return 1;
}

/** The seed of an item's offers for a character (5.7): `character:item:enchantSeed:shelves`. */
export function lecternSeed(
  character: string,
  item: string,
  enchantSeed: number,
  shelves: Shelves,
): string {
  const weights = Object.keys(shelves.weights)
    .sort()
    .map((family) => `${family}=${shelves.weights[family]}`)
    .join(",");
  return `${character}:${item}:${enchantSeed}:${shelves.power}/${weights}`;
}

/**
 * The offers of a lectern (5.7): up to `count` enchants the item takes and
 * does not hold, drawn by weight (1, and the weight of each essence shelf of
 * one of the enchant's families), each at a level up to the shelves' cap and
 * its own most. `held` names the enchants already on the item.
 */
export function lecternOffers(
  seed: string,
  item: ItemDef | undefined,
  held: readonly string[],
  shelves: Shelves,
  enchants: readonly EnchantDef[],
  rules: LecternRules,
  count = rules.offers,
): Offer[] {
  const random = seeded(hashOf(seed));
  const pool = enchants
    .filter((one) => enchantFits(one, item) && !held.includes(one.id))
    .map((one) => ({
      def: one,
      weight: 1 + one.families.reduce((sum, family) => sum + (shelves.weights[family] ?? 0), 0),
    }));
  const cap = levelCap(shelves.power, rules);
  const offers: Offer[] = [];
  while (offers.length < count && pool.length > 0) {
    const total = pool.reduce((sum, one) => sum + one.weight, 0);
    let roll = random() * total;
    let at = 0;
    for (; at < pool.length - 1; at++) {
      roll -= pool[at]?.weight ?? 0;
      if (roll < 0) break;
    }
    const [picked] = pool.splice(at, 1);
    if (!picked) break;
    const most = Math.min(cap, picked.def.levels.length);
    // Lean toward the top the shelves allow: the square of a roll is small more often.
    const level = Math.max(1, most - Math.floor(random() * random() * most));
    const family = picked.def.families[0] ?? "grove";
    offers.push({
      enchant: picked.def.id,
      level,
      essence: `item.essence_${family}`,
      essences: rules.essencesPerLevel * level,
      nectar: rules.nectarPerLevel * level,
      ...(level >= rules.runeFrom ? { rune: picked.def.rune } : {}),
    });
  }
  return offers;
}
