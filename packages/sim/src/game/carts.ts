import { autoTrain, lightSignals, driverless } from "./rails";
import type { CartKind, Facing, TileEntityDef, TrackShape } from "@azalea/content";
import type { Balance } from "../context";
import { cellKey } from "../world/grid";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { addStack, takeFromSlot } from "./inventory";
import { reaches, statOf } from "./skills";
import type { Cart, CartOp, Cell, GameReject, Player, ZoneState } from "./state";
import { solveTorqueAround } from "./torque";

/**
 * Carts and track (docs/26-milestone-v0.5-spec.md, 5.4 and 6.4, D-157,
 * D-160). Track pieces are tile entities that face a way; a cart lives in its
 * zone's `carts`, on one track cell, a distance `t` along the path through
 * that cell from the side it came in by. `advanceTrain` moves a train (an
 * engine and the carts coupled behind it, or one cart alone) by its speed:
 * carts never leave the track and never fall, a brake, a buffer, the end of
 * track or another cart stops them, a booster speeds them up and a junction
 * sends them the way its switch shows. It is pure, so the client can run it
 * ahead for a driver (acceptance 228).
 */

type Outcome = GameReject | undefined;

const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };
const RIGHT: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };
const FACES: readonly Facing[] = ["n", "e", "s", "w"];
const EPSILON = 1e-9;
const DT = 1 / 20;

/** A track piece in a cell: its shape, the way it faces and, for a junction, its switch. */
export interface Track {
  readonly shape: TrackShape;
  readonly facing: Facing;
  readonly branch: boolean;
}

/** What `advanceTrain` reads of a zone: its track and its bounds. */
export interface TrackView {
  track(x: number, y: number, z: number): Track | undefined;
  inBounds(x: number, y: number, z: number): boolean;
}

export function trackOf(zone: ZoneDraft, entity: TileEntity | undefined): Track | undefined {
  const track = componentOf(entity ? zone.entityDef(entity) : undefined, "track");
  if (!entity || !track) return undefined;
  return {
    shape: track.shape,
    facing: entity.state.facing ?? "s",
    branch: entity.state.branch === true,
  };
}

export function trackView(zone: ZoneDraft): TrackView {
  return {
    track: (x, y, z) => trackOf(zone, zone.entity(x, y, z)),
    inBounds: (x, y, z) => inBounds(zone.bounds, x, y, z),
  };
}

/** A zone's track as saved state shows it, for the host's sync and a client's prediction. */
export function stateTrackView(
  zone: Pick<ZoneState, "tileEntities" | "bounds">,
  tileEntityDef: (id: string) => TileEntityDef | undefined,
): TrackView {
  const track = (x: number, y: number, z: number): Track | undefined => {
    const entity = zone.tileEntities.get(cellKey(x, y, z));
    const def = componentOf(entity ? tileEntityDef(entity.def) : undefined, "track");
    if (!entity || !def) return undefined;
    return {
      shape: def.shape,
      facing: entity.state.facing ?? "s",
      branch: entity.state.branch === true,
    };
  };
  return { track, inBounds: (x, y, z) => inBounds(zone.bounds, x, y, z) };
}

/** The two sides a straight piece joins: along the way it faces. */
const axis = (facing: Facing): readonly Facing[] => [facing, BACK[facing]];

/**
 * The side a cart that came in by `from` leaves by, or null when it cannot
 * come in that way. Track that is gone runs straight on, so a cart stays
 * where it stood until it moves off (5.4).
 */
export function exitOf(track: Track | undefined, from: Facing): Facing | null {
  if (!track) return BACK[from];
  const f = track.facing;
  switch (track.shape) {
    case "curve":
      if (from === f) return RIGHT[f];
      return from === RIGHT[f] ? f : null;
    case "junction":
      if (from === BACK[f]) return track.branch ? RIGHT[f] : f;
      return from === f || from === RIGHT[f] ? BACK[f] : null;
    default:
      return axis(f).includes(from) ? BACK[from] : null;
  }
}

/** True when a cart may come into a piece by this side. */
const takes = (track: Track, side: Facing) => exitOf(track, side) !== null;

