import { districtBonus } from "./districts";
import type { ComponentDef, TileEntityDef } from "@azalea/content";
import { SIM_TICK_RATE } from "../context";
import { cellKey } from "../world/grid";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { hourNow, inHours } from "./fields";
import { takeFromSlot } from "./inventory";
import { reaches } from "./skills";
import { placeOf, regionOf } from "./sky";
import type { Cell, GameReject, Player } from "./state";
import { windOf } from "./torque";
import {
  flowerOf,
  flowerRadius,
  keptMutation,
  withinFlower,
  workingFlowers,
  type FlowerDef,
} from "./flowers";
import { harvestCropInto } from "./growing";
import { addStacks } from "./inventory";
import { feedBarnFrom } from "./ranch";
import { toolOf, toolStats } from "./tools";
import { chestAt } from "./torque";

/**
 * Nectar, the network of Florabinding (docs/28-milestone-v0.7-spec.md, 4, 5.3,
 * 6.2, D-234, D-249). Magic flowers, spreaders and pools are tile entities
 * with a `networkNode` on `network.nectar`. Pieces do not join by touching:
 * every magic flower binds to the nearest spreader or pool within
 * `nectar.bindTiles`, found again whenever the network is solved, and a
 * spreader joins the one piece it was bound to with the Tending Wand.
 *
 * The share is Spark's (D-211), with a network's cap the lowest rate of its
 * spreaders. Pools and every generating flower (which holds `flowerStore` of
 * its own) are the network's stores, and fill and empty together by their
 * size. Their fill is read from the time of one event per network, so a
 * frozen zone counts no gap (D-110) and banked time runs it (D-057).
 *
 * A zone's Nectar is solved whole, never by burst, whenever something about
 * it may have changed: a piece placed, broken or bound, an hour, the weather,
 * a fuel or a dish taken or done, Nectar drawn for a recipe.
 */

export const NECTAR = "network.nectar";

type NodeDef = Extract<ComponentDef, { kind: "networkNode" }>;
type Outcome = GameReject | undefined;

const keyOf = (prefix: string, cell: Cell) => `${prefix}:${cell.x},${cell.y},${cell.z}`;
const burnKey = (cell: Cell) => keyOf("nburn", cell);
const eatKey = (cell: Cell) => keyOf("neat", cell);
const purifyKey = (cell: Cell) => keyOf("purify", cell);
const netKey = (cell: Cell) => keyOf("nstore", cell);
const jobKey = (cell: Cell) => keyOf("nflower", cell);
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });

const nodeOfDef = new WeakMap<object, NodeDef | null>();

/** The Nectar node of a tile entity's def, if it has one. */
export function nectarNodeOf(def: TileEntityDef | undefined): NodeDef | undefined {
  if (!def) return undefined;
  let node = nodeOfDef.get(def);
  if (node === undefined) {
    node =
      def.components.find(
        (one): one is NodeDef => one.kind === "networkNode" && one.network === NECTAR,
      ) ?? null;
    nodeOfDef.set(def, node);
  }
  return node ?? undefined;
}

export function nectarNode(zone: ZoneDraft, entity: TileEntity | undefined): NodeDef | undefined {
  return entity ? nectarNodeOf(zone.entityDef(entity)) : undefined;
}

/** A spreader or a pool: what a flower binds to. */
const isTarget = (node: NodeDef | undefined) =>
  node?.role === "conduit" || node?.role === "storage";

// Pieces and networks (4, 6.2)

interface Piece {
  readonly key: string;
  readonly cell: Cell;
  readonly node: NodeDef;
}

/** The Nectar pieces of a zone, in a fixed order, kept while no Nectar piece comes or goes. */
const piecesFound = new WeakMap<ZoneDraft, { shapes: number; pieces: Piece[] }>();

function piecesOf(zone: ZoneDraft): Piece[] {
  const known = piecesFound.get(zone);
  if (known && known.shapes === zone.nectarShapes) return known.pieces;
  const pieces: Piece[] = [];
  for (const entity of zone.tileEntities.values()) {
    const node = nectarNode(zone, entity);
    if (node)
      pieces.push({ key: cellKey(entity.x, entity.y, entity.z), cell: cellOf(entity), node });
  }
  pieces.sort((a, b) => a.cell.y - b.cell.y || a.cell.x - b.cell.x || a.cell.z - b.cell.z);
  // A crop harvested or a chest placed changes the zone's shapes but not its
  // Nectar pieces: the same list is kept, so the networks found from it are too.
  const same =
    known !== undefined &&
    known.pieces.length === pieces.length &&
    known.pieces.every((one, i) => one.key === pieces[i]?.key && one.node === pieces[i]?.node);
  const kept = same ? known.pieces : pieces;
  piecesFound.set(zone, { shapes: zone.nectarShapes, pieces: kept });
  return kept;
}

const distance = (a: Cell, b: Cell) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * The spreader or pool a flower binds to (6.2): the nearest within
 * `bindTiles`, the first in the zone's order on a tie.
 */
