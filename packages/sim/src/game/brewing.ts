import { thriftySpares } from "./gear";
import { HOME_ZONE, type RecipeDef } from "@azalea/content";
import type { ItemStack } from "../world/tileEntities";
import { maxHealthOf } from "./combat";
import { brewedInRoom } from "./dungeons";
import { warm } from "./cooking";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { showerAt } from "./growing";
import { addStack, takeFromSlot, type Slots } from "./inventory";
import { addXp, itemMatcher, statOf } from "./skills";
import type { BrewBook, BrewHint, BrewMark, Cell, GameReject, Player } from "./state";
import { runEvent } from "./tick";

/**
 * Brewing (docs/28-milestone-v0.7-spec.md, 5.4 and 6.4, D-235, D-252). A
 * cauldron over a fire holds a base, up to four reagents in order and the
 * empty bottles. Each `work` on it is a stir; 2 s after the last stir the
 * brew settles: a recipe of that base with those reagents, in that order,
 * and that many stirs gives its bottles and joins the world's brew book; any
 * other brew gives cloudy brews and marks each reagent against the recipe of
 * the base it was nearest. Nothing is ever taken for nothing (call 37).
 */

type Outcome = GameReject | undefined;

/** The cauldron's slots (spec 11.1): the base, four reagents, the bottles, what it made. */
export const BASE_SLOT = 0;
export const REAGENT_SLOTS = [1, 2, 3, 4] as const;
export const BOTTLE_SLOT = 5;
export const OUT_SLOT = 6;

const ARCANA = "skill.arcana";
const CAULDRON = "te.cauldron";

const brewKey = (cell: Cell) => `brew:${cell.x},${cell.y},${cell.z}`;

interface Cauldron {
  readonly entity: NonNullable<ReturnType<ZoneDraft["entity"]>>;
  readonly station: string;
  readonly cloudy: string;
  readonly slots: Slots;
}

/** The cauldron in a cell, if one stands there. */
export function cauldronAt(zone: ZoneDraft, cell: Cell): Cauldron | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  const cauldron = componentOf(def, "cauldron");
  const slots = entity?.state.container?.slots;
  if (!entity || !cauldron || !slots) return undefined;
  return { entity, station: cauldron.station, cloudy: cauldron.cloudy, slots };
}

/** True while a cauldron's brew is being stirred: nothing goes in or out (6.4). */
export function brewing(zone: ZoneDraft, cell: Cell): boolean {
  return (zone.entity(cell.x, cell.y, cell.z)?.state.brew?.stirs ?? 0) > 0;
}

/** The reagents in a cauldron, in slot order, empty slots left out. */
function reagentsIn(slots: Slots): ItemStack[] {
  return REAGENT_SLOTS.flatMap((slot) => {
    const stack = slots[slot];
    return stack ? [stack] : [];
  });
}

/** The brews a base makes at a station: every recipe whose first input it fits. */
function brewsOf(draft: Draft, station: string, base: string): RecipeDef[] {
  return draft.lookups
    .recipesAt(station)
    .filter(
      (recipe) => recipe.brew && recipe.inputs[0] && itemMatcher(draft, recipe.inputs[0].ref)(base),
    );
}

/** True when a recipe is exactly these reagents, in order, with enough of each. */
function matches(draft: Draft, recipe: RecipeDef, reagents: readonly ItemStack[]): boolean {
  const wanted = recipe.inputs.slice(1);
  if (wanted.length !== reagents.length) return false;
  return wanted.every((input, at) => {
    const stack = reagents[at];
    return (
      stack !== undefined && stack.count >= input.count && itemMatcher(draft, input.ref)(stack.item)
    );
  });
}

/** The item a recipe's reagent asks for, as an id (a tag names its first item). */
function reagentItem(draft: Draft, recipe: RecipeDef, at: number): string {
  const ref = recipe.inputs[at + 1]?.ref;
  if (!ref) return "";
  if ("item" in ref) return ref.item;
  return draft.lookups.items.find((item) => item.tags.includes(ref.tag))?.id ?? "";
}

