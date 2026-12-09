import { isArm } from "./arms";
import { intoCart, outOfCart, stoppedCargo } from "./carts";
import type { ComponentDef, Facing } from "@azalea/content";
import { SIM_TICK_RATE, type Balance } from "../context";
import { cellKey } from "../world/grid";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { sells } from "./economy";
import { addStack, type Slots } from "./inventory";
import { compact, filterAllows, hasCard, sideAllows } from "./cards";
import { machineAt, machineTakes, startMachine } from "./machines";
import { addXp, statOf } from "./skills";
import { isDynamo, overdriven, solveSparkAround } from "./spark";
import type { Cell, GameReject, GameState, Player, Wind } from "./state";

/**
 * Torque, the first network of engine 4 (docs/26-milestone-v0.5-spec.md, 4,
 * 6.1 and 6.2, D-154). Sources, conduits, flywheels and machines are tile
 * entities with a `networkNode` on `network.torque`, joined to the torque
 * pieces on their four sides. A network is found again only when something
 * about it changes (a piece placed or broken, a crank turned or stopped, a
 * machine starting or finishing, a flywheel full or empty, the morning's
 * wind): a tick with no change solves nothing (acceptance 215).
 *
 * Nothing here keeps a tick in a tile entity's state. A machine's work left
 * and a flywheel's fill are read from the time of their events, which a
 * frozen zone pushes later when it wakes (D-110), so no timer counts a gap.
 */

export const TORQUE = "network.torque";

type NodeDef = Extract<ComponentDef, { kind: "networkNode" }>;
type Outcome = GameReject | undefined;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };
const LEFT: Readonly<Record<Facing, Facing>> = { n: "w", w: "s", s: "e", e: "n" };
const RIGHT: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };

/** Sails a bearing counts at most, so a huge sail field is not walked every change. */
const MAX_SAILS = 256;

const keyOf = (prefix: string, cell: Cell) => `${prefix}:${cell.x},${cell.y},${cell.z}`;
export const crankKey = (cell: Cell) => keyOf("crank", cell);
const storeKey = (cell: Cell) => keyOf("torque", cell);
const procKey = (cell: Cell) => keyOf("proc", cell);
const beltKey = (cell: Cell) => keyOf("belt", cell);
const funnelKey = (cell: Cell) => keyOf("funnel", cell);
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
const ahead = (cell: Cell, facing: Facing): Cell => {
  const [dx, dy] = STEP[facing];
  return { x: cell.x + dx, y: cell.y + dy, z: cell.z };
};
const facingOf = (entity: TileEntity): Facing => entity.state.facing ?? "s";

/** The Torque node of a tile entity, if it is a piece of a Torque network. */
export function torqueNode(zone: ZoneDraft, entity: TileEntity | undefined): NodeDef | undefined {
  const node = componentOf(entity ? zone.entityDef(entity) : undefined, "networkNode");
  return node?.network === TORQUE ? node : undefined;
}

const isSail = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  entity !== undefined && zone.entityDef(entity)?.tags.includes("sail") === true;

// The wind (5.2)

/** A number from a text, the same each time: the wind of a day. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const WINDS: readonly Wind[] = ["calm", "breeze", "windy", "gale"];

/**
 * The wind of a day of some weather, drawn from the day and not the world's
 * dice, so a forecast can tell it ahead and nothing else's rolls move.
 */
export function windFor(
  given: { readonly balance: Pick<Balance, "torque"> },
  day: number,
  weather: string,
): Wind {
  const rules = given.balance.torque;
  const table = (rules.wind as Readonly<Record<string, Readonly<Record<Wind, number>>>>)[weather];
  const fallback = rules.defaultWind as Wind;
  if (!table) return fallback;
  const total = WINDS.reduce((sum, wind) => sum + table[wind], 0);
  if (total <= 0) return fallback;
  let at = ((hashOf(`wind:${day}:${weather}`) % 10000) / 10000) * total;
  for (const wind of WINDS) {
    at -= table[wind];
    if (at < 0) return wind;
  }
  return fallback;
}

/** Today's wind, in a draft or a world's state. */
export function windOf(
  state: Pick<GameState, "weather" | "clock">,
  balance: Pick<Balance, "torque">,
): Wind {
  return state.weather.wind ?? windFor({ balance }, state.clock.day, state.weather.today);
}

// What a source gives

