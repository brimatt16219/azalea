import {
  BEE_GENES,
  LIVING_TRAITS,
  activeAllele,
  balance,
  livingLevel,
  livingSpent,
} from "@azalea/content";
import { spellLines } from "./spells";
import type { GearRarity, StringKey } from "@azalea/content";
import type { GearSchema, ItemStack } from "@azalea/protocol";
import type { z } from "zod";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import type { EquipSlot } from "../stores/play";

/**
 * Gear on screen (v0.7, 11.1, D-263): a stack's rarity, enchants, quirks and
 * sockets as the bag and the Fight tab show them, the armor slots and the
 * defense they give. Read from the stack alone, never worked out anew.
 */

type Gear = z.infer<typeof GearSchema>;

/** The armor slots, in order (5.8): hat, top, boots. */
export const ARMOR_SLOTS = ["hat", "top", "boots"] as const;

/** What gear a stack carries: its enchants, rarity, quirks and sockets. */
export function gearOf(stack: ItemStack | null | undefined): Gear | undefined {
  const inst = stack?.inst;
  return inst && "gear" in inst ? (inst.gear as Gear | undefined) : undefined;
}

/** The frame a rarity draws round a slot: none for common or none rolled (D-263). */
export function rarityFrame(stack: ItemStack | null | undefined): string | undefined {
  const rarity = gearOf(stack)?.rarity;
  return rarity && rarity !== "common" ? `ui.rarity.${rarity}` : undefined;
}

/** Only a wondrous find shimmers (10.4). */
export const shimmers = (stack: ItemStack | null | undefined) =>
  gearOf(stack)?.rarity === "wondrous";

/** Whether a stack carries an enchant, for the slow glint across its icon (10.4). */
export const isEnchanted = (stack: ItemStack | null | undefined) =>
  (gearOf(stack)?.enchants?.length ?? 0) > 0;

const ROMAN = ["I", "II", "III"] as const;
/** "II" for level 2 (5.7). */
export const roman = (level: number) => ROMAN[Math.max(0, Math.min(2, level - 1))] ?? "I";

const named = (key: string | undefined, fallback: string) => (key ? t(key as StringKey) : fallback);

/** An enchant with its level: "Guarded II". */
export function enchantLabel(id: string, level: number): string {
  return t("ui.gear.enchant", {
    name: named(lookups.enchant(id)?.name, id),
    level: roman(level),
  });
}

/** The name of a rarity: "Wondrous". */
export const rarityName = (rarity: GearRarity) => t(`rarity.${rarity}`);

/**
 * The lines a piece of gear shows under its name, in the bag and the Fight
 * tab: its rarity, each enchant, each quirk with what it does, and each
 * socket with its gem or empty. Nothing for a plain stack.
 */
export function gearLines(stack: ItemStack | null | undefined): string[] {
  const gear = gearOf(stack);
  if (!stack) return [];
  const lines: string[] = [];
  // A seed's genome (v0.8, 5.1): its stats once an Analyzer has read them.
  if (stack.inst && "genome" in stack.inst) {
    const genome = stack.inst.genome;
    if (!genome.known) return [t("ui.genome.unknown")];
    lines.push(
      `${t("ui.genome.growth")} ${genome.growth}, ${t("ui.genome.yield")} ${genome.yield}, ${t("ui.genome.hardiness")} ${genome.hardiness}`,
    );
    for (const trait of genome.traits) lines.push(named(`trait.${trait}.name`, trait));
    return lines;
  }
  // A bee (v0.8, 5.3): its species always, its genes once read.
  if (stack.inst && "bee" in stack.inst) {
    const bee = stack.inst.bee;
    const species = activeAllele(bee.genes, "species");
    lines.push(t("ui.bee.species", { species: named(`${species}.name`, species) }));
    if (bee.cycles !== undefined) lines.push(t("ui.bee.cycles", { n: bee.cycles }));
    if (!bee.known) return [...lines, t("ui.bee.unknown")];
    for (const gene of BEE_GENES) {
      if (gene === "species") continue;
      const value = activeAllele(bee.genes, gene);
      lines.push(
        `${t(`ui.bee.gene.${gene}` as StringKey)}: ${named(`ui.bee.allele.${value}`, value)}`,
      );
    }
    return lines;
  }
  // A crystal's stats and the dim constellation it is attuned to (v0.9, 5.3).
  if (stack.inst && "crystal" in stack.inst) {
    const crystal = stack.inst.crystal;
    lines.push(
      t("ui.crystal.stats", {
        size: crystal.size,
        purity: crystal.purity,
        collectivity: crystal.collectivity,
      }),
    );
    if (crystal.constellation) {
      lines.push(
        t("ui.crystal.attuned", {
          name: named(`${crystal.constellation}.name`, crystal.constellation),
        }),
      );
    }
    return lines;
  }
  // A focus, a spellbook or a parchment: the spell inscribed on it (v0.9, 5.4).
  if (stack.inst && "spell" in stack.inst) return spellLines(stack.inst.spell);
  // Starfall's scroll of the year (v0.9, 5.10): what the world counted.
  if (stack.inst && "year" in stack.inst) {
    const year = stack.inst.year;
    return [
      t("ui.year.day", { day: year.day }),
      t("ui.year.harvested", { count: year.harvested }),
      t("ui.year.fished", { count: year.fished }),
      t("ui.year.met", { count: year.met }),
      t("ui.year.festivals", { count: year.festivals }),
      t("ui.year.blooms", { count: year.blooms }),
      ...(year.dish ? [t("ui.year.dish", { name: named(`${year.dish}.name`, year.dish) })] : []),
    ];
  }
  // A star chart: the constellation copied onto it (v0.9, 5.7).
  if (stack.inst && "chart" in stack.inst) {
    return [t("ui.starChart.of", { name: named(`${stack.inst.chart}.name`, stack.inst.chart) })];
  }
  // A signature dish (v0.8, 5.6) and a prepped ingredient (call 33).
  if (stack.inst && "dish" in stack.inst && stack.inst.dish.signature) {
    lines.push(t("ui.dish.signature", { name: stack.inst.dish.signature }));
  }
  if (stack.inst && "prep" in stack.inst && stack.inst.prep) {
    lines.push(t(`ui.food.prep.${stack.inst.prep}`, { what: "" }).trim());
  }
  const armor = lookups.item(stack.item)?.armor;
  if (armor && armor.defense > 0) lines.push(t("ui.gear.defense", { n: armor.defense }));
  lines.push(...livingLines(stack));
  if (!gear) return lines;
  if (gear.rarity) lines.push(rarityName(gear.rarity));
  for (const one of gear.enchants ?? []) {
    const description = lookups.enchant(one.id)?.description;
    lines.push(
      description
        ? t("ui.gear.line", {
            name: enchantLabel(one.id, one.level),
            what: t(description as StringKey),
          })
        : enchantLabel(one.id, one.level),
    );
  }
  for (const id of gear.quirks ?? []) {
    const quirk = lookups.quirk(id);
    const name = named(quirk?.name, id);
    lines.push(quirk ? t("ui.gear.line", { name, what: t(quirk.description as StringKey) }) : name);
  }
  for (const gem of gear.sockets ?? []) {
    lines.push(
      gem
        ? t("ui.gear.socketGem", { name: named(lookups.item(gem)?.name, gem) })
        : t("ui.gear.socketEmpty"),
    );
  }
  return lines;
}

