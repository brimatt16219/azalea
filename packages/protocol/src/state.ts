/**
 * The small enums the synced state sends as numbers
 * (docs/20-milestone-v0.1-spec.md, 7.3). The number on the wire is the place
 * in the list, so only ever add to the end.
 */

/** Which way a character looks. Right is drawn as left mirrored (docs/12-art-direction.md). */
export const FACINGS = ["down", "up", "left", "right"] as const;
export type Facing = (typeof FACINGS)[number];

/** What a character is doing, as far as other players can see. */
export const PLAYER_ACTIONS = ["idle", "walk", "tool", "falling", "sleep", "sit"] as const;
export type PlayerAction = (typeof PLAYER_ACTIONS)[number];

/**
 * What a creature is doing: standing, moving, or winding up an attack (v0.4),
 * or hidden in a cap where nothing can see or hit it (v0.5, D-182).
 */
export const CREATURE_ACTIONS = ["idle", "walk", "windup", "dizzy", "hidden"] as const;
export type CreatureAction = (typeof CREATURE_ACTIONS)[number];

/** Where a character's fishing line is, as friends see it: none, waiting, bite or reeling (v0.3). */
export const FISHING_STATES = ["none", "waiting", "bite", "reeling"] as const;
export type FishingStateName = (typeof FISHING_STATES)[number];

/** Cells a line can be cast to on either axis: a zone's bounds sit well inside this. */
const LINE_SPAN = 1024;
const LINE_OFFSET = LINE_SPAN / 2;

/**
 * A character's line packed into one number for the synced state, so a
 * friend sees the bobber at little cost: 0 for none, otherwise the state and
 * the cell it floats over.
 */
export function lineCode(state: FishingStateName, x: number, y: number): number {
  const index = FISHING_STATES.indexOf(state);
  if (index <= 0) return 0;
  return index + FISHING_STATES.length * (x + LINE_OFFSET + LINE_SPAN * (y + LINE_OFFSET));
}

/** The line a `lineCode` names, or null for none. */
export function lineOf(code: number): { state: FishingStateName; x: number; y: number } | null {
  const state = FISHING_STATES[code % FISHING_STATES.length];
  if (!state || state === "none") return null;
  const cell = Math.floor(code / FISHING_STATES.length);
  return {
    state,
    x: (cell % LINE_SPAN) - LINE_OFFSET,
    y: Math.floor(cell / LINE_SPAN) - LINE_OFFSET,
  };
}

/** The number sent for a facing or an action. */
export function codeOf<T extends string>(list: readonly T[], value: T): number {
  return Math.max(0, list.indexOf(value));
}

/** The facing or action a number stands for. Unknown numbers read as the first entry. */
export function fromCode<T extends string>(list: readonly [T, ...T[]], code: number): T {
  return list[code] ?? list[0];
}
