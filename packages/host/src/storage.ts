import type { ChatLine, SaveDelta, SavedCharacter, WorldSave } from "./save";

/**
 * How a WorldHost loads and saves (docs/20-milestone-v0.1-spec.md, section 8).
 * The server implements this with Postgres, offline worlds with IndexedDB.
 */
export interface Storage {
  /** The world state with all chunks and tile entities of all zones, or null if never saved. */
  loadWorld(worldId: string): Promise<WorldSave | null>;
  /** One transaction: everything in the delta is written, or nothing is (D-046). */
  saveWorld(worldId: string, delta: SaveDelta): Promise<void>;
  /** As it was saved, which may be from an older version. */
  loadCharacter(worldId: string, profileId: string): Promise<SavedCharacter | null>;
  appendChat(worldId: string, line: ChatLine): Promise<void>;
  /** The most recent lines, oldest first. */
  loadChat(worldId: string, limit: number): Promise<ChatLine[]>;
}