/** The sails joined to a bearing: those touching it, and those touching a sail joined to it. */
export function sailsOf(zone: ZoneDraft, bearing: Cell): number {
  const seen = new Set<string>();
  const queue: Cell[] = [];
  for (const [dx, dy] of SIDES) queue.push({ x: bearing.x + dx, y: bearing.y + dy, z: bearing.z });
  for (const [dz] of [[1], [-1]] as const) queue.push({ ...bearing, z: bearing.z + dz });
  let count = 0;
  while (queue.length > 0 && count < MAX_SAILS) {
    const cell = queue.shift() as Cell;
    const key = cellKey(cell.x, cell.y, cell.z);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isSail(zone, zone.entity(cell.x, cell.y, cell.z))) continue;
    count += 1;
    for (const [dx, dy] of SIDES) queue.push({ x: cell.x + dx, y: cell.y + dy, z: cell.z });
    queue.push({ ...cell, z: cell.z + 1 }, { ...cell, z: cell.z - 1 });
  }
  return count;
}

/** The bearings a sail is joined to, through other sails. */
function bearingsOf(zone: ZoneDraft, sail: Cell): TileEntity[] {
  const seen = new Set<string>();
  const queue: Cell[] = [sail];
  const found: TileEntity[] = [];
  let walked = 0;
  while (queue.length > 0 && walked < MAX_SAILS) {
    const cell = queue.shift() as Cell;
    const key = cellKey(cell.x, cell.y, cell.z);
    if (seen.has(key)) continue;
    seen.add(key);
    const entity = zone.entity(cell.x, cell.y, cell.z);
    if (torqueNode(zone, entity)?.drive === "sails" && entity) {
      found.push(entity);
      continue;
    }
    if (!isSail(zone, entity)) continue;
    walked += 1;
    for (const [dx, dy] of SIDES) queue.push({ x: cell.x + dx, y: cell.y + dy, z: cell.z });
    queue.push({ ...cell, z: cell.z + 1 }, { ...cell, z: cell.z - 1 });
  }
  return found;
}

/** Water blocks on the four sides of a cell. */
function waterBeside(zone: ZoneDraft, cell: Cell): number {
  let count = 0;
  for (const [dx, dy] of SIDES) {
    if (zone.blockDef(cell.x + dx, cell.y + dy, cell.z)?.tags.includes("water")) count += 1;
  }
  return count;
}

/**
 * What a source gives now, in TU (5.2): a crank while it turns, a bearing
 * 2 a sail times the wind and its height, a waterwheel with water beside it.
 */
export function sourceOutput(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  node: NodeDef,
): number {
  const rate = node.rate ?? 0;
  const rules = draft.balance.torque;
  switch (node.drive) {
    case "crank":
      return zone.hasEvent(crankKey(entity)) ? (entity.state.crank?.tu ?? rate) : 0;
    case "sails": {
      const height =
        entity.z > rules.heightFrom ? 1 + rules.perLayer * (entity.z - rules.heightFrom) : 1;
      return rate * sailsOf(zone, entity) * rules.windMul[windOf(draft, draft.balance)] * height;
    }
    case "water":
      return waterBeside(zone, entity) >= rules.waterwheelWater ? rate : 0;
    default:
      return rate;
  }
}

/** The flag the Great Windmill sets, the signature structure of Gale (5.2). */
export const GREAT_WINDMILL = "works.great_windmill";

/** A bearing with enough sails is the Great Windmill: the world remembers it was built. */
function greatWindmill(draft: Draft, zone: ZoneDraft, entity: TileEntity, node: NodeDef): void {
  if (node.drive !== "sails" || draft.flags[GREAT_WINDMILL]) return;
  if (sailsOf(zone, entity) < draft.balance.torque.greatSails) return;
  draft.flags = { ...draft.flags, [GREAT_WINDMILL]: true };
}

// Solving (6.1)

/** A flywheel's TU-seconds now: read from when its event says it is full or empty. */
function storedNow(draft: Draft, zone: ZoneDraft, entity: TileEntity, capacity: number): number {
  const store = entity.state.store;
  if (!store) return 0;
  if (store.rate === 0) return Math.min(capacity, Math.max(0, store.stored));
  const due = zone.eventTick(storeKey(entity));
  if (due === undefined) return Math.min(capacity, Math.max(0, store.stored));
  const sec = Math.max(0, due - draft.tick) / SIM_TICK_RATE;
  const now = store.rate > 0 ? capacity - store.rate * sec : -store.rate * sec;
  return Math.min(capacity, Math.max(0, now));
}

