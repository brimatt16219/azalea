import type { AspectDef } from "./schema";

/**
 * The research puzzle of the Field Journal (docs/28-milestone-v0.7-spec.md,
 * 4 and 5.6, D-236). Pure, as `traceBeam`: the validator proves every entry
 * can be solved, the sim checks a layout before it spends a point, and the
 * client draws the board and lights a join as it is made.
 *
 * A puzzle is a hex grid of `radius` (axial cells q, r with
 * max(|q|, |r|, |q + r|) <= radius), its ends on the rim and a few blocked
 * hexes. A layout puts one aspect on each of some free hexes; it is right
 * when every end is joined to every other through hexes side by side whose
 * aspects are linked (one a parent of the other).
 */

export interface Hex {
  readonly q: number;
  readonly r: number;
}

export interface PuzzleEnd extends Hex {
  readonly aspect: string;
}

export type Placement = PuzzleEnd;

export interface Puzzle {
  readonly entry: string;
  readonly radius: number;
  readonly ends: readonly PuzzleEnd[];
  readonly blocked: readonly Hex[];
}

export interface PuzzleRules {
  readonly radius: number;
  readonly blocked: number;
}

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export const hexKey = (hex: Hex): string => `${hex.q},${hex.r}`;

/** Steps between two hexes. */
export function hexDistance(a: Hex, b: Hex): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}

export const insideGrid = (hex: Hex, radius: number): boolean =>
  hexDistance(hex, { q: 0, r: 0 }) <= radius;

export function hexNeighbors(hex: Hex): Hex[] {
  return SIDES.map(([dq, dr]) => ({ q: hex.q + dq, r: hex.r + dr }));
}

/** Every hex of a grid, row by row. */
export function gridHexes(radius: number): Hex[] {
  const all: Hex[] = [];
  for (let r = -radius; r <= radius; r++) {
    for (let q = -radius; q <= radius; q++) {
      if (insideGrid({ q, r }, radius)) all.push({ q, r });
    }
  }
  return all;
}

/** The rim of a grid, in order round it, starting east. */
export function rimHexes(radius: number): Hex[] {
  if (radius === 0) return [{ q: 0, r: 0 }];
  const ring: Hex[] = [];
  // Start at the corner south-west of the middle, then walk each of the six sides.
  let hex: Hex = { q: -radius, r: radius };
  for (const [dq, dr] of SIDES) {
    for (let i = 0; i < radius; i++) {
      ring.push(hex);
      hex = { q: hex.q + dq, r: hex.r + dr };
    }
  }
  return ring;
}

/** Two aspects are linked when one is a parent of the other. */
export function linkedIn(aspects: ReadonlyMap<string, AspectDef>) {
  return (a: string, b: string): boolean => {
    const pa = aspects.get(a)?.parents ?? [];
    const pb = aspects.get(b)?.parents ?? [];
    return (pa as readonly string[]).includes(b) || (pb as readonly string[]).includes(a);
  };
}

/**
 * True when a layout solves a puzzle: every placement on a free hex of the
 * grid with a known aspect, at most one a hex, and every end joined to the
 * first through linked neighbours.
 */