/** Where a cart leaving a cell by `exit` comes in next, and by which side, or null for the end of track. */
export function nextCell(
  view: TrackView,
  cell: Cell,
  track: Track | undefined,
  exit: Facing,
): { cell: Cell; from: Facing } | null {
  // A buffer stops a cart on its own side; gone track ends where it stood.
  if (!track || (track.shape === "buffer" && exit === track.facing)) return null;
  const [dx, dy] = STEP[exit];
  const from = BACK[exit];
  // Up a slope: its high end meets the next layer.
  const up = track.shape === "slope" && exit === track.facing ? 1 : 0;
  const level = { x: cell.x + dx, y: cell.y + dy, z: cell.z + up };
  const here = view.inBounds(level.x, level.y, level.z)
    ? view.track(level.x, level.y, level.z)
    : undefined;
  if (here && takes(here, from)) {
    // A slope is come into from its high end only by a cart from the layer above.
    if (here.shape !== "slope" || from !== here.facing) return { cell: level, from };
  }
  if (up === 0) {
    // Down a slope one layer below, whose high end faces this way.
    const below = { ...level, z: level.z - 1 };
    const slope = view.inBounds(below.x, below.y, below.z)
      ? view.track(below.x, below.y, below.z)
      : undefined;
    if (slope?.shape === "slope" && slope.facing === from) return { cell: below, from };
  }
  return null;
}

/**
 * Where a cart is drawn and carries its riders: from the edge it came in by
 * to the middle of its cell, then out to the edge it leaves by. Up a slope the
 * height rises with it.
 */
export function cartSpot(view: TrackView, cart: Cart): { x: number; y: number; h: number } {
  const track = view.track(cart.x, cart.y, cart.z);
  const exit = exitOf(track, cart.from) ?? BACK[cart.from];
  const [ix, iy] = STEP[cart.from];
  const [ox, oy] = STEP[exit];
  const cx = cart.x + 0.5;
  const cy = cart.y + 0.5;
  const t = cart.t;
  const x = t < 0.5 ? cx + ix * (0.5 - t) : cx + ox * (t - 0.5);
  const y = t < 0.5 ? cy + iy * (0.5 - t) : cy + oy * (t - 0.5);
  let h = 2 * cart.z;
  if (track?.shape === "slope") h += 2 * (exit === track.facing ? t : 1 - t);
  return { x, y, h };
}

// Carts and trains

export function cartKind(draft: Draft, cart: Pick<Cart, "item">): CartKind | undefined {
  const use = draft.lookups.item(cart.item)?.use;
  return use?.kind === "cart" ? use.cart : undefined;
}

/** A train from its first cart: it and every cart coupled behind it, in order. */
export function trainFrom(carts: readonly Cart[], head: Cart): Cart[] {
  const byId = new Map(carts.map((cart) => [cart.id, cart]));
  const train = [head];
  const seen = new Set([head.id]);
  for (let at = head.behind; at !== null;) {
    const next = byId.get(at);
    if (!next || seen.has(next.id)) break;
    train.push(next);
    seen.add(next.id);
    at = next.behind;
  }
  return train;
}

/** The first cart of the train a cart is in. */
export function headOf(carts: readonly Cart[], cart: Cart): Cart {
  let head = cart;
  for (let i = 0; i < carts.length; i++) {
    const before = carts.find((one) => one.behind === head.id);
    if (!before) break;
    head = before;
  }
  return head;
}

/** What one step of a train did: where its carts went, and what it ran over. */
export interface TrainStep {
  readonly carts: readonly Cart[];
  /** Cells each cart came into, by cart id. */
  readonly entered: ReadonlyMap<number, number>;
  readonly boosted: boolean;
  /** Tiles the train moved. */
  readonly moved: number;
}

/** The numbers a train's step needs, from balance and the cart kinds. */
export interface TrainRules {
  readonly top: number;
  readonly maxSpeed: number;
  readonly boost: number;
  readonly accel: number;
  readonly friction: number;
  readonly slopeSlow: number;
}