/**
 * True when a piece's network has Torque to give right now: a source turning
 * or a flywheel holding some (6.3, a contraption's move).
 */
export function hasTorque(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  for (const member of networkOf(zone, entity, new Set())) {
    const node = torqueNode(zone, member);
    if (node?.role === "producer" && sourceOutput(draft, zone, member, node) > 0) return true;
    if (node?.role === "storage" && storedNow(draft, zone, member, node.capacity ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

/**
 * The networks a zone draft has found, by the cell key of each member, kept
 * while no tile entity in the zone comes, goes or changes kind. A catch-up
 * finishes thousands of jobs on one network and needs to walk it only once.
 */
const found = new WeakMap<ZoneDraft, { shapes: number; members: Map<string, readonly string[]> }>();

/** Every Torque piece joined to a first one, on their four sides. */
function networkOf(zone: ZoneDraft, first: TileEntity, done: Set<string>): TileEntity[] {
  let known = found.get(zone);
  if (!known || known.shapes !== zone.entityShapes) {
    known = { shapes: zone.entityShapes, members: new Map() };
    found.set(zone, known);
  }
  const firstKey = cellKey(first.x, first.y, first.z);
  let keys = known.members.get(firstKey);
  if (!keys) {
    const walked: string[] = [firstKey];
    const seen = new Set(walked);
    for (let at = 0; at < walked.length; at++) {
      const entity = zone.entityAt(walked[at] as string) as TileEntity;
      for (const [dx, dy] of SIDES) {
        const next = zone.entity(entity.x + dx, entity.y + dy, entity.z);
        if (!next || !torqueNode(zone, next)) continue;
        const key = cellKey(next.x, next.y, next.z);
        if (seen.has(key)) continue;
        seen.add(key);
        walked.push(key);
      }
    }
    keys = walked;
    for (const key of walked) known.members.set(key, walked);
  }
  const members: TileEntity[] = [];
  for (const key of keys) {
    done.add(key);
    const entity = zone.entityAt(key);
    if (entity) members.push(entity);
  }
  return members;
}

/** The cells of the Torque network a piece is on (the Engineer's Overdrive, v0.7). */
export function torqueMembers(zone: ZoneDraft, entity: TileEntity): Cell[] {
  return networkOf(zone, entity, new Set()).map(cellOf);
}

/**
 * Solves the networks of the Torque pieces in or beside some cells: the cells
 * a step changed, a crank turned, a machine that started or stopped.
 */
export function solveTorqueAround(draft: Draft, zone: ZoneDraft, cells: readonly Cell[]): void {
  const seeds: TileEntity[] = [];
  const looked = new Set<string>();
  for (const cell of cells) {
    for (const [dx, dy] of [[0, 0], ...SIDES] as const) {
      const key = cellKey(cell.x + dx, cell.y + dy, cell.z);
      if (looked.has(key)) continue;
      looked.add(key);
      const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z);
      if (!entity) continue;
      if (torqueNode(zone, entity)) seeds.push(entity);
      else if (isSail(zone, entity)) seeds.push(...bearingsOf(zone, cellOf(entity)));
    }
    // A sail above or below a changed cell may hang from a bearing too.
    for (const dz of [1, -1]) {
      const entity = zone.entity(cell.x, cell.y, cell.z + dz);
      if (isSail(zone, entity) && entity) seeds.push(...bearingsOf(zone, cellOf(entity)));
    }
  }
  const done = new Set<string>();
  for (const seed of seeds) {
    if (done.has(cellKey(seed.x, seed.y, seed.z))) continue;
    // Read the piece again: solving an earlier network may have changed it.
    const now = zone.entity(seed.x, seed.y, seed.z);
    if (now) solveNetwork(draft, zone, networkOf(zone, now, done));
  }
}

/** Solves every Torque network of every zone (after a load, and when the wind turns). */
export function solveAllTorque(draft: Draft, only?: (node: NodeDef) => boolean): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const cells: Cell[] = [];
    for (const entity of zone.tileEntities.values()) {
      const node = torqueNode(zone, entity);
      if (node && (!only || only(node))) cells.push(cellOf(entity));
    }
    if (cells.length > 0) solveTorqueAround(draft, zone, cells);
  }
}

/**
 * One network (6.1): supply is what its sources give, demand what its running
 * machines draw. A surplus fills the flywheels; a deficit drains them before
 * shares fall. `share = min(1, (supply + drain) / demand)`.
 */
function solveNetwork(draft: Draft, zone: ZoneDraft, members: readonly TileEntity[]): void {
  let supply = 0;
  let demand = 0;
  const stores: { entity: TileEntity; capacity: number }[] = [];
  const given = new Map<TileEntity, number>();
  for (const entity of members) {
    const node = torqueNode(zone, entity);
    if (!node) continue;
    if (node.role === "producer") {
      const tu = sourceOutput(draft, zone, entity, node);
      greatWindmill(draft, zone, entity, node);
      given.set(entity, tu);
      supply += tu;
    } else if (node.role === "consumer") {
      // A machine draws while it works, a contraption base while it moves (6.3).
      const working =
        entity.state.processor?.recipe != null ||
        entity.state.contraption?.moving !== undefined ||
        entity.state.winding === true ||
        // A dynamo always draws: its Spark follows the share it gets (v0.6, 6.1).
        isDynamo(zone, entity) ||
        // So does an arm: it works at the share it gets (v0.6, 5.3).
        isArm(zone, entity);
      if (working) demand += node.rate ?? 0;
    } else if (node.role === "storage") {
      stores.push({ entity, capacity: node.capacity ?? 0 });
    }
  }
  const capacity = stores.reduce((sum, one) => sum + one.capacity, 0);
  const held = stores.reduce(
    (sum, one) => sum + storedNow(draft, zone, one.entity, one.capacity),
    0,
  );

  let share = 1;
  let rate = 0;
  if (supply >= demand) {
    rate = held < capacity ? supply - demand : 0;
  } else if (held > 0) {
    rate = supply - demand;
  } else {
    share = demand > 0 ? supply / demand : 1;
  }
  // Belts and conduits turn while something drives them.
  const turning = supply > 0 || rate < 0;

  // The flywheels share the pool by their size, so all fill and empty together.
  const sec = rate > 0 ? (capacity - held) / rate : rate < 0 ? held / -rate : 0;
  const dueAt = draft.tick + Math.max(1, Math.ceil(sec * SIM_TICK_RATE));
  for (const { entity, capacity: size } of stores) {
    const part = capacity > 0 ? size / capacity : 0;
    const store = { stored: held * part, rate: rate * part };
    const key = storeKey(entity);
    if (store.rate === 0) zone.cancel(key);
    else zone.schedule({ atTick: dueAt, key, kind: "torque", ...cellOf(entity) });
    const spins = held > 0 || store.rate > 0 ? 1 : 0;
    const was = entity.state.store;
    if (
      was?.stored === store.stored &&
      was.rate === store.rate &&
      entity.state.torque?.share === spins
    ) {
      continue;
    }
    zone.putEntity({ ...entity, state: { ...entity.state, store, torque: { share: spins } } });
  }

  for (const listed of members) {
    const entity = zone.entity(listed.x, listed.y, listed.z) ?? listed;
    const node = torqueNode(zone, entity);
    if (!node || node.role === "storage") continue;
    if (node.role === "consumer") {
      if (entity.state.contraption) {
        const mine = entity.state.contraption.moving ? share : 0;
        if (entity.state.torque?.share !== mine) withShare(zone, entity, mine);
      } else {
        applyShare(draft, zone, entity, overdriven(draft, entity, share));
        // A dynamo's Spark changes with its share of Torque.
        if (isDynamo(zone, entity) && entity.state.torque?.share !== share) {
          solveSparkAround(draft, zone, [cellOf(entity)]);
        }
      }
      continue;
    }
    const mine =
      node.role === "producer" ? ((given.get(listed) ?? 0) > 0 ? 1 : 0) : turning ? share : 0;
    const now = entity.state.torque?.share === mine ? entity : withShare(zone, entity, mine);
    refreshBelt(draft, zone, now);
  }
}

function withShare(zone: ZoneDraft, entity: TileEntity, share: number): TileEntity {
  const next = { ...entity, state: { ...entity.state, torque: { share } } };
  zone.putEntity(next);
  return next;
}

/**
 * A machine's share changes (6.1): the work left at the old share is worked
 * out from its done event, and its finish is set again at the new one. At
 * share 0 it waits, holding what it was making.
 */
function applyShare(draft: Draft, zone: ZoneDraft, entity: TileEntity, share: number): void {
  const proc = entity.state.processor;
  if (!proc) {
    // A consumer with no recipe (a winder) only keeps its share (5.4).
    if (entity.state.torque?.share !== share) withShare(zone, entity, share);
    return;
  }
  const was = entity.state.torque?.share ?? 0;
  const key = procKey(entity);
  const due = zone.eventTick(key);
  const known = entity.state.torque !== undefined;
  if (proc.recipe === null || (known && share === was && (due !== undefined || share === 0))) {
    if (share !== was) withShare(zone, entity, share);
    return;
  }
  const left = due !== undefined ? Math.max(0, due - draft.tick) * was : (proc.left ?? 0);
  let doneAtTick: number | null = null;
  if (share > 0) {
    doneAtTick = draft.tick + Math.max(1, Math.ceil(left / share));
    zone.schedule({ atTick: doneAtTick, key, kind: "processDone", ...cellOf(entity) });
  } else {
    zone.cancel(key);
  }
  zone.putEntity({
    ...entity,
    state: { ...entity.state, torque: { share }, processor: { ...proc, left, doneAtTick } },
  });
}

/** True for a machine that draws Torque while it runs. */
export function onTorque(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return torqueNode(zone, entity)?.role === "consumer";
}

/**
 * A `torque` event: a crank stops turning, or the flywheels are full or empty.
 * A flywheel's event is when its pool reaches its end, so it is put there first.
 */
export function torqueEvent(draft: Draft, zone: ZoneDraft, cell: Cell, key: string): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const store = entity?.state.store;
  const node = torqueNode(zone, entity);
  if (entity && store && key === storeKey(cell) && store.rate !== 0) {
    const stored = store.rate > 0 ? (node?.capacity ?? 0) : 0;
    zone.putEntity({ ...entity, state: { ...entity.state, store: { stored, rate: 0 } } });
  }
  solveTorqueAround(draft, zone, [cell]);
}

