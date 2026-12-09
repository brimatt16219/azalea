import type { Facing } from "@azalea/content";
import { cellKey } from "../world/grid";
import type { TileEntity } from "../world/tileEntities";
import {
  advanceTrain,
  exitOf,
  nextCell,
  trainRules,
  type Track,
  type TrackView,
  type TrainStep,
} from "./carts";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { hourOf } from "./friendship";
import { cleanLine, filterText } from "./home";
import { solveSparkAround } from "./spark";
import type { Cart, Cell, GameReject, Player, Stop } from "./state";

/**
 * Rails on home (docs/27-milestone-v0.6-spec.md, 5.7, 6.8, D-219): a Spark
 * engine with a schedule and charge runs by itself. It finds the shortest
 * way over the track to its next station, throws the junctions on the way,
 * waits at a red rail signal while the block ahead holds another cart, halts
 * at the station and waits there by the stop's rule, then goes on. It spends
 * charge by the tile and takes it back at a charging station.
 */

type Outcome = GameReject | undefined;

const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };
const RIGHT: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };
const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const DT = 1 / 20;
const EPSILON = 1e-9;
/** How many cells ahead a train looks for junctions to throw and signals to read. */
const AHEAD = 3;

const keyOf = (cell: Cell) => cellKey(cell.x, cell.y, cell.z);

/** A cart without the optional fields named. */
function without(cart: Cart, ...keys: ("waiting" | "why")[]): Cart {
  const next: { -readonly [K in keyof Cart]: Cart[K] } = { ...cart };
  if (keys.includes("waiting")) delete next.waiting;
  if (keys.includes("why")) delete next.why;
  return next;
}

/** True for a Spark engine cart (5.7). */
export function isSparkEngine(draft: Draft, cart: Pick<Cart, "item">): boolean {
  const use = draft.lookups.item(cart.item)?.use;
  return use?.kind === "cart" && use.spark === true;
}

/** A Spark engine with a schedule and nobody at its lever runs by itself (6.8). */
export function driverless(draft: Draft, cart: Cart): boolean {
  return isSparkEngine(draft, cart) && (cart.schedule?.length ?? 0) > 0 && cart.riders.length === 0;
}

/** True for a station's track, a charging station's included. */
export function isStation(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return componentOf(entity ? zone.entityDef(entity) : undefined, "track")?.shape === "station";
}

/** One state of a walk along track: a cell and the side a cart came into it by. */
interface Way {
  readonly cell: Cell;
  readonly from: Facing;
  /** For a junction, the branch the walk takes through it. */
  readonly branch?: boolean;
}

/** The ways a cart that came into a cell by `from` may leave it, a junction's two included. */
function exits(track: Track | undefined, from: Facing): { exit: Facing; branch?: boolean }[] {
  if (track?.shape === "junction" && from === BACK[track.facing]) {
    return [
      { exit: track.facing, branch: false },
      { exit: RIGHT[track.facing], branch: true },
    ];
  }
  const exit = exitOf(track, from);
  return exit ? [{ exit }] : [];
}

/**
 * The shortest way over the track from a cart's cell to a target cell, as
 * the cells it comes into in order (its own first), or null when there is
 * none. Junctions are taken whichever way leads there.
 */
export function pathTo(
  view: TrackView,
  start: Way,
  target: Cell,
  most: number,
): readonly Way[] | null {
  // Each step remembers the step before it and the branch it left that one by.
  const seen = new Map<string, { way: Way; back: string | null; via?: boolean }>();
  const id = (way: Way) => `${keyOf(way.cell)}|${way.from}`;
  const first = { cell: start.cell, from: start.from };
  seen.set(id(first), { way: first, back: null });
  const queue: Way[] = [first];
  for (let at = 0; at < queue.length && at < most * 2; at++) {
    const way = queue[at] as Way;
    if (keyOf(way.cell) === keyOf(target)) {
      const path: Way[] = [];
      let key: string | null = id(way);
      let via: boolean | undefined;
      while (key) {
        const node = seen.get(key);
        if (!node) break;
        path.push(via === undefined ? node.way : { ...node.way, branch: via });
        via = node.via;
        key = node.back;
      }
      return path.reverse();
    }
    const track = view.track(way.cell.x, way.cell.y, way.cell.z);
    for (const { exit, branch } of exits(track, way.from)) {
      const here = branch === undefined ? track : track && { ...track, branch };
      const next = nextCell(view, way.cell, here, exit);
      if (!next) continue;
      const step: Way = { cell: next.cell, from: next.from };
      if (seen.has(id(step))) continue;
      seen.set(id(step), {
        way: step,
        back: id(way),
        ...(branch !== undefined ? { via: branch } : {}),
      });
      queue.push(step);
    }
  }
  return null;
}