function bindingOf(draft: Draft, pieces: readonly Piece[], flower: Piece): Piece | undefined {
  let best: Piece | undefined;
  let bestDistance = Infinity;
  for (const piece of pieces) {
    if (!isTarget(piece.node)) continue;
    const d = distance(piece.cell, flower.cell);
    if (d <= draft.balance.nectar.bindTiles && d < bestDistance) {
      best = piece;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * A zone's networks, by piece, kept while its Nectar pieces stay the same and
 * no spreader is bound again: a draft lives one step (or one
 * catch-up), so this never outlives what it was worked out from (as Spark's,
 * D-199). Each job flower's turn reads its network a few times.
 */
const networksFound = new WeakMap<
  ZoneDraft,
  { pieces: Piece[]; nets: Piece[][]; byKey: Map<string, Piece[]>; crowd: Map<string, number> }
>();

function networksKept(draft: Draft, zone: ZoneDraft) {
  const pieces = piecesOf(zone);
  const known = networksFound.get(zone);
  if (known && known.pieces === pieces) return known;
  const nets = findNetworks(draft, zone);
  const byKey = new Map<string, Piece[]>();
  for (const net of nets) for (const piece of net) byKey.set(piece.key, net);
  const kept = { pieces, nets, byKey, crowd: new Map<string, number>() };
  networksFound.set(zone, kept);
  return kept;
}

/** Every network of a zone, each its pieces in the zone's order. */
function networksOf(draft: Draft, zone: ZoneDraft): Piece[][] {
  return networksKept(draft, zone).nets;
}

function findNetworks(draft: Draft, zone: ZoneDraft): Piece[][] {
  const pieces = piecesOf(zone);
  const index = new Map(pieces.map((piece, i) => [piece.key, i]));
  const parent = pieces.map((_, i) => i);
  const root = (i: number): number => {
    let at = i;
    while (parent[at] !== at) at = parent[at] as number;
    let walk = i;
    while (parent[walk] !== at) {
      const next = parent[walk] as number;
      parent[walk] = at;
      walk = next;
    }
    return at;
  };
  const join = (a: number, b: number) => {
    const ra = root(a);
    const rb = root(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  pieces.forEach((piece, i) => {
    if (piece.node.role === "producer" || piece.node.role === "consumer") {
      const target = bindingOf(draft, pieces, piece);
      if (target) join(i, index.get(target.key) as number);
    } else if (piece.node.role === "conduit") {
      const bound = zone.entityAt(piece.key)?.state.bound;
      const to = bound ? index.get(cellKey(bound.x, bound.y, bound.z)) : undefined;
      if (to !== undefined) join(i, to);
    }
  });
  const nets = new Map<number, Piece[]>();
  pieces.forEach((piece, i) => {
    const r = root(i);
    const list = nets.get(r) ?? [];
    list.push(piece);
    nets.set(r, list);
  });
  return [...nets.values()];
}

/** The network a cell's piece is on, or none. */
function networkAt(draft: Draft, zone: ZoneDraft, cell: Cell): Piece[] | undefined {
  return networksKept(draft, zone).byKey.get(cellKey(cell.x, cell.y, cell.z));
}

// What each flower gives (5.3)

/** True when the weather of a zone is rain: a Dayblossom and a Nightshade Lily rest. */
const raining = (draft: Draft) => draft.weather.today === "weather.rain";
const CLEAR = "weather.clear";

/** Flowers of the same kind within `crowdTiles`, itself included (D-234). */
function crowdOf(zone: ZoneDraft, pieces: readonly Piece[], flower: Piece, tiles: number): number {
  const def = zone.entityAt(flower.key)?.def;
  let count = 0;
  for (const piece of pieces) {
    const { cell } = piece;
    if (
      Math.max(
        Math.abs(cell.x - flower.cell.x),
        Math.abs(cell.y - flower.cell.y),
        Math.abs(cell.z - flower.cell.z),
      ) <= tiles &&
      zone.entityAt(piece.key)?.def === def
    ) {
      count++;
    }
  }
  return Math.max(1, count);
}

/** What a generating flower gives now, in Nectar a second, before crowding. */
function plainOutput(draft: Draft, zone: ZoneDraft, entity: TileEntity, node: NodeDef): number {
  // An arcane district round it makes 5, 10 or 15 percent more (v0.8, 5.8).
  const arcane = 1 + districtBonus(draft, zone, "arcane", entity);
  return baseOutput(draft, zone, entity, node) * goldenMul(draft, entity) * arcane;
}

/** A golden flower makes more (5.3). */
const goldenMul = (draft: Draft, entity: TileEntity) =>
  keptMutation(entity) === "mutation.golden" ? draft.balance.nectar.mutation.goldenMul : 1;

function baseOutput(draft: Draft, zone: ZoneDraft, entity: TileEntity, node: NodeDef): number {
  const rules = draft.balance.nectar;
  const rate = node.rate ?? 0;
  const day = inHours(hourNow(draft), rules.dayHours);
  const mutation = keptMutation(entity);
  switch (node.drive) {
    // A moonlit Dayblossom works by night too, at a part.
    case "day":
      if (raining(draft)) return 0;
      if (day) return rate;
      return mutation === "mutation.moonlit" ? rate * rules.mutation.moonlitMul : 0;
    case "night":
      return !day && !raining(draft) ? rate : 0;
    // A frozen Raindrinker drinks snow too: any weather but clear.
    case "rain":
      if (mutation === "mutation.frozen") return draft.weather.today !== CLEAR ? rate : 0;
      return raining(draft) ? rate : 0;
    case "wind":
      return rate * (draft.balance.torque.windMul[windOf(draft, draft.balance)] ?? 1);
    case "fuel":
      return zone.hasEvent(burnKey(entity)) ? rate : 0;
    case "dish":
      return zone.hasEvent(eatKey(entity)) ? (entity.state.eating ?? 0) : 0;
    // A Thunderbell gives in lumps, at each hour of rain.
    case "thunder":
      return 0;
    default:
      return rate;
  }
}

/** An Emberpetal lights its next fuel, by the stirling's burn times (5.3). */
function lightFuel(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const slots = entity.state.container?.slots ?? [];
  const index = slots.findIndex((stack) => stack !== null);
  const stack = slots[index];
  if (!stack) return;
  const taken = takeFromSlot(slots, index, 1);
  if (!taken) return;
  zone.putEntity(
    { ...entity, state: { ...entity.state, container: { slots: taken.slots } } },
    "container",
  );
  const sec = draft.balance.spark.burn[stack.item] ?? draft.balance.spark.burnSec;
  zone.schedule({
    atTick: zone.after(sec),
    key: burnKey(entity),
    kind: "nectar",
    ...cellOf(entity),
  });
}

/**
 * A Sweet Tooth eats the dish in its slot over `sweetToothSec` (5.3):
 * `sweetToothPerStar` a star (a plain dish counts as one), a fifth for a dish
 * among its last `eatenMemory`.
 */
function eatDish(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const rules = draft.balance.nectar;
  const slots = entity.state.container?.slots ?? [];
  const index = slots.findIndex((stack) => stack !== null);
  const stack = slots[index];
  if (!stack) return;
  const taken = takeFromSlot(slots, index, 1);
  if (!taken) return;
  const stars = stack.inst && "dish" in stack.inst ? stack.inst.dish.stars : 0;
  const eaten = entity.state.eaten ?? [];
  const repeat = eaten.includes(stack.item) ? rules.sweetToothRepeat : 1;
  const amount = rules.sweetToothPerStar * Math.max(1, stars) * repeat * goldenMul(draft, entity);
  zone.putEntity(
    {
      ...entity,
      state: {
        ...entity.state,
        container: { slots: taken.slots },
        eating: amount / rules.sweetToothSec,
        eaten: [...eaten, stack.item].slice(-rules.eatenMemory),
      },
    },
    "container",
  );
  zone.schedule({
    atTick: zone.after(rules.sweetToothSec),
    key: eatKey(entity),
    kind: "nectar",
    ...cellOf(entity),
  });
}

// Solving (6.2)

interface Store {
  readonly entity: TileEntity;
  readonly capacity: number;
}

/** What a store holds now: read from when its network's event says it is full or empty. */
function storedNow(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  capacity: number,
  dueOf?: Map<string, number | undefined>,
): number {
  const store = entity.state.store;
  if (!store) return 0;
  const clamp = (value: number) => Math.min(capacity, Math.max(0, value));
  if (store.rate === 0 || !store.net) return clamp(store.stored);
  // A network's stores share one event: looked up once for all of them (the queue is a list).
  let due: number | undefined;
  if (dueOf?.has(store.net)) due = dueOf.get(store.net);
  else {
    due = zone.eventTick(store.net);
    dueOf?.set(store.net, due);
  }
  if (due === undefined) return clamp(store.stored);
  const sec = Math.max(0, due - draft.tick) / SIM_TICK_RATE;
  return clamp(store.rate > 0 ? capacity - store.rate * sec : -store.rate * sec);
}

function storesOf(draft: Draft, zone: ZoneDraft, net: readonly Piece[]): Store[] {
  const stores: Store[] = [];
  for (const piece of net) {
    const entity = zone.entityAt(piece.key);
    if (!entity) continue;
    if (piece.node.role === "storage") {
      stores.push({ entity, capacity: piece.node.capacity ?? 0 });
    } else if (piece.node.role === "producer") {
      stores.push({ entity, capacity: draft.balance.nectar.flowerStore });
    }
  }
  return stores;
}

/** The Nectar a network holds now, in all. */
function heldOf(draft: Draft, zone: ZoneDraft, stores: readonly Store[]): number {
  const dueOf = new Map<string, number | undefined>();
  return stores.reduce(
    (sum, one) => sum + storedNow(draft, zone, one.entity, one.capacity, dueOf),
    0,
  );
}

/**
 * Sets a network's stores to hold `held` in all, shared by size, at rest. A
 * gain is Nectar made (`nectar_made`).
 */
function setHeld(draft: Draft, zone: ZoneDraft, stores: readonly Store[], held: number): void {
  const capacity = stores.reduce((sum, one) => sum + one.capacity, 0);
  for (const { entity, capacity: size } of stores) {
    const now = zone.entity(entity.x, entity.y, entity.z) ?? entity;
    const part = capacity > 0 ? size / capacity : 0;
    const stored = held * part;
    const was = now.state.store;
    const gained = stored - Math.min(size, Math.max(0, was?.stored ?? 0));
    if (gained >= 1) draft.count("nectar_made", now.def, Math.floor(gained));
    if (was?.net) zone.cancel(was.net);
    zone.putEntity({ ...now, state: { ...now.state, store: { stored, rate: 0 } } });
  }
}

/** Solves every Nectar network of a zone. */
export function solveNectar(draft: Draft, zone: ZoneDraft): void {
  const before = new Set<string>();
  for (const piece of piecesOf(zone)) {
    const net = zone.entityAt(piece.key)?.state.store?.net;
    if (net) before.add(net);
  }
  // What every store holds, read before any network sets its new event: a
  // network that split reads the one event its halves shared.
  const nets = networksOf(draft, zone);
  const heldAt = new Map<string, number>();
  const dueOf = new Map<string, number | undefined>();
  for (const net of nets) {
    for (const { entity, capacity } of storesOf(draft, zone, net)) {
      heldAt.set(
        cellKey(entity.x, entity.y, entity.z),
        storedNow(draft, zone, entity, capacity, dueOf),
      );
    }
  }
  const used = new Set<string>();
  for (const net of nets) solveOne(draft, zone, net, used, heldAt);
  // A network that split, merged, came to rest or went away leaves its old event behind.
  for (const net of before) if (!used.has(net)) zone.cancel(net);
}

function solveOne(
  draft: Draft,
  zone: ZoneDraft,
  net: readonly Piece[],
  used: Set<string>,
  heldAt: ReadonlyMap<string, number>,
): void {
  const rules = draft.balance.nectar;
  let demand = 0;
  let cap = Infinity;
  const fuelled: TileEntity[] = [];
  const eaters: TileEntity[] = [];
  for (const piece of net) {
    const entity = zone.entityAt(piece.key);
    if (!entity) continue;
    if (piece.node.role === "conduit") cap = Math.min(cap, piece.node.rate ?? Infinity);
    // A flower that works by the second asks all the time; one that works by
    // the job pays for each job from the stores (6.3).
    if (piece.node.role === "consumer" && flowerOf(zone, entity)?.per !== "job") {
      demand += piece.node.rate ?? 0;
    }
    if (piece.node.drive === "fuel") fuelled.push(entity);
    if (piece.node.drive === "dish") eaters.push(entity);
  }
  const stores = storesOf(draft, zone, net);
  const capacity = stores.reduce((sum, one) => sum + one.capacity, 0);
  const held = stores.reduce(
    (sum, { entity }) => sum + (heldAt.get(cellKey(entity.x, entity.y, entity.z)) ?? 0),
    0,
  );
  // An Emberpetal burns and a Sweet Tooth eats only while Nectar is wanted,
  // so no fuel or dish goes for nothing.
  if (demand > 0 || held < capacity) {
    for (const entity of fuelled) {
      if (!zone.hasEvent(burnKey(entity))) lightFuel(draft, zone, entity);
    }
    for (const entity of eaters) {
      const now = zone.entity(entity.x, entity.y, entity.z) ?? entity;
      if (!zone.hasEvent(eatKey(now))) eatDish(draft, zone, now);
    }
  }
  let supply = 0;
  const gives = new Map<string, number>();
  for (const piece of net) {
    if (piece.node.role !== "producer") continue;
    const entity = zone.entityAt(piece.key);
    if (!entity) continue;
    let rate = plainOutput(draft, zone, entity, piece.node);
    if (rate > 0 && flowerOf(zone, entity)?.crowded) {
      // Crowding reads only where flowers stand, so it is kept with the networks.
      const crowd = networksKept(draft, zone).crowd;
      let count = crowd.get(piece.key);
      if (count === undefined) {
        count = crowdOf(zone, piecesOf(zone), piece, rules.crowdTiles);
        crowd.set(piece.key, count);
      }
      rate /= count;
    }
    gives.set(piece.key, rate);
    supply += rate;
  }

  // As Spark (6.1): a surplus fills the stores, a deficit drains them before shares fall.
  let share: number;
  let rate = 0;
  const carried = Math.min(demand, cap);
  if (supply >= demand) {
    share = demand > 0 ? carried / demand : 1;
    rate = held < capacity ? Math.max(0, Math.min(supply, cap) - carried) : 0;
  } else if (held > 0) {
    share = demand > 0 ? carried / demand : 1;
    rate = Math.min(0, supply - carried);
  } else {
    share = demand > 0 ? Math.min(supply, cap) / demand : 1;
  }
  const flowing = supply > 0 || rate < 0;

  // One event for the whole network, at its first store.
  const first = stores[0]?.entity;
  const key = first ? netKey(cellOf(first)) : undefined;
  const sec = rate > 0 ? (capacity - held) / rate : rate < 0 ? held / -rate : 0;
  if (key && rate !== 0) {
    used.add(key);
    zone.schedule({
      atTick: draft.tick + Math.max(1, Math.ceil(sec * SIM_TICK_RATE)),
      key,
      kind: "nectar",
      ...cellOf(first as TileEntity),
    });
  }
  for (const { entity, capacity: size } of stores) {
    const now = zone.entity(entity.x, entity.y, entity.z) ?? entity;
    const part = capacity > 0 ? size / capacity : 0;
    const stored = held * part;
    const was = now.state.store;
    const gained = stored - Math.min(size, Math.max(0, was?.stored ?? 0));
    if (gained >= 1) draft.count("nectar_made", now.def, Math.floor(gained));
    // `at` is the tick `stored` was read at, so a client can tell the fill
    // between solves (v0.7, row 4).
    const store = {
      stored,
      rate: rate * part,
      ...(key && rate !== 0 ? { net: key, at: draft.tick } : {}),
    };
    const nectar = nectarState(now, piece(now), gives, share, flowing);
    if (
      was?.stored === store.stored &&
      was.rate === store.rate &&
      was.net === store.net &&
      sameNectar(now.state.nectar, nectar)
    ) {
      continue;
    }
    zone.putEntity({ ...now, state: { ...now.state, store, nectar } });
  }
  for (const listed of net) {
    if (listed.node.role === "storage" || listed.node.role === "producer") continue;
    const entity = zone.entityAt(listed.key);
    if (!entity) continue;
    const nectar = nectarState(entity, listed, gives, share, flowing);
    if (!sameNectar(entity.state.nectar, nectar)) {
      zone.putEntity({ ...entity, state: { ...entity.state, nectar } });
    }
    // A job flower with a share goes about its job (6.3); the Feeding Fern waits for 6:00.
    const flower = flowerOf(zone, entity);
    if (
      listed.node.role === "consumer" &&
      flower?.per === "job" &&
      flower.effect !== "feed" &&
      share > 0 &&
      !zone.hasEvent(jobKey(listed.cell))
    ) {
      zone.schedule({
        atTick: zone.after(rules.flowerSec / share),
        key: jobKey(listed.cell),
        kind: "nectar",
        ...listed.cell,
      });
    }
  }

  function piece(entity: TileEntity): Piece {
    const key = cellKey(entity.x, entity.y, entity.z);
    return net.find((one) => one.key === key) as Piece;
  }
}

function nectarState(
  _entity: TileEntity,
  piece: Piece,
  gives: ReadonlyMap<string, number>,
  share: number,
  flowing: boolean,
): { share: number; gives?: number } {
  switch (piece.node.role) {
    case "producer": {
      const given = gives.get(piece.key) ?? 0;
      return { share: given > 0 ? 1 : 0, gives: given };
    }
    case "consumer":
      return { share };
    default:
      return { share: flowing ? 1 : 0 };
  }
}

function sameNectar(
  a: { share: number; gives?: number } | undefined,
  b: { share: number; gives?: number },
): boolean {
  return a?.share === b.share && a.gives === b.gives;
}

/** Solves the Nectar of every zone that is not frozen (after a load, as the hour or weather turns). */
export function solveAllNectar(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (zone && piecesOf(zone).length > 0) solveNectar(draft, zone);
  }
}

/**
 * After a step: a zone where a tile entity came or went, or a Nectar piece
 * changed (a fuel or a dish put in), is solved again.
 */
export function settleNectar(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    if (zone.pausedAt !== undefined || zone.edited.size === 0) continue;
    const pieces = piecesOf(zone);
    schedulePurifiers(draft, zone);
    if (pieces.length === 0) continue;
    const changed = zone.reshaped.length > 0 || pieces.some((piece) => zone.edited.has(piece.key));
    if (changed) solveNectar(draft, zone);
  }
}

// Drawing and adding (5.3, 6.3)

/** The Nectar the network of a piece holds now. */
export function nectarHeld(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  const net = networkAt(draft, zone, cell);
  return net ? heldOf(draft, zone, storesOf(draft, zone, net)) : 0;
}

/**
 * Takes Nectar from the network of a piece (a pool recipe, a job flower's
 * job). Returns false, taking nothing, when it holds less.
 */
export function drawNectar(draft: Draft, zone: ZoneDraft, cell: Cell, amount: number): boolean {
  const net = networkAt(draft, zone, cell);
  if (!net) return false;
  const stores = storesOf(draft, zone, net);
  const held = heldOf(draft, zone, stores);
  if (held + 1e-9 < amount) return false;
  setHeld(draft, zone, stores, held - amount);
  // Only the network paid from changed: the rest of the zone stays as solved (D-271).
  const heldAt = new Map<string, number>();
  const dueOf = new Map<string, number | undefined>();
  for (const { entity, capacity } of storesOf(draft, zone, net)) {
    heldAt.set(
      cellKey(entity.x, entity.y, entity.z),
      storedNow(draft, zone, entity, capacity, dueOf),
    );
  }
  solveOne(draft, zone, net, new Set<string>(), heldAt);
  return true;
}

/** Adds Nectar to the network of a piece, up to what its stores hold (a Thunderbell). */
export function addNectar(draft: Draft, zone: ZoneDraft, cell: Cell, amount: number): void {
  const net = networkAt(draft, zone, cell);
  if (!net) return;
  const stores = storesOf(draft, zone, net);
  const capacity = stores.reduce((sum, one) => sum + one.capacity, 0);
  setHeld(draft, zone, stores, Math.min(capacity, heldOf(draft, zone, stores) + amount));
}

/**
 * The pool a station draws Nectar from (5.3): a pool is its own, and the
 * Runic Table the nearest pool within `bindTiles`.
 */
export function nectarSource(draft: Draft, zone: ZoneDraft, station: Cell): Cell | undefined {
  const entity = zone.entity(station.x, station.y, station.z);
  if (nectarNode(zone, entity)?.role === "storage") return station;
  const pieces = piecesOf(zone);
  const pool = bindingOf(
    draft,
    pieces.filter((piece) => piece.node.role === "storage"),
    {
      key: cellKey(station.x, station.y, station.z),
      cell: station,
      node: { kind: "networkNode", network: NECTAR, role: "consumer" },
    },
  );
  return pool?.cell;
}

/** At each game hour of rain, every Thunderbell gives its lump, twice in the Storm Belt (5.3). */
export function thunderHour(draft: Draft): void {
  if (!raining(draft)) return;
  const rules = draft.balance.nectar;
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const bells = piecesOf(zone).filter((piece) => piece.node.drive === "thunder");
    if (bells.length === 0) continue;
    const stormy = regionOf(draft, placeOf(zone)) === draft.balance.stormEngine.region;
    for (const bell of bells) {
      const entity = zone.entityAt(bell.key);
      const golden = entity ? goldenMul(draft, entity) : 1;
      addNectar(
        draft,
        zone,
        bell.cell,
        rules.thunderbell * (stormy ? rules.thunderStormMul : 1) * golden,
      );
    }
    solveNectar(draft, zone);
  }
}

/** A `nectar` event: a network's stores full or empty, a fuel burnt, a dish eaten, a daisy's turn. */
export function nectarEvent(draft: Draft, zone: ZoneDraft, cell: Cell, key: string): void {
  if (key.startsWith("purify:")) {
    purify(draft, zone, cell);
    return;
  }
  if (key.startsWith("nflower:")) {
    flowerJob(draft, zone, cell);
    return;
  }
  if (key.startsWith("nstore:")) {
    // The network's stores are full or empty now: what they hold is set, at rest.
    for (const piece of piecesOf(zone)) {
      const entity = zone.entityAt(piece.key);
      const store = entity?.state.store;
      if (!entity || store?.net !== key) continue;
      const size =
        piece.node.role === "storage"
          ? (piece.node.capacity ?? 0)
          : draft.balance.nectar.flowerStore;
      const stored = store.rate > 0 ? size : 0;
      const gained = stored - Math.min(size, Math.max(0, store.stored));
      if (gained >= 1) draft.count("nectar_made", entity.def, Math.floor(gained));
      zone.putEntity({ ...entity, state: { ...entity.state, store: { stored, rate: 0 } } });
    }
  } else if (key.startsWith("neat:")) {
    const entity = zone.entity(cell.x, cell.y, cell.z);
    if (entity?.state.eating !== undefined) {
      const { eating, ...state } = entity.state;
      void eating;
      zone.putEntity({ ...entity, state });
    }
  }
  solveNectar(draft, zone);
}

// Binding (6.2)

/** True when nothing solid stands on the straight line between two pieces, at their height. */
export function clearLine(zone: ZoneDraft, a: Cell, b: Cell): boolean {
  const from = { x: a.x + 0.5, y: a.y + 0.5, z: a.z + 0.5 };
  const to = { x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5 };
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(from.x + (to.x - from.x) * t);
    const y = Math.floor(from.y + (to.y - from.y) * t);
    const z = Math.floor(from.z + (to.z - from.z) * t);
    if ((x === a.x && y === a.y && z === a.z) || (x === b.x && y === b.y && z === b.z)) continue;
    if (zone.blockDef(x, y, z)?.solid) return false;
    const between = zone.entity(x, y, z);
    if (between && zone.entityDef(between)?.blocksMovement) return false;
  }
  return true;
}

const holdsWand = (draft: Draft, player: Player) => {
  const held = player.inventory[player.selected];
  return held !== null && held !== undefined && draft.lookups.item(held.item)?.use?.kind === "wand";
};

/**
 * `bind` (6.2): with the Tending Wand in hand, a spreader in reach is bound
 * to a pool, another spreader or a flower that uses Nectar within its span,
 * with a clear line between them. Binding it to what it is bound to already
 * frees it.
 */
export function bindSpreader(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  from: Cell,
  to: Cell,
): Outcome {
  const spreader = zone.entity(from.x, from.y, from.z);
  const target = zone.entity(to.x, to.y, to.z);
  const node = nectarNode(zone, spreader);
  const aim = nectarNode(zone, target);
  if (!spreader || !target || node?.role !== "conduit") return "wrong_target";
  if (from.x === to.x && from.y === to.y && from.z === to.z) return "wrong_target";
  if (!aim || aim.role === "producer") return "wrong_target";
  if (!holdsWand(draft, player)) return "missing";
  if (!reaches(draft, player, from)) return "too_far";
  const bound = spreader.state.bound;
  if (bound && bound.x === to.x && bound.y === to.y && bound.z === to.z) {
    const { bound: gone, ...state } = spreader.state;
    void gone;
    zone.putEntity({ ...spreader, state });
    networksFound.delete(zone);
    solveNectar(draft, zone);
    return undefined;
  }
  if (distance(from, to) > (node.span ?? 0)) return "too_far";
  if (!clearLine(zone, from, to)) return "no_line";
  zone.putEntity({ ...spreader, state: { ...spreader.state, bound: { ...to } } });
  networksFound.delete(zone);
  draft.count("nectar_bound", target.def);
  solveNectar(draft, zone);
  return undefined;
}

// The Purifying Daisy (5.3, 6.3)

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** A Purifying Daisy without its event gets one (placed, or loaded). */
export function schedulePurifiers(draft: Draft, zone: ZoneDraft): void {
  for (const cell of zone.reshaped) {
    const entity = zone.entity(cell.x, cell.y, cell.z);
    const purifier = entity ? componentOf(zone.entityDef(entity), "purifier") : undefined;
    if (!entity || !purifier || zone.hasEvent(purifyKey(entity))) continue;
    zone.schedule({
      atTick: zone.after(purifier.everySec),
      key: purifyKey(entity),
      kind: "nectar",
      ...cellOf(entity),
    });
  }
}

/** After a load: every Purifying Daisy waits for its next turn. */
export function refreshNectar(draft: Draft): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const entity of zone.tileEntities.values()) {
      const purifier = componentOf(zone.entityDef(entity), "purifier");
      if (!purifier || zone.hasEvent(purifyKey(entity))) continue;
      zone.schedule({
        atTick: zone.after(purifier.everySec),
        key: purifyKey(entity),
        kind: "nectar",
        ...cellOf(entity),
      });
    }
  }
  solveAllNectar(draft);
}

