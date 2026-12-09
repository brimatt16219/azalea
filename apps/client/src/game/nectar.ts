import { balance, type TileEntityDef } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";

/**
 * Florabinding on screen (docs/28-milestone-v0.7-spec.md, 10.4 and 11.1,
 * D-234, D-251): the bindings of the Nectar network, what flows along them,
 * a pool's fill and a flower's crowd, worked out from what the host syncs.
 * Drawing only: the host solves the network, and the rules here are the
 * sim's own (6.2) read back for the eye.
 */

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

type Component = TileEntityDef["components"][number];
type NodeDef = Extract<Component, { kind: "networkNode" }>;
type FlowerDef = Extract<Component, { kind: "magicFlower" }>;
type DefOf = (id: string) => Pick<TileEntityDef, "components" | "id"> | undefined;

export const NECTAR = "network.nectar";

/** The Nectar node of a piece, if it is on the network. */
export function nectarNodeOf(def: Pick<TileEntityDef, "components"> | undefined) {
  for (const one of def?.components ?? []) {
    if (one.kind === "networkNode" && one.network === NECTAR) return one;
  }
  return undefined;
}

/** A magic flower's own rule, if the piece is one. */
export function magicFlowerOf(
  def: Pick<TileEntityDef, "components"> | undefined,
): FlowerDef | undefined {
  for (const one of def?.components ?? []) if (one.kind === "magicFlower") return one;
  return undefined;
}

export interface NectarPiece {
  readonly cell: Cell;
  readonly def: string;
  readonly node: NodeDef;
  readonly state: PublicTileEntity["state"];
}