/**
 * One cart moved on by up to `dist` tiles, stopping at a brake, a buffer, the
 * end of track or a cell another train is in. Returns how far it got and what
 * it ran over; `dry` leaves the speed effects out.
 */
function advanceCart(
  view: TrackView,
  cart: Cart,
  dist: number,
  taken: ReadonlySet<string>,
  halt?: string,
): { cart: Cart; moved: number; entered: number; stopped: boolean; booster: boolean } {
  let { x, y, z, from, t } = cart;
  let left = dist;
  let moved = 0;
  let entered = 0;
  let stopped = false;
  let booster = false;
  while (left > EPSILON) {
    const cell = { x, y, z };
    const track = view.track(x, y, z);
    const exit = exitOf(track, from) ?? BACK[from];
    const onward = () => {
      const next = nextCell(view, cell, track, exit);
      return next && !taken.has(cellKey(next.cell.x, next.cell.y, next.cell.z)) ? next : null;
    };
    if (t < 0.5 - EPSILON) {
      const step = Math.min(left, 0.5 - t);
      t += step;
      left -= step;
      moved += step;
      if (t < 0.5 - EPSILON) break;
      t = 0.5;
      // The middle of a cell: a brake stops it, a booster speeds it, and it
      // goes on only where there is somewhere to go.
      // A driverless train also halts at the station it heads for (v0.6, 6.8).
      if (track?.shape === "brake" || (halt !== undefined && cellKey(x, y, z) === halt)) {
        stopped = true;
        break;
      }
      if (track?.shape === "booster") booster = true;
      if (!onward()) {
        stopped = true;
        break;
      }
      continue;
    }
    const next = onward();
    if (!next) {
      stopped = true;
      break;
    }
    const step = Math.min(left, 1 - t);
    t += step;
    left -= step;
    moved += step;
    if (t < 1 - EPSILON) break;
    ({ x, y, z } = next.cell);
    from = next.from;
    t = 0;
    entered += 1;
  }
  return { cart: { ...cart, x, y, z, from, t }, moved, entered, stopped, booster };
}

/** Turns a cart around where it stands: it leaves by the side it came in by. */
function reversed(view: TrackView, cart: Cart): Cart {
  const exit = exitOf(view.track(cart.x, cart.y, cart.z), cart.from) ?? BACK[cart.from];
  return { ...cart, from: exit, t: 1 - cart.t };
}

/**
 * One tick of a train (6.4). The head carries the train's speed and, for an
 * engine, its wind and throttle: forward with wind speeds up to its top,
 * back slows and then reverses, nothing coasts down by friction. Every cart
 * moves the same distance, the least any of them can.
 */