/**
 * The marks of a cloudy try against a recipe (call 10): each reagent is
 * `right` in its slot, `moved` when the recipe has it in another slot, or
 * `none`.
 */
export function marksOf(draft: Draft, recipe: RecipeDef, items: readonly string[]): BrewMark[] {
  const wanted = recipe.inputs.slice(1).map((input) => itemMatcher(draft, input.ref));
  return items.map((item, at) => {
    if (wanted[at]?.(item)) return "right";
    return wanted.some((fits) => fits(item)) ? "moved" : "none";
  });
}

/** How many of a try's reagents a recipe has anywhere: what makes a recipe the nearest. */
function shared(draft: Draft, recipe: RecipeDef, items: readonly string[]): number {
  const wanted = recipe.inputs.slice(1).map((input) => itemMatcher(draft, input.ref));
  return items.filter((item) => wanted.some((fits) => fits(item))).length;
}

/** The recipe of a base a cloudy try was nearest: the most reagents shared, ties by id. */
export function nearestBrew(
  draft: Draft,
  station: string,
  base: string,
  items: readonly string[],
): RecipeDef | undefined {
  let best: { recipe: RecipeDef; score: number } | undefined;
  const sorted = [...brewsOf(draft, station, base)].sort((a, b) => a.id.localeCompare(b.id));
  for (const recipe of sorted) {
    const score = shared(draft, recipe, items);
    if (!best || score > best.score) best = { recipe, score };
  }
  return best?.recipe;
}

const rights = (marks: readonly BrewMark[]) => marks.filter((one) => one === "right").length;

/** Keeps a cloudy try in the brew book, for the recipe it was nearest, if it says more. */
function keepHint(book: BrewBook, hint: BrewHint): BrewBook {
  if (book.known.includes(hint.recipe)) return book;
  const old = book.hints.find((one) => one.recipe === hint.recipe);
  if (old && rights(old.marks) > rights(hint.marks)) return book;
  return { ...book, hints: [...book.hints.filter((one) => one !== old), hint] };
}

/**
 * `work` on a cauldron: a stir (6.4). It needs a base, a reagent, a fire by
 * it, the bottles a bottled brew fills and nothing waiting in its output.
 */
export function stir(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const cauldron = cauldronAt(zone, cell);
  if (!cauldron) return "wrong_target";
  const { slots, entity } = cauldron;
  if (!slots[BASE_SLOT] || reagentsIn(slots).length === 0) return "missing";
  if (!warm(zone, cell)) return "needs_heat";
  if (slots[OUT_SLOT]) return "busy";
  const rules = draft.balance.brewing;
  if ((slots[BOTTLE_SLOT]?.count ?? 0) < rules.bottles) return "missing";
  const stirs = entity.state.brew?.stirs ?? 0;
  if (stirs >= rules.maxStirs) return "busy";
  zone.putEntity({
    ...entity,
    state: {
      ...entity.state,
      brew: { ...(entity.state.brew ?? {}), stirs: stirs + 1, by: player.profileId },
    },
  });
  zone.schedule({
    atTick: draft.tick + ticks(rules.settleSec),
    key: brewKey(cell),
    kind: "brew",
    x: cell.x,
    y: cell.y,
    z: cell.z,
  });
  return undefined;
}

/** Takes `count` from a slot, emptying a bucket into its empty form where it has one. */
function spend(draft: Draft, slots: Slots, slot: number, count: number, emptied: boolean): Slots {
  const held = slots[slot];
  const next: (ItemStack | null)[] = [...slots];
  if (!held) return next;
  const empty = emptied ? draft.lookups.item(held.item)?.charges?.emptyItem : undefined;
  if (empty) {
    // A bucket gives a charge at a time, and the last leaves the empty bucket (D-216).
    const charges = held.inst && "charges" in held.inst ? held.inst.charges : 1;
    next[slot] =
      charges > 1
        ? { ...held, inst: { charges: charges - 1 } }
        : (draft.stacksOf(empty, 1)[0] ?? null);
    return next;
  }
  next[slot] = held.count > count ? { ...held, count: held.count - count } : null;
  return next;
}