/** True when a player stands on the block at a cell (or in it). */
function trodden(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  return draft
    .sortedPlayers()
    .some(
      (player) =>
        player.zoneId === zone.id &&
        Math.floor(player.body.x) === cell.x &&
        Math.floor(player.body.y) === cell.y &&
        player.body.h / 2 >= cell.z &&
        player.body.h / 2 <= cell.z + 2,
    );
}

/**
 * The daisy turns the first block beside it on its layer that it can turn,
 * north, east, south, then west, never one a player stands on, then waits again.
 */
function purify(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const purifier = entity ? componentOf(zone.entityDef(entity), "purifier") : undefined;
  if (!entity || !purifier) return;
  for (const [dx, dy] of SIDES) {
    const at = { x: cell.x + dx, y: cell.y + dy, z: cell.z };
    const block = zone.blockDef(at.x, at.y, at.z)?.id;
    const turn = purifier.turns.find((one) => one.from === block);
    if (!turn || trodden(draft, zone, at)) continue;
    zone.setBlock(at.x, at.y, at.z, turn.into);
    draft.count("purified", turn.into);
    break;
  }
  zone.schedule({
    atTick: zone.after(purifier.everySec),
    key: purifyKey(entity),
    kind: "nectar",
    ...cellOf(entity),
  });
}