/** After a step: the networks beside every cell whose block or tile entity changed. */
export function settleTorque(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    if (zone.reshaped.length > 0) solveTorqueAround(draft, zone, zone.reshaped);
  }
}

// The hand crank (5.2)

/**
 * `work` on a hand crank: it turns for a while, giving its TU (more with
 * Engineering), and the network finds its shares again.
 */
export function turnCrank(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const node = torqueNode(zone, entity);
  if (!entity || node?.drive !== "crank") return "wrong_target";
  const { add, mul } = statOf(draft, player, ["crankPower"]);
  const tu = (node.rate ?? 0) * (1 + add) * mul;
  if (entity.state.crank?.tu !== tu) {
    zone.putEntity({ ...entity, state: { ...entity.state, crank: { tu } } });
  }
  zone.schedule({
    atTick: zone.after(draft.balance.torque.crankSec),
    key: crankKey(cell),
    kind: "torque",
    ...cell,
  });
  addXp(draft, player.profileId, {
    skill: "skill.engineering",
    amount: draft.balance.skillXp.crank,
  });
  solveTorqueAround(draft, zone, [cell]);
  return undefined;
}

// Belts, funnels and splitters (6.2)

const beltSec = (draft: Draft, share: number) => 1 / (draft.balance.belts.speed * share);

