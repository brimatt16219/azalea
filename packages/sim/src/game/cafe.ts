import { HOME_ZONE } from "@azalea/content";
import type { CafeGuest, CafeState, ItemStack, Stars, TileEntity } from "../world/tileEntities";
import { awayAsCompanion } from "./combat";
import { COOKING_SKILL, kitchenAt, larders, staffCook } from "./cooking";
import { addStacks } from "./inventory";
import { keepSafe } from "./tick";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { credit, unitPrice } from "./economy";
import { befriend } from "./friendship";
import { seatAt } from "./hospitality";
import { fillRoom } from "./rooms";
import { addXp, factorOf, reaches } from "./skills";
import type { GameLookups } from "./lookups";
import type { Cell, GameReject, Payout, Player } from "./state";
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
  /** The room's cooking stations (v0.8, call 38). */
  readonly stations: readonly TileEntity[];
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
  return { tables, menu, stations };
}

function cafeOf(entity: TileEntity | undefined): CafeState {
  return entity?.state.cafe ?? { openUntil: null, guests: [], servings: [] };
}

function putCafe(zone: ZoneDraft, bell: TileEntity, cafe: CafeState): void {
  zone.putEntity({ ...bell, state: { ...bell.state, cafe } });
}

/** `ring` (5.7): opens a cafe for its hours, for a character with the permit. */
export function ring(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  // (v0.8, 5.9) Whoever rings is paid for what staff serve, and a critic's half star is spent.
  const bell = zone.entity(cell.x, cell.y, cell.z);
  if (!bell || !tagged(zone, bell, BELL_TAG)) return "wrong_target";
  if (zone.id !== HOME_ZONE) return "not_allowed";
  if (!licensed(player, PERMIT)) return "locked";
  const room = cafeRoom(draft, zone, cell);
  if (room === "open" || room === "parts") return "cafe_incomplete";
  const rules = draft.balance.cafe;
  const openUntil = draft.tick + rules.serviceHours * draft.balance.time.ticksPerHour;
  const cafe = cafeOf(bell);
  const rest: CafeState = Object.fromEntries(
    Object.entries(cafe).filter(([key]) => key !== "bump"),
  ) as unknown as CafeState;
  putCafe(zone, bell, { ...rest, openUntil, ringer: player.profileId });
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
  // A critic served well raises it a half star until the cafe opens again (v0.8, 5.9).
  const bump = cafe.bump ?? 0;
  return Math.max(1, Math.min(5, Math.round(1 + stars + quickBonus + menuBonus + bump)));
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
    const guest = arrive(draft, zone, room, cafe);
    if (guest) {
      const week = weekOf(draft);
      cafe = {
        ...cafe,
        guests: [...cafe.guests, guest],
        ordered: [...(cafe.ordered ?? []).filter((one) => one !== guest.dish), guest.dish].slice(
          -rules.ordered,
        ),
        ...(guest.critic ? { critic: { week, served: false } } : {}),
      };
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
  cafe: CafeState,
): CafeGuest | undefined {
  const here = cafe.guests;
  const sat = draft
    .sortedPlayers(zone.id)
    .flatMap((player) => (player.sitting ? [player.sitting] : []));
  // A table holding plates waits to be cleared (v0.8, 5.9).
  const plates = cafe.plates ?? [];
  const free = room.tables.find(
    (one) =>
      !here.some((guest) => sameCell(guest.table, one.table)) &&
      !sat.some((seat) => sameCell(seat, one.seat)) &&
      !plates.some((plate) => sameCell(plate, one.table)),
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
      !awayAsCompanion(draft, villager) &&
      // A villager staffed at a cafe works there, and does not sit down (v0.8, call 38).
      villager.job?.kind !== "cafe"
    );
  });
  if (who.length === 0) return undefined;
  const def = who[draft.rng.int(0, who.length - 1)];
  // The week's critic comes on a caravan day from rating 4, and orders the trend (v0.8, 5.9).
  const trend = room.menu.find((one) => isTrend(draft, one));
  const critic = trend !== undefined && criticDue(draft, cafe, room.menu.length);
  const dish = critic ? trend : room.menu[draft.rng.int(0, room.menu.length - 1)];
  if (!def || !dish) return undefined;
  release(draft, { villager: def.id, table: free.table, seat: free.seat, dish, sinceTick: 0 });
  return {
    villager: def.id,
    table: free.table,
    seat: free.seat,
    dish,
    sinceTick: draft.tick,
    ...(critic ? { critic: true } : {}),
  };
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
    serveGuest(draft, zone, bell, guest, { ...held, count: 1 }, player.profileId, true);
    return undefined;
  }
  return "wrong_target";
}

/**
 * A guest served (5.7, v0.8 5.9): the pay (more for the trend) and the tip go
 * to whoever served, or to whoever rang for a staffed server; the table holds
 * the plates; a critic served a fine dish lifts the rating a half star, and
 * at five stars leaves a plaque.
 */
