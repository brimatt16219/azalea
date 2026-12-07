import { HOME_ZONE } from "@azalea/content";
import { closeContainer } from "./actions";
import { maxHealthOf } from "./combat";
import type { TileEntityDef } from "@azalea/content";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import { befriend, hourOf } from "./friendship";
import type { Cell, GameReject, HeldModifier, Player } from "./state";
import { licensed } from "./town";

/**
 * Seats and feasts (docs/25-milestone-v0.4-spec.md, 5.7 and 6.10). A seat
 * holds a character until they move. A dining table is its pieces joined by
 * their sides, and a feast is 3 to 8 different dishes laid on one: sitting
 * beside it gives the feast, once a day, and villagers come and sit in the
 * evening.
 */

type Outcome = GameReject | undefined;

/** The tag every dining table piece carries. */
export const DINING_TAG = "dining_table";
/** Where the feast buff comes from, so a feast replaces the last one. */
const FROM = "feast" as const;
/** The license that heals a character while they sit. */
const BENCH = "license.cozy_bench";

const SIDES = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
] as const;

const cellKey = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;
const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** A feast laid: its table's pieces, the different dishes on it, and the seats beside it. */
export interface Feast {
  /** The first piece of the table, in a fixed order: names the feast. */
  readonly key: string;
  readonly pieces: readonly Cell[];
  readonly dishes: readonly { readonly item: string; readonly buffs: readonly DishBuff[] }[];
  readonly seats: readonly Cell[];
}

interface DishBuff {
  readonly modifier: string;
  readonly sec: number;
}

/** A tile entity's seat component, if it is one. */
function seatOf(def: TileEntityDef | undefined) {
  for (const component of def?.components ?? []) {
    if (component.kind === "seat") return component;
  }
  return undefined;
}

/** True when a seat stands in the cell. */
export function seatAt(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return entity !== undefined && seatOf(zone.entityDef(entity)) !== undefined;
}

function isTable(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return entity !== undefined && (zone.entityDef(entity)?.tags.includes(DINING_TAG) ?? false);
}

/** Every piece of the dining table at a cell, joined by their sides on one layer. */
function tableAt(zone: ZoneDraft, start: Cell): Cell[] {
  if (!isTable(zone, start)) return [];
  const seen = new Set([cellKey(start)]);
  const found: Cell[] = [start];
  for (let at = 0; at < found.length; at++) {
    const piece = found[at];
    if (!piece) break;
    for (const [dx, dy] of SIDES) {
      const next = { x: piece.x + dx, y: piece.y + dy, z: piece.z };
      if (seen.has(cellKey(next)) || !isTable(zone, next)) continue;
      seen.add(cellKey(next));
      found.push(next);
    }
  }
  return found.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
}

/** The feast on a table, if 3 to 8 different dishes are laid on it. */
function feastOn(draft: Draft, zone: ZoneDraft, pieces: readonly Cell[]): Feast | undefined {
  const first = pieces[0];
  if (!first) return undefined;
  const rules = draft.balance.feast;
  const dishes: { item: string; buffs: DishBuff[] }[] = [];
  for (const piece of pieces) {
    const slots = zone.entity(piece.x, piece.y, piece.z)?.state.container?.slots ?? [];
    for (const stack of slots) {
      if (!stack?.inst || !("dish" in stack.inst)) continue;
      if (dishes.some((one) => one.item === stack.item)) continue;
      if (dishes.length >= rules.maxDishes) continue;
      dishes.push({ item: stack.item, buffs: [...stack.inst.dish.buffs] });
    }
  }
  if (dishes.length < rules.minDishes) return undefined;
  const seats: Cell[] = [];
  const seen = new Set<string>();
  for (const piece of pieces) {
    for (const [dx, dy] of SIDES) {
      const seat = { x: piece.x + dx, y: piece.y + dy, z: piece.z };
      if (seen.has(cellKey(seat)) || !seatAt(zone, seat)) continue;
      seen.add(cellKey(seat));
      seats.push(seat);
    }
  }
  return { key: cellKey(first), pieces, dishes, seats };
}

