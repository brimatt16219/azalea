/**
 * Engine particles (D-064): the small and screen-wide effects, moved by the
 * client with a few Dotquill sprites. Drawing only, and all of it is a plain
 * function of time, so nothing here keeps state or rolls dice.
 */

/** The part of the world on screen, in world pixels. */
export interface View {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const RAIN = {
  /** Drops on a 320x180 view. A bigger view gets more, so the rain is as thick everywhere. */
  per320x180: 110,
  /** How far a drop leans for each pixel it falls: the same lean as its sprite. */
  slant: -0.25,
  /** Pixels a second, slowest and fastest. */
  speed: [170, 250],
  /** A drop is this tall, so it starts and ends off screen. */
  margin: 8,
  /** Splashes on a 320x180 view, and how long each spot waits before the next one. */
  splashesPer320x180: 10,
  splashEveryMs: 620,
} as const;

/** A steady number from 0 to 1 for a pair of whole numbers. */
export function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const mod = (value: number, by: number) => ((value % by) + by) % by;

/** How many of something a view holds, when a 320x180 view holds `per320x180`. Half on the low setting. */
export function countFor(view: View, per320x180: number, low: boolean): number {
  const share = (view.width * view.height) / (320 * 180);
  return Math.max(1, Math.round(per320x180 * share * (low ? 0.5 : 1)));
}

/**
 * Where raindrop `i` is at a moment. Each drop falls on its own line through
 * the world, so the rain stays put when the camera moves, and wraps around
 * the view so the same few sprites rain forever.
 */
export function rainDrop(i: number, timeMs: number, view: View): { px: number; py: number } {
  const [slow, fast] = RAIN.speed;
  const speed = slow + (fast - slow) * hash01(i, 1);
  const spanX = view.width + 2 * RAIN.margin;
  const spanY = view.height + 2 * RAIN.margin;
  const fallen = hash01(i, 2) * spanY + (speed * timeMs) / 1000;
  const across = hash01(i, 3) * spanX + RAIN.slant * fallen;
  return {
    px: Math.round(view.left - RAIN.margin + mod(across - view.left, spanX)),
    py: Math.round(view.top - RAIN.margin + mod(fallen - view.top, spanY)),
  };
}

/**
 * Splash spot `i` at a moment: where it is this time around, how long ago it
 * landed, and which time around it is (the scene looks up the ground once a
 * turn). A spot moves each turn.
 */
export function rainSplash(
  i: number,
  timeMs: number,
  view: View,
): { px: number; py: number; ageMs: number; turn: number } {
  const shifted = timeMs + hash01(i, 4) * RAIN.splashEveryMs;
  const turn = Math.floor(shifted / RAIN.splashEveryMs);
  return {
    px: Math.round(view.left + hash01(i, turn * 2 + 5) * view.width),
    py: Math.round(view.top + hash01(i, turn * 2 + 6) * view.height),
    ageMs: shifted - turn * RAIN.splashEveryMs,
    turn,
  };
}

export const GLINTS = {
  count: 5,
  /** Pixels a second at the start. They slow to a stop as they fade. */
  speed: [26, 44],
  /** How long a glint flies, the same as its three frames. */
  lifeMs: 360,
} as const;

/**
 * The glints that fly out when something is picked up: a fan, mostly upward,
 * a little different for each pickup. Velocities in pixels a second.
 */
export function glintBurst(seed: number): { vx: number; vy: number }[] {
  const [slow, fast] = GLINTS.speed;
  return Array.from({ length: GLINTS.count }, (_, i) => {
    // From up and to the left around to up and to the right, with a wobble.
    const share = (i + 0.5) / GLINTS.count + (hash01(seed, i) - 0.5) * 0.12;
    const angle = Math.PI * (1.1 + 0.8 * share);
    const speed = slow + (fast - slow) * hash01(seed, i + 16);
    return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  });
}

export const CALLING_RING = {
  /** Glints in one ring, all the way round. */
  count: 12,
  /** How much faster a ring rises than it spreads: the ring leans up off the ground. */
  lift: 0.6,
} as const;

/**
 * A ring of glints for a calling's moment (v0.7, 10.3 and 10.4): a calling
 * taken up or at rank 10, a rank reached, a capstone used. It stands in for
 * the set pieces `fx.calling_awaken` and `fx.capstone_burst` until they are
 * baked (D-246). All the way round, leaning up, a little different each time.
 */
export function callingRing(seed: number, speed: number): { vx: number; vy: number }[] {
  return Array.from({ length: CALLING_RING.count }, (_, i) => {
    const angle = ((i + hash01(seed, i) * 0.4) / CALLING_RING.count) * Math.PI * 2;
    const vx = Math.cos(angle) * speed;
    // Squashed into the view's ground plane, then lifted.
    const vy = Math.sin(angle) * speed * 0.5 - speed * CALLING_RING.lift;
    return { vx, vy };
  });
}

/** How far a glint has gone after a while: fast at first, still at the end of its life. */
export function glintTravel(ageMs: number): number {
  const u = Math.min(1, Math.max(0, ageMs / GLINTS.lifeMs));
  return (GLINTS.lifeMs / 1000) * (u - (u * u) / 2);
}

export const DRIFT = {
  /** Pieces on a 320x180 view: a few, never a crowd. */
  per320x180: 4,
  /** Pixels a second, slowest and fastest, on a calm day. */
  speed: [9, 16],
  /** How far a piece bobs to each side of its line, and how long one bob takes. */
  wobblePx: 4,
  wobbleMs: [2600, 4400],
  /** A piece is this big, so it comes and goes off screen. */
  margin: 8,
  /** The drift pieces, after the drift table: twig, leaf, fiber, pebble, seed, petal. */
  sprites: [
    "fx.drift_twig",
    "fx.drift_leaf",
    "fx.drift_fiber",
    "fx.drift_pebble",
    "fx.drift_seed",
    "fx.drift_petal",
  ],
} as const;

/** The way the drift moves for each edge it comes from: north, east, south, west. */
const FROM_EDGE = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
] as const;

