import { balance, content, type ServiceDef } from "@azalea/content";
import type { ItemStack, ProjectState } from "@azalea/protocol";
import { componentOf } from "@azalea/sim";
import { lookups } from "../net/WorldMirror";
import { seasonOfDay } from "./days";

/**
 * The villagers' services as the dialogue offers them (docs/25-milestone-v0.4-spec.md,
 * 5.17, D-122, D-126). Pure, so it is tested without a screen. The host
 * still checks every rule: these only say what is worth offering.
 */

/** What the services screen asks for before a service can be used. */
export type ServiceAsk =
  /** Nothing: one button. */
  | "ask"
  /** A farmland, picked in the world. */
  | "field"
  /** A seed stack from the bag and a seed in season. */
  | "seeds"
  /** A plot and its feature, on the plot screen. */
  | "plot"
  /** A chest, picked in the world, then a thing in it. */
  | "chest"
  /** A resource sapling. */
  | "sapling"
  /** A weapon, in a weapon slot or the bag. */
  | "weapon"
  /** A tool or a weapon. */
  | "head"
  /** A project's site, then its new spot in the world. */
  | "site"
  /** A dye, then the outfit or a piece picked in the world (D-135). */
  | "dye"
  /** A relic from the bag (Fennick's appraisal). */
  | "relic"
  /** A stack of glass from the bag (Tansy frames it, D-189). */
  | "glass"
  /** A flower from the bag (Tansy keeps it in glass, D-189; Juniper presses it). */
  | "flower"
  /** A brew's base from the bag (Juniper reads a brew of it, v0.7, 5.2). */
  | "base"
  /** An entry of the Field Journal not yet known (Quill's hint, v0.7, 5.1). */
  | "entry"
  /** Two aspects, one to give points of and one to get (Quill's trade, v0.7, 5.1). */
  | "trade"
  /** Gear with a gem in a socket (Odette's unset, v0.7, 5.11). */
  | "gemmed"
  /** An entry of the Field Journal we know (Wick binds a note of it, D-267). */
  | "known"
  /** Gear with an enchant, then the enchant (Wick lifts it onto a page, D-267). */
  | "enchanted"
  /** A workshop sign on the island, then one of its lines (Brie's set a ledger, v0.8, 5.7). */
  | "ledger"
  /** A living piece worn or in the bag that has learned something (Rowan's reset, v0.9, 5.2). */
  | "living"
  /** A holder in the bag with a spell, then for a reinscribing the holder it goes to (Sable, v0.9, 5.4). */
  | "spell"
  /** A golem of the island, then for a tuning a body from the bag (Otis, D-370, D-371). */
  | "golem";

const ASKS: Record<ServiceDef["kind"], ServiceAsk> = {
  soil_reading: "field",
  seed_swap: "seeds",
  raise_plot: "plot",
  fetch: "chest",
  graft: "sapling",
  temper: "weapon",
  rework: "head",
  recipe_of_day: "ask",
  fish_of_day: "ask",
  move_site: "site",
  thanks: "ask",
  dye: "dye",
  appraise: "relic",
  dig: "ask",
  research_hint: "entry",
  trade_points: "trade",
  frame_window: "glass",
  keepsake: "flower",
  read_wind: "ask",
  spar: "ask",
  sailing_song: "ask",
  read_brew: "base",
  press: "flower",
  unset: "gemmed",
  copy_note: "known",
  lift_enchant: "enchanted",
  set_ledger: "ledger",
  read_crop: "field",
  read_bee: "ask",
  calm_hive: "chest",
  taste: "ask",
  cross_hint: "ask",
  appraise_set: "ask",
  restore_relic: "ask",
  read_stack: "ask",
  keep_seed: "field",
  // Rowan reads a Font picked in the world (v0.9, 5.7).
  read_font: "field",
  reset_living: "living",
  // Astra reads tonight's sky, and copies the constellation attuned to or first traced (v0.9, 5.7).
  tonights_sky: "ask",
  copy_constellation: "ask",
  // Sable reads a spell, and moves one to another holder (v0.9, 5.4, D-360).
  read_spell: "spell",
  reinscribe: "spell",
  // Otis winds a golem whose bench is picked in the world, and tunes its core (v0.9, 5.7).
  wind_golem: "golem",
  tune_core: "golem",
};

/** The brew bases in the bag, each item once: water in a bucket, milk or flower tea (5.4). */
export function brewBases(inventory: readonly (ItemStack | null)[]): string[] {
  const items = inventory.flatMap((stack) => {
    const def = stack ? lookups.item(stack.item) : undefined;
    const base =
      def &&
      (def.tags.includes("bucket_water") || def.id === "item.milk" || def.id === "item.flower_tea");
    return base && stack ? [stack.item] : [];
  });
  return [...new Set(items)];
}

/** Bag slots holding something with a tag: a relic for Fennick, glass or a flower for Tansy. */
export function taggedSlots(inventory: readonly (ItemStack | null)[], tag: string): number[] {
  return inventory.flatMap((stack, slot) =>
    stack && lookups.item(stack.item)?.tags.includes(tag) ? [slot] : [],
  );
}

export function serviceAsk(def: ServiceDef): ServiceAsk {
  return ASKS[def.kind];
}