/** The feast a seat is beside, if one is laid there. */
export function feastBy(draft: Draft, zone: ZoneDraft, seat: Cell): Feast | undefined {
  for (const [dx, dy] of SIDES) {
    const cell = { x: seat.x + dx, y: seat.y + dy, z: seat.z };
    if (!isTable(zone, cell)) continue;
    const feast = feastOn(draft, zone, tableAt(zone, cell));
    if (feast) return feast;
  }
  return undefined;
}

/** Every feast laid in a zone, in a fixed order. */
export function feastsIn(draft: Draft, zone: ZoneDraft): Feast[] {
  const found = new Map<string, Feast>();
  const seen = new Set<string>();
  const cells = [...zone.tileEntities.values()]
    .map((entity) => ({ x: entity.x, y: entity.y, z: entity.z }))
    .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  for (const cell of cells) {
    if (seen.has(cellKey(cell)) || !isTable(zone, cell)) continue;
    const pieces = tableAt(zone, cell);
    for (const piece of pieces) seen.add(cellKey(piece));
    const feast = feastOn(draft, zone, pieces);
    if (feast) found.set(feast.key, feast);
  }
  return [...found.values()];
}

/** True when another character sits on the seat. */
function seatTaken(draft: Draft, zone: ZoneDraft, cell: Cell, profileId: string): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some(
      (other) => other.profileId !== profileId && other.sitting && sameCell(other.sitting, cell),
    );
}

/** Gets a character off their seat. */
export function standUp(draft: Draft, player: Player): Player {
  if (!player.sitting) return player;
  const next = { ...player, sitting: null };
  draft.setPlayer(next);
  return next;
}

/** Puts a modifier on a character until a tick, replacing what came from the same source. */
function withHeld(player: Player, added: readonly HeldModifier[], from?: string): Player {
  const kept = player.modifiers.filter(
    (held) =>
      (from === undefined || held.from !== from) && !added.some((one) => one.id === held.id),
  );
  return { ...player, modifiers: [...kept, ...added] };
}

/** `sit` (6.10): sits on a seat piece until the character moves. */
export function sit(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const seat = seatOf(entity ? zone.entityDef(entity) : undefined);
  if (!seat) return "wrong_target";
  if (player.activity || player.lying) return "busy";
  if (seatTaken(draft, zone, cell, player.profileId)) return "seat_taken";
  if (player.sitting && sameCell(player.sitting, cell)) return undefined;
  let next: Player = {
    ...closeContainer(draft, player),
    breaking: null,
    sitting: { ...cell, sinceTick: draft.tick },
  };
  const added: string[] = [];
  // A seat that gives something (the warm bath): its modifier for a while.
  if (seat.gives && draft.lookups.modifier(seat.gives.modifier)) {
    const untilTick = draft.tick + ticks(seat.gives.minutes * 60);
    next = withHeld(next, [{ id: seat.gives.modifier, untilTick }]);
    added.push(seat.gives.modifier);
  }
  draft.setPlayer(next);
  const feast = feastBy(draft, zone, cell);
  if (feast) {
    feasted(draft, next, feast, added);
    thankGuests(draft, zone, feast);
  }
  if (added.length > 0) {
    draft.out.push({ type: "modifiers", profileId: player.profileId, added, removed: [] });
  }
  return undefined;
}

/**
 * The feast buff (5.7), once a day: each dish's buffs at half length (the
 * longer one when two dishes give the same), and the feast's own for 2 game
 * hours. The Almanac counts the feast.
 */
function feasted(draft: Draft, player: Player, feast: Feast, added: string[]): Player {
  const rules = draft.balance.feast;
  const key = `feast:${player.profileId}`;
  if ((draft.daily[key] ?? 0) > 0) return player;
  draft.daily = { ...draft.daily, [key]: 1 };
  const buffs = new Map<string, number>();
  for (const dish of feast.dishes) {
    for (const buff of dish.buffs) {
      if (!draft.lookups.modifier(buff.modifier)) continue;
      const until = draft.tick + ticks(buff.sec * rules.buffMul);
      buffs.set(buff.modifier, Math.max(buffs.get(buff.modifier) ?? 0, until));
    }
  }
  const hours = rules.hours * draft.balance.time.ticksPerHour;
  if (draft.lookups.modifier(rules.modifier)) buffs.set(rules.modifier, draft.tick + hours);
  const held = [...buffs].map(([id, untilTick]) => ({ id, untilTick, from: FROM }));
  const next = withHeld(player, held, FROM);
  draft.setPlayer(next);
  added.push(...held.map((one) => one.id));
  draft.tally("feasts");
  draft.out.push({
    type: "feast",
    profileId: player.profileId,
    dishes: feast.dishes.map((dish) => dish.item),
  });
  draft.out.push({ type: "vitals", profileId: player.profileId });
  return next;
}