export function advanceTrain(
  view: TrackView,
  train: readonly Cart[],
  others: readonly Cart[],
  rules: TrainRules,
  engine: boolean,
  /** A driverless train (6.8): the cell its head halts in, and cells it may not come into. */
  auto?: { readonly halt?: string; readonly red?: ReadonlySet<string> },
): TrainStep {
  const head = train[0];
  if (!head) return { carts: [], entered: new Map(), boosted: false, moved: 0 };
  let carts = [...train];
  let speed = head.speed;
  const powered = engine && head.wind > EPSILON;
  if (powered && head.throttle > 0) {
    // Up a slope an engine slows for each cart it pulls (5.4).
    const climbing = carts.some((cart) => climbs(view, cart));
    const top = climbing
      ? Math.max(1, rules.top - rules.slopeSlow * (carts.length - 1))
      : rules.top;
    speed =
      speed < top
        ? Math.min(top, speed + rules.accel * DT)
        : Math.max(top, speed - rules.friction * DT);
  } else if (powered && head.throttle < 0) {
    if (speed <= EPSILON) {
      carts = carts.map((cart) => reversed(view, cart)).reverse();
      // The head keeps the train's numbers: the train still runs from the engine.
      carts = relink(carts, head);
      speed = Math.min(rules.top, rules.accel * DT);
    } else speed = Math.max(0, speed - 2 * rules.accel * DT);
  } else {
    // An engine with no wind or no driver's lever brakes; any other cart rolls on a while.
    speed = Math.max(0, speed - (engine ? rules.accel : rules.friction) * DT);
  }
  if (speed <= EPSILON) {
    return {
      carts: carts.map((cart) => ({ ...cart, speed: 0 })),
      entered: new Map(),
      boosted: false,
      moved: 0,
    };
  }
  const mine = new Set(carts.map((cart) => cart.id));
  const taken = new Set(
    others.filter((cart) => !mine.has(cart.id)).map((cart) => cellKey(cart.x, cart.y, cart.z)),
  );
  for (const red of auto?.red ?? []) taken.add(red);
  const haltOf = (cart: Cart) => (cart.id === head.id ? auto?.halt : undefined);
  // How far the train can go: the least any cart can.
  let dist = speed * DT;
  for (const cart of carts) {
    dist = Math.min(dist, advanceCart(view, cart, dist, taken, haltOf(cart)).moved);
  }
  let stopped = dist < speed * DT - EPSILON;
  let boosted = false;
  const entered = new Map<number, number>();
  carts = carts.map((cart) => {
    const step = advanceCart(view, cart, dist, taken, haltOf(cart));
    if (step.stopped) stopped = true;
    if (step.booster) boosted = true;
    entered.set(cart.id, step.entered);
    return step.cart;
  });
  if (boosted && !stopped) speed = Math.min(rules.maxSpeed, speed + rules.boost);
  if (stopped) speed = 0;
  const wind = powered && head.throttle !== 0 ? Math.max(0, head.wind - dist) : head.wind;
  carts = carts.map((cart, i) => ({ ...cart, speed, ...(i === 0 ? { wind } : {}) }));
  return { carts, entered, boosted, moved: dist };
}

/** True for a cart going up a slope. */
function climbs(view: TrackView, cart: Cart): boolean {
  const track = view.track(cart.x, cart.y, cart.z);
  return track?.shape === "slope" && exitOf(track, cart.from) === track.facing;
}

/**
 * After a train turns around, its carts are coupled again in their new
 * order, and the head's numbers stay with the head.
 */
function relink(carts: Cart[], head: Cart): Cart[] {
  // The engine stays first: a train always runs from its engine (5.4).
  const order = [head.id, ...carts.map((cart) => cart.id).filter((id) => id !== head.id)];
  const byId = new Map(carts.map((cart) => [cart.id, cart]));
  return order.map((id, i) => {
    const cart = byId.get(id) as Cart;
    return { ...cart, behind: order[i + 1] ?? null };
  });
}

// The step's rules on a world

function rulesFor(draft: Draft, kind: CartKind | undefined, accelMul = 1): TrainRules {
  return trainRules(draft.balance, kind, accelMul);
}

/**
 * A train's numbers by the kind of its first cart: the host's and a driver's
 * prediction alike. `accelMul` is the driver's `cartAccel` (the Engineer's
 * carts perk, v0.7, 5.1), 1 for anyone else.
 */
export function trainRules(balance: Balance, kind: CartKind | undefined, accelMul = 1): TrainRules {
  const { carts, track } = balance;
  return {
    top: kind === "engine" ? carts.engine.speed : carts.hand.speed,
    maxSpeed: track.maxSpeed,
    boost: track.boost,
    accel: carts.accel * accelMul,
    friction: carts.friction,
    slopeSlow: carts.slopeSlow,
  };
}

