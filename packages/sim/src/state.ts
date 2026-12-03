/** Bumped when the saved shape changes. Migrations live in packages/host/src/migrations. */
export const SAVE_VERSION = 1;

/**
 * Runtime state of one world. This is the M0 skeleton: the fields from
 * docs/03-data-model.md (calendar, weather, flags, quests, zones) are added
 * by the milestones that introduce them.
 */
export interface WorldState {
  readonly saveVersion: number;
  readonly seed: number;
  /** State of the seeded generator, so randomness resumes exactly after a save. */
  readonly rngState: number;
  readonly time: { readonly tick: number };
}

export function createWorldState(seed: number): WorldState {
  const s = seed >>> 0;
  return { saveVersion: SAVE_VERSION, seed: s, rngState: s, time: { tick: 0 } };
}
