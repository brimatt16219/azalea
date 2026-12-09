import type { BlueprintData } from "@azalea/sim";
import { blueprintCode, type Storage, type StoredBlueprint } from "./storage";
import { chunkKey, type TileEntity } from "@azalea/sim";
import type {
  ChatLine,
  SaveDelta,
  SavedCharacter,
  SavedChunk,
  SavedTileEntity,
  WorldSave,
} from "./save";

// Both are in browsers and in Node; the host's own types name neither.
declare function structuredClone<T>(value: T): T;
declare function btoa(data: string): string;

/**
 * A store of values by key, written a batch at a time, all or nothing. The
 * browser's IndexedDB is one (an offline world, docs/27-milestone-v0.6-spec.md,
 * call 47); `MemoryKv` is one for tests.
 */
export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  /** Every value whose key starts with the prefix. */
  values(prefix: string): Promise<unknown[]>;
  /** One transaction: every put and every delete, or none of them. */
  write(puts: readonly (readonly [string, unknown])[], deletes: readonly string[]): Promise<void>;
}

/** A store in memory, with structured copies like IndexedDB's. */
export class MemoryKv implements KeyValueStore {
  readonly map = new Map<string, unknown>();

  get(key: string): Promise<unknown> {
    return Promise.resolve(this.map.has(key) ? structuredClone(this.map.get(key)) : undefined);
  }

  values(prefix: string): Promise<unknown[]> {
    const found: unknown[] = [];
    for (const [key, value] of this.map) {
      if (key.startsWith(prefix)) found.push(structuredClone(value));
    }
    return Promise.resolve(found);
  }

  write(puts: readonly (readonly [string, unknown])[], deletes: readonly string[]): Promise<void> {
    for (const key of deletes) {
      // A key that ends in "|" names every key under it.
      if (!key.endsWith("|")) this.map.delete(key);
      else for (const each of [...this.map.keys()]) if (each.startsWith(key)) this.map.delete(each);
    }
    for (const [key, value] of puts) this.map.set(key, structuredClone(value));
    return Promise.resolve();
  }
}

/** One chunk's tile entities, as kept. */
interface TileEntityChunk {
  zoneId: string;
  cx: number;
  cy: number;
  entities: readonly TileEntity[];
}

/** A world as `load_world` returns it, which the server's upload reads (call 46). */
export interface UploadWorldRows {
  state: WorldSave["state"];
  save_version: number;
  chunks: { zone_id: string; cx: number; cy: number; data: string }[];
  tile_entities: { zone_id: string; cx: number; cy: number; entities: readonly TileEntity[] }[];
}

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

/** Lines of chat kept per world, as the database does. */
const KEPT_LINES = 200;

/**
 * The host's Storage over a key-value store (call 47): one record for the
 * world's state, one per chunk, one per chunk's tile entities, one per
 * character and one for the chat. A save is one write, so it lands whole or
 * not at all (D-046).
 */
export class KvStorage implements Storage {
  constructor(private readonly kv: KeyValueStore) {}

  private static chunk(worldId: string, c: { zoneId: string; cx: number; cy: number }) {
    return `${worldId}|${c.zoneId}|${chunkKey(c.cx, c.cy)}`;
  }

  async loadWorld(worldId: string): Promise<WorldSave | null> {
    const state = (await this.kv.get(`world|${worldId}`)) as WorldSave["state"] | undefined;
    if (!state) return null;
    const chunks = (await this.kv.values(`chunk|${worldId}|`)) as SavedChunk[];
    const lists = (await this.kv.values(`tes|${worldId}|`)) as TileEntityChunk[];
    const tileEntities: SavedTileEntity[] = lists.flatMap((chunk) =>
      chunk.entities.map((entity) => ({ ...entity, zoneId: chunk.zoneId })),
    );
    return { state, chunks, tileEntities };
  }