/** Every tick: trains move, riders sit in their seats, engines by a winder are wound. */
export function cartsTick(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone || zone.carts.length === 0) continue;
    const view = trackView(zone);
    let carts = zone.carts;
    let changed = false;
    for (const listed of zone.carts) {
      const now = carts.find((one) => one.id === listed.id);
      if (!now || carts.some((one) => one.behind === now.id)) continue;
      const train = trainFrom(carts, now);
      // A Spark engine with a schedule runs by itself (v0.6, 6.8).
      if (driverless(draft, now)) {
        const ran = autoTrain(draft, zone, view, carts, train);
        const byId = new Map(ran.carts.map((cart) => [cart.id, cart]));
        carts = carts.map((cart) => byId.get(cart.id) ?? cart);
        changed = true;
        if (ran.step) count(draft, ran.step, train.length);
        continue;
      }
      const kind = cartKind(draft, now);
      const engine = kind === "engine";
      const idle = now.speed <= EPSILON && (!engine || now.throttle === 0 || now.wind <= EPSILON);
      if (idle) continue;
      // An engine speeds up by its driver's carts perk (v0.7, 5.1): whoever holds the lever.
      const driver = engine && now.riders[0] ? draft.player(now.riders[0]) : undefined;
      const accelMul = driver ? statOf(draft, driver, ["cartAccel"]).mul : 1;
      const step = advanceTrain(view, train, carts, rulesFor(draft, kind, accelMul), engine);
      const byId = new Map(step.carts.map((cart) => [cart.id, cart]));
      carts = carts.map((cart) => byId.get(cart.id) ?? cart);
      changed = true;
      count(draft, step, train.length);
    }
    carts = wind(draft, zone, carts);
    if (carts !== zone.carts || changed) zone.setCarts(carts);
    seatRiders(draft, zone, view);
    lightSignals(zone, view, draft.balance.rails.walkMost);
  }
}

/** The Almanac's counts for a train's step: tiles with someone aboard, a long train's tiles, boosts. */
function count(draft: Draft, step: TrainStep, length: number): void {
  const head = step.carts[0];
  if (!head) return;
  for (const cart of step.carts) {
    const cells = step.entered.get(cart.id) ?? 0;
    if (cells > 0 && cart.riders.length > 0) draft.count("cart_tiles", cart.item, cells);
  }
  const headCells = step.entered.get(head.id) ?? 0;
  if (length >= 4 && headCells > 0 && cartKind(draft, head) === "engine") {
    draft.tally("train_tiles", headCells);
  }
  if (step.boosted) draft.tally("boosts");
}

/** Riders sit where their cart is. */
function seatRiders(draft: Draft, zone: ZoneDraft, view: TrackView): void {
  for (const cart of zone.carts) {
    if (cart.riders.length === 0) continue;
    const spot = cartSpot(view, cart);
    for (const id of cart.riders) {
      const rider = draft.player(id);
      if (!rider || rider.zoneId !== zone.id) continue;
      const { body } = rider;
      if (body.x === spot.x && body.y === spot.y && body.h === spot.h) continue;
      draft.setPlayer({ ...rider, body: { ...body, ...spot, fallMs: 0 } });
    }
  }
}

/**
 * Winders (5.4): an engine standing still beside a winder that has Torque is
 * wound by `windWinder` a second at full share. The winder draws Torque only
 * while it winds.
 */
function wind(draft: Draft, zone: ZoneDraft, carts: readonly Cart[]): readonly Cart[] {
  const { spring, windWinder } = draft.balance.carts;
  const winding = new Set<string>();
  const next = carts.map((cart) => {
    if (cartKind(draft, cart) !== "engine" || cart.speed > EPSILON || cart.wind >= spring) {
      return cart;
    }
    const winder = winderBeside(zone, cart);
    if (!winder) return cart;
    winding.add(cellKey(winder.x, winder.y, winder.z));
    const share = winder.state.torque?.share ?? 0;
    if (share <= 0) return cart;
    return { ...cart, wind: Math.min(spring, cart.wind + windWinder * share * DT) };
  });
  // Winders start and stop drawing as engines come and go.
  for (const key of new Set([...winding, ...zone.winding])) {
    const [x, y, z] = key.split(",").map(Number) as [number, number, number];
    const winder = zone.entity(x, y, z);
    if (!winder) continue;
    const on = winding.has(key);
    if ((winder.state.winding === true) === on) continue;
    zone.putEntity({ ...winder, state: { ...winder.state, winding: on } });
    solveTorqueAround(draft, zone, [{ x, y, z }]);
  }
  zone.winding = winding;
  return next.some((cart, i) => cart !== carts[i]) ? next : carts;
}

function winderBeside(zone: ZoneDraft, cart: Cart): TileEntity | undefined {
  for (const face of FACES) {
    const [dx, dy] = STEP[face];
    const entity = zone.entity(cart.x + dx, cart.y + dy, cart.z);
    if (componentOf(entity ? zone.entityDef(entity) : undefined, "winder")) return entity;
  }
  return undefined;
}

