import type { Balance } from "./context";
import { ZONE_LAYERS } from "./world/grid";
import type { ZoneView } from "./world/zone";

/**
 * Movement on heights (docs/20-milestone-v0.1-spec.md, 6.2). Pure, and shared
 * by the host and the client: the client predicts with exactly this code, so
 * both arrive at the same place from the same inputs.
 *
 * Positions are in tiles. Heights are in half layers: the top of a cube at
 * layer z is 2z + 2, the top of a slab is 2z + 1.
 */
export interface Body {
  readonly x: number;
  readonly y: number;
  /** Height of the feet, in half layers. */
  readonly h: number;
  /** Time left standing still after a landing. */
  readonly pauseMs: number;
  /** Above zero while falling into the void. At zero the body is back at spawn. */
  readonly fallMs: number;
  /**
   * A dodge roll (v0.4, 6.8): time left in it and its way, and the time until
   * the next. Counted down by inputs, like a landing pause, so prediction and
   * the host agree. Absent: none.
   */
  readonly dodge?: { readonly ms: number; readonly dx: number; readonly dy: number };
  readonly dodgeCooldownMs?: number;
  /**
   * A slide on ice (D-187): the way it goes, one of the four. It runs from cell
   * middle to cell middle and ignores the input until something stops it or
   * the ice ends. Absent: none.
   */
  readonly slide?: { readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1 };
  /**
   * A glide over a gap (the Gust Cloak, D-195): the way it goes, the tiles
   * left to the middle of the cell it lands in, and the height it lands at.
   * It starts only when that cell is in reach, so it never ends over the void.
   */
  readonly glide?: {
    readonly dx: -1 | 0 | 1;
    readonly dy: -1 | 0 | 1;
    readonly left: number;
    readonly land: number;
  };
}

export interface MoveInput {
  readonly dx: -1 | 0 | 1;
  readonly dy: -1 | 0 | 1;
  /** Held to step off edges on purpose. */
  readonly leap: boolean;
  /** Pressed to roll (v0.4, 6.8): a quick dash that never goes off an edge. */
  readonly dodge?: boolean;
  /** Manual mode (D-151): attack is held. Movement ignores it. */
  readonly attack?: boolean;
  /** Manual mode: where the player points, as a direction. Movement ignores it. */
  readonly aim?: { readonly dx: number; readonly dy: number };
  readonly dtMs: number;
}

export type MoveConfig = Balance["player"] & {
  readonly maxInputDtMs: number;
  readonly dodge: Balance["combat"]["dodge"];
  /** Tiles a second a belt at full share carries what stands on it (v0.5, 6.2). */
  readonly beltSpeed: number;
  /** The frost hare familiar (v0.9, 5.5): ice does not slide its character. */
  readonly iceGrip?: boolean;
};

export function moveConfig(values: {
  player: Balance["player"];
  net: { maxInputDtMs: number };
  combat: { dodge: Balance["combat"]["dodge"] };
  belts: { speed: number };
}): MoveConfig {
  return {
    ...values.player,
    maxInputDtMs: values.net.maxInputDtMs,
    dodge: values.combat.dodge,
    beltSpeed: values.belts.speed,
  };
}

/** True while a body is mid-roll: nothing hits it (6.8). */
export function dodging(body: Body): boolean {
  return (body.dodge?.ms ?? 0) > 0;
}

export function bodyAt(x: number, y: number, h: number): Body {
  return { x, y, h, pauseMs: 0, fallMs: 0 };
}

/** Keeps column lookups stable when an edge of the body sits exactly on a tile line. */
const EDGE = 1e-9;

type Column = { kind: "surface"; h: number } | { kind: "wall" } | { kind: "void" };

/** Half layers a body takes up above its feet. */
function bodyHeight(config: MoveConfig): number {
  return config.headroomCells * 2;
}

/**
 * True when something solid in the column overlaps the span from `from` to
 * `to` (half layers, both exclusive at the ends).
 */
