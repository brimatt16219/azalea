import type { BlueprintData } from "@azalea/sim";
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
  /** Keeps a blueprint and gives back its code (v0.6, call 32). */
  saveBlueprint(owner: string, name: string, data: BlueprintData): Promise<string>;
  /** A blueprint by its code, from any world, or null for a code nobody made. */
  loadBlueprint(code: string): Promise<StoredBlueprint | null>;
}

/** A blueprint as it is kept: its name and its cells. */
export interface StoredBlueprint {
  readonly name: string;
  readonly data: BlueprintData;
}

/** Letters a blueprint code is made of: no 0 and O, no 1 and I (call 32). */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** An 8 letter code from a source of random whole numbers below a bound. */
export function blueprintCode(randomBelow: (bound: number) => number): string {
  let code = "";
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomBelow(CODE_ALPHABET.length)];
  return code;
}

/** True for a string shaped like a code. */
export function isBlueprintCode(code: string): boolean {
  return code.length === 8 && [...code].every((letter) => CODE_ALPHABET.includes(letter));
}