// Functional flowers at work (5.3, 6.3, D-250)

/** The chest beside a flower that its job fills: never a crate, the lost and found or a flower. */
function chestBeside(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  for (const [dx, dy] of SIDES) {
    const chest = chestAt(zone, { x: cell.x + dx, y: cell.y + dy, z: cell.z });
    if (chest && !nectarNode(zone, chest)) return chest;
  }
  return undefined;
}

/** Puts stacks into the chest beside a flower, all or nothing. */
function storeBeside(draft: Draft, zone: ZoneDraft, cell: Cell, stacks: ItemStack[]): boolean {
  const chest = chestBeside(zone, cell);
  const slots = chest?.state.container?.slots;
  if (!chest || !slots) return false;
  const added = addStacks(slots, stacks, draft.lookups.item);
  if (added.left.length > 0) return false;
  zone.putEntity(
    {
      ...chest,
      state: { ...chest.state, container: { ...chest.state.container, slots: added.slots } },
    },
    "container",
  );
  return true;
}

/** The cells of a flower's reach on its layer, nearest first, then in the zone's order. */
function cellsAround(cell: Cell, radius: number): Cell[] {
  return offsetsAround(radius).map(([dx, dy]) => ({ x: cell.x + dx, y: cell.y + dy, z: cell.z }));
}