function solidBetween(view: ZoneView, cx: number, cy: number, from: number, to: number): boolean {
  const firstLayer = Math.max(0, Math.floor(from / 2));
  const lastLayer = Math.min(ZONE_LAYERS - 1, Math.ceil(to / 2) - 1);
  for (let z = firstLayer; z <= lastLayer; z++) {
    const bottom = 2 * z;
    if (bottom >= to) break;
    if (view.blockedByEntity(cx, cy, z)) {
      if (bottom + 2 > from) return true;
      continue;
    }
    const solidity = view.solidity(cx, cy, z);
    if (solidity === "empty") continue;
    const top = solidity === "slab" ? bottom + 1 : bottom + 2;
    if (top > from) return true;
  }
  return false;
}

/**
 * The floor a cell offers: its walkable top, or the foot of a ladder that
 * starts in the cell above. A ladder cell is air that can be stood in, so the
 * lowest cell of a ladder holds a body even with nothing under it.
 */
function floorTop(view: ZoneView, cx: number, cy: number, z: number): number | null {
  const top = view.walkableTop(cx, cy, z);
  if (top !== null) return top;
  return view.ladder(cx, cy, z + 1) && !view.ladder(cx, cy, z) ? 2 * z + 2 : null;
}

/** The unbroken run of ladder cells through a cell, as its lowest and highest layer. */
function ladderRun(
  view: ZoneView,
  cx: number,
  cy: number,
  z: number,
): { bottom: number; top: number } | null {
  if (z < 0 || z >= ZONE_LAYERS || !view.ladder(cx, cy, z)) return null;
  let bottom = z;
  while (bottom > 0 && view.ladder(cx, cy, bottom - 1)) bottom--;
  let top = z;
  while (top < ZONE_LAYERS - 1 && view.ladder(cx, cy, top + 1)) top++;
  return { bottom, top };
}

/**
 * What a body at height `h` finds in a column: a surface it could stand on
 * (the highest walkable top it can step up to, with room above), a wall, or
 * nothing at all.
 */
export function readColumn(
  view: ZoneView,
  cx: number,
  cy: number,
  h: number,
  config: MoveConfig,
  up: number = config.maxStepUpHalf,
): Column {
  const height = bodyHeight(config);
  // A floor in layer z is at least 2z + 1 (a slab), so nothing above this layer could
  // be stepped up to: start there instead of at the sky.
  const highest = Math.min(ZONE_LAYERS - 1, Math.floor((h + up - 1) / 2));
  for (let z = highest; z >= -1; z--) {
    const top = floorTop(view, cx, cy, z);
    if (top === null || top > h + up) continue;
    // The way there must be clear too: from the new floor up to the top of the
    // body, whichever of the old and new heights is higher.
    if (solidBetween(view, cx, cy, top, Math.max(h, top) + height)) return { kind: "wall" };
    return { kind: "surface", h: top };
  }
  // No floor, but something floating at body height still stops the body.
  if (solidBetween(view, cx, cy, h + config.maxStepUpHalf, h + height)) return { kind: "wall" };
  return { kind: "void" };
}

/**
 * Where a body standing at height `h` lands by walking into a column, without
 * leaping: the height of its new floor, or null when a wall, the void or a
 * drop too deep is there. Villagers plan their walks with this (v0.2 spec,
 * 6.11), so they go only where a player could walk.
 */
export function walkInto(
  view: ZoneView,
  cx: number,
  cy: number,
  h: number,
  config: MoveConfig,
): number | null {
  const column = readColumn(view, cx, cy, h, config);
  if (column.kind !== "surface") return null;
  return h - column.h > config.maxHopDownHalf ? null : column.h;
}

/** The columns the body's box touches at a position, other than its center column. */
function sideColumns(x: number, y: number, config: MoveConfig): [number, number][] {
  const half = config.bodyHalfWidth;
  const centerX = Math.floor(x);
  const centerY = Math.floor(y);
  const columns: [number, number][] = [];
  const north = Math.floor(y - config.bodyBack + EDGE);
  const south = Math.floor(y + config.bodyFront - EDGE);
  for (let cy = north; cy <= south; cy++) {
    for (let cx = Math.floor(x - half + EDGE); cx <= Math.floor(x + half - EDGE); cx++) {
      if (cx !== centerX || cy !== centerY) columns.push([cx, cy]);
    }
  }
  return columns;
}

