import type { WorldState } from "@azalea/sim";

/**
 * How a WorldHost loads and saves. The server implements this with Postgres,
 * offline worlds with IndexedDB. Chunks, characters and chat are added to this
 * interface by the milestones that need them (docs/02-netcode.md).
 */
export interface Storage {
  /** The saved state of a world, or null if it has never been saved. */
  loadWorld(worldId: string): Promise<WorldState | null>;
  saveWorld(worldId: string, state: WorldState): Promise<void>;
}
