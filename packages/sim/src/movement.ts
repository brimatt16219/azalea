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
}

export interface MoveInput {
  readonly dx: -1 | 0 | 1;
  readonly dy: -1 | 0 | 1;
  /** Held to step off edges on purpose. */
  readonly leap: boolean;
  readonly dtMs: number;
}

export type MoveConfig = Balance["player"] & { readonly maxInputDtMs: number };

export function moveConfig(values: {
  player: Balance["player"];
  net: { maxInputDtMs: number };
}): MoveConfig {
  return { ...values.player, maxInputDtMs: values.net.maxInputDtMs };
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
 * What a body at height `h` finds in a column: a surface it could stand on
 * (the highest walkable top it can step up to, with room above), a wall, or
 * nothing at all.
 */
function readColumn(view: ZoneView, cx: number, cy: number, h: number, config: MoveConfig): Column {
  const height = bodyHeight(config);
  for (let z = ZONE_LAYERS - 1; z >= 0; z--) {
    const top = view.walkableTop(cx, cy, z);
    if (top === null || top > h + config.maxStepUpHalf) continue;
    // The way there must be clear too: from the new floor up to the top of the
    // body, whichever of the old and new heights is higher.
    if (solidBetween(view, cx, cy, top, Math.max(h, top) + height)) return { kind: "wall" };
    return { kind: "surface", h: top };
  }
  // No floor, but something floating at body height still stops the body.
  if (solidBetween(view, cx, cy, h + config.maxStepUpHalf, h + height)) return { kind: "wall" };
  return { kind: "void" };
}

/** The columns the body's square touches at a position, other than its center column. */
function sideColumns(x: number, y: number, config: MoveConfig): [number, number][] {
  const half = config.bodyHalfWidth;
  const centerX = Math.floor(x);
  const centerY = Math.floor(y);
  const columns: [number, number][] = [];
  for (let cy = Math.floor(y - half + EDGE); cy <= Math.floor(y + half - EDGE); cy++) {
    for (let cx = Math.floor(x - half + EDGE); cx <= Math.floor(x + half - EDGE); cx++) {
      if (cx !== centerX || cy !== centerY) columns.push([cx, cy]);
    }
  }
  return columns;
}

/** Tries to put the body at a new position. Returns the body unchanged when it cannot go. */
function tryMove(
  body: Body,
  x: number,
  y: number,
  leap: boolean,
  view: ZoneView,
  config: MoveConfig,
): Body {
  const column = readColumn(view, Math.floor(x), Math.floor(y), body.h, config);
  if (column.kind === "wall") return body;

  if (column.kind === "void") {
    // Edge guard: nobody walks off the island by accident.
    if (!leap) return body;
    return { ...body, x, y, fallMs: config.respawnSec * 1000 };
  }

  const drop = body.h - column.h;
  const deep = drop > config.maxHopDownHalf;
  if (deep && !leap) return body;

  // The center column decides the height. Columns the body only leans over are
  // ignored unless something in them is in the way. Columns it was already
  // leaning over never stop it (the ledge it is hopping down from, for one),
  // so a body can always move away from whatever it touches.
  const height = bodyHeight(config);
  const from = column.h + config.maxStepUpHalf;
  const to = Math.max(body.h, column.h) + height;
  const before = sideColumns(body.x, body.y, config);
  const wasCenter = [Math.floor(body.x), Math.floor(body.y)] as const;
  for (const [cx, cy] of sideColumns(x, y, config)) {
    if (cx === wasCenter[0] && cy === wasCenter[1]) continue;
    if (before.some(([bx, by]) => bx === cx && by === cy)) continue;
    if (solidBetween(view, cx, cy, from, to)) return body;
  }

  let pauseMs = body.pauseMs;
  if (deep) pauseMs = Math.max(pauseMs, config.leapLandingPauseSec * 1000);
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

  let next = body;
  if (next.pauseMs > 0) {
    const spent = Math.min(next.pauseMs, dtMs);
    next = { ...next, pauseMs: next.pauseMs - spent };
    dtMs -= spent;
  }
  if (dtMs <= 0 || (input.dx === 0 && input.dy === 0)) return next;

  const diagonal = input.dx !== 0 && input.dy !== 0;
  const distance = (config.moveSpeed * dtMs) / 1000 / (diagonal ? Math.SQRT2 : 1);

  if (input.dx !== 0) {
    next = tryMove(next, next.x + input.dx * distance, next.y, input.leap, view, config);
    if (next.fallMs > 0) return next;
  }
  if (input.dy !== 0) {
    next = tryMove(next, next.x, next.y + input.dy * distance, input.leap, view, config);
  }
  return next;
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

/** True when a body's square overlaps a cell's column and its height span overlaps the cell. */
export function bodyOverlapsCell(
  body: Pick<Body, "x" | "y" | "h">,
  x: number,
  y: number,
  z: number,
  config: Pick<MoveConfig, "bodyHalfWidth" | "headroomCells">,
): boolean {
  const half = config.bodyHalfWidth;
  const overlapsColumn =
    body.x + half > x + EDGE &&
    body.x - half < x + 1 - EDGE &&
    body.y + half > y + EDGE &&
    body.y - half < y + 1 - EDGE;
  return overlapsColumn && 2 * z < body.h + config.headroomCells * 2 && 2 * z + 2 > body.h;
}