/** Track cells beside a rail signal, on its layer (5.7). */
function signalledCells(zone: ZoneDraft): Set<string> {
  const cells = new Set<string>();
  for (const entity of zone.tileEntities.values()) {
    if (!componentOf(zone.entityDef(entity), "railSignal")) continue;
    for (const [dx, dy] of Object.values(STEP)) {
      const cell = { x: entity.x + dx, y: entity.y + dy, z: entity.z };
      const track = zone.entity(cell.x, cell.y, cell.z);
      if (track && componentOf(zone.entityDef(track), "track")) cells.add(keyOf(cell));
    }
  }
  return cells;
}

/**
 * The block a train comes into at a signalled cell: that cell and the track
 * after it, as the switches stand, up to the next signalled cell.
 */
export function blockFrom(
  view: TrackView,
  start: Way,
  signalled: ReadonlySet<string>,
  most: number,
): Set<string> {
  const cells = new Set<string>([keyOf(start.cell)]);
  let way: Way = start;
  for (let i = 0; i < most; i++) {
    const track = view.track(way.cell.x, way.cell.y, way.cell.z);
    const exit = exitOf(track, way.from);
    if (!exit) break;
    const next = nextCell(view, way.cell, track, exit);
    if (!next) break;
    const key = keyOf(next.cell);
    if (signalled.has(key) || cells.has(key)) break;
    cells.add(key);
    way = { cell: next.cell, from: next.from };
  }
  return cells;
}

/**
 * Lights every rail signal of a zone (v0.6, 11.1): red while a cart stands in
 * a block the signal starts, either way along its track, green otherwise. A
 * signal's state changes only when it turns, so nothing is synced while
 * trains run through green.
 */
export function lightSignals(zone: ZoneDraft, view: TrackView, most: number): void {
  const signals = [...zone.tileEntities.values()].filter((entity) =>
    componentOf(zone.entityDef(entity), "railSignal"),
  );
  if (signals.length === 0) return;
  const signalled = signalledCells(zone);
  const held = new Set(zone.carts.map(keyOf));
  for (const signal of signals) {
    let red = false;
    for (const [dx, dy] of Object.values(STEP)) {
      if (red) break;
      const cell = { x: signal.x + dx, y: signal.y + dy, z: signal.z };
      const track = view.track(cell.x, cell.y, cell.z);
      if (!track) continue;
      for (const from of Object.keys(STEP) as Facing[]) {
        if (exitOf(track, from) === null) continue;
        const block = blockFrom(view, { cell, from }, signalled, most);
        if ([...block].some((key) => held.has(key))) {
          red = true;
          break;
        }
      }
    }
    if ((signal.state.red === true) !== red) {
      const rest = Object.fromEntries(
        Object.entries(signal.state).filter(([key]) => key !== "red"),
      ) as TileEntity["state"];
      zone.putEntity({ ...signal, state: red ? { ...rest, red: true } : rest });
    }
  }
}