/** Every Nectar piece among some tile entities, in the sim's order (y, x, z). */
export function nectarPieces(entities: Iterable<PublicTileEntity>, defOf: DefOf): NectarPiece[] {
  const out: NectarPiece[] = [];
  for (const entity of entities) {
    const node = nectarNodeOf(defOf(entity.def));
    if (!node) continue;
    out.push({
      cell: { x: entity.x, y: entity.y, z: entity.z },
      def: entity.def,
      node,
      state: entity.state,
    });
  }
  return out.sort((a, b) => a.cell.y - b.cell.y || a.cell.x - b.cell.x || a.cell.z - b.cell.z);
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;
const distance = (a: Cell, b: Cell) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const isTarget = (node: NodeDef) => node.role === "conduit" || node.role === "storage";

/**
 * The spreader or pool a flower binds to (6.2, D-249): the nearest within
 * `bindTiles`, the first in the sim's order on a tie.
 */
export function bindingOf(
  pieces: readonly NectarPiece[],
  flower: Cell,
  tiles: number = balance.nectar.bindTiles,
): NectarPiece | undefined {
  let best: NectarPiece | undefined;
  let bestDistance = Infinity;
  for (const piece of pieces) {
    if (!isTarget(piece.node)) continue;
    const d = distance(piece.cell, flower);
    if (d <= tiles && d < bestDistance) {
      best = piece;
      bestDistance = d;
    }
  }
  return best;
}

/** One binding, drawn as a line with Nectar flowing along it from `from` to `to`. */
export interface NectarLink {
  readonly from: Cell;
  readonly to: Cell;
  /** A flower to what it binds to, or a spreader to its target. */
  readonly kind: "flower" | "spreader";
  /** How much flows, 0 to 1: the motes on it, and how fast they go. 0 is a few slow grey ones. */
  readonly flow: number;
}

/**
 * Every binding of the network (D-234): each flower to the nearest spreader
 * or pool, each spreader to what the wand bound it to. Nectar flows from a
 * generating flower into the network and from the network into a flower
 * that uses it; along a spreader's binding it goes the way the spreader sends.
 */
export function nectarLinks(pieces: readonly NectarPiece[]): NectarLink[] {
  const out: NectarLink[] = [];
  for (const piece of pieces) {
    const share = piece.state.nectar?.share ?? 0;
    if (piece.node.role === "producer" || piece.node.role === "consumer") {
      const target = bindingOf(pieces, piece.cell);
      if (!target) continue;
      const producer = piece.node.role === "producer";
      const flow = producer
        ? Math.min(1, (piece.state.nectar?.gives ?? 0) / FULL_FLOW)
        : share > 0
          ? Math.max(0.25, Math.min(1, share))
          : 0;
      out.push({
        from: producer ? piece.cell : target.cell,
        to: producer ? target.cell : piece.cell,
        kind: "flower",
        flow,
      });
    } else if (piece.node.role === "conduit") {
      const bound = piece.state.bound;
      if (!bound || !pieces.some((one) => same(one.cell, bound))) continue;
      out.push({ from: piece.cell, to: bound, kind: "spreader", flow: share > 0 ? 1 : 0 });
    }
  }
  return out;
}

/** Nectar a second at which a flower's binding runs at its fullest. */
const FULL_FLOW = 4;

/** The capacity of a store: a pool's own, a generating flower's `flowerStore`. */
export function capacityOf(piece: Pick<NectarPiece, "node">): number {
  if (piece.node.role === "storage") return piece.node.capacity ?? 0;
  if (piece.node.role === "producer") return balance.nectar.flowerStore;
  return 0;
}

/**
 * What a store holds at a tick: what it held when the host read it, plus its
 * rate for the time since (D-251), never past empty or full.
 */
export function storedAt(
  store: PublicTileEntity["state"]["store"],
  capacity: number,
  tick: number,
  ticksPerSecond: number,
): number {
  if (!store) return 0;
  const since = store.at === undefined ? 0 : Math.max(0, tick - store.at) / ticksPerSecond;
  return Math.min(capacity, Math.max(0, store.stored + store.rate * since));
}

/**
 * The networks of the pieces, as the sim joins them (6.2): a flower to what
 * it binds to, a spreader to its target. Each piece's cell key names the
 * index of its network.
 */
export function nectarNetworks(pieces: readonly NectarPiece[]): Map<string, number> {
  const index = new Map(pieces.map((piece, i) => [keyOf(piece.cell), i]));
  const parent = pieces.map((_, i) => i);
  const root = (i: number): number => {
    let at = i;
    while (parent[at] !== at) at = parent[at] as number;
    return at;
  };
  const join = (a: number, b: number) => {
    const ra = root(a);
    const rb = root(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  pieces.forEach((piece, i) => {
    if (piece.node.role === "producer" || piece.node.role === "consumer") {
      const target = bindingOf(pieces, piece.cell);
      if (target) join(i, index.get(keyOf(target.cell)) as number);
    } else if (piece.node.role === "conduit" && piece.state.bound) {
      const to = index.get(keyOf(piece.state.bound));
      if (to !== undefined) join(i, to);
    }
  });
  return new Map(pieces.map((piece, i) => [keyOf(piece.cell), root(i)]));
}

/** What the network of a piece holds at a tick, and all its stores can hold. */
export function networkHeld(
  pieces: readonly NectarPiece[],
  cell: Cell,
  tick: number,
  ticksPerSecond: number,
): { held: number; capacity: number } | null {
  const nets = nectarNetworks(pieces);
  const net = nets.get(keyOf(cell));
  if (net === undefined) return null;
  let held = 0;
  let capacity = 0;
  for (const piece of pieces) {
    if (nets.get(keyOf(piece.cell)) !== net) continue;
    const size = capacityOf(piece);
    if (size === 0) continue;
    capacity += size;
    held += storedAt(piece.state.store, size, tick, ticksPerSecond);
  }
  return { held, capacity };
}

/**
 * The pool a station draws from (5.3): a pool is its own, and the Runic
 * Table the nearest pool within `bindTiles`. Null for anything else.
 */
export function nectarSourceOf(pieces: readonly NectarPiece[], station: Cell): Cell | null {
  const own = pieces.find((piece) => same(piece.cell, station));
  if (own?.node.role === "storage") return own.cell;
  const pools = pieces.filter((piece) => piece.node.role === "storage");
  return bindingOf(pools, station)?.cell ?? null;
}

/** The flowers of the same kind within `crowdTiles` (D-234), itself included. */
export function crowdOf(
  pieces: readonly NectarPiece[],
  flower: NectarPiece,
  tiles: number = balance.nectar.crowdTiles,
): number {
  let count = 0;
  for (const piece of pieces) {
    if (piece.def !== flower.def) continue;
    const { cell } = piece;
    const far = Math.max(
      Math.abs(cell.x - flower.cell.x),
      Math.abs(cell.y - flower.cell.y),
      Math.abs(cell.z - flower.cell.z),
    );
    if (far <= tiles) count++;
  }
  return Math.max(1, count);
}

/**
 * Whether a Nectar piece is at work: a flower giving or fed, a spreader
 * carrying, a pool with Nectar in it or flowing. A piece off the network is
 * always "at work" (the apothecary, the Runic Table).
 */
export function nectarWorking(
  def: Pick<TileEntityDef, "components"> | undefined,
  state: PublicTileEntity["state"],
): boolean {
  const node = nectarNodeOf(def);
  if (!node) return true;
  const share = state.nectar?.share ?? 0;
  if (node.role === "storage") return share > 0 || (state.store?.stored ?? 0) > 0;
  return share > 0;
}

/**
 * Why the wand cannot bind a spreader to a target (6.2), as the host checks
 * it: only a spreader binds, to a pool, a spreader or a flower that uses
 * Nectar, within its span, with nothing solid between them. Null when it
 * can, or when it would free a binding it already has.
 */
export function bindReject(
  spreader: NectarPiece | undefined,
  target: NectarPiece | undefined,
  solidAt: (x: number, y: number, z: number) => boolean,
): "wrong_target" | "too_far" | "no_line" | null {
  if (!spreader || !target || spreader.node.role !== "conduit") return "wrong_target";
  if (same(spreader.cell, target.cell) || target.node.role === "producer") return "wrong_target";
  const bound = spreader.state.bound;
  if (bound && same(bound, target.cell)) return null;
  if (distance(spreader.cell, target.cell) > (spreader.node.span ?? 0)) return "too_far";
  return clearLine(spreader.cell, target.cell, solidAt) ? null : "no_line";
}

/** True when nothing solid stands on the straight line between two pieces, at their height (the sim's rule). */
export function clearLine(
  a: Cell,
  b: Cell,
  solidAt: (x: number, y: number, z: number) => boolean,
): boolean {
  const from = { x: a.x + 0.5, y: a.y + 0.5, z: a.z + 0.5 };
  const to = { x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5 };
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(from.x + (to.x - from.x) * t);
    const y = Math.floor(from.y + (to.y - from.y) * t);
    const z = Math.floor(from.z + (to.z - from.z) * t);
    if ((x === a.x && y === a.y && z === a.z) || (x === b.x && y === b.y && z === b.z)) continue;
    if (solidAt(x, y, z)) return false;
  }
  return true;
}

export const MOTES = {
  /** Motes on a binding at its fullest flow, and on one with no share. */
  most: 4,
  idle: 1,
  /** Tiles a second at the fullest flow, and on a binding with no share. */
  speed: 3,
  idleSpeed: 0.5,
  /** The most motes on screen at once (10.6 caps all particles at 400). */
  cap: 160,
} as const;

/** How many motes a binding carries, and how fast, from its flow (10.4). */
export function motesOf(flow: number): { count: number; speed: number; grey: boolean } {
  if (flow <= 0) return { count: MOTES.idle, speed: MOTES.idleSpeed, grey: true };
  return {
    count: Math.max(1, Math.round(MOTES.most * Math.min(1, flow))),
    speed: MOTES.speed * (0.5 + 0.5 * Math.min(1, flow)),
    grey: false,
  };
}

/**
 * How far along its binding mote `i` is at a moment, 0 to 1: the motes of a
 * binding are spread evenly and move on at its speed, each binding out of
 * step with the others (a hash of its ends).
 */
export function moteAlong(
  link: Pick<NectarLink, "from" | "to">,
  i: number,
  count: number,
  speed: number,
  timeMs: number,
): number {
  const tiles = Math.max(0.5, distance(link.from, link.to));
  const phase = ((link.from.x * 31 + link.from.y * 17 + link.to.x * 7 + link.to.y * 13) % 97) / 97;
  const t = (timeMs / 1000) * (speed / tiles) + phase + i / count;
  return t - Math.floor(t);
}

/** The period of a working piece's breath of light, in ms (10.1: about 3 s). */
export const BREATH_MS = 3000;

/**
 * How far a working piece's light has swelled at a moment, 0 to 1 of a tile
 * (10.1): it swells and settles over about 3 s, out of step with its
 * neighbors by a hash of its cell, so a field of flowers shimmers.
 */
export function breathAt(timeMs: number, cell: Cell): number {
  const phase = (((cell.x * 73856093) ^ (cell.y * 19349663) ^ (cell.z * 83492791)) >>> 0) % 1000;
  const t = (timeMs + (phase / 1000) * BREATH_MS) / BREATH_MS;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * (t - Math.floor(t)));
}

const keyOf = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;

/** The engine glints of Florabinding (10.4), ramp swaps of `fx.glint` (D-251). */
export const NECTAR_MOTE = "fx.glint@nectar";
export const GREY_MOTE = "fx.glint@ash";

/**
 * The small effect a flower at work gives off (10.4): sun sparks rising
 * over a Dayblossom, dew falling from a Raindrinker, chimes of light drifting
 * off a Windchime Iris, a moth of light round a Nightshade Lily, a water arc
 * from a Watering Lotus, and petal glints over the rest.
 */
export function flowerSparkOf(
  def: Pick<TileEntityDef, "components"> | undefined,
): { sprite: string; motion: "rise" | "fall" | "drift" | "circle" | "arc" } | null {
  const node = nectarNodeOf(def);
  const flower = magicFlowerOf(def);
  if (!node || !flower) return null;
  switch (node.drive) {
    case "day":
    case "fuel":
      return { sprite: "fx.glint@sun", motion: "rise" };
    case "night":
      return { sprite: "fx.glint", motion: "circle" };
    case "rain":
      return { sprite: "fx.glint@dew", motion: "fall" };
    case "wind":
      return { sprite: "fx.glint@chime", motion: "drift" };
    case "thunder":
      return { sprite: "fx.glint", motion: "rise" };
    default:
      break;
  }
  if (flower.effect === "water") return { sprite: "fx.spray_drop", motion: "arc" };
  return { sprite: NECTAR_MOTE, motion: "rise" };
}

/** A flower at work gives off a spark about this often, each out of step with the next. */
export const SPARK_EVERY_MS = 1400;

/** Whether a flower's moment to give off a spark falls between two times. */
export function flowerSparkDue(seed: number, fromMs: number, toMs: number): boolean {
  const offset = (((seed * 2654435761) >>> 0) % 1000) / 1000;
  const shift = offset * SPARK_EVERY_MS;
  return (
    Math.floor((toMs + shift) / SPARK_EVERY_MS) > Math.floor((fromMs + shift) / SPARK_EVERY_MS)
  );
}
