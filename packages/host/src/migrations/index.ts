import { SAVE_VERSION, type SavedWorldState, type WorldState } from "../save";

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
  if (state.saveVersion !== SAVE_VERSION) {
    throw new Error(
      `save version ${String((saved as { saveVersion: unknown }).saveVersion)} is not supported`,
    );
  }
  return state;
}