const hasComponent = (
  zone: ZoneDraft,
  entity: TileEntity | undefined,
  kind: ComponentDef["kind"],
) => componentOf(entity ? zone.entityDef(entity) : undefined, kind) !== undefined;

/** A belt in a cell, with room for one more thing on it. */
function beltWithRoom(draft: Draft, zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const belt = componentOf(entity ? zone.entityDef(entity) : undefined, "belt");
  if (!entity || !belt) return undefined;
  return (entity.state.belt?.items.length ?? 0) < Math.min(belt.slots, draft.balance.belts.slots)
    ? entity
    : undefined;
}

/** A funnel whose front is a belt takes out of what is behind it; any other puts in front. */
function funnelTakesOut(zone: ZoneDraft, funnel: TileEntity): boolean {
  const front = ahead(cellOf(funnel), facingOf(funnel));
  return hasComponent(zone, zone.entity(front.x, front.y, front.z), "belt");
}

/** A belt with things on it and Torque to move them is moving; a funnel out of a chest is pulling. */
export function refreshBelt(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const share = entity.state.torque?.share ?? 0;
  if (hasComponent(zone, entity, "belt")) {
    const key = beltKey(entity);
    const busy = share > 0 && (entity.state.belt?.items.length ?? 0) > 0;
    if (!busy) zone.cancel(key);
    else if (!zone.hasEvent(key)) {
      zone.schedule({
        atTick: zone.after(beltSec(draft, share)),
        key,
        kind: "belt",
        ...cellOf(entity),
      });
    }
  } else if (hasComponent(zone, entity, "funnel")) {
    const key = funnelKey(entity);
    if (share <= 0 || !funnelTakesOut(zone, entity)) zone.cancel(key);
    else if (!zone.hasEvent(key)) {
      zone.schedule({
        atTick: zone.after(beltSec(draft, share)),
        key,
        kind: "funnel",
        ...cellOf(entity),
      });
    }
  }
}