/** True when a stop's wait is over (5.7). */
function waitDone(draft: Draft, zone: ZoneDraft, train: readonly Cart[], stop: Stop): boolean {
  const head = train[0];
  if (!head?.waiting) return false;
  if (head.waiting.go) return true;
  const cargo = train.filter((cart) => cart.slots.length > 0);
  switch (stop.wait) {
    case "full":
      return cargo.every((cart) =>
        cart.slots.every(
          (stack) =>
            stack !== null && stack.count >= (draft.lookups.item(stack.item)?.maxStack ?? 1),
        ),
      );
    case "empty":
      return cargo.every((cart) => cart.slots.every((stack) => stack === null));
    case "time":
      return Math.floor(hourOf(draft)) % 24 === (stop.n ?? 6);
    case "signal": {
      // The station's own input: a signal piece beside it that is on.
      for (const [dx, dy] of Object.values(STEP)) {
        const piece = zone.entity(stop.x + dx, stop.y + dy, stop.z);
        const role = componentOf(piece ? zone.entityDef(piece) : undefined, "signal")?.role;
        if (role && role !== "actuator" && (piece?.state.signal?.value ?? 0) > 0) return true;
      }
      return false;
    }
    case "seconds":
      return draft.tick - head.waiting.since >= (stop.n ?? 10) * 20;
  }
}

/** Marks a charging station as asking for Spark while an engine needs it, and solves its network. */
function setCharging(draft: Draft, zone: ZoneDraft, cell: Cell, on: boolean): void {
  const station = zone.entity(cell.x, cell.y, cell.z);
  if (!station || componentOf(zone.entityDef(station), "networkNode") === undefined) return;
  if ((station.state.charging === true) === on) return;
  zone.putEntity({ ...station, state: { ...station.state, charging: on } });
  solveSparkAround(draft, zone, [cell]);
}

/**
 * One tick of a driverless train (6.8). Returns its carts as they are now,
 * and the step if it moved.
 */
export function autoTrain(
  draft: Draft,
  zone: ZoneDraft,
  view: TrackView,
  all: readonly Cart[],
  train: readonly Cart[],
): { carts: readonly Cart[]; step?: TrainStep } {
  const rails = draft.balance.rails;
  let head = train[0] as Cart;
  const schedule = head.schedule ?? [];
  const set = (next: Cart) => {
    head = next;
    return [next, ...train.slice(1)];
  };
  let stopAt = (head.stop ?? 0) % schedule.length;
  // A stop whose station is gone is skipped (6.8).
  for (let tries = 0; tries < schedule.length; tries++) {
    const stop = schedule[stopAt] as Stop;
    if (isStation(zone, zone.entity(stop.x, stop.y, stop.z))) break;
    stopAt = (stopAt + 1) % schedule.length;
  }
  const stop = schedule[stopAt] as Stop;
  if (!isStation(zone, zone.entity(stop.x, stop.y, stop.z))) {
    return { carts: set({ ...head, speed: 0, why: "path" }) };
  }
  const here = keyOf(head) === keyOf(stop) && Math.abs(head.t - 0.5) < 1e-6;

  if (here) {
    // At the station: charge while there, wait, then go on.
    const station = zone.entity(stop.x, stop.y, stop.z);
    const charge = head.charge ?? 0;
    const charger = componentOf(station ? zone.entityDef(station) : undefined, "networkNode");
    let carts = train as readonly Cart[];
    if (charger) {
      const full = charge >= rails.battery;
      setCharging(draft, zone, stop, !full);
      const share = zone.entity(stop.x, stop.y, stop.z)?.state.spark?.share ?? 0;
      if (!full && share > 0) {
        carts = set({
          ...head,
          charge: Math.min(rails.battery, charge + rails.chargeRate * share * DT),
        });
      }
    }
    if (!head.waiting) {
      draft.tally("train_stops");
      carts = set({ ...head, speed: 0, stop: stopAt, waiting: { since: draft.tick }, why: "stop" });
      return { carts };
    }
    if (!waitDone(draft, zone, carts, stop)) return { carts };
    if (charger) setCharging(draft, zone, stop, false);
    head = { ...without(head, "waiting"), stop: (stopAt + 1) % schedule.length };
    return autoTrain(draft, zone, view, all, [head, ...carts.slice(1)]);
  }

  // On the way: find it, throw the junctions ahead, read the signals ahead.
  const path = pathTo(view, { cell: head, from: head.from }, stop, rails.walkMost);
  if (!path) return { carts: set({ ...head, speed: 0, stop: stopAt, why: "path" }) };
  const mine = new Set(train.map((cart) => cart.id));
  const occupied = new Set(all.filter((cart) => !mine.has(cart.id)).map((cart) => keyOf(cart)));
  const anyCartOn = new Set(all.map((cart) => keyOf(cart)));
  for (const way of path.slice(head.t < 0.5 ? 0 : 1, AHEAD + 1)) {
    if (way.branch === undefined || anyCartOn.has(keyOf(way.cell))) continue;
    const junction = zone.entity(way.cell.x, way.cell.y, way.cell.z);
    if (junction && (junction.state.branch === true) !== way.branch) {
      zone.putEntity({ ...junction, state: { ...junction.state, branch: way.branch } });
    }
  }
  const signalled = signalledCells(zone);
  const red = new Set<string>();
  for (const way of path.slice(1, AHEAD + 1)) {
    if (!signalled.has(keyOf(way.cell))) continue;
    const block = blockFrom(view, way, signalled, rails.walkMost);
    if ([...block].some((cell) => occupied.has(cell))) red.add(keyOf(way.cell));
  }
  const charge = head.charge ?? 0;
  if (charge <= EPSILON) return { carts: set({ ...head, speed: 0, stop: stopAt, why: "charge" }) };
  // The lever forward, with the charge as its spring, halting at the station.
  const driven = { ...head, throttle: 1, wind: charge / rails.perTile, stop: stopAt };
  const step = advanceTrain(
    view,
    [driven, ...train.slice(1)],
    all,
    trainRules(draft.balance, "engine"),
    true,
    { halt: keyOf(stop), red },
  );
  const moved = step.carts[0] as Cart;
  const why = red.size > 0 && step.moved <= EPSILON ? "signal" : undefined;
  const next: Cart = {
    ...without(moved, "why"),
    throttle: 0,
    wind: 0,
    charge: Math.max(0, charge - step.moved * rails.perTile),
    ...(why ? { why } : {}),
  };
  return { carts: [next, ...step.carts.slice(1)], step };
}

