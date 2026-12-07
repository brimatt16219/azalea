import { balance } from "@azalea/content";
import { CATCH_UP_FLAG, NEW_CHARACTER } from "@azalea/sim";
import {
  NEW_WORLD_REST,
  SAVE_VERSION,
  type CharacterState,
  type SavedCharacter,
  type SavedWorldState,
  type WorldState,
} from "../save";

/**
 * Brings a saved world state up to the current version, one step at a time.
 * Each step is small and tested. A save from a newer version than this code
 * knows is refused rather than guessed at.
 */
export function migrateWorldState(saved: SavedWorldState): WorldState {
  let state: SavedWorldState = saved;
  if (state.saveVersion === 1) {
    // 1 -> 2 (v0.1): zones and pity counts. The home zone is left out on
    // purpose: a world with no chunks gets the starter island when it loads.
    state = { ...state, saveVersion: 2, zones: {}, pity: {} };
  }
  if (state.saveVersion === 2) {
    // 2 -> 3 (v0.2): day 1 of spring at 6:00 under a clear sky, no blooms,
    // and an Almanac with nothing in it yet. An island that was played in
    // v0.1 is not asked to hold its first leaves and logs again: the flag
    // lets the first quest check count what stands on it (rule 5).
    state = {
      ...state,
      saveVersion: 3,
      time: { tick: state.time.tick, day: 1, tickOfDay: 0 },
      weather: { today: "clear", current: 0 },
      daily: {},
      ...NEW_WORLD_REST,
      blooms: 0,
      plots: {},
      flags: saved.saveVersion === 2 ? { [CATCH_UP_FLAG]: true } : {},
      counters: {},
      seen: {},
      quests: {},
    };
  }
  if (state.saveVersion === 3) {
    // 3 -> 4 (v0.3): nothing sold yet today. Characters get their hearts
    // when they load (`migrateCharacter`), and tools stay as they
    // are until modular tools arrive (D-073 allows a reset there).
    state = { ...state, saveVersion: 4, sold: {} };
  }
  if (state.saveVersion === 4) {
    // 4 -> 5 (v0.3 stage D): nobody is owed a payout yet.
    state = { ...state, saveVersion: 5, unpaid: {} };
  }
  if (state.saveVersion === 5) {
    // 5 -> 6 (v0.4 stage A): no requests yet; the first morning draws them.
    // Villagers take their mood when they load (`gameFromSave`), and
    // characters their friendship (`migrateCharacter`).
    state = { ...state, saveVersion: 6, requests: { day: 0, list: [] } };
  }
  if (state.saveVersion !== SAVE_VERSION) {
    throw new Error(
      `save version ${String((saved as { saveVersion: unknown }).saveVersion)} is not supported`,
    );
  }
  return state;
}

/**
 * Tile entities whose id changed, old to new. Applied to every save as it
 * loads, whatever its version, so a world saved before the rename (or one
 * whose chunk was not written since) still has its Azalea.
 */
export const RENAMED_TILE_ENTITIES: Readonly<Record<string, string>> = {
  // v0.2 stage E: the bud becomes the Azalea, which opens a petal per Bloom.
  "te.azalea_bud": "te.azalea",
};

/** A saved tile entity under its current id. */
export function migrateTileEntity<T extends { readonly def: string }>(entity: T): T {
  const renamed = RENAMED_TILE_ENTITIES[entity.def];
  return renamed === undefined ? entity : { ...entity, def: renamed };
}

/**
 * A saved character with everything v0.2 and v0.3 added. One from v0.1
 * starts every skill at level 1, with no bed, nothing claimed and nothing
 * pinned. One from before v0.3 has full hearts and an empty wallet and
 * journal. One from before D-087 loses its energy, and its health, saved at
 * 2 a heart, is counted in today's points.
 */
export function migrateCharacter(saved: SavedCharacter): CharacterState {
  // Lying in a bed is of the moment: it is never part of a saved character.
  const { lying, sitting, fishing, craftGame, placed, aim, statuses, combat, ...fresh } =
    NEW_CHARACTER;
  void lying;
  void sitting;
  void fishing;
  void craftGame;
  void placed;
  void aim;
  void statuses;
  void combat;
  const { energy, maxEnergy, ...rest } = saved;
  void energy;
  if (maxEnergy === undefined || rest.health === undefined) return { ...fresh, ...rest };
  return {
    ...fresh,
    ...rest,
    health: rest.health * (balance.character.hpPerHeart / OLD_HP_PER_HEART),
  };
}

/** Health points in a heart before D-087. */
const OLD_HP_PER_HEART = 2;