function putItems(zone: ZoneDraft, belt: TileEntity, items: readonly ItemStack[]): TileEntity {
  const next = { ...belt, state: { ...belt.state, belt: { items } } };
  zone.putEntity(next);
  return next;
}

/** Puts a stack on a belt that has room, and sets it moving. */
function onto(draft: Draft, zone: ZoneDraft, belt: TileEntity, stack: ItemStack): void {
  const moved = putItems(zone, belt, [...(belt.state.belt?.items ?? []), stack]);
  refreshBelt(draft, zone, moved);
}

/** A chest a belt may fill or empty: not a crate (it sells) or the lost and found. */
export function chestAt(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const container = componentOf(entity ? zone.entityDef(entity) : undefined, "container");
  if (!entity?.state.container || !container || container.lostAndFound || sells(zone, entity)) {
    return undefined;
  }
  return entity;
}

/**
 * What a funnel puts into the chest or machine in front of it, through the
 * machine's `side` it touches: what did not fit comes back.
 */
export function insertInto(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  stack: ItemStack,
  side: Facing,
): ItemStack | null {
  const machine = machineAt(zone, cell);
  if (machine) {
    // A side set to give or to nothing takes nothing in (v0.6, call 21).
    if (!sideAllows(machine.entity, machine.def, side, "in")) return stack;
    if (!machineTakes(draft, machine, stack.item)) return stack;
    const added = addStack(machine.state.in, stack, draft.lookups.item);
    if (added.left === stack.count) return stack;
    zone.putEntity(
      {
        ...machine.entity,
        state: { ...machine.entity.state, processor: { ...machine.state, in: added.slots } },
      },
      "container",
    );
    startMachine(draft, zone, cell);
    return added.left > 0 ? { ...stack, count: added.left } : null;
  }
  // A cargo cart standing still in front takes it (5.4).
  const cargo = stoppedCargo(zone, cell);
  if (cargo) return intoCart(draft, zone, cargo, stack);
  const chest = chestAt(zone, cell);
  const slots = chest?.state.container?.slots;
  if (!chest || !slots) return stack;
  // A filter card turns away what its list does not allow (v0.6, call 45).
  if (!filterAllows(draft, chest, stack.item)) return stack;
  const added = addStack(slots, stack, draft.lookups.item);
  if (added.left === stack.count) return stack;
  // A compacting card packs what arrives, nine into one.
  const packed = hasCard(draft.lookups, chest.state.cards, "compacting")
    ? compact(draft, added.slots)
    : added.slots;
  zone.putEntity(
    {
      ...chest,
      state: { ...chest.state, container: { ...chest.state.container, slots: packed } },
    },
    "container",
  );
  return added.left > 0 ? { ...stack, count: added.left } : null;
}

/**
 * Passes a stack from a belt into the next cell: a belt with room, a splitter
 * (to its left and right in turn), or a funnel into what it faces. Returns
 * what could not go.
 */
