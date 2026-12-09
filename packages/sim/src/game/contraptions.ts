import type { Facing } from "@azalea/content";
import { SIM_TICK_RATE } from "../context";
import { cellKey } from "../world/grid";
import { inBounds } from "../world/zone";
import type { ContraptionCell, ContraptionState, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { addXp } from "./skills";
import type { Cell, GameReject, Player, ScheduledEvent } from "./state";
import { hasTorque, solveTorqueAround } from "./torque";

/**
 * Contraptions (docs/26-milestone-v0.5-spec.md, 5.3 and 6.3, D-158). A base (a
 * bearing, a piston or a pulley) keeps the cells glued to it in its own state.
 * A pull of the handle beside it checks Torque and every cell the move passes
 * through, lifts the glued cells out of the world, and lays them down where
 * the move ends when its time is up. Nothing is ever broken: a move into
 * anything is refused before anything moves. Players standing on top ride.
 */

type Outcome = GameReject | undefined;
type Base = "bearing" | "piston" | "pulley";

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const NEIGHBORS = [
  ...SIDES.map(([dx, dy]) => [dx, dy, 0] as const),
  [0, 0, 1],
  [0, 0, -1],
] as const;
const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };
const RIGHT: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };
const LEFT: Readonly<Record<Facing, Facing>> = { n: "w", w: "s", s: "e", e: "n" };

/** How often a move held up by a player in the way looks again. */
const WAIT_LOOK_SEC = 0.25;

const keyOfCell = (cell: Cell) => cellKey(cell.x, cell.y, cell.z);
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
export const contraptionKey = (cell: Cell) => `contraption:${keyOfCell(cell)}`;

/** The kind of base a tile entity is, if it is one. */
export function baseOf(zone: ZoneDraft, entity: TileEntity | undefined): Base | undefined {
  return componentOf(entity ? zone.entityDef(entity) : undefined, "contraption")?.base;
}

const isHandle = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "handle") !== undefined;

const stateOf = (base: TileEntity): ContraptionState =>
  base.state.contraption ?? { glued: [], out: 0 };

function putState(zone: ZoneDraft, base: TileEntity, contraption: ContraptionState): TileEntity {
  const next = { ...base, state: { ...base.state, contraption } };
  zone.putEntity(next);
  return next;
}

/** Something stands in a cell: a block or a tile entity. */
const filled = (zone: ZoneDraft, cell: Cell) => !zone.isEmpty(cell.x, cell.y, cell.z);

/** A cell glue may hold: something movable that is not a base or a handle. */
function gluable(zone: ZoneDraft, cell: Cell): boolean {
  const block = zone.blockDef(cell.x, cell.y, cell.z);
  if (block?.unbreakable) return false;
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (entity) {
    const def = zone.entityDef(entity);
    if (!def?.breakable || baseOf(zone, entity) || isHandle(zone, entity)) return false;
  }
  return block !== undefined || entity !== undefined;
}

/**
 * The cells a contraption's glue may start from: beside the base, and for a
 * pulley the first thing hanging under it (its rope).
 */
function anchors(draft: Draft, zone: ZoneDraft, base: TileEntity, kind: Base): Cell[] {
  const found: Cell[] = NEIGHBORS.map(([dx, dy, dz]) => ({
    x: base.x + dx,
    y: base.y + dy,
    z: base.z + dz,
  }));
  if (kind === "pulley") {
    for (let down = 1; down <= draft.balance.contraptions.maxReach + 1; down++) {
      const cell = { x: base.x, y: base.y, z: base.z - down };
      if (cell.z < 0) break;
      if (filled(zone, cell)) {
        found.push(cell);
        break;
      }
    }
  }
  return found;
}

/** The glued cells still joined to the base, through each other. */
function joined(
  draft: Draft,
  zone: ZoneDraft,
  base: TileEntity,
  kind: Base,
  glued: readonly Cell[],
): Cell[] {
  const wanted = new Map(glued.map((cell) => [keyOfCell(cell), cell]));
  const kept = new Map<string, Cell>();
  const queue = anchors(draft, zone, base, kind).filter((cell) => wanted.has(keyOfCell(cell)));
  while (queue.length > 0) {
    const cell = queue.shift() as Cell;
    const key = keyOfCell(cell);
    if (kept.has(key) || !wanted.has(key)) continue;
    kept.set(key, cell);
    for (const [dx, dy, dz] of NEIGHBORS) {
      queue.push({ x: cell.x + dx, y: cell.y + dy, z: cell.z + dz });
    }
  }
  return glued.filter((cell) => kept.has(keyOfCell(cell)));
}