/**
 * Tries to put the body at a new position. Returns the body unchanged when it
 * cannot go. A body on a ladder that is stopped by what the ladder leads up
 * is carried over the edge instead: the climb starts where it touches the wall.
 */
function tryMove(
  body: Body,
  x: number,
  y: number,
  leap: boolean,
  view: ZoneView,
  config: MoveConfig,
): Body {
  const moved = tryStep(body, x, y, leap, view, config);
  if (moved !== body) return moved;
  const cx = Math.floor(body.x);
  const cy = Math.floor(body.y);
  if (!ladderRun(view, cx, cy, Math.floor(body.h / 2)))
    return closeIn(body, x, y, leap, view, config);
  const dx = Math.sign(x - body.x);
  const dy = Math.sign(y - body.y);
  // Straight on only: a ladder is climbed facing where it leads.
  if ((dx !== 0) === (dy !== 0)) return body;
  // Just past the edge on the far side, by the body's reach that way.
  const over = (from: number, cell: number, way: number, ahead: number, behind: number) =>
    way === 0 ? from : way > 0 ? cell + 1 + behind + 0.01 : cell - ahead - 0.01;
  const half = config.bodyHalfWidth;
  return tryStep(
    body,
    over(body.x, cx, dx, half, half),
    over(body.y, cy, dy, config.bodyFront, config.bodyBack),
    leap,
    view,
    config,
  );
}

/**
 * A blocked step goes as far as it can instead (issue #187): the share of it
 * that fits, found by halving, so feet stop where they meet what is in the
 * way, the same small gap on every side, not up to a whole step short.
 */
function closeIn(
  body: Body,
  x: number,
  y: number,
  leap: boolean,
  view: ZoneView,
  config: MoveConfig,
): Body {
  let best = body;
  let low = 0;
  let high = 1;
  for (let i = 0; i < CLOSE_IN_HALVINGS; i++) {
    const share = (low + high) / 2;
    const tried = tryStep(
      body,
      body.x + (x - body.x) * share,
      body.y + (y - body.y) * share,
      leap,
      view,
      config,
    );
    if (tried !== body) {
      best = tried;
      low = share;
    } else high = share;
  }
  return best;
}

/** Halvings a blocked step is cut by: a whole step of 0.2 tiles comes within a tenth of a pixel. */
const CLOSE_IN_HALVINGS = 5;