/**
 * A brew settles (6.4): a match gives its output and joins the book, a miss
 * gives cloudy brews and its marks. Either way the base, the reagents and
 * the bottles it filled are taken, and the stirrer gets the Arcana XP.
 */
export function brewDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const cauldron = cauldronAt(zone, cell);
  const state = cauldron?.entity.state.brew;
  if (!cauldron || !state || state.stirs <= 0) return;
  const { slots, entity } = cauldron;
  const rules = draft.balance.brewing;
  const base = slots[BASE_SLOT];
  const reagents = reagentsIn(slots);
  // Something was taken out between stirs: nothing is brewed and nothing taken.
  if (!base || reagents.length === 0) {
    zone.putEntity({ ...entity, state: { ...entity.state, brew: { stirs: 0, by: null } } });
    return;
  }
  const items = reagents.map((stack) => stack.item);
  const recipe = brewsOf(draft, cauldron.station, base.item).find(
    (one) => one.brew?.stirs === state.stirs && matches(draft, one, reagents),
  );

  let next: Slots = slots;
  let made: ItemStack[];
  let last: NonNullable<NonNullable<typeof entity.state.brew>["last"]>;
  if (recipe) {
    const baseInput = recipe.inputs[0];
    next = spend(draft, next, BASE_SLOT, 1, baseInput?.emptied === true);
    let at = 0;
    for (const slot of REAGENT_SLOTS) {
      if (!slots[slot]) continue;
      next = spend(draft, next, slot, recipe.inputs[at + 1]?.count ?? 1, false);
      at++;
    }
    if (recipe.brew?.bottled !== false)
      next = spend(draft, next, BOTTLE_SLOT, rules.bottles, false);
    made = recipe.outputs.flatMap((output) => draft.stacksOf(output.item, output.count));
    last = { made: recipe.id, slots: items, marks: items.map(() => "right"), stirs: "right" };
    const hinted = draft.brewBook.hints.some((hint) => hint.recipe === recipe.id);
    if (!draft.brewBook.known.includes(recipe.id)) {
      draft.brewBook = {
        known: [...draft.brewBook.known, recipe.id],
        hints: draft.brewBook.hints.filter((hint) => hint.recipe !== recipe.id),
      };
      draft.out.push({ type: "brewBook" });
    }
    draft.count("brewed", recipe.id);
    if (hinted) draft.count("hint_brewed", recipe.id);
  } else {
    // A cloudy brew takes one of each, and the bottles it fills (call 37).
    next = spend(draft, next, BASE_SLOT, 1, true);
    for (const slot of REAGENT_SLOTS) if (slots[slot]) next = spend(draft, next, slot, 1, false);
    next = spend(draft, next, BOTTLE_SLOT, rules.bottles, false);
    made = draft.stacksOf(cauldron.cloudy, rules.bottles);
    const near = nearestBrew(draft, cauldron.station, base.item, items);
    const marks = near ? marksOf(draft, near, items) : items.map((): BrewMark => "none");
    const wanted = near?.brew?.stirs ?? state.stirs;
    const stirs = wanted === state.stirs ? "right" : wanted > state.stirs ? "more" : "fewer";
    last = { made: null, slots: items, marks, stirs };
    if (near) {
      const book = keepHint(draft.brewBook, {
        recipe: near.id,
        base: base.item,
        slots: items,
        marks,
        stirs,
      });
      if (book !== draft.brewBook) {
        draft.brewBook = book;
        draft.out.push({ type: "brewBook" });
      }
    }
    draft.count("cloudy", cauldron.cloudy);
  }

  let out: Slots = next;
  const left: ItemStack[] = [];
  for (const stack of made) {
    const target: (ItemStack | null)[] = [...out];
    const into = addStack([target[OUT_SLOT] ?? null], stack, draft.lookups.item);
    target[OUT_SLOT] = into.slots[0] ?? null;
    out = target;
    if (into.left > 0) left.push({ ...stack, count: into.left });
  }
  zone.putEntity({
    ...entity,
    state: {
      ...entity.state,
      container: { ...entity.state.container, slots: out },
      brew: { stirs: 0, by: null, last },
    },
  });
  // Room was kept when it began (its output empty); should that fail, nothing is lost.
  zone.spawnDrops(left, cell.x + 0.5, cell.y + 0.5, 2 * cell.z);
  // A brew room's own recipe solves it (5.10).
  if (recipe) brewedInRoom(draft, zone, entity, recipe.id);
  if (state.by) {
    addXp(
      draft,
      state.by,
      { skill: ARCANA, amount: recipe ? rules.xp : rules.cloudyXp },
      1,
      "florabinding",
    );
  }
}

