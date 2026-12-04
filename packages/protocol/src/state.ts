/**
 * The small enums the synced state sends as numbers
 * (docs/20-milestone-v0.1-spec.md, 7.3). The number on the wire is the place
 * in the list, so only ever add to the end.
 */

/** Which way a character looks. Right is drawn as left mirrored (docs/12-art-direction.md). */
export const FACINGS = ["down", "up", "left", "right"] as const;
export type Facing = (typeof FACINGS)[number];

/** What a character is doing, as far as other players can see. */
export const PLAYER_ACTIONS = ["idle", "walk", "tool", "falling", "sleep"] as const;
export type PlayerAction = (typeof PLAYER_ACTIONS)[number];

/** The number sent for a facing or an action. */
export function codeOf<T extends string>(list: readonly T[], value: T): number {
  return Math.max(0, list.indexOf(value));
}

/** The facing or action a number stands for. Unknown numbers read as the first entry. */
export function fromCode<T extends string>(list: readonly [T, ...T[]], code: number): T {
  return list[code] ?? list[0];
}