function tryStep(
  body: Body,
  x: number,
  y: number,
  leap: boolean,
  view: ZoneView,
  config: MoveConfig,
): Body {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const wasCenter = [Math.floor(body.x), Math.floor(body.y)] as const;
  const crossing = cx !== wasCenter[0] || cy !== wasCenter[1];
  const height = bodyHeight(config);
  const step = config.maxStepUpHalf;

  // Ladders (v0.2 spec, 6.2). A body in a ladder cell stands at the foot of
  // the ladder's run. Stepping out of it, any floor up to the top of the run
  // is one step away. Stepping onto a ladder from higher up goes down to its
  // foot. Neither way needs Leap or costs a landing pause.
  const own = crossing ? ladderRun(view, wasCenter[0], wasCenter[1], Math.floor(body.h / 2)) : null;
  const up = own ? Math.max(step, 2 * own.top + 2 + step - body.h) : step;
  let column = readColumn(view, cx, cy, body.h, config);
  let climbed = false;
  if (own && column.kind !== "surface") {
    // A plain step comes first, so walking off the foot of a ladder stays a walk.
    const high = readColumn(view, cx, cy, body.h, config, up);
    if (high.kind === "surface" && high.h > body.h + step) {
      column = high;
      climbed = true;
    }
  }
  if (crossing && !climbed) {
    const under =
      ladderRun(view, cx, cy, Math.floor((body.h - 1) / 2)) ??
      ladderRun(view, cx, cy, Math.floor((body.h - 1 - step) / 2));
    const foot = under ? 2 * under.bottom : body.h;
    if (foot < body.h && !solidBetween(view, cx, cy, foot, foot + height)) {
      column = { kind: "surface", h: foot };
      climbed = true;
    }
  }
  if (column.kind === "wall") return body;

  if (column.kind === "void") {
    // Edge guard: nobody walks off the island by accident.
    if (!leap) return body;
    return { ...body, x, y, fallMs: config.respawnSec * 1000 };
  }

  const drop = body.h - column.h;
  const deep = !climbed && drop > config.maxHopDownHalf;
  if (deep && !leap) return body;

  // The center column decides the height. Columns the body only leans over are
  // ignored unless something in them is in the way. Columns it was already
  // leaning over never stop it (the ledge it is hopping down from, for one),
  // so a body can always move away from whatever it touches.
  // On a ladder only the place it arrives at has to be clear.
  const from = column.h + step;
  const to = (climbed ? column.h : Math.max(body.h, column.h)) + height;
  const before = sideColumns(body.x, body.y, config);
  for (const [sx, sy] of sideColumns(x, y, config)) {
    if (sx === wasCenter[0] && sy === wasCenter[1]) continue;
    if (before.some(([bx, by]) => bx === sx && by === sy)) continue;
    if (solidBetween(view, sx, sy, from, to)) return body;
  }

  let pauseMs = body.pauseMs;
  if (climbed) pauseMs = body.pauseMs;
  else if (deep) pauseMs = Math.max(pauseMs, config.leapLandingPauseSec * 1000);
  else if (drop > config.softLandingHalf)
    pauseMs = Math.max(pauseMs, config.landingPauseSec * 1000);
  return { ...body, x, y, h: column.h, pauseMs };
}

/**
 * Advances a body by one input. Moves are resolved on x, then on y, so a body
 * slides along walls.
 */
export function stepMovement(
  body: Body,
  input: MoveInput,
  view: ZoneView,
  config: MoveConfig,
): Body {
  let dtMs = Math.min(Math.max(input.dtMs, 0), config.maxInputDtMs);

  if (body.fallMs > 0) {
    const fallMs = body.fallMs - dtMs;
    // Forgiving: back at spawn with everything, nothing lost.
    if (fallMs <= 0) return bodyAt(view.spawn.x, view.spawn.y, view.spawn.h);
    return { ...body, fallMs };
  }

  // A moving belt underfoot carries the body, never over an edge (v0.5, 6.2).
  let next = carried(body, dtMs, view, config);
  if ((next.dodgeCooldownMs ?? 0) > 0) {
    const left = Math.max(0, (next.dodgeCooldownMs ?? 0) - dtMs);
    next = withCooldown(next, left);
  }
  if (next.pauseMs > 0) {
    const spent = Math.min(next.pauseMs, dtMs);
    next = { ...next, pauseMs: next.pauseMs - spent };
    dtMs -= spent;
  }
  // A dodge starts on a pressed input with a way to go, once the last one has cooled.
  const ready = (next.dodgeCooldownMs ?? 0) <= 0 && !dodging(next);
  if (input.dodge === true && ready && dtMs > 0 && (input.dx !== 0 || input.dy !== 0)) {
    const length = Math.hypot(input.dx, input.dy);
    next = {
      ...next,
      dodge: { ms: config.dodge.sec * 1000, dx: input.dx / length, dy: input.dy / length },
      dodgeCooldownMs: config.dodge.cooldownSec * 1000,
    };
  }
  if (next.dodge && next.dodge.ms > 0 && dtMs > 0) {
    const { dx, dy, ms } = next.dodge;
    const spent = Math.min(ms, dtMs);
    const distance = (config.dodge.distance * spent) / (config.dodge.sec * 1000);
    // A roll stops at an edge rather than going over it.
    if (dx !== 0) next = tryMove(next, next.x + dx * distance, next.y, false, view, config);
    if (dy !== 0) next = tryMove(next, next.x, next.y + dy * distance, false, view, config);
    next = withDodge(next, ms - spent, dx, dy);
    dtMs -= spent;
  }
  if (next.glide && dtMs > 0) return glideOn(next, next.glide, dtMs, config);
  if (next.slide && dtMs > 0) return slideOn(next, next.slide, dtMs, view, config);
  if (dtMs <= 0 || (input.dx === 0 && input.dy === 0)) return next;
  // A step on ice starts a slide the way the larger part of the input points, x first.
  if (!dodging(next) && config.iceGrip !== true && onIce(next, view)) {
    const way: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 } =
      input.dx !== 0 ? { dx: input.dx, dy: 0 } : { dx: 0, dy: input.dy };
    const centered =
      way.dx !== 0
        ? { ...next, y: Math.floor(next.y) + 0.5 }
        : { ...next, x: Math.floor(next.x) + 0.5 };
    if (standsAt(centered, view, config)) {
      return slideOn({ ...centered, slide: way }, way, dtMs, view, config);
    }
  }

  const diagonal = input.dx !== 0 && input.dy !== 0;
  const distance = (config.moveSpeed * dtMs) / 1000 / (diagonal ? Math.SQRT2 : 1);

  if (input.dx !== 0) {
    next = tryMove(next, next.x + input.dx * distance, next.y, input.leap, view, config);
    if (next.fallMs > 0) return next;
  }
  if (input.dy !== 0) {
    next = tryMove(next, next.x, next.y + input.dy * distance, input.leap, view, config);
  }
  // Stopped at an edge by the guard: with a cloak, glide over the gap instead (D-195).
  const glides = config.glideTiles > 0 || config.glideDrop > 0;
  if (!input.leap && !dodging(next) && glides && next.fallMs <= 0) {
    const glide = glideFrom(next, input, view, config);
    if (glide) return glideOn({ ...glide.body, glide: glide.way }, glide.way, dtMs, config);
  }
  return next;
}