function passOn(draft: Draft, zone: ZoneDraft, cell: Cell, stack: ItemStack): ItemStack | null {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return stack;
  const belt = beltWithRoom(draft, zone, cell);
  if (belt) {
    onto(draft, zone, belt, stack);
    return null;
  }
  if (hasComponent(zone, entity, "splitter")) {
    const first = entity.state.split ?? 0;
    for (const side of [first, 1 - first] as const) {
      const facing = (side === 0 ? LEFT : RIGHT)[facingOf(entity)];
      const target = beltWithRoom(draft, zone, ahead(cell, facing));
      if (!target) continue;
      onto(draft, zone, target, stack);
      const after = zone.entity(cell.x, cell.y, cell.z) ?? entity;
      zone.putEntity({ ...after, state: { ...after.state, split: side === 0 ? 1 : 0 } });
      return null;
    }
    return stack;
  }
  if (hasComponent(zone, entity, "funnel") && !funnelTakesOut(zone, entity)) {
    const facing = facingOf(entity);
    return insertInto(draft, zone, ahead(cell, facing), stack, BACK[facing]);
  }
  return stack;
}

/** A `belt` event: the thing at the front of a belt moves on, or waits for room. */
export function beltStep(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const belt = zone.entity(cell.x, cell.y, cell.z);
  const items = belt?.state.belt?.items ?? [];
  const share = belt?.state.torque?.share ?? 0;
  const [front, ...rest] = items;
  if (!belt || !front || share <= 0) return;
  const left = passOn(draft, zone, ahead(cell, facingOf(belt)), front);
  const now = zone.entity(cell.x, cell.y, cell.z) ?? belt;
  const next = left ? [left, ...rest] : rest;
  if (left !== front) putItems(zone, now, next);
  if (next.length === 0) return;
  // A full chest or belt ahead stops the line until it has room (6.2).
  const wait = left ? draft.balance.belts.retrySec : beltSec(draft, share);
  zone.schedule({ atTick: zone.after(wait), key: beltKey(cell), kind: "belt", ...cell });
}

/**
 * The first stack a funnel can take from behind it, through the machine's
 * `side` it touches: a machine's output, or a chest's slots.
 */
function takeFrom(draft: Draft, zone: ZoneDraft, cell: Cell, side: Facing): ItemStack | undefined {
  const machine = machineAt(zone, cell);
  if (machine) {
    // Output leaves only by an `out` or `both` side (v0.6, call 21).
    if (!sideAllows(machine.entity, machine.def, side, "out")) return undefined;
    const index = machine.state.out.findIndex((stack) => stack !== null);
    const stack = machine.state.out[index];
    if (!stack) return undefined;
    const out = machine.state.out.map((one, at) => (at === index ? null : one));
    zone.putEntity(
      {
        ...machine.entity,
        state: { ...machine.entity.state, processor: { ...machine.state, out } },
      },
      "container",
    );
    // A machine that stopped on a full output can go again.
    startMachine(draft, zone, cell);
    return stack;
  }
  // A cargo cart standing still behind gives up its load (v0.6, 5.7).
  const cargo = stoppedCargo(zone, cell);
  if (cargo) return outOfCart(zone, cargo);
  const chest = chestAt(zone, cell);
  const slots: Slots = chest?.state.container?.slots ?? [];
  const index = slots.findIndex((stack) => stack !== null);
  const stack = slots[index];
  if (!chest || !stack) return undefined;
  zone.putEntity(
    {
      ...chest,
      state: {
        ...chest.state,
        container: {
          ...chest.state.container,
          slots: slots.map((one, at) => (at === index ? null : one)),
        },
      },
    },
    "container",
  );
  return stack;
}

/**
 * A `funnel` event: a funnel out of a chest puts one stack on the belt in
 * front of it each time there is room (6.2). An empty chest is looked at
 * again after a while, not every tick.
 */
export function funnelStep(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const funnel = zone.entity(cell.x, cell.y, cell.z);
  const share = funnel?.state.torque?.share ?? 0;
  if (!funnel || share <= 0 || !funnelTakesOut(zone, funnel)) return;
  const facing = facingOf(funnel);
  const belt = beltWithRoom(draft, zone, ahead(cell, facing));
  let moved = false;
  if (belt) {
    const stack = takeFrom(draft, zone, ahead(cell, BACK[facing]), facing);
    if (stack) {
      onto(draft, zone, zone.entity(belt.x, belt.y, belt.z) ?? belt, stack);
      moved = true;
    }
  }
  const wait = moved ? beltSec(draft, share) : draft.balance.belts.retrySec;
  zone.schedule({ atTick: zone.after(wait), key: funnelKey(cell), kind: "funnel", ...cell });
}

/** Everything a belt carried comes off it when it is broken: nothing is lost (rule 5). */
export function beltContents(entity: TileEntity): readonly ItemStack[] {
  return entity.state.belt?.items ?? [];
}