/** The brew book's recipe ids, for a base: what Juniper reads from (5.2). */
function unknownOf(draft: Draft, station: string, base: string): RecipeDef[] {
  return brewsOf(draft, station, base)
    .filter((recipe) => !draft.brewBook.known.includes(recipe.id))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Juniper reads a brew (5.2): of the base given, the brew nobody has made
 * that the book has the best hint for (else the first by id), and one of
 * its reagents not yet marked right, which the book keeps as right from
 * then on. Undefined when every brew of the base is known.
 */
export function readBrew(
  draft: Draft,
  base: string,
): { item: string; slot: number; recipe: string } | undefined {
  const station = componentOf(draft.lookups.tileEntityDef(CAULDRON), "cauldron");
  if (!station) return undefined;
  const unknown = unknownOf(draft, station.station, base);
  if (unknown.length === 0) return undefined;
  const hintOf = (id: string) => draft.brewBook.hints.find((hint) => hint.recipe === id);
  const ranked = [...unknown].sort(
    (a, b) => rights(hintOf(b.id)?.marks ?? []) - rights(hintOf(a.id)?.marks ?? []),
  );
  const recipe = ranked[0];
  if (!recipe) return undefined;
  const count = recipe.inputs.length - 1;
  const hint = hintOf(recipe.id);
  const items: string[] = Array.from({ length: count }, (_, at) => hint?.slots[at] ?? "");
  const marks: BrewMark[] = Array.from({ length: count }, (_, at) => hint?.marks[at] ?? "none");
  const slot = marks.findIndex((mark, at) => mark !== "right" || items[at] === "");
  if (slot < 0) return undefined;
  const item = reagentItem(draft, recipe, slot);
  items[slot] = item;
  marks[slot] = "right";
  draft.brewBook = {
    ...draft.brewBook,
    hints: [
      ...draft.brewBook.hints.filter((one) => one.recipe !== recipe.id),
      { recipe: recipe.id, base, slots: items, marks, stirs: hint?.stirs ?? "right" },
    ],
  };
  draft.out.push({ type: "brewBook" });
  return { item, slot, recipe: recipe.id };
}

// Drinking and throwing (5.4)

/** One of the stack in a slot is used up. */
function useUp(draft: Draft, player: Player, slot: number): Player | undefined {
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return undefined;
  const next = { ...player, inventory: taken.slots };
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return next;
}

/** A character's health, kept between 0 and their most. */
function healed(draft: Draft, player: Player, by: number): Player {
  return { ...player, health: Math.min(maxHealthOf(draft, player), player.health + by) };
}

/**
 * Drinks or throws a brew from the bag (5.4, 6.4): a potion's modifier for
 * its time, an elixir's for good (once a kind), a splash where the drinker
 * stands, a cloudy brew's healing, or the Eclipse Tonic at the Azalea.
 */
export function useBrew(draft: Draft, player: Player, slot: number): Outcome {
  const stack = player.inventory[slot];
  const use = stack ? draft.lookups.item(stack.item)?.use : undefined;
  if (!stack || use?.kind !== "brew") return "wrong_target";
  const rules = draft.balance.brewing;
  switch (use.brew) {
    case "potion":
    case "elixir": {
      const modifier = use.modifier;
      if (!modifier || !draft.lookups.modifier(modifier)) return "wrong_target";
      const elixir = use.brew === "elixir";
      if (elixir && player.modifiers.some((held) => held.from === "elixir" && held.id === modifier))
        return "already_known";
      const drunk = useUp(draft, player, slot);
      if (!drunk) return "missing_items";
      const until = elixir ? Number.MAX_SAFE_INTEGER : draft.tick + ticks(rules.potionSec);
      const from = elixir ? ("elixir" as const) : ("potion" as const);
      const kept = drunk.modifiers.filter((held) => held.id !== modifier);
      const removed = drunk.modifiers.filter((held) => held.id === modifier).map((one) => one.id);
      draft.setPlayer({ ...drunk, modifiers: [...kept, { id: modifier, untilTick: until, from }] });
      draft.out.push({
        type: "modifiers",
        profileId: player.profileId,
        added: [modifier],
        removed,
      });
      if (elixir) draft.count("elixirs", stack.item);
      return undefined;
    }
    case "cloudy": {
      if (player.health >= maxHealthOf(draft, player)) return "not_hungry";
      const drunk = useUp(draft, player, slot);
      if (!drunk) return "missing_items";
      draft.setPlayer(healed(draft, drunk, use.heal ?? rules.cloudyHeal));
      draft.out.push({ type: "vitals", profileId: player.profileId });
      return undefined;
    }
    case "splash":
      return splash(draft, player, slot, use);
    case "eclipse":
      return eclipse(draft, player, slot);
  }
}

type BrewUse = Extract<NonNullable<ReturnType<Draft["lookups"]["item"]>>["use"], { kind: "brew" }>;

/**
 * A splash tonic lands where its thrower stands (D-252): everyone up within
 * `splashTiles` heals or is cleared, and each crop in reach grows a stage,
 * a crop once a day.
 */
function splash(draft: Draft, player: Player, slot: number, use: BrewUse): Outcome {
  const zone = draft.zone(player.zoneId);
  if (!zone) return "wrong_target";
  const rules = draft.balance.brewing;
  // A Thrifty throw at home keeps the tonic (5.7).
  const thrown = thriftySpares(draft, player) ? player : useUp(draft, player, slot);
  if (!thrown) return "missing_items";
  const { x, y } = thrown.body;
  const near = (px: number, py: number) => Math.hypot(px - x, py - y) <= rules.splashTiles;
  for (const one of draft.sortedPlayers(zone.id)) {
    if (one.combat.down || !near(one.body.x, one.body.y)) continue;
    let next = one;
    if (use.heal) next = healed(draft, next, use.heal);
    if (use.clears)
      next = { ...next, statuses: next.statuses.filter((s) => !use.clears?.includes(s.id)) };
    if (next !== one) {
      draft.setPlayer(next);
      draft.out.push({ type: "vitals", profileId: one.profileId });
    }
  }
  if (use.grow) {
    const cells: Cell[] = [];
    for (const entity of zone.tileEntities.values()) {
      if (!entity.state.growable || !near(entity.x + 0.5, entity.y + 0.5)) continue;
      cells.push({ x: entity.x, y: entity.y, z: entity.z });
    }
    for (const cell of cells) {
      const key = `splash:${zone.id}:${cell.x},${cell.y},${cell.z}`;
      if ((draft.daily[key] ?? 0) > 0) continue;
      if (showerAt(draft, zone, cell)) draft.daily = { ...draft.daily, [key]: 1 };
    }
  }
  draft.count("splashed", draft.lookups.item(player.inventory[slot]?.item ?? "")?.id ?? "splash");
  return undefined;
}

/**
 * The Eclipse Tonic (5.4, 6.4): drunk at home within `azaleaTiles` of the
 * Azalea, once a week for the world, every growing thing at home grows one
 * growth day (D-081).
 */
function eclipse(draft: Draft, player: Player, slot: number): Outcome {
  const rules = draft.balance.brewing;
  if (player.zoneId !== HOME_ZONE) return "too_far";
  const zone = draft.zone(HOME_ZONE);
  if (!zone) return "wrong_target";
  const azalea = [...zone.tileEntities.values()].find((one) => one.def === "te.azalea");
  if (!azalea) return "wrong_target";
  const far = Math.hypot(player.body.x - (azalea.x + 0.5), player.body.y - (azalea.y + 0.5));
  if (far > rules.azaleaTiles) return "too_far";
  const day = draft.clock.day;
  if (draft.eclipseDay !== undefined && day - draft.eclipseDay < rules.eclipseDays)
    return "not_ready";
  if (!useUp(draft, player, slot)) return "missing_items";
  draft.eclipseDay = day;
  growHome(draft, zone, ticks(draft.balance.farming.growthDaySec));
  draft.count("eclipse", "home");
  return undefined;
}

/** The most growth steps one thing may take in an eclipse, a guard against a loop. */
const MOST_STEPS = 64;

/**
 * Lets `budget` ticks of growth pass for every growing thing at home (6.4):
 * each grow event due within its own budget runs now, its next one is
 * scheduled as it would be, and what is left of the budget brings the last
 * one nearer. Nothing else in the zone moves, and the calendar stands still.
 */
export function growHome(draft: Draft, zone: ZoneDraft, budget: number): void {
  const now = draft.tick;
  const keys = zone.events.filter((event) => event.kind === "grow").map((event) => event.key);
  for (const key of keys) {
    let left = budget;
    for (let step = 0; step < MOST_STEPS; step++) {
      const event = zone.events.find((one) => one.key === key);
      if (!event || event.kind !== "grow") break;
      const wait = Math.max(0, event.atTick - now);
      if (wait > left) {
        zone.schedule({ ...event, atTick: event.atTick - left });
        break;
      }
      left -= wait;
      zone.cancel(key);
      runEvent(draft, zone, event);
    }
  }
}

/**
 * Juniper presses flowers by hand (5.2): up to `serviceMost` of the stack in
 * a slot, each by its press recipe, with a mutated flower's extra and the
 * Florist's pressing perk (D-252: the machine keeps no record of who loaded
 * it, so the perk counts here only).
 */
export function pressByHand(draft: Draft, player: Player, slot: number | undefined): Outcome {
  const stack = slot === undefined ? undefined : player.inventory[slot];
  if (!stack || slot === undefined) return "wrong_target";
  const recipe = draft.lookups
    .recipesAt("station.essence_press")
    .find((one) => one.inputs[0] && itemMatcher(draft, one.inputs[0].ref)(stack.item));
  const output = recipe?.outputs[0];
  if (!recipe || !output) return "wrong_target";
  const count = Math.min(draft.balance.press.serviceMost, stack.count);
  const mutated =
    stack.inst && "mutation" in stack.inst && stack.inst.mutation ? (recipe.mutated ?? 0) : 0;
  const perk = Math.round(statOf(draft, player, ["pressYield"]).add);
  const taken = takeFromSlot(player.inventory, slot, count);
  if (!taken) return "wrong_target";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.give(
    player.profileId,
    draft.stacksOf(output.item, count * (output.count + mutated + perk)),
  );
  draft.count("pressed", stack.item, count);
  return undefined;
}