  async saveWorld(worldId: string, delta: SaveDelta): Promise<void> {
    const puts: [string, unknown][] = [[`world|${worldId}`, delta.state]];
    const deletes: string[] = [];
    for (const chunk of delta.chunks)
      puts.push([`chunk|${KvStorage.chunk(worldId, chunk)}`, chunk]);
    for (const chunk of delta.removedChunks)
      deletes.push(`chunk|${KvStorage.chunk(worldId, chunk)}`);
    for (const chunk of delta.tileEntityChunks) {
      const { zoneId, cx, cy, entities } = chunk;
      const record: TileEntityChunk = { zoneId, cx, cy, entities };
      puts.push([`tes|${KvStorage.chunk(worldId, chunk)}`, record]);
    }
    for (const character of delta.characters) {
      puts.push([`char|${worldId}|${character.profileId}`, character]);
    }
    await this.kv.write(puts, deletes);
  }

  async loadCharacter(worldId: string, profileId: string): Promise<SavedCharacter | null> {
    return (
      ((await this.kv.get(`char|${worldId}|${profileId}`)) as SavedCharacter | undefined) ?? null
    );
  }

  async appendChat(worldId: string, line: ChatLine): Promise<void> {
    // A world that has never been saved has nowhere to keep chat yet.
    if (!(await this.kv.get(`world|${worldId}`))) return;
    const lines = ((await this.kv.get(`chat|${worldId}`)) as ChatLine[] | undefined) ?? [];
    lines.push(line);
    await this.kv.write([[`chat|${worldId}`, lines.slice(-KEPT_LINES)]], []);
  }

  async loadChat(worldId: string, limit: number): Promise<ChatLine[]> {
    const lines = ((await this.kv.get(`chat|${worldId}`)) as ChatLine[] | undefined) ?? [];
    return lines.slice(-limit);
  }

  /** An offline world keeps its blueprints on the device until it is uploaded (6.10). */
  async saveBlueprint(owner: string, name: string, data: BlueprintData): Promise<string> {
    for (;;) {
      const code = blueprintCode(randomBelow);
      if (await this.kv.get(`blueprint|${code}`)) continue;
      await this.kv.write([[`blueprint|${code}`, { owner, name, data }]], []);
      return code;
    }
  }

  async loadBlueprint(code: string): Promise<StoredBlueprint | null> {
    const found = (await this.kv.get(`blueprint|${code}`)) as StoredBlueprint | undefined;
    return found ? { name: found.name, data: found.data } : null;
  }

  /**
   * A world and one character in the shape a server load reads (call 46), to
   * upload: chunk bytes as base64 and tile entities by chunk.
   */
  async exportRows(
    worldId: string,
    profileId: string,
  ): Promise<{ world: UploadWorldRows; character: SavedCharacter } | null> {
    const state = (await this.kv.get(`world|${worldId}`)) as WorldSave["state"] | undefined;
    const character = await this.loadCharacter(worldId, profileId);
    if (!state || !character) return null;
    const chunks = (await this.kv.values(`chunk|${worldId}|`)) as SavedChunk[];
    const lists = (await this.kv.values(`tes|${worldId}|`)) as TileEntityChunk[];
    return {
      world: {
        state,
        save_version: state.saveVersion,
        chunks: chunks.map(({ zoneId, cx, cy, bytes }) => ({
          zone_id: zoneId,
          cx,
          cy,
          data: base64(bytes),
        })),
        tile_entities: lists.map(({ zoneId, cx, cy, entities }) => ({
          zone_id: zoneId,
          cx,
          cy,
          entities,
        })),
      },
      character,
    };
  }

  /** Takes a whole world away in one write (a local world deleted). A key ending in "|" is a prefix. */
  async remove(worldId: string): Promise<void> {
    await this.kv.write(
      [],
      [
        `world|${worldId}`,
        `chunk|${worldId}|`,
        `tes|${worldId}|`,
        `char|${worldId}|`,
        `chat|${worldId}`,
      ],
    );
  }
}

/** A random whole number below a bound, from the platform's crypto (not the world's dice). */
function randomBelow(bound: number): number {
  const one = new Uint32Array(1);
  const { crypto } = globalThis as unknown as {
    crypto: { getRandomValues(array: Uint32Array): Uint32Array };
  };
  crypto.getRandomValues(one);
  return (one[0] ?? 0) % bound;
}