/**
 * A glide off the edge the input points over (x first, as a slide): the cell
 * ahead must be the void, and within `glideTiles` past the edge a cell with
 * ground no higher than the body, and no deeper than a hop and a layer. A
 * glider held reaches `glideDrop` tiles for each layer the ground lies lower,
 * at any depth (D-197). The glide lands on the first ground past the gap.
 * Nothing solid may stand in the way.
 */
function glideFrom(
  body: Body,
  input: MoveInput,
  view: ZoneView,
  config: MoveConfig,
): { body: Body; way: NonNullable<Body["glide"]> } | undefined {
  const dx: -1 | 0 | 1 = input.dx !== 0 ? input.dx : 0;
  const dy: -1 | 0 | 1 = input.dx !== 0 ? 0 : input.dy;
  if (dx === 0 && dy === 0) return undefined;
  const cx = Math.floor(body.x);
  const cy = Math.floor(body.y);
  // Only from close to the edge, so a glide starts where the body meets it.
  const along = dx !== 0 ? body.x - cx : body.y - cy;
  const toEdge = (dx || dy) > 0 ? 1 - along : along;
  if (toEdge > 0.45) return undefined;
  if (readColumn(view, cx + dx, cy + dy, body.h, config).kind !== "void") return undefined;
  const deepest = config.maxHopDownHalf + 2;
  // A glider reaches farther the deeper it drops (D-197): `glideDrop` tiles a layer.
  const farthest = Math.max(config.glideTiles, config.glideDrop * Math.ceil(body.h / 2));
  for (let k = 2; k <= farthest + 1; k++) {
    const column = readColumn(view, cx + dx * k, cy + dy * k, body.h, config, 0);
    if (column.kind === "wall") return undefined;
    if (column.kind === "void") continue;
    const drop = body.h - column.h;
    const cloaked = k - 1 <= config.glideTiles && drop <= deepest;
    const held = drop >= 0 && k - 1 <= config.glideDrop * Math.max(1, Math.floor(drop / 2));
    if (!cloaked && !held) return undefined;
    const start =
      dx !== 0
        ? { ...body, y: Math.floor(body.y) + 0.5 }
        : { ...body, x: Math.floor(body.x) + 0.5 };
    const left =
      dx !== 0 ? Math.abs(cx + dx * k + 0.5 - start.x) : Math.abs(cy + dy * k + 0.5 - start.y);
    return { body: start, way: { dx, dy, left, land: column.h } };
  }
  return undefined;
}