/**
 * Where drift piece `i` is at a moment (11.4). The pieces come in from the
 * edge the current comes from (`weather.current`) and float across to the
 * other side, bobbing a little, and wrap around the view like the rain.
 * `faster` is the windy day's factor.
 */
export function driftPiece(
  i: number,
  timeMs: number,
  view: View,
  current: number,
  faster = 1,
): { px: number; py: number; sprite: string } {
  const [dx, dy] = FROM_EDGE[mod(Math.round(current), 4)] ?? FROM_EDGE[0];
  const [slow, fast] = DRIFT.speed;
  const speed = (slow + (fast - slow) * hash01(i, 11)) * faster;
  const [quick, lazy] = DRIFT.wobbleMs;
  const wobbleMs = quick + (lazy - quick) * hash01(i, 12);
  const wobble = DRIFT.wobblePx * Math.sin((2 * Math.PI * timeMs) / wobbleMs + 6 * hash01(i, 13));
  const spanX = view.width + 2 * DRIFT.margin;
  const spanY = view.height + 2 * DRIFT.margin;
  // Along the current, and across it.
  const along = (speed * timeMs) / 1000;
  const x = hash01(i, 14) * spanX + dx * along + (dx === 0 ? wobble : 0);
  const y = hash01(i, 15) * spanY + dy * along + (dy === 0 ? wobble : 0);
  const sprite =
    DRIFT.sprites[Math.floor(hash01(i, 16) * DRIFT.sprites.length)] ?? DRIFT.sprites[0];
  return {
    px: Math.round(view.left - DRIFT.margin + mod(x - view.left, spanX)),
    py: Math.round(view.top - DRIFT.margin + mod(y - view.top, spanY)),
    sprite,
  };
}

export const SPRAY = {
  /** How often a sprinkler gives a little spray where it can be seen, a different moment for each. */
  everyMs: 9000,
  /** How long a drop flies from the head to the tile it waters. */
  lifeMs: 520,
  /** How high the arc goes above the straight line, in pixels. */
  arcPx: 10,
} as const;

/** The tiles a sprinkler waters, around it on its own layer: its 4 sides, or the 8 around it (6.4). */
export function sprayOffsets(area: "sides" | "square"): { dx: number; dy: number }[] {
  const out: { dx: number; dy: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx === 0 && dy === 0) || (area === "sides" && dx !== 0 && dy !== 0)) continue;
      out.push({ dx, dy });
    }
  }
  return out;
}

/**
 * Where a drop is on its way: `share` of the way along the line from the head
 * to the tile, and `lift` pixels above that line, highest halfway.
 */
export function sprayArc(ageMs: number): { share: number; lift: number } {
  const share = Math.min(1, Math.max(0, ageMs / SPRAY.lifeMs));
  return { share, lift: 4 * SPRAY.arcPx * share * (1 - share) };
}

/** True when the sprinkler with this seed gives its spray between two moments. */
export function sprayDue(seed: number, fromMs: number, toMs: number): boolean {
  const offset = hash01(seed, 9) * SPRAY.everyMs;
  return (
    Math.floor((toMs + offset) / SPRAY.everyMs) > Math.floor((fromMs + offset) / SPRAY.everyMs)
  );
}