// Player actions (7.1)

const findCart = (zone: ZoneDraft, id: number) => zone.carts.find((cart) => cart.id === id);
const cartAt = (zone: ZoneDraft, cell: Cell) =>
  zone.carts.find((cart) => cart.x === cell.x && cart.y === cell.y && cart.z === cell.z);

function putCart(zone: ZoneDraft, cart: Cart): void {
  zone.setCarts(zone.carts.map((one) => (one.id === cart.id ? cart : one)));
}

/** True when a player is close enough to a cart to use it. */
function nearCart(draft: Draft, player: Player, cart: Cart): boolean {
  return reaches(draft, player, { x: cart.x, y: cart.y, z: cart.z });
}

/** A cart item used on a track cell sets the cart down on it, standing still. */
export function placeCart(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  slot: number,
  cell: Cell,
): Outcome {
  const stack = player.inventory[slot];
  const kind = stack ? cartKind(draft, stack) : undefined;
  if (!stack || !kind) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const track = trackOf(zone, zone.entity(cell.x, cell.y, cell.z));
  if (!track) return "no_track";
  if (cartAt(zone, cell)) return "blocked";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const slots = draft.balance.carts[kind].slots;
  const from = track.shape === "curve" ? track.facing : BACK[track.facing];
  zone.setCarts([
    ...zone.carts,
    {
      id: zone.nextCartId,
      item: stack.item,
      x: cell.x,
      y: cell.y,
      z: cell.z,
      from,
      t: 0.5,
      speed: 0,
      wind: 0,
      behind: null,
      slots: Array.from({ length: slots }, () => null),
      riders: [],
      throttle: 0,
    },
  ]);
  zone.nextCartId += 1;
  return undefined;
}

/** `collect` on a cart that stands empty: it goes back to the bag, with what it held. */
export function pickUpCart(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const cart = cartAt(zone, cell);
  if (!cart) return "wrong_target";
  if (cart.speed > EPSILON || cart.riders.length > 0) return "busy";
  if (zone.carts.some((one) => one.behind === cart.id) || cart.behind !== null) return "busy";
  const stacks = [{ item: cart.item, count: 1 }, ...cart.slots.filter((s): s is ItemStack => !!s)];
  zone.setCarts(zone.carts.filter((one) => one.id !== cart.id));
  // A signal it held red goes green, though no cart is left to tick it.
  lightSignals(zone, trackView(zone), draft.balance.rails.walkMost);
  draft.give(player.profileId, stacks);
  return undefined;
}

/** A cargo cart standing still in a cell: a funnel or a player can fill and empty it (5.4). */
export function stoppedCargo(zone: ZoneDraft, cell: Cell): Cart | undefined {
  const cart = cartAt(zone, cell);
  return cart && cart.speed <= EPSILON && cart.slots.length > 0 ? cart : undefined;
}

/** Takes the first stack out of a standing cargo cart, for a funnel (v0.6, 5.7). */
export function outOfCart(zone: ZoneDraft, cart: Cart): ItemStack | undefined {
  const index = cart.slots.findIndex((stack) => stack !== null);
  const stack = cart.slots[index];
  if (!stack) return undefined;
  putCart(zone, { ...cart, slots: cart.slots.map((one, at) => (at === index ? null : one)) });
  return stack;
}

/** Puts a stack into a standing cart's slots; what did not fit comes back. */
export function intoCart(draft: Draft, zone: ZoneDraft, cart: Cart, stack: ItemStack) {
  const added = addStack(cart.slots, stack, draft.lookups.item);
  if (added.left === stack.count) return stack;
  putCart(zone, { ...cart, slots: added.slots });
  return added.left > 0 ? { ...stack, count: added.left } : null;
}