/** The steps of a reach, nearest first: the same for every flower of a radius, so kept. */
const offsetsKept = new Map<number, (readonly [number, number])[]>();

function offsetsAround(radius: number): (readonly [number, number])[] {
  const known = offsetsKept.get(radius);
  if (known) return known;
  const offsets: (readonly [number, number])[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx !== 0 || dy !== 0) offsets.push([dx, dy]);
    }
  }
  const far = ([dx, dy]: readonly [number, number]) => Math.hypot(dx, dy);
  offsets.sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0]);
  offsetsKept.set(radius, offsets);
  return offsets;
}

/** Whether a Torque or Spark piece stands within `tiles` of a cell, on any layer. */
export function machineNear(zone: ZoneDraft, cell: Cell, tiles: number): boolean {
  for (const other of zone.tileEntities.values()) {
    if (Math.hypot(other.x - cell.x, other.y - cell.y) > tiles) continue;
    const def = zone.entityDef(other);
    const machine = def?.components.some(
      (component) =>
        component.kind === "networkNode" &&
        (component.network === "network.torque" || component.network === "network.spark"),
    );
    if (machine) return true;
  }
  return false;
}

/** A Harvest Daisy takes the nearest ripe crop whose loot fits its chest, at the plain odds. */
function harvestJob(draft: Draft, zone: ZoneDraft, entity: TileEntity, radius: number): number {
  const cell = cellOf(entity);
  for (const at of cellsAround(cell, radius)) {
    const crop = zone.entity(at.x, at.y, at.z);
    if (!crop?.state.growable || !zone.entityLoot(crop).ripe) continue;
    if (harvestCropInto(draft, zone, at, (stacks) => storeBeside(draft, zone, cell, stacks))) {
      // A flower-powered farm runs without machines (5.13, acceptance 330).
      if (!machineNear(zone, cell, draft.balance.nectar.harvester.farmTiles)) {
        draft.count("daisy_harvests", entity.def);
      }
      return 1;
    }
  }
  return 0;
}