/** Every base in the zone with glue, and the base a cell is glued to, if any. */
function gluedTo(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const key = keyOfCell(cell);
  for (const entity of zone.tileEntities.values()) {
    if (entity.state.contraption?.glued.some((one) => keyOfCell(one) === key)) return entity;
  }
  return undefined;
}

/** The nearest base within the glue's range of a cell. */
function nearestBase(zone: ZoneDraft, cell: Cell, range: number): TileEntity | undefined {
  let best: TileEntity | undefined;
  let bestDistance = Infinity;
  for (const entity of zone.tileEntities.values()) {
    if (!baseOf(zone, entity)) continue;
    const distance = Math.hypot(entity.x - cell.x, entity.y - cell.y, entity.z - cell.z);
    if (distance > range || distance >= bestDistance) continue;
    best = entity;
    bestDistance = distance;
  }
  return best;
}

// Glue (5.3)

/**
 * The glue in hand, aimed at a cell: marks it for the nearest base within the
 * glue's range, or unmarks it (and anything no longer joined through it).
 */
export function glue(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "glue") return "wrong_target";
  const owner = gluedTo(zone, cell);
  if (owner) {
    const kind = baseOf(zone, owner);
    const state = stateOf(owner);
    if (!kind || state.moving || state.waiting || state.out !== 0) return "busy";
    const key = keyOfCell(cell);
    const rest = state.glued.filter((one) => keyOfCell(one) !== key);
    putState(zone, owner, { ...state, glued: joined(draft, zone, owner, kind, rest) });
    return undefined;
  }
  if (!gluable(zone, cell)) return "wrong_target";
  const base = nearestBase(zone, cell, use.range);
  const kind = baseOf(zone, base);
  if (!base || !kind) return "wrong_target";
  const state = stateOf(base);
  // Glue changes only at rest, where it was first laid against the base.
  if (state.moving || state.waiting || state.out !== 0) return "busy";
  if (state.glued.length >= draft.balance.contraptions.maxCells) return "too_many_cells";
  const glued = joined(draft, zone, base, kind, [...state.glued, cell]);
  // Glue has to touch the base or a cell already glued to it.
  if (glued.length === state.glued.length) return "not_adjacent";
  putState(zone, base, { ...state, glued });
  return undefined;
}

// Moves (6.3)

/** A move worked out: where each glued cell goes, and every cell it passes through. */
interface Plan {
  readonly to: (cell: Cell) => Cell;
  readonly facing: (facing: Facing) => Facing;
  readonly passes: Cell[];
  readonly out: number;
  readonly sec: number;
  readonly turn: -1 | 0 | 1;
  readonly delta: { readonly dx: number; readonly dy: number; readonly dz: number };
}

const same = (facing: Facing) => facing;

/** A piston reaches one cell for each pole in a line behind it, at least one (D-158). */
function pistonReach(draft: Draft, zone: ZoneDraft, piston: TileEntity): number {
  const facing = piston.state.facing ?? "s";
  const [dx, dy] = STEP[BACK[facing]];
  let poles = 0;
  for (let i = 1; i <= draft.balance.contraptions.maxReach; i++) {
    const pole = zone.entity(piston.x + dx * i, piston.y + dy * i, piston.z);
    if (componentOf(pole ? zone.entityDef(pole) : undefined, "pistonPole") === undefined) break;
    poles += 1;
  }
  return Math.max(1, poles);
}

/** A straight move by whole cells, passing through every cell on the way. */
function slide(
  glued: readonly Cell[],
  dx: number,
  dy: number,
  dz: number,
  out: number,
  sec: number,
): Plan {
  const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  const passes: Cell[] = [];
  for (const cell of glued) {
    for (let i = 1; i <= steps; i++) {
      passes.push({
        x: cell.x + (dx / steps) * i,
        y: cell.y + (dy / steps) * i,
        z: cell.z + (dz / steps) * i,
      });
    }
  }
  return {
    to: (cell) => ({ x: cell.x + dx, y: cell.y + dy, z: cell.z + dz }),
    facing: same,
    passes,
    out,
    sec: sec * steps,
    turn: 0,
    delta: { dx, dy, dz },
  };
}

/** How far a pulley lowers its cells from rest: down until anything is in the way. */
function room(draft: Draft, zone: ZoneDraft, glued: readonly Cell[], dz: number): number {
  const mine = new Set(glued.map(keyOfCell));
  let free = draft.balance.contraptions.maxReach;
  for (const cell of glued) {
    let run = 0;
    while (run < free) {
      const next = { ...cell, z: cell.z + dz * (run + 1) };
      if (next.z < 0 || (!mine.has(keyOfCell(next)) && filled(zone, next))) break;
      run += 1;
    }
    free = Math.min(free, run);
  }
  return free;
}

