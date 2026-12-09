import { HOME_ZONE } from "@azalea/content";
import type { CafeGuest, CafeState, Stars, TileEntity } from "../world/tileEntities";
import { awayAsCompanion } from "./combat";
import { COOKING_SKILL, kitchenAt, larders } from "./cooking";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { credit, unitPrice } from "./economy";
import { befriend } from "./friendship";
import { seatAt } from "./hospitality";
import { fillRoom } from "./rooms";
import { addXp, factorOf } from "./skills";
import type { Cell, GameReject, Player } from "./state";
import { licensed } from "./town";

/**
 * The cafe (docs/25-milestone-v0.4-spec.md, 5.7 and 6.10). A bell in a
 * closed room with a counter, two tables or more with a seat beside each and
 * a kitchen is a cafe. Rung by a character with the cafe permit, it opens
 * for two game hours: villagers come one at a time to a free table and
 * order a dish from the menu, which is what the room's kitchens hold.
 * Served, a dish pays with a tip by its stars. A guest who waits too long
 * goes, and nothing is lost.
 */

type Outcome = GameReject | undefined;

const PERMIT = "license.cafe";
const BELL_TAG = "cafe_bell";
const TABLE_TAG = "cafe_table";
const COUNTER_TAG = "cafe_counter";

const SIDES = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
] as const;

const cellOf = (entity: Cell): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;
const keyOf = (cell: Cell) => `cafe:${cell.x},${cell.y},${cell.z}`;

const tagged = (zone: ZoneDraft, entity: TileEntity | undefined, tag: string) =>
  entity !== undefined && (zone.entityDef(entity)?.tags.includes(tag) ?? false);

/** A cafe's room, as its bell sees it: its tables with their seats, and the menu. */
export interface CafeRoom {
  readonly tables: readonly { readonly table: Cell; readonly seat: Cell }[];
  readonly menu: readonly string[];
}