/** A Magnet Marigold pulls the drops in reach that fit its chest, up to what it can pay for. */
function magnetJob(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  radius: number,
  most: number,
): number {
  const cx = entity.x + 0.5;
  const cy = entity.y + 0.5;
  const taken = new Set<number>();
  for (const drop of zone.drops) {
    if (taken.size >= most) break;
    // A drop rolled for one player, or one just dropped by a player, stays for them.
    if (drop.for !== undefined || (drop.heldFrom && drop.heldFrom.untilTick > draft.tick)) continue;
    if (Math.hypot(drop.x - cx, drop.y - cy) > radius) continue;
    if (Math.abs(drop.h / 2 - entity.z) > 2) continue;
    if (storeBeside(draft, zone, cellOf(entity), [drop.stack])) taken.add(drop.id);
  }
  if (taken.size > 0) zone.setDrops(zone.drops.filter((drop) => !taken.has(drop.id)));
  return taken.size;
}

/** A Tiller Tulip tills again the first farmland in its reach that settled back to dirt. */
function tillJob(draft: Draft, zone: ZoneDraft, entity: TileEntity): number {
  const settled = entity.state.settled ?? [];
  let done = 0;
  const left = settled.filter((ground) => {
    if (done > 0) return true;
    const hoe = zone.blockDef(ground.x, ground.y, ground.z)?.becomes?.hoe;
    if (!hoe || !zone.isEmpty(ground.x, ground.y, ground.z + 1)) return false;
    zone.setBlock(ground.x, ground.y, ground.z, hoe);
    done = 1;
    return false;
  });
  if (left.length !== settled.length) {
    const now = zone.entity(entity.x, entity.y, entity.z) ?? entity;
    zone.putEntity({ ...now, state: { ...now.state, settled: left } });
  }
  return done;
}