/** Glides a body for `dtMs`, landing at the cell it aimed for (D-195). */
function glideOn(
  body: Body,
  way: NonNullable<Body["glide"]>,
  dtMs: number,
  config: MoveConfig,
): Body {
  const far = Math.min(way.left, (config.glideSpeed * dtMs) / 1000);
  const moved = { ...body, x: body.x + way.dx * far, y: body.y + way.dy * far };
  const left = way.left - far;
  if (left > 1e-9) return { ...moved, glide: { ...way, left } };
  const { glide, ...landed } = moved;
  void glide;
  return { ...landed, h: way.land };
}

/**
 * A body shoved `tiles` along a way (a creature's push, D-195): it walks as
 * far as fits, a little at a time, and the edge guard stops it at an edge.
 */
export function shoveBody(
  body: Body,
  dx: number,
  dy: number,
  tiles: number,
  view: ZoneView,
  config: MoveConfig,
): Body {
  const steps = Math.max(1, Math.ceil(tiles / SHOVE_STEP));
  const each = tiles / steps;
  let next = body;
  for (let i = 0; i < steps; i++) {
    const moved = tryMove(next, next.x + dx * each, next.y + dy * each, false, view, config);
    if (moved === next) break;
    next = moved;
  }
  return next;
}

/** A shove goes this far a step, so it never jumps a gap or a wall. */
const SHOVE_STEP = 0.1;

/** True when the body stands on the top of a slippery block. */
export function onIce(body: Body, view: ZoneView): boolean {
  if (body.h % 2 !== 0 || body.h <= 0 || !view.slippery) return false;
  return view.slippery(Math.floor(body.x), Math.floor(body.y), body.h / 2 - 1);
}

/**
 * Slides a body for `dtMs` (D-187). Each time it reaches a cell's middle it
 * stops there when the cell is not ice or the next cell cannot be walked into
 * at the same height; otherwise it goes on. It never goes over an edge.
 */
function slideOn(
  body: Body,
  way: { readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1 },
  dtMs: number,
  view: ZoneView,
  config: MoveConfig,
): Body {
  let left = (config.slideSpeed * dtMs) / 1000;
  let next: Body = body;
  for (let guard = 0; left > 1e-9 && guard < 64; guard++) {
    const along = way.dx !== 0 ? next.x : next.y;
    const sign = way.dx !== 0 ? way.dx : way.dy;
    const cell = Math.floor(along);
    const middle = cell + 0.5;
    const toMiddle = (middle - along) * sign;
    if (toMiddle > 1e-9) {
      // Not yet at this cell's middle: go to it.
      const step = Math.min(left, toMiddle);
      const moved = slideStep(next, way, step, view, config);
      if (moved === next) return withoutSlide(next);
      next = moved;
      left -= step;
      continue;
    }
    // At the middle: stop off the ice, or when the next cell cannot be entered.
    const cx = Math.floor(next.x);
    const cy = Math.floor(next.y);
    if (!onIce(next, view)) return withoutSlide(next);
    const ahead = walkInto(view, cx + way.dx, cy + way.dy, next.h, config);
    if (ahead !== next.h || view.blockedByEntity(cx + way.dx, cy + way.dy, next.h / 2)) {
      return withoutSlide(next);
    }
    const step = Math.min(left, 1 - Math.max(0, -toMiddle));
    const moved = slideStep(next, way, step, view, config);
    if (moved === next) return withoutSlide(next);
    next = moved;
    left -= step;
  }
  return next;
}

function slideStep(
  body: Body,
  way: { readonly dx: number; readonly dy: number },
  distance: number,
  view: ZoneView,
  config: MoveConfig,
): Body {
  const moved = tryMove(
    body,
    body.x + way.dx * distance,
    body.y + way.dy * distance,
    false,
    view,
    config,
  );
  return moved.h === body.h ? moved : body;
}