function serveGuest(
  draft: Draft,
  zone: ZoneDraft,
  bell: TileEntity,
  guest: CafeGuest,
  held: ItemStack,
  payee: string | undefined,
  byHand: boolean,
): void {
  const cafe = cafeOf(bell);
  const dish = held.inst && "dish" in held.inst ? held.inst.dish : undefined;
  const rules = draft.balance.cafe;
  const stars: Stars = dish?.stars ?? 0;
  const unit = unitPrice(draft, held) ?? 0;
  const trend = isTrend(draft, guest.dish);
  const base = Math.round(unit * rules.priceMul * (trend ? rules.trendMul : 1));
  const player = payee ? draft.player(payee) : undefined;
  // The Chef's warm service makes the tips larger (v0.7, 5.1).
  const tipMul = player && byHand ? factorOf(draft, player, "cafeTips") : 1;
  const tip = Math.round(base * (rules.tipByStars[stars] ?? 0) * tipMul);
  if (player) {
    credit(draft, player, base + tip, "cafe");
    if (byHand) {
      addXp(draft, player.profileId, { skill: COOKING_SKILL, amount: rules.xp });
      befriend(draft, player.profileId, guest.villager, draft.balance.villagers.cafeServe);
    }
  } else if (payee) {
    const owed: Payout = draft.unpaid[payee] ?? { pels: 0, lines: [] };
    draft.unpaid = {
      ...draft.unpaid,
      [payee]: {
        ...owed,
        pels: owed.pels + base + tip,
        lines: [...owed.lines, { item: held.item, count: 1, pels: base + tip }],
      },
    };
  }
  // A trend dish counts twice toward the rating (5.9).
  const serving = { stars, waitTicks: draft.tick - guest.sinceTick };
  const servings = [...cafe.servings, serving, ...(trend ? [serving] : [])].slice(-rules.servings);
  const critic = guest.critic === true && stars >= rules.criticStars;
  const next: CafeState = {
    ...cafe,
    guests: cafe.guests.filter((one) => one.villager !== guest.villager),
    servings,
    plates: [...(cafe.plates ?? []), guest.table],
    ...(critic ? { bump: rules.criticBump, critic: { week: weekOf(draft), served: true } } : {}),
  };
  zone.putEntity({ ...bell, state: { ...bell.state, cafe: next } });
  release(draft, guest);
  draft.tally("served");
  if (trend) draft.tally("trend_served");
  const room = cafeRoom(draft, zone, cellOf(bell));
  const rating = ratingOf(draft, next, typeof room === "string" ? 0 : room.menu.length);
  const best = draft.counters["cafe_rating"] ?? 0;
  if (rating > best) draft.tally("cafe_rating", rating - best);
  if (critic) {
    draft.tally("critics");
    // Five stars with a critic served: a plaque for the wall (5.9).
    if (rating >= 5 && payee) givePlaque(draft, zone, payee);
  }
  if (payee) {
    draft.out.push({ type: "served", profileId: payee, villager: guest.villager, pels: base, tip });
  }
}

function givePlaque(draft: Draft, zone: ZoneDraft, profileId: string): void {
  const stack = { item: "item.critic_plaque", count: 1 };
  const player = draft.player(profileId);
  if (player) {
    const result = addStacks(player.inventory, [stack], draft.lookups.item);
    if (result.left.length === 0) {
      draft.setPlayer({ ...player, inventory: result.slots });
      draft.out.push({ type: "inventory", profileId });
      return;
    }
  }
  const home = draft.zone(HOME_ZONE) ?? zone;
  const lost = keepSafe(draft, home, stack);
  if (lost > 0) home.spawnDrops([stack], home.spawn.x, home.spawn.y, home.spawn.h);
}

/** `clear` (5.9): takes a table's plates away so a guest can sit there again. */
export function clearTable(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (!reaches(draft, player, cell)) return "too_far";
  return clearPlates(zone, cell) ? undefined : "wrong_target";
}

function clearPlates(zone: ZoneDraft, cell: Cell): boolean {
  for (const bell of zone.tileEntities.values()) {
    const cafe = bell.state.cafe;
    if (!cafe?.plates?.some((one) => sameCell(one, cell))) continue;
    const plates = cafe.plates.filter((one) => !sameCell(one, cell));
    zone.putEntity({ ...bell, state: { ...bell.state, cafe: { ...cafe, plates } } });
    return true;
  }
  return false;
}

// Trends and critics (v0.8, 5.9)