/** Sends the train waiting at a station on, for a station driver (5.5). */
export function sendOn(zone: ZoneDraft, station: Cell): void {
  const carts = zone.carts.map((cart) =>
    cart.waiting && keyOf(cart) === keyOf(station)
      ? { ...cart, waiting: { ...cart.waiting, go: true as const } }
      : cart,
  );
  if (carts.some((cart, i) => cart !== zone.carts[i])) zone.setCarts(carts);
}

/** Sets a Spark engine's schedule from its screen (5.7): up to 8 stops, each at a station. */
export function setSchedule(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cartId: number,
  stops: readonly Stop[],
): Outcome {
  const cart = zone.carts.find((one) => one.id === cartId);
  if (!cart || !isSparkEngine(draft, cart)) return "wrong_target";
  const dx = player.body.x - (cart.x + 0.5);
  const dy = player.body.y - (cart.y + 0.5);
  if (Math.hypot(dx, dy) > draft.balance.player.reach + 1) return "too_far";
  if (stops.length > draft.balance.rails.stops) return "not_allowed";
  for (const stop of stops) {
    if (!isStation(zone, zone.entity(stop.x, stop.y, stop.z))) return "no_station";
    if (
      stop.wait === "seconds" &&
      !(stop.n && stop.n >= 1 && stop.n <= draft.balance.rails.waitMost)
    ) {
      return "not_allowed";
    }
    if (stop.wait === "time" && !(stop.n !== undefined && stop.n >= 0 && stop.n <= 23)) {
      return "not_allowed";
    }
  }
  const next: Cart = {
    ...without(cart, "waiting", "why"),
    schedule: stops.map((stop) => ({ ...stop })),
    stop: 0,
  };
  zone.setCarts(zone.carts.map((one) => (one.id === cartId ? next : one)));
  return undefined;
}

/** Names a station (5.7): a short name, cleaned like a sign's. */
export function nameStation(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  name: string,
  most: number,
): Outcome {
  const station = zone.entity(cell.x, cell.y, cell.z);
  if (!isStation(zone, station) || !station) return "wrong_target";
  const line = cleanLine(name, most);
  const clean = draft.filter ? filterText(line) : line;
  zone.putEntity({ ...station, state: { ...station.state, stationName: clean } });
  return undefined;
}