/** Why a bell is not a cafe, or the cafe it is. */
export function cafeRoom(draft: Draft, zone: ZoneDraft, bell: Cell): CafeRoom | "open" | "parts" {
  const fill = fillRoom(draft, zone, bell);
  if (fill.open) return "open";
  const inside = new Set(fill.tiles.map((tile) => `${tile.x},${tile.y}`));
  const entities = [...zone.tileEntities.values()]
    .filter((entity) => entity.z === bell.z && inside.has(`${entity.x},${entity.y}`))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const counter = entities.some((entity) => tagged(zone, entity, COUNTER_TAG));
  const tables: { table: Cell; seat: Cell }[] = [];
  for (const entity of entities) {
    if (!tagged(zone, entity, TABLE_TAG)) continue;
    for (const [dx, dy] of SIDES) {
      const seat = { x: entity.x + dx, y: entity.y + dy, z: entity.z };
      if (!inside.has(`${seat.x},${seat.y}`) || !seatAt(zone, seat)) continue;
      if (tables.some((one) => sameCell(one.seat, seat))) continue;
      tables.push({ table: cellOf(entity), seat });
      break;
    }
  }
  const stations = entities.filter((entity) => componentOf(zone.entityDef(entity), "cooking"));
  if (!counter || tables.length < draft.balance.cafe.minTables || stations.length === 0) {
    return "parts";
  }
  // The menu: the different dishes the room's kitchens hold, up to six.
  const menu: string[] = [];
  const seen = new Set<string>();
  for (const station of stations) {
    for (const piece of larders(zone, kitchenAt(zone, cellOf(station)))) {
      const key = `${piece.x},${piece.y},${piece.z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const stack of piece.state.container?.slots ?? []) {
        if (!stack?.inst || !("dish" in stack.inst) || menu.includes(stack.item)) continue;
        if (menu.length < draft.balance.cafe.menuMax) menu.push(stack.item);
      }
    }
  }
  return { tables, menu };
}

function cafeOf(entity: TileEntity | undefined): CafeState {
  return entity?.state.cafe ?? { openUntil: null, guests: [], servings: [] };
}

function putCafe(zone: ZoneDraft, bell: TileEntity, cafe: CafeState): void {
  zone.putEntity({ ...bell, state: { ...bell.state, cafe } });
}

/** `ring` (5.7): opens a cafe for its hours, for a character with the permit. */
export function ring(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const bell = zone.entity(cell.x, cell.y, cell.z);
  if (!bell || !tagged(zone, bell, BELL_TAG)) return "wrong_target";
  if (zone.id !== HOME_ZONE) return "not_allowed";
  if (!licensed(player, PERMIT)) return "locked";
  const room = cafeRoom(draft, zone, cell);
  if (room === "open" || room === "parts") return "cafe_incomplete";
  const rules = draft.balance.cafe;
  const openUntil = draft.tick + rules.serviceHours * draft.balance.time.ticksPerHour;
  const cafe = cafeOf(bell);
  putCafe(zone, bell, { ...cafe, openUntil });
  const rating = ratingOf(draft, cafe, room.menu.length);
  zone.schedule({ atTick: zone.after(rules.arriveSec), key: keyOf(cell), kind: "cafe", ...cell });
  draft.out.push({ type: "cafeOpened", profileId: player.profileId, rating, menu: room.menu });
  return undefined;
}

/**
 * A cafe's rating, 1 to 5 (5.7): 1, plus the mean stars of its last
 * servings, plus a half for quick service and a half for a wide menu.
 */
export function ratingOf(draft: Draft, cafe: CafeState, menu = 0): number {
  const rules = draft.balance.cafe;
  if (cafe.servings.length === 0) return 1;
  const stars = cafe.servings.reduce((sum, one) => sum + one.stars, 0) / cafe.servings.length;
  const patience = ticks(rules.patienceSec);
  const quick = cafe.servings.filter((one) => one.waitTicks <= patience * rules.quickShare);
  const quickBonus = quick.length * 2 >= cafe.servings.length ? 0.5 : 0;
  const menuBonus = menu >= rules.wideMenu ? 0.5 : 0;
  return Math.max(1, Math.min(5, Math.round(1 + stars + quickBonus + menuBonus)));
}

/** Every villager seated at a cafe now, by villager. */
export function cafeGuests(zone: ZoneDraft): Map<string, CafeGuest> {
  const guests = new Map<string, CafeGuest>();
  for (const entity of zone.tileEntities.values()) {
    for (const guest of entity.state.cafe?.guests ?? []) guests.set(guest.villager, guest);
  }
  return guests;
}

/** A guest leaves: they walk on to where their day takes them. */
function release(draft: Draft, guest: CafeGuest): void {
  const villager = draft.villagers[guest.villager];
  if (!villager) return;
  draft.villagers = { ...draft.villagers, [guest.villager]: { ...villager, path: null } };
}

/**
 * A cafe's event (5.7): guests who waited too long go, with no penalty;
 * while it is open a new guest takes a free table; then the next event is
 * set for the next arrival or the next guest's patience, whichever is first.
 */
export function cafeEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const bell = zone.entity(cell.x, cell.y, cell.z);
  if (!bell || !tagged(zone, bell, BELL_TAG)) return;
  const rules = draft.balance.cafe;
  const patience = ticks(rules.patienceSec);
  let cafe = cafeOf(bell);
  const staying: CafeGuest[] = [];
  for (const guest of cafe.guests) {
    if (draft.tick - guest.sinceTick >= patience) {
      release(draft, guest);
      draft.out.push({ type: "cafeLeft", villager: guest.villager });
    } else staying.push(guest);
  }
  const open = cafe.openUntil !== null && draft.tick < cafe.openUntil;
  cafe = { ...cafe, guests: staying, openUntil: open ? cafe.openUntil : null };
  const room = open ? cafeRoom(draft, zone, cell) : undefined;
  if (room && room !== "open" && room !== "parts" && room.menu.length > 0) {
    const guest = arrive(draft, zone, room, cafe.guests);
    if (guest) {
      cafe = { ...cafe, guests: [...cafe.guests, guest] };
      draft.out.push({ type: "cafeGuest", villager: guest.villager, dish: guest.dish });
    }
  }
  putCafe(zone, bell, cafe);
  const waits = cafe.guests.map((guest) => guest.sinceTick + patience);
  const next = cafe.openUntil !== null ? [draft.tick + ticks(rules.arriveSec), ...waits] : waits;
  if (next.length > 0) {
    zone.schedule({ atTick: Math.min(...next), key: keyOf(cell), kind: "cafe", ...cell });
  }
}

/** A villager who is up and about comes to a free table, and orders from the menu. */
function arrive(
  draft: Draft,
  zone: ZoneDraft,
  room: CafeRoom,
  here: readonly CafeGuest[],
): CafeGuest | undefined {
  const sat = draft
    .sortedPlayers(zone.id)
    .flatMap((player) => (player.sitting ? [player.sitting] : []));
  const free = room.tables.find(
    (one) =>
      !here.some((guest) => sameCell(guest.table, one.table)) &&
      !sat.some((seat) => sameCell(seat, one.seat)),
  );
  if (!free) return undefined;
  const taken = new Set(cafeGuests(zone).keys());
  const who = draft.lookups.villagers.filter((def) => {
    const villager = draft.villagers[def.id];
    return (
      villager?.home &&
      !villager.asleep &&
      !villager.scene &&
      villager.goal !== "bed" &&
      !taken.has(def.id) &&
      !awayAsCompanion(draft, villager)
    );
  });
  if (who.length === 0) return undefined;
  const def = who[draft.rng.int(0, who.length - 1)];
  const dish = room.menu[draft.rng.int(0, room.menu.length - 1)];
  if (!def || !dish) return undefined;
  release(draft, { villager: def.id, table: free.table, seat: free.seat, dish, sinceTick: 0 });
  return { villager: def.id, table: free.table, seat: free.seat, dish, sinceTick: draft.tick };
}

/**
 * `serve` (5.7): the dish a guest ordered, in hand, at their table. It pays
 * its price times 1.2 and a tip by its stars, gives Cooking XP and
 * friendship, and the guest goes on their way.
 */
export function serve(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  for (const bell of zone.tileEntities.values()) {
    const cafe = bell.state.cafe;
    const guest = cafe?.guests.find((one) => sameCell(one.table, cell));
    if (!cafe || !guest) continue;
    const held = player.inventory[player.selected];
    const dish = held?.inst && "dish" in held.inst ? held.inst.dish : undefined;
    if (!held || !dish || held.item !== guest.dish) return "wrong_dish";
    const rules = draft.balance.cafe;
    const stars: Stars = dish.stars;
    const unit = unitPrice(draft, { ...held, count: 1 }) ?? 0;
    const base = Math.round(unit * rules.priceMul);
    // The Chef's warm service makes the tips larger (v0.7, 5.1).
    const tipMul = factorOf(draft, player, "cafeTips");
    const tip = Math.round(base * (rules.tipByStars[stars] ?? 0) * tipMul);
    const slots = player.inventory.map((stack, at) =>
      at === player.selected
        ? stack && stack.count > 1
          ? { ...stack, count: stack.count - 1 }
          : null
        : stack,
    );
    const fed = { ...player, inventory: slots };
    draft.setPlayer(fed);
    draft.out.push({ type: "inventory", profileId: player.profileId });
    credit(draft, fed, base + tip, "cafe");
    addXp(draft, player.profileId, { skill: COOKING_SKILL, amount: rules.xp });
    befriend(draft, player.profileId, guest.villager, draft.balance.villagers.cafeServe);
    const serving = { stars, waitTicks: draft.tick - guest.sinceTick };
    const servings = [...cafe.servings, serving].slice(-rules.servings);
    const next: CafeState = {
      ...cafe,
      guests: cafe.guests.filter((one) => one !== guest),
      servings,
    };
    zone.putEntity({ ...bell, state: { ...bell.state, cafe: next } });
    release(draft, guest);
    draft.tally("served");
    const room = cafeRoom(draft, zone, cellOf(bell));
    const rating = ratingOf(draft, next, typeof room === "string" ? 0 : room.menu.length);
    const best = draft.counters["cafe_rating"] ?? 0;
    if (rating > best) draft.tally("cafe_rating", rating - best);
    draft.out.push({
      type: "served",
      profileId: player.profileId,
      villager: guest.villager,
      pels: base,
      tip,
    });
    return undefined;
  }
  return "wrong_target";
}