/** A villager's services, fewest hearts first. */
export function servicesOf(villager: string): ServiceDef[] {
  return (content.services ?? [])
    .filter((def) => def.villager === villager)
    .sort((a, b) => a.hearts - b.hearts);
}

/** The crop species a seed or sapling item plants, if it plants one. */
function speciesOf(item: string) {
  const places = lookups.item(item)?.places;
  const te = places ? lookups.tileEntityDef(places) : undefined;
  const id = componentOf(te, "growable")?.species;
  return id ? lookups.species(id) : undefined;
}

/** Seeds of crops that grow on `day`'s season: what Fern can swap for. */
export function seedsInSeason(day: number): string[] {
  const season = seasonOfDay(day);
  return lookups.items
    .filter((item) => {
      if (!item.tags.includes("seed")) return false;
      const species = speciesOf(item.id);
      return species?.kind === "crop" && (!season || (species.seasons ?? []).includes(season.id));
    })
    .map((item) => item.id);
}

/** Bag slots holding enough seeds of one crop for Fern's swap. */
export function swapSlots(inventory: readonly (ItemStack | null)[]): number[] {
  const need = balance.services.seedSwap;
  return inventory.flatMap((stack, slot) =>
    stack && !stack.inst && stack.count >= need && lookups.item(stack.item)?.tags.includes("seed")
      ? [slot]
      : [],
  );
}

/** The resource saplings Wren may graft: the host takes those the island has grown before. */
export function graftable(): string[] {
  return lookups.items
    .filter((item) => {
      const species = speciesOf(item.id);
      return species?.kind === "tree" && (species.tags ?? []).includes("resource_tree");
    })
    .map((item) => item.id);
}

/** Where a thing Odette works on sits: a weapon slot or a bag slot. */
export type HeldAt = { weaponSlot: number } | { slot: number };

export interface Workable {
  readonly at: HeldAt;
  readonly stack: ItemStack;
  /** What the next level of temper asks, each an item and a count, for a weapon below the top. */
  readonly ingots?: readonly (readonly [string, number])[];
}

/** A weapon's own numbers, plain for one that never had any. */
function weaponOf(stack: ItemStack): { stars: number; temper: number } | undefined {
  if (stack.inst && "weapon" in stack.inst) return stack.inst.weapon;
  return lookups.item(stack.item)?.weapon ? { stars: 0, temper: 0 } : undefined;
}

/**
 * Everything a villager could temper (weapons below level 5, of the kind the
 * service takes: Greta's skysilver, D-194) or rework (below three stars).
 */
export function workables(
  kind: "temper" | "rework" | "unset",
  weapons: readonly (ItemStack | null)[],
  inventory: readonly (ItemStack | null)[],
  def?: ServiceDef,
): Workable[] {
  const found: Workable[] = [];
  const own = def?.temper;
  const levels: readonly (readonly (readonly [string, number])[])[] = own
    ? own.levels.map((level) => level.map(({ item, count }) => [item, count] as const))
    : balance.temper.ingots.map((one) => [one]);
  const look = (stack: ItemStack | null, at: HeldAt) => {
    if (!stack) return;
    const weapon = weaponOf(stack);
    if (kind === "unset") {
      const inst = stack.inst;
      const sockets = inst && "gear" in inst ? (inst.gear?.sockets ?? []) : [];
      if (sockets.some((gem) => gem !== null)) found.push({ at, stack });
      return;
    }
    if (kind === "temper") {
      const tags = lookups.item(stack.item)?.tags ?? [];
      if (own?.only && !tags.includes(own.only)) return;
      if (own?.skip && tags.includes(own.skip)) return;
      const top = Math.min(balance.temper.maxLevel, levels.length);
      if (!weapon || weapon.temper >= top) return;
      const cost = levels[weapon.temper];
      found.push({ at, stack, ...(cost ? { ingots: cost } : {}) });
      return;
    }
    const most = balance.services.reworkStars;
    const tool = stack.inst && "tool" in stack.inst ? stack.inst.tool : undefined;
    if (tool ? tool.quality < most : weapon ? weapon.stars < most : false) {
      found.push({ at, stack });
    }
  };
  weapons.forEach((stack, slot) => look(stack, { weaponSlot: slot }));
  inventory.forEach((stack, slot) => look(stack, { slot }));
  return found;
}

/** Gear in a weapon slot or the bag with an enchant to lift (D-267), and its enchants. */
export function enchantedGear(
  weapons: readonly (ItemStack | null)[],
  inventory: readonly (ItemStack | null)[],
): { at: HeldAt; stack: ItemStack; enchants: { id: string; level: number }[] }[] {
  const found: { at: HeldAt; stack: ItemStack; enchants: { id: string; level: number }[] }[] = [];
  const look = (stack: ItemStack | null, at: HeldAt) => {
    const inst = stack?.inst;
    const enchants = inst && "gear" in inst ? (inst.gear?.enchants ?? []) : [];
    if (stack && enchants.length > 0) found.push({ at, stack, enchants: [...enchants] });
  };
  weapons.forEach((stack, slot) => look(stack, { weaponSlot: slot }));
  inventory.forEach((stack, slot) => look(stack, { slot }));
  return found;
}

/** The sites Linden can move: set out, not opened yet. */
export function movableSites(projects: Readonly<Record<string, ProjectState>>): string[] {
  return Object.entries(projects)
    .filter(([, state]) => !state.done)
    .map(([id]) => id)
    .sort();
}