/** The characters seated at a feast. */
function seatedAt(draft: Draft, zone: ZoneDraft, feast: Feast): Player[] {
  return draft
    .sortedPlayers(zone.id)
    .filter(
      (one) => one.sitting && feast.seats.some((seat) => sameCell(seat, one.sitting as Cell)),
    );
}

/** True in the evening hours when villagers come and sit at a feast (5.7). */
export function feastHours(draft: Draft): boolean {
  const { fromHour, toHour } = draft.balance.feast;
  const hour = hourOf(draft);
  return fromHour <= hour && hour < toHour;
}

/**
 * The villagers seated at a feast: in the evening, awake, done walking and
 * standing beside one of its seats.
 */
export function guestsAt(draft: Draft, feast: Feast): string[] {
  if (!feastHours(draft)) return [];
  const guests: string[] = [];
  for (const def of draft.lookups.villagers) {
    const villager = draft.villagers[def.id];
    if (!villager?.home || villager.asleep || villager.scene || villager.path?.length !== 0) {
      continue;
    }
    const x = Math.floor(villager.pos.x);
    const y = Math.floor(villager.pos.y);
    const beside = feast.seats.some(
      (seat) =>
        Math.abs(seat.x - x) + Math.abs(seat.y - y) === 1 &&
        feast.pieces.every((piece) => piece.x !== x || piece.y !== y),
    );
    if (beside) guests.push(def.id);
  }
  return guests;
}

/**
 * Villagers seated at a feast and the characters seated with them: each
 * pair, once a day, is friendship (5.2).
 */
function thankGuests(draft: Draft, zone: ZoneDraft, feast: Feast): void {
  if (zone.id !== HOME_ZONE) return;
  const guests = guestsAt(draft, feast);
  if (guests.length === 0) return;
  const points = draft.balance.villagers.feastSeat;
  for (const player of seatedAt(draft, zone, feast)) {
    for (const villager of guests) {
      const key = `feastSeat:${villager}:${player.profileId}`;
      if ((draft.daily[key] ?? 0) > 0) continue;
      draft.daily = { ...draft.daily, [key]: 1 };
      befriend(draft, player.profileId, villager, points);
    }
  }
}

/**
 * After each villager step, in the evening: whoever sits at a feast thanks
 * its guests, and the Almanac notes the most guests one feast has had.
 */
export function feastStep(draft: Draft, zone: ZoneDraft): void {
  if (!feastHours(draft)) return;
  let most = 0;
  for (const feast of feastsIn(draft, zone)) {
    thankGuests(draft, zone, feast);
    most = Math.max(most, guestsAt(draft, feast).length);
  }
  const best = draft.counters["feast_guests"] ?? 0;
  if (most > best) draft.tally("feast_guests", most - best);
}

/**
 * Seats, once a tick: a character whose seat is gone stands up, and with the
 * cozy bench one heals a little every second while sitting.
 */
export function seatTick(draft: Draft): void {
  const second = draft.tick % ticks(1) === 0;
  for (const listed of draft.sortedPlayers()) {
    if (!listed.sitting) continue;
    const zone = draft.zone(listed.zoneId);
    if (!zone || !seatAt(zone, listed.sitting)) {
      standUp(draft, listed);
      continue;
    }
    if (!second || !licensed(listed, BENCH)) continue;
    const cap = maxHealthOf(draft, listed);
    if (listed.health >= cap || listed.health <= 0) continue;
    const health = Math.min(cap, listed.health + draft.balance.licenses.benchHealPerSec);
    draft.setPlayer({ ...listed, health });
    draft.out.push({ type: "vitals", profileId: listed.profileId });
  }
}