const hashOf = (text: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

/** The week of the calendar, counted from day 1. */
export const weekOf = (draft: Draft): number => Math.floor((draft.clock.day - 1) / 7);

/** Every trend a week may draw: each cooking station, then each food group a recipe asks for. */
export function trendPool(lookups: Pick<GameLookups, "cookRecipes">): string[] {
  const stations = new Set<string>();
  const groups = new Set<string>();
  for (const recipe of lookups.cookRecipes) {
    stations.add(recipe.station);
    for (const need of recipe.needs) if ("group" in need) groups.add(`group.${need.group}`);
  }
  return [...[...stations].sort(), ...[...groups].sort()];
}

/** This week's trend, by a hash of the week: a station or a food group. */
export function trendOf(draft: Draft): string | undefined {
  return trendOn(draft.lookups, draft.clock.day);
}

/** The trend of the week a calendar day falls in. Pure, so the client shows the same. */
export function trendOn(
  lookups: Pick<GameLookups, "cookRecipes">,
  day: number,
): string | undefined {
  const pool = trendPool(lookups);
  if (pool.length === 0) return undefined;
  return pool[hashOf(`trend:${Math.floor((day - 1) / 7)}`) % pool.length];
}

/** Whether a dish is in this week's trend: made at its station, or of its food group. */
export function isTrend(draft: Draft, dish: string): boolean {
  const trend = trendOf(draft);
  if (!trend) return false;
  return draft.lookups.cookRecipes.some(
    (recipe) =>
      recipe.dish === dish &&
      (recipe.station === trend ||
        recipe.needs.some((need) => "group" in need && `group.${need.group}` === trend)),
  );
}

/** Whether the critic comes now: rating 4 or more, the caravan docked today, not yet this week. */
function criticDue(draft: Draft, cafe: CafeState, menu: number): boolean {
  const rules = draft.balance.cafe;
  if (cafe.critic?.week === weekOf(draft)) return false;
  if (cafe.guests.some((one) => one.critic)) return false;
  if (draft.caravan?.day !== draft.clock.day) return false;
  return ratingOf(draft, cafe, menu) >= rules.criticRating;
}

// Staff (v0.8, call 38)

/**
 * A staffed server's step: the guest who has waited longest gets their dish
 * from the room's larders, paid to whoever rang the bell; with nobody waiting,
 * a table's plates are cleared. Returns what it waits on, or null when it worked.
 */
export function serverStep(draft: Draft, zone: ZoneDraft, bell: Cell): "empty" | null {
  const entity = zone.entity(bell.x, bell.y, bell.z);
  const cafe = entity?.state.cafe;
  if (!entity || !cafe) return "empty";
  const room = cafeRoom(draft, zone, bell);
  if (typeof room === "string") return "empty";
  const pieces = roomLarders(zone, room);
  for (const guest of [...cafe.guests].sort((a, b) => a.sinceTick - b.sinceTick)) {
    for (const piece of pieces) {
      const slots = piece.state.container?.slots ?? [];
      const at = slots.findIndex((stack) => stack?.item === guest.dish);
      const stack = slots[at];
      if (at < 0 || !stack) continue;
      const next = [...slots];
      next[at] = stack.count > 1 ? { ...stack, count: stack.count - 1 } : null;
      zone.putEntity(
        { ...piece, state: { ...piece.state, container: { slots: next } } },
        "container",
      );
      const now = zone.entity(bell.x, bell.y, bell.z) ?? entity;
      serveGuest(draft, zone, now, guest, { ...stack, count: 1 }, cafe.ringer, false);
      return null;
    }
  }
  const plate = cafe.plates?.[0];
  if (plate && clearPlates(zone, plate)) return null;
  return "empty";
}

/**
 * A staffed cook's step: the newest dish ordered that the room's larders have
 * run out of is cooked at a station of the room from its larders, plain, and
 * put back in a larder. Returns what it waits on, or null when it worked.
 */
export function cookStep(draft: Draft, zone: ZoneDraft, bell: Cell): "empty" | null {
  const cafe = zone.entity(bell.x, bell.y, bell.z)?.state.cafe;
  const room = cafeRoom(draft, zone, bell);
  if (!cafe || typeof room === "string") return "empty";
  const pieces = roomLarders(zone, room);
  const has = (item: string) =>
    pieces.some((piece) => piece.state.container?.slots.some((stack) => stack?.item === item));
  for (const dish of [...(cafe.ordered ?? [])].reverse()) {
    if (has(dish)) continue;
    for (const station of room.stations) {
      const recipe = draft.lookups
        .cookRecipesAt(componentOf(zone.entityDef(station), "cooking")?.station ?? "")
        .find((one) => one.dish === dish);
      if (recipe && staffCook(draft, zone, cellOf(station), recipe)) return null;
    }
  }
  return "empty";
}

/** The larders of every kitchen in a cafe's room. */
function roomLarders(zone: ZoneDraft, room: CafeRoom): TileEntity[] {
  const seen = new Set<string>();
  const out: TileEntity[] = [];
  for (const station of room.stations) {
    for (const piece of larders(zone, kitchenAt(zone, cellOf(station)))) {
      const key = `${piece.x},${piece.y},${piece.z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(piece);
    }
  }
  return out;
}
