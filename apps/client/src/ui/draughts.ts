import type { DraughtsMove } from "@azalea/sim";

/**
 * Where a picked piece can go (6.13): each legal move that starts at it, by
 * the cell it ends on. Two ways to the same cell (rare, on a capture) keep
 * the first, as the rules list them.
 */
export function targetsFrom(
  moves: readonly DraughtsMove[],
  from: number,
): Map<number, readonly number[]> {
  const targets = new Map<number, readonly number[]>();
  for (const move of moves) {
    const end = move[move.length - 1];
    if (move[0] !== from || end === undefined || targets.has(end)) continue;
    targets.set(end, move);
  }
  return targets;
}