/**
 * What a living piece has learned (v0.9, 5.2): each trait with a point, its
 * level and points, then how much of its budget it has used.
 */
export function livingLines(stack: ItemStack): string[] {
  if (!lookups.item(stack.item)?.tags.includes("living")) return [];
  const points = stack.inst && "living" in stack.inst ? stack.inst.living : {};
  const lines = LIVING_TRAITS.filter((trait) => (points[trait] ?? 0) > 0).map((trait) =>
    t("ui.gear.living", {
      trait: t(`living.${trait}.name`),
      level: livingLevel(points[trait] ?? 0),
      points: points[trait] ?? 0,
    }),
  );
  lines.push(
    t("ui.gear.livingRoom", { points: livingSpent(points), budget: balance.living.budget }),
  );
  return lines;
}

/** True for a living piece that has learned something, for Rowan's reset. */
export const hasLearned = (stack: ItemStack | null | undefined): boolean =>
  stack !== null &&
  stack !== undefined &&
  stack.inst !== undefined &&
  "living" in stack.inst &&
  livingSpent(stack.inst.living) > 0;

/**
 * The defense a character's gear gives (5.8): each armor piece's own and
 * what the Guarded enchant and any defense effect of the worn gear add.
 */
export function defenseOf(worn: readonly (ItemStack | null)[]): number {
  let total = 0;
  for (const stack of worn) {
    if (!stack) continue;
    total += lookups.item(stack.item)?.armor?.defense ?? 0;
    for (const one of gearOf(stack)?.enchants ?? []) {
      const levels = lookups.enchant(one.id)?.levels ?? [];
      const effects = levels[Math.min(levels.length, Math.max(1, one.level)) - 1] ?? [];
      for (const effect of effects) {
        if (effect.stat === "defense" && effect.op === "add") total += effect.value;
      }
    }
  }
  return total;
}

/** Which armor slot a stack goes in, or -1 when it is not armor. */
export function armorSlotOf(stack: ItemStack | null | undefined): number {
  const slot = stack ? lookups.item(stack.item)?.armor?.slot : undefined;
  return slot ? ARMOR_SLOTS.indexOf(slot) : -1;
}

/** Whether a stack is a gem that can be set in a socket (5.11). */
export const isGem = (stack: ItemStack | null | undefined) =>
  stack ? lookups.item(stack.item)?.gem !== undefined : false;

/** A piece of gear with a free socket, worn or in the bag, and where it is. */
export interface Socketable {
  readonly at: EquipSlot;
  readonly stack: ItemStack;
}

/**
 * Every piece with a free socket (5.11, 6.7): the weapons and accessories
 * worn, the armor, then the bag, as `socket` names them. The gem's own slot
 * is left out.
 */
export function socketables(
  lists: {
    readonly weapons: readonly (ItemStack | null)[];
    readonly accessories: readonly (ItemStack | null)[];
    readonly armor: readonly (ItemStack | null)[];
    readonly inventory: readonly (ItemStack | null)[];
  },
  gemSlot: number,
): Socketable[] {
  const found: Socketable[] = [];
  const look = (c: EquipSlot["c"], list: readonly (ItemStack | null)[]) =>
    list.forEach((stack, slot) => {
      if (!stack || (c === "inv" && slot === gemSlot)) return;
      if ((gearOf(stack)?.sockets ?? []).includes(null)) found.push({ at: { c, slot }, stack });
    });
  look("weapon", lists.weapons);
  look("accessory", lists.accessories);
  look("armor", lists.armor);
  look("inv", lists.inventory);
  return found;
}