function plan(draft: Draft, zone: ZoneDraft, base: TileEntity, kind: Base): Plan | GameReject {
  const rules = draft.balance.contraptions;
  const { glued, out } = stateOf(base);
  if (kind === "piston") {
    const [fx, fy] = STEP[base.state.facing ?? "s"];
    const reach = out !== 0 ? -out : pistonReach(draft, zone, base);
    return slide(glued, fx * reach, fy * reach, 0, out !== 0 ? 0 : reach, rules.cellSec);
  }
  if (kind === "pulley") {
    if (out !== 0) return slide(glued, 0, 0, -out, 0, rules.layerSec);
    // Up to just under the pulley; with no gap, down as far as there is room.
    const top = Math.max(...glued.map((cell) => cell.z));
    const up = Math.min(rules.maxReach, base.z - 1 - top);
    const dz = up > 0 ? up : -room(draft, zone, glued, -1);
    if (dz === 0) return "blocked";
    return slide(glued, 0, 0, dz, dz, rules.layerSec);
  }
  // A bearing turns a quarter clockwise, and back on the next pull.
  const turn = out === 0 ? 1 : -1;
  const to = (cell: Cell): Cell => turned(base, turn, cell);
  return {
    to,
    facing: (facing) => (turn === 1 ? RIGHT[facing] : LEFT[facing]),
    passes: glued.map(to),
    out: turn === 1 ? 1 : 0,
    sec: rules.turnSec,
    turn,
    delta: { dx: 0, dy: 0, dz: 0 },
  };
}

/** The cells a body takes up: its column, from its feet to its head. */
function bodyCells(draft: Draft, player: Player): Cell[] {
  const x = Math.floor(player.body.x);
  const y = Math.floor(player.body.y);
  const from = Math.floor(player.body.h / 2);
  const to = Math.ceil((player.body.h + draft.config.headroomCells * 2) / 2) - 1;
  const cells: Cell[] = [];
  for (let z = from; z <= to; z++) cells.push({ x, y, z });
  return cells;
}

/** A player whose feet stand on the top of a glued cell rides it. */
function ridesOn(player: Player, glued: ReadonlySet<string>): boolean {
  const x = Math.floor(player.body.x);
  const y = Math.floor(player.body.y);
  const below = Math.ceil(player.body.h / 2) - 1;
  return glued.has(cellKey(x, y, below)) && player.body.h > 2 * below;
}

/**
 * A pull of a handle (6.3): the nearest base within the glue's range runs one
 * move, then the reverse on the next pull, so a lift has a handle at each end
 * (D-158). Refused with nothing moved when the base has no Torque, holds too
 * much, or anything is in the way. A player in the way makes it wait.
 */
export function pull(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  return pullBy(draft, zone, cell, player.profileId);
}

/** Pulls a handle for a player or, by a handle driver, for a signal (v0.6, 5.5). */
export function pullBy(draft: Draft, zone: ZoneDraft, cell: Cell, by: string): Outcome {
  const handle = zone.entity(cell.x, cell.y, cell.z);
  if (!isHandle(zone, handle)) return "wrong_target";
  const base = nearestBase(zone, cell, draft.balance.contraptions.glueRange);
  if (!base) return "wrong_target";
  const state = stateOf(base);
  if (state.moving || state.waiting) return "busy";
  return tryMove(draft, zone, base, by, draft.tick);
}

/** Starts a move now, or waits on a player in the way until `since` plus the wait. */
function tryMove(
  draft: Draft,
  zone: ZoneDraft,
  base: TileEntity,
  by: string,
  since: number,
): Outcome {
  const kind = baseOf(zone, base);
  if (!kind) return "wrong_target";
  const state = stateOf(base);
  if (state.glued.length === 0) return "wrong_target";
  if (state.glued.length > draft.balance.contraptions.maxCells) return "too_many_cells";
  if (!hasTorque(draft, zone, base)) return "no_torque";
  const move = plan(draft, zone, base, kind);
  if (typeof move === "string") return move;
  const mine = new Set(state.glued.map(keyOfCell));
  const baseKey = keyOfCell(base);
  for (const cell of move.passes) {
    const key = keyOfCell(cell);
    if (key === baseKey || !inBounds(zone.bounds, cell.x, cell.y, cell.z)) return "blocked";
    if (!mine.has(key) && filled(zone, cell)) return "blocked";
  }
  // Riders go with it; anyone else standing where it goes holds it up.
  const players = draft.sortedPlayers(zone.id).filter((one) => !one.riding);
  const riders = players.filter((one) => ridesOn(one, mine));
  const passing = new Set(move.passes.map(keyOfCell));
  const inWay = players.some(
    (one) => !riders.includes(one) && bodyCells(draft, one).some((c) => passing.has(keyOfCell(c))),
  );
  if (inWay) {
    const untilTick = since + Math.round(draft.balance.contraptions.waitSec * SIM_TICK_RATE);
    if (draft.tick >= untilTick) return "blocked";
    putState(zone, base, { ...state, waiting: { by, since } });
    zone.schedule({
      atTick: zone.after(WAIT_LOOK_SEC),
      key: contraptionKey(base),
      kind: "contraption",
      ...cellOf(base),
      profileId: by,
    });
    return undefined;
  }
  startMove(draft, zone, base, move, riders, by);
  return undefined;
}