export function checkPuzzle(
  puzzle: Puzzle,
  placements: readonly Placement[],
  aspects: ReadonlyMap<string, AspectDef>,
): boolean {
  const linked = linkedIn(aspects);
  const taken = new Map<string, string>();
  for (const end of puzzle.ends) taken.set(hexKey(end), end.aspect);
  const blocked = new Set(puzzle.blocked.map(hexKey));
  for (const one of placements) {
    const key = hexKey(one);
    if (!insideGrid(one, puzzle.radius) || blocked.has(key) || taken.has(key)) return false;
    if (!aspects.has(one.aspect)) return false;
    taken.set(key, one.aspect);
  }
  const first = puzzle.ends[0];
  if (!first) return false;
  const seen = new Set([hexKey(first)]);
  const queue: Hex[] = [first];
  while (queue.length > 0) {
    const hex = queue.shift() as Hex;
    const aspect = taken.get(hexKey(hex)) as string;
    for (const next of hexNeighbors(hex)) {
      const key = hexKey(next);
      const there = taken.get(key);
      if (there === undefined || seen.has(key) || !linked(aspect, there)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return puzzle.ends.every((end) => seen.has(hexKey(end)));
}

/** A number from a text, the same each time. */
export function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A small seeded generator (mulberry32): the puzzle never rolls the world's dice. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Steps between every two aspects along links (unreachable: Infinity). */
function aspectDistances(aspects: ReadonlyMap<string, AspectDef>) {
  const linked = linkedIn(aspects);
  const ids = [...aspects.keys()];
  const dist = new Map<string, Map<string, number>>();
  for (const from of ids) {
    const row = new Map<string, number>([[from, 0]]);
    const queue = [from];
    while (queue.length > 0) {
      const at = queue.shift() as string;
      for (const next of ids) {
        if (row.has(next) || !linked(at, next)) continue;
        row.set(next, (row.get(at) ?? 0) + 1);
        queue.push(next);
      }
    }
    dist.set(from, row);
  }
  return (a: string, b: string) => dist.get(a)?.get(b) ?? Infinity;
}

/**
 * A layout that solves a puzzle, or undefined when none was found. Joins
 * each end in turn to what is joined already, by the shortest path of linked
 * aspects over free hexes (an iterative deepening search, bounded by the
 * hexes and the links still to cross).
 */
export function solvePuzzle(
  puzzle: Puzzle,
  aspects: ReadonlyMap<string, AspectDef>,
): Placement[] | undefined {
  const linked = linkedIn(aspects);
  const far = aspectDistances(aspects);
  const ids = [...aspects.keys()];
  const blocked = new Set(puzzle.blocked.map(hexKey));
  const taken = new Map<string, PuzzleEnd>();
  const [first, ...rest] = puzzle.ends;
  if (!first) return undefined;
  const placed: Placement[] = [];
  const joined: PuzzleEnd[] = [first];
  for (const end of puzzle.ends) taken.set(hexKey(end), end);
  const free = (hex: Hex) =>
    insideGrid(hex, puzzle.radius) && !blocked.has(hexKey(hex)) && !taken.has(hexKey(hex));
  for (const end of rest) {
    const path = joinOne(end, joined, free, linked, far, ids, puzzle.radius);
    if (!path) return undefined;
    for (const one of path) {
      taken.set(hexKey(one), one);
      placed.push(one);
      joined.push(one);
    }
    joined.push(end);
  }
  return placed;
}

function joinOne(
  from: PuzzleEnd,
  joined: readonly PuzzleEnd[],
  free: (hex: Hex) => boolean,
  linked: (a: string, b: string) => boolean,
  far: (a: string, b: string) => number,
  ids: readonly string[],
  radius: number,
): Placement[] | undefined {
  // Already beside something it links to.
  for (const target of joined) {
    if (hexDistance(from, target) === 1 && linked(from.aspect, target.aspect)) return [];
  }
  const most = 4 * radius * 2;
  // How many more hexes at least a path from here needs.
  const needed = (hex: Hex, aspect: string): number => {
    let best = Infinity;
    for (const target of joined) {
      const steps = Math.max(hexDistance(hex, target) - 1, far(aspect, target.aspect) - 1);
      if (steps < best) best = steps;
    }
    return best;
  };
  for (let limit = 1; limit <= most; limit++) {
    const path: Placement[] = [];
    const used = new Set<string>();
    const dead = new Set<string>();
    const walk = (at: PuzzleEnd, left: number): boolean => {
      for (const target of joined) {
        if (path.length > 0 && hexDistance(at, target) === 1 && linked(at.aspect, target.aspect))
          return true;
      }
      if (left === 0) return false;
      const key = `${hexKey(at)}:${at.aspect}:${left}`;
      if (dead.has(key)) return false;
      for (const next of hexNeighbors(at)) {
        const nextKey = hexKey(next);
        if (!free(next) || used.has(nextKey)) continue;
        for (const aspect of ids) {
          if (!linked(at.aspect, aspect)) continue;
          if (needed(next, aspect) > left - 1) continue;
          const step = { ...next, aspect };
          path.push(step);
          used.add(nextKey);
          if (walk(step, left - 1)) return true;
          path.pop();
          used.delete(nextKey);
        }
      }
      dead.add(key);
      return false;
    };
    if (walk(from, limit)) return path;
  }
  return undefined;
}

/**
 * The puzzle of an entry for a character (5.6): the same every time for that
 * entry and character, so it never rerolls. Its ends sit spread round the
 * rim, its blocked hexes inside. A layout that misses is drawn again (up to
 * 16 times), and with nothing that can be solved the blocked hexes go, so
 * every puzzle made has a solution.
 */
export function makePuzzle(
  entry: { readonly id: string; readonly ends: readonly string[] },
  character: string,
  aspects: ReadonlyMap<string, AspectDef>,
  rules: PuzzleRules,
): Puzzle {
  const random = seeded(hashOf(`${entry.id}|${character}`));
  const rim = rimHexes(rules.radius);
  const inside = gridHexes(rules.radius).filter(
    (hex) => hexDistance(hex, { q: 0, r: 0 }) < rules.radius,
  );
  let last: Puzzle | undefined;
  for (let attempt = 0; attempt < 16; attempt++) {
    const start = Math.floor(random() * rim.length);
    const ends = entry.ends.map((aspect, i) => {
      const at = rim[(start + Math.floor((i * rim.length) / entry.ends.length)) % rim.length];
      return { q: at?.q ?? 0, r: at?.r ?? 0, aspect };
    });
    const pool = [...inside];
    const blocked: Hex[] = [];
    while (blocked.length < rules.blocked && pool.length > 0) {
      const [hex] = pool.splice(Math.floor(random() * pool.length), 1);
      if (hex) blocked.push(hex);
    }
    const puzzle: Puzzle = { entry: entry.id, radius: rules.radius, ends, blocked };
    last = puzzle;
    if (solvePuzzle(puzzle, aspects)) return puzzle;
  }
  return { ...(last as Puzzle), blocked: [] };
}