/** Whether a job flower has anything in reach to do: a ripe crop, a drop, settled farmland. */
function hasWork(draft: Draft, zone: ZoneDraft, entity: TileEntity, flower: FlowerDef): boolean {
  const radius = flowerRadius(draft, entity, flower);
  if (flower.effect === "harvest") {
    return cellsAround(cellOf(entity), radius).some((at) => {
      const crop = zone.entity(at.x, at.y, at.z);
      return crop?.state.growable !== undefined && zone.entityLoot(crop).ripe;
    });
  }
  if (flower.effect === "magnet") return zone.drops.length > 0;
  if (flower.effect === "till") return (entity.state.settled ?? []).length > 0;
  return false;
}

/** A job flower's turn (6.3): its job, paid from its network, then the next turn. */
function flowerJob(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const flower = flowerOf(zone, entity);
  if (!entity || !flower || flower.per !== "job") return;
  const share = entity.state.nectar?.share ?? 0;
  // With no share it waits: the next solve with a share sets its turn again.
  if (share <= 0) return;
  const cost = flower.cost ?? 0;
  // With nothing to do in reach, the job needs no look at what the network holds.
  const can = !hasWork(draft, zone, entity, flower)
    ? 0
    : cost > 0
      ? Math.floor((nectarHeld(draft, zone, cell) + 1e-9) / cost)
      : Infinity;
  if (can > 0) {
    const radius = flowerRadius(draft, entity, flower);
    const done =
      flower.effect === "harvest"
        ? harvestJob(draft, zone, entity, radius)
        : flower.effect === "magnet"
          ? magnetJob(draft, zone, entity, radius, can)
          : flower.effect === "till"
            ? tillJob(draft, zone, entity)
            : 0;
    if (done > 0 && cost > 0) drawNectar(draft, zone, cell, cost * done);
  }
  const now = zone.entity(cell.x, cell.y, cell.z);
  const next = now?.state.nectar?.share ?? 0;
  if (now && next > 0) {
    zone.schedule({
      atTick: zone.after(draft.balance.nectar.flowerSec / next),
      key: jobKey(cell),
      kind: "nectar",
      ...cell,
    });
  }
}