/** `deposit` on a cargo cart standing still: the stack in hand goes in, what fits. */
export function depositInCart(draft: Draft, player: Player, zone: ZoneDraft, cart: Cart): Outcome {
  if (!nearCart(draft, player, cart)) return "too_far";
  const held = player.inventory[player.selected];
  if (!held) return "wrong_target";
  const left = intoCart(draft, zone, cart, held);
  if (left === held) return "cart_full";
  const inventory = player.inventory.slice();
  inventory[player.selected] = left;
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** `activate` on a junction flips its switch, unless a cart stands on it. */
export function flipSwitch(zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const track = trackOf(zone, entity);
  if (!entity || track?.shape !== "junction") return "wrong_target";
  if (cartAt(zone, cell)) return "busy";
  zone.putEntity({ ...entity, state: { ...entity.state, branch: !track.branch } });
  return undefined;
}

/** `work` on an engine standing still winds its spring by hand, a little (5.4). */
export function crankCart(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome | "none" {
  const cart = cartAt(zone, cell);
  if (!cart || cartKind(draft, cart) !== "engine") return "none";
  if (cart.speed > EPSILON) return "busy";
  const { spring, windCrank } = draft.balance.carts;
  const wound = Math.min(spring, cart.wind + windCrank * draft.balance.torque.crankSec);
  putCart(zone, { ...cart, wind: wound });
  return undefined;
}

/** True when two carts touch: on cells side by side, or on one cell's slope and the next. */
function touching(a: Cart, b: Cart): boolean {
  const ground = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  return ground === 1 && Math.abs(a.z - b.z) <= 1;
}

/** The cart a player rides, if any. */
export function seatOf(zone: ZoneDraft, profileId: string): Cart | undefined {
  return zone.carts.find((cart) => cart.riders.includes(profileId));
}

export function cartAction(draft: Draft, player: Player, zone: ZoneDraft, a: CartOp): Outcome {
  const seat = seatOf(zone, player.profileId);
  switch (a.op) {
    case "board": {
      const cart = findCart(zone, a.cart);
      const kind = cart ? cartKind(draft, cart) : undefined;
      if (!cart || !kind) return "wrong_target";
      if (seat) return "busy";
      if (!nearCart(draft, player, cart)) return "too_far";
      if (cart.riders.length >= draft.balance.carts[kind].seats) return "cart_full";
      putCart(zone, { ...cart, riders: [...cart.riders, player.profileId] });
      const spot = cartSpot(trackView(zone), cart);
      draft.setPlayer({ ...player, breaking: null, body: { ...player.body, ...spot } });
      return undefined;
    }
    case "leave": {
      if (!seat) return "wrong_target";
      const riders = seat.riders.filter((id) => id !== player.profileId);
      putCart(zone, {
        ...seat,
        riders,
        ...(seat.riders[0] === player.profileId ? { throttle: 0 } : {}),
      });
      return undefined;
    }
    case "drive": {
      // The engine's first rider drives (5.4).
      if (!seat || cartKind(draft, seat) !== "engine" || seat.riders[0] !== player.profileId) {
        return "wrong_target";
      }
      const throttle = Math.max(-1, Math.min(1, Math.round(a.throttle)));
      if (seat.throttle !== throttle) putCart(zone, { ...seat, throttle });
      return undefined;
    }
    case "push": {
      const cart = findCart(zone, a.cart);
      if (!cart || cartKind(draft, cart) !== "hand") return "wrong_target";
      if (zone.carts.some((one) => one.behind === cart.id) || cart.behind !== null) {
        return "not_coupled";
      }
      if (!nearCart(draft, player, cart)) return "too_far";
      putCart(zone, pushed(draft, zone, cart, player));
      return undefined;
    }
    case "couple": {
      const front = findCart(zone, a.cart);
      const back = findCart(zone, a.other);
      if (!front || !back || front.id === back.id) return "wrong_target";
      if (!nearCart(draft, player, front) && !nearCart(draft, player, back)) return "too_far";
      if (front.speed > EPSILON || back.speed > EPSILON) return "busy";
      // An engine is never pulled: it is always a train's first cart.
      if (cartKind(draft, back) === "engine") return "not_coupled";
      if (!touching(front, back)) return "not_adjacent";
      // The back cart joins the tail of the front cart's train, as the head of its own.
      const train = trainFrom(zone.carts, headOf(zone.carts, front));
      const tail = train[train.length - 1] as Cart;
      if (tail.id !== front.id || zone.carts.some((one) => one.behind === back.id)) {
        return "not_coupled";
      }
      const joined = train.length + trainFrom(zone.carts, back).length;
      if (joined > draft.balance.carts.couple + 1) return "cart_full";
      putCart(zone, { ...front, behind: back.id });
      return undefined;
    }
    case "uncouple": {
      const cart = findCart(zone, a.cart);
      if (!cart || cart.behind === null) return "not_coupled";
      if (!nearCart(draft, player, cart)) return "too_far";
      if (cart.speed > EPSILON) return "busy";
      putCart(zone, { ...cart, behind: null });
      return undefined;
    }
  }
}

/**
 * A push sets a hand cart rolling at its speed, away from whoever pushed it:
 * the way along its track that is nearest the way from them to it. A rider
 * pushes off the way they face.
 */
function pushed(draft: Draft, zone: ZoneDraft, cart: Cart, player: Player): Cart {
  const view = trackView(zone);
  const spot = cartSpot(view, cart);
  const riding = cart.riders.includes(player.profileId);
  const wantX = riding ? player.aim.dx : spot.x - player.body.x;
  const wantY = riding ? player.aim.dy : spot.y - player.body.y;
  const exit = exitOf(view.track(cart.x, cart.y, cart.z), cart.from) ?? BACK[cart.from];
  const [ex, ey] = STEP[exit];
  const ahead = ex * wantX + ey * wantY >= 0;
  const facing = ahead ? cart : reversed(view, cart);
  return { ...facing, speed: draft.balance.carts.hand.speed };
}

// Trestles (5.4)

/**
 * A trestle stands over open sky when it continues track on its own layer
 * and that track reaches, through track on the same layer, a piece standing
 * on a block within `trestleSpan` cells.
 */
export function trestleHolds(zone: ZoneDraft, cell: Cell, span: number): boolean {
  const seen = new Set<string>([cellKey(cell.x, cell.y, cell.z)]);
  let ring: Cell[] = [cell];
  for (let distance = 1; distance <= span && ring.length > 0; distance++) {
    const next: Cell[] = [];
    for (const at of ring) {
      for (const face of FACES) {
        const [dx, dy] = STEP[face];
        const near = { x: at.x + dx, y: at.y + dy, z: at.z };
        const key = cellKey(near.x, near.y, near.z);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!trackOf(zone, zone.entity(near.x, near.y, near.z))) continue;
        if (zone.blockDef(near.x, near.y, near.z - 1)?.solid) return true;
        next.push(near);
      }
    }
    ring = next;
  }
  return false;
}

// Ziplines (5.8)

/**
 * `ride` at a zipline post carries the player to the lowest other post in
 * reach of the line (`traversal.zipline` tiles), which must stand lower.
 * The ride is a move like a contraption's, with no base, and ends at its time.
 */
export function rideZipline(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const post = zone.entity(cell.x, cell.y, cell.z);
  if (!componentOf(post ? zone.entityDef(post) : undefined, "zipline")) return "wrong_target";
  if (player.riding || player.activity) return "busy";
  const { zipline, ziplineSpeed } = draft.balance.traversal;
  let best: { x: number; y: number; z: number; d: number } | null = null;
  for (const other of zone.tileEntities.values()) {
    if (other.z >= cell.z || !componentOf(zone.entityDef(other), "zipline")) continue;
    const d = Math.hypot(other.x - cell.x, other.y - cell.y);
    if (d > zipline) continue;
    if (!best || other.z < best.z || (other.z === best.z && d < best.d)) {
      best = { x: other.x, y: other.y, z: other.z, d };
    }
  }
  if (!best) return "no_line";
  const from = { x: player.body.x, y: player.body.y, h: player.body.h };
  // Off the line beside the low post, on the ground it stands on.
  const to = { x: best.x + 0.5, y: best.y + 1.5, h: 2 * best.z };
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const startTick = draft.tick;
  const endTick = startTick + ticks(length / ziplineSpeed);
  draft.setPlayer({
    ...player,
    breaking: null,
    riding: { base: null, from, to, startTick, endTick },
  });
  return undefined;
}