/** Lifts the glued cells, with every timer they had, and sets the move going. */
function startMove(
  draft: Draft,
  zone: ZoneDraft,
  base: TileEntity,
  move: Plan,
  riders: readonly Player[],
  by: string,
): void {
  const state = stateOf(base);
  const cells: ContraptionCell[] = state.glued.map((cell) => {
    const block = zone.blockId(cell.x, cell.y, cell.z) ?? null;
    const entity = zone.entity(cell.x, cell.y, cell.z) ?? null;
    const events = zone.takeEventsAt(cell);
    return { ...cell, block, entity, events };
  });
  for (const cell of cells) {
    if (cell.entity) zone.liftEntity(cell.x, cell.y, cell.z);
  }
  zone.setBlocks(cells.filter((cell) => cell.block).map((cell) => ({ ...cell, block: null })));
  // Drops lying on top go along.
  const tops = new Set(state.glued.map((cell) => cellKey(cell.x, cell.y, cell.z + 1)));
  const drops = zone.drops
    .filter((drop) =>
      tops.has(cellKey(Math.floor(drop.x), Math.floor(drop.y), Math.floor(drop.h / 2))),
    )
    .map((drop) => drop.id);
  const endTick = zone.after(move.sec);
  const moving = {
    cells,
    ...move.delta,
    turn: move.turn,
    out: move.out,
    startTick: draft.tick,
    endTick,
    riders: riders.map((one) => one.profileId),
    drops,
    by,
  };
  const { waiting, ...rest } = state;
  void waiting;
  const moved = putState(zone, base, { ...rest, moving });
  zone.schedule({
    atTick: endTick,
    key: contraptionKey(base),
    kind: "contraption",
    ...cellOf(base),
  });
  for (const rider of riders) {
    const to = riderSpot(base, move, rider.body);
    draft.setPlayer({
      ...rider,
      breaking: null,
      riding: {
        base: cellOf(base),
        from: { x: rider.body.x, y: rider.body.y, h: rider.body.h },
        to,
        startTick: draft.tick,
        endTick,
      },
    });
  }
  solveTorqueAround(draft, zone, [cellOf(moved)]);
}

/** How a move goes: a turn, or a slide by whole cells. */
type Motion = Pick<Plan, "turn" | "delta">;

/** Where a rider or a drop ends up: carried along, or turned around the bearing. */
function riderSpot(base: Cell, move: Motion, body: { x: number; y: number; h: number }) {
  if (move.turn === 0) {
    return { x: body.x + move.delta.dx, y: body.y + move.delta.dy, h: body.h + 2 * move.delta.dz };
  }
  const cx = base.x + 0.5;
  const cy = base.y + 0.5;
  const dx = body.x - cx;
  const dy = body.y - cy;
  return move.turn === 1
    ? { x: cx - dy, y: cy + dx, h: body.h }
    : { x: cx + dy, y: cy - dx, h: body.h };
}

/** A base's event: a move held up by a player looks again, or a move ends. */
export function contraptionEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const base = zone.entity(cell.x, cell.y, cell.z);
  const state = base?.state.contraption;
  if (!base || !state) return;
  if (state.waiting) {
    const { by, since } = state.waiting;
    const { waiting, ...rest } = state;
    void waiting;
    const fresh = putState(zone, base, rest);
    const outcome = tryMove(draft, zone, fresh, by, since);
    if (outcome) draft.out.push({ type: "refused", profileId: by, reason: outcome });
    return;
  }
  if (state.moving) finishMove(draft, zone, base);
}