/**
 * Idle farmland in a Tiller Tulip's reach (6.3): a tulip that can pay for a
 * tile keeps it from settling. When none can, it settles, and every tulip in
 * reach notes it, to till it again once it can. True when it was kept.
 */
export function tillerKeeps(draft: Draft, zone: ZoneDraft, ground: Cell): boolean {
  const above = { x: ground.x, y: ground.y, z: ground.z + 1 };
  const near = workingFlowers(draft, zone, "till").filter((one) => withinFlower(one, above));
  if (near.length === 0) return false;
  for (const { entity } of near) {
    const cost = flowerOf(zone, entity)?.cost ?? 0;
    if (drawNectar(draft, zone, cellOf(entity), cost)) return true;
  }
  for (const { entity } of near) {
    const now = zone.entity(entity.x, entity.y, entity.z) ?? entity;
    const settled = now.state.settled ?? [];
    if (settled.some((one) => one.x === ground.x && one.y === ground.y && one.z === ground.z))
      continue;
    zone.putEntity({ ...now, state: { ...now.state, settled: [...settled, { ...ground }] } });
  }
  return false;
}

/** 6:00: every Feeding Fern at work feeds the animals of its barn that have not eaten (5.3). */
export function fernMorning(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const { entity } of workingFlowers(draft, zone, "feed")) {
      const cell = cellOf(entity);
      const cost = flowerOf(zone, entity)?.cost ?? 0;
      const fed = feedBarnFrom(draft, zone, cell, () => drawNectar(draft, zone, cell, cost));
      if (fed > 0) draft.count("fern_fed", entity.def, fed);
    }
  }
}

// Bloomsteel mending (5.3)

/**
 * Once a second, the bloomsteel tools in a bag mend from the nearest pool
 * within `mend.poolTiles` of their character, `mend.cost` a point, as much as
 * the pool can pay.
 */
export function mendBloomsteel(draft: Draft): void {
  if (draft.tick % SIM_TICK_RATE !== 0) return;
  const rules = draft.balance.nectar.mend;
  const toolRules = draft.balance.tools;
  for (const player of draft.sortedPlayers()) {
    const zone = draft.zone(player.zoneId);
    if (!zone || zone.pausedAt !== undefined) continue;
    const worn: number[] = [];
    player.inventory.forEach((stack, slot) => {
      const tool = toolOf(draft.lookups, toolRules, stack);
      if (tool?.parts.head !== BLOOMSTEEL) return;
      if (tool.durability < toolStats(draft.lookups, toolRules, tool).maxDurability)
        worn.push(slot);
    });
    if (worn.length === 0) continue;
    const pools = piecesOf(zone).filter(
      (piece) =>
        piece.node.role === "storage" &&
        Math.hypot(piece.cell.x + 0.5 - player.body.x, piece.cell.y + 0.5 - player.body.y) <=
          rules.poolTiles,
    );
    if (pools.length === 0) continue;
    const pool = pools.sort(
      (a, b) =>
        Math.hypot(a.cell.x + 0.5 - player.body.x, a.cell.y + 0.5 - player.body.y) -
        Math.hypot(b.cell.x + 0.5 - player.body.x, b.cell.y + 0.5 - player.body.y),
    )[0] as Piece;
    const can = Math.floor(
      (nectarHeld(draft, zone, pool.cell) + 1e-9) / (rules.cost * rules.perSec),
    );
    const mended = worn.slice(0, can);
    if (
      mended.length === 0 ||
      !drawNectar(draft, zone, pool.cell, mended.length * rules.cost * rules.perSec)
    ) {
      continue;
    }
    const inventory = player.inventory.slice();
    for (const slot of mended) {
      const stack = inventory[slot];
      const tool = toolOf(draft.lookups, toolRules, stack);
      if (!stack || !tool) continue;
      const max = toolStats(draft.lookups, toolRules, tool).maxDurability;
      const durability = Math.min(max, tool.durability + rules.perSec);
      inventory[slot] = { ...stack, inst: { tool: { ...tool, durability } } };
    }
    draft.setPlayer({ ...player, inventory });
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
}

const BLOOMSTEEL = "material.bloomsteel";