function withoutSlide(body: Body): Body {
  const { slide, ...rest } = body;
  void slide;
  return rest;
}

/** A body standing on a moving belt, moved along it for `dtMs`. */
function carried(body: Body, dtMs: number, view: ZoneView, config: MoveConfig): Body {
  if (dtMs <= 0 || body.h % 2 !== 0) return body;
  const belt = view.belt(Math.floor(body.x), Math.floor(body.y), body.h / 2);
  if (!belt) return body;
  const far = (config.beltSpeed * dtMs) / 1000;
  let next = body;
  if (belt.dx !== 0) next = tryMove(next, next.x + belt.dx * far, next.y, false, view, config);
  if (belt.dy !== 0) next = tryMove(next, next.x, next.y + belt.dy * far, false, view, config);
  return next;
}

function withCooldown(body: Body, ms: number): Body {
  if (ms > 0) return { ...body, dodgeCooldownMs: ms };
  const { dodgeCooldownMs, ...rest } = body;
  void dodgeCooldownMs;
  return rest;
}

function withDodge(body: Body, ms: number, dx: number, dy: number): Body {
  if (ms > 0) return { ...body, dodge: { ms, dx, dy } };
  const { dodge, ...rest } = body;
  void dodge;
  return rest;
}

/**
 * Re-seats a body after the world changed under it (the block it stood on was
 * removed). It drops to whatever is below, however far, or falls into the
 * void, the same as if Leap were held.
 */
export function settleBody(body: Body, view: ZoneView, config: MoveConfig): Body {
  if (body.fallMs > 0) return body;
  const column = readColumn(view, Math.floor(body.x), Math.floor(body.y), body.h, config);
  if (column.kind === "wall") return body;
  if (column.kind === "void") return { ...body, fallMs: config.respawnSec * 1000 };
  if (column.h === body.h) return body;

  const drop = body.h - column.h;
  let pauseMs = body.pauseMs;
  if (drop > config.maxHopDownHalf) {
    pauseMs = Math.max(pauseMs, config.leapLandingPauseSec * 1000);
  } else if (drop > config.softLandingHalf) {
    pauseMs = Math.max(pauseMs, config.landingPauseSec * 1000);
  }
  return { ...body, h: column.h, pauseMs };
}

/** True when a body can stand exactly where it is: ground under its feet and room for all of it. */
export function standsAt(body: Body, view: ZoneView, config: MoveConfig): boolean {
  const column = readColumn(view, Math.floor(body.x), Math.floor(body.y), body.h, config);
  return column.kind === "surface" && column.h === body.h;
}

/**
 * True when a cell is close enough to break, place or use
 * (docs/20-milestone-v0.1-spec.md, 6.3). Measured from the body's center to
 * the cell's center on the ground plane, with half a tile of grace, and within
 * `reach` layers of the feet. No line of sight is needed.
 */
export function inReach(
  body: Pick<Body, "x" | "y" | "h">,
  x: number,
  y: number,
  z: number,
  config: Pick<MoveConfig, "reach">,
): boolean {
  const flat = Math.hypot(body.x - (x + 0.5), body.y - (y + 0.5));
  const feetLayer = Math.floor(body.h / 2);
  return flat <= config.reach + 0.5 && Math.abs(z - feetLayer) <= config.reach;
}

/** True when a body's box overlaps a cell's column and its height span overlaps the cell. */
export function bodyOverlapsCell(
  body: Pick<Body, "x" | "y" | "h">,
  x: number,
  y: number,
  z: number,
  config: Pick<MoveConfig, "bodyHalfWidth" | "bodyBack" | "bodyFront" | "headroomCells">,
): boolean {
  const half = config.bodyHalfWidth;
  const overlapsColumn =
    body.x + half > x + EDGE &&
    body.x - half < x + 1 - EDGE &&
    body.y + config.bodyFront > y + EDGE &&
    body.y - config.bodyBack < y + 1 - EDGE;
  return overlapsColumn && 2 * z < body.h + config.headroomCells * 2 && 2 * z + 2 > body.h;
}