/** Lays the cells down where the move ends, and lets the riders go. */
function finishMove(draft: Draft, zone: ZoneDraft, base: TileEntity): void {
  const state = stateOf(base);
  const moving = state.moving;
  const kind = baseOf(zone, base);
  if (!moving || !kind) return;
  const move: Motion = {
    turn: moving.turn,
    delta: { dx: moving.dx, dy: moving.dy, dz: moving.dz },
  };
  const to = (cell: Cell): Cell =>
    moving.turn === 0
      ? { x: cell.x + moving.dx, y: cell.y + moving.dy, z: cell.z + moving.dz }
      : turned(base, moving.turn, cell);
  const turnFacing = (facing: Facing): Facing =>
    moving.turn === 1 ? RIGHT[facing] : moving.turn === -1 ? LEFT[facing] : facing;
  // A block that turns (stairs) turns with a bearing.
  const turnBlock = (block: string) => {
    const way = /@([nesw])$/.exec(block)?.[1] as Facing | undefined;
    return way && moving.turn !== 0 ? `${block.slice(0, -1)}${turnFacing(way)}` : block;
  };
  zone.setBlocks(
    moving.cells.flatMap((cell) =>
      cell.block ? [{ ...to(cell), block: turnBlock(cell.block) }] : [],
    ),
  );
  for (const cell of moving.cells) {
    const at = to(cell);
    if (cell.entity) {
      const facing = cell.entity.state.facing;
      zone.putEntity({
        ...cell.entity,
        ...at,
        state: facing ? { ...cell.entity.state, facing: turnFacing(facing) } : cell.entity.state,
      });
    }
    zone.putEvents(cell.events.map((event) => moveEvent(event, cell, at)));
  }
  const ids = new Set(moving.drops);
  zone.setDrops(
    zone.drops.map((drop) => {
      if (!ids.has(drop.id)) return drop;
      const spot = riderSpot(base, move, drop);
      return { ...drop, x: spot.x, y: spot.y, h: spot.h };
    }),
  );
  const glued = moving.cells.map((cell) => to(cell));
  const out = moving.out;
  const done = putState(zone, base, { glued, out });
  for (const id of moving.riders) {
    const rider = draft.player(id);
    const on = rider?.riding?.base;
    if (!rider || !on || keyOfCell(on) !== keyOfCell(base)) continue;
    const { riding, ...free } = rider;
    if (riding) draft.setPlayer({ ...free, body: { ...rider.body, ...riding.to } });
  }
  draft.count("contraption_moves", base.def);
  addXp(draft, moving.by, {
    skill: "skill.engineering",
    amount: draft.balance.skillXp.contraption,
  });
  solveTorqueAround(draft, zone, [cellOf(done)]);
}

/** A cell turned a quarter around a bearing: clockwise for 1, back for -1. */
function turned(base: Cell, turn: -1 | 0 | 1, cell: Cell): Cell {
  const dx = cell.x - base.x;
  const dy = cell.y - base.y;
  return turn === 1
    ? { x: base.x - dy, y: base.y + dx, z: cell.z }
    : { x: base.x + dy, y: base.y - dx, z: cell.z };
}

/** A timer of a cell that moved, keyed and placed by where it went. */
function moveEvent(event: ScheduledEvent, from: Cell, to: Cell): ScheduledEvent {
  return {
    ...event,
    key: event.key.replace(keyOfCell(from), keyOfCell(to)),
    x: to.x,
    y: to.y,
    z: to.z,
  };
}

/** Every tick: riders are carried along their move, and let go if it is gone. */
export function ridersTick(draft: Draft): void {
  for (const player of draft.sortedPlayers()) {
    const riding = player.riding;
    if (!riding) continue;
    const zone = draft.zone(player.zoneId);
    const base = riding.base
      ? zone?.entity(riding.base.x, riding.base.y, riding.base.z)
      : undefined;
    // A zipline's ride ends at its time; a contraption's when its move does.
    const over = riding.base ? !base?.state.contraption?.moving : draft.tick >= riding.endTick;
    if (over) {
      if (!riding.base) {
        const { to } = riding;
        const { riding: gone, ...free } = player;
        void gone;
        draft.setPlayer({ ...free, body: { ...free.body, ...to, fallMs: 0 } });
        continue;
      }
      const { riding: gone, ...free } = player;
      void gone;
      draft.setPlayer(free);
      continue;
    }
    const span = Math.max(1, riding.endTick - riding.startTick);
    const t = Math.min(1, Math.max(0, (draft.tick - riding.startTick) / span));
    const { from, to } = riding;
    draft.setPlayer({
      ...player,
      body: {
        ...player.body,
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        h: from.h + (to.h - from.h) * t,
        fallMs: 0,
      },
    });
  }
}
