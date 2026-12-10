import type { PlayerPresence, RejectReason, ServerMessage } from "@azalea/protocol";
import { chunkKey } from "@azalea/sim";
import type {
  SavedCharacter,
  ChatLine,
  SaveDelta,
  SavedChunk,
  SavedTileEntity,
  WorldSave,
} from "./save";
import type { BlueprintData } from "@azalea/sim";
import { blueprintCode, type Storage, type StoredBlueprint } from "./storage";
import type { SyncView, Transport } from "./transport";

export type PayloadOf<T extends ServerMessage["type"]> = Extract<
  ServerMessage,
  { type: T }
>["payload"];

/** In-memory Transport. Used by host integration tests and as the base for offline worlds. */
export class MemoryTransport implements Transport {
  /** Every message sent, per session, in order. */
  readonly sent = new Map<string, ServerMessage[]>();
  readonly closed: { sessionId: string; reason: RejectReason }[] = [];
  /** The latest shared state. */
  view: SyncView = {
    tick: 0,
    day: 1,
    minute: 0,
    weather: "weather.clear",
    current: 0,
    wind: "breeze",
    forecast: "",
    players: new Map(),
    drops: new Map(),
    blooms: 0,
    villagers: new Map(),
    creatures: new Map(),
    animals: new Map(),
    bugs: new Map(),
    carts: new Map(),
  };
  syncs = 0;

  send(sessionId: string, message: ServerMessage): void {
    const list = this.sent.get(sessionId) ?? [];
    list.push(message);
    this.sent.set(sessionId, list);
  }

  close(sessionId: string, reason: RejectReason): void {
    this.closed.push({ sessionId, reason });
  }

  sync(view: SyncView): void {
    this.view = view;
    this.syncs += 1;
  }

  /** The players list as clients would see it. */
  get players(): Map<string, PlayerPresence> {
    const players = new Map<string, PlayerPresence>();
    for (const [sessionId, player] of this.view.players) {
      const { profileId, name, isGuest } = player;
      players.set(sessionId, { sessionId, profileId, name, isGuest });
    }
    return players;
  }

  /**
   * What one session is sent of the shared state: the players, drops and
   * villagers of the zone its player is in, as the server's per-zone views do.
   */
  seenBy(sessionId: string): Pick<SyncView, "players" | "drops" | "villagers" | "creatures"> {
    const zoneId = this.view.players.get(sessionId)?.zoneId;
    const of = <T extends { zoneId: string }>(map: ReadonlyMap<string, T>) =>
      new Map([...map].filter(([, value]) => value.zoneId === zoneId));
    return {
      players: of(this.view.players),
      drops: of(this.view.drops),
      villagers: of(this.view.villagers),
      creatures: of(this.view.creatures),
    };
  }

  /** Payloads of one message type sent to one session. */
  messages<T extends ServerMessage["type"]>(sessionId: string, type: T): PayloadOf<T>[] {
    const payloads: PayloadOf<T>[] = [];
    for (const message of this.sent.get(sessionId) ?? []) {
      if (message.type === type) payloads.push(message.payload as PayloadOf<T>);
    }
    return payloads;
  }

  /** Forgets what was sent so far, so a test can look at what comes next. */
  clear(): void {
    this.sent.clear();
  }

  names(): string[] {
    return [...this.view.players.values()].map((p) => p.name).sort();
  }
}

interface StoredWorld {
  state: WorldSave["state"];
  chunks: Map<string, SavedChunk>;
  tileEntities: Map<string, SavedTileEntity[]>;
  characters: Map<string, SavedCharacter>;
  chat: ChatLine[];
}

/** In-memory Storage with the same all-or-nothing saves as the database. */
export class MemoryStorage implements Storage {
  readonly worlds = new Map<string, StoredWorld>();
  /** Successful saves. */
  saves = 0;
  /** Every delta that was written, oldest first. */
  readonly deltas: SaveDelta[] = [];
  /** While true, every save fails, the way a database outage would. */
  failing = false;
  attempts = 0;
  /** Lines kept per world, as the database does. */
  keptLines = 200;
  /** Blueprints by code, shared by every world this storage holds (call 32). */
  readonly blueprints = new Map<string, StoredBlueprint & { owner: string }>();

  saveBlueprint(owner: string, name: string, data: BlueprintData): Promise<string> {
    // Codes in order, so a test's codes are always the same.
    let n = this.blueprints.size;
    const code = blueprintCode((bound) => {
      const letter = n % bound;
      n = Math.floor(n / bound);
      return letter;
    });
    this.blueprints.set(code, { owner, name, data });
    return Promise.resolve(code);
  }

  loadBlueprint(code: string): Promise<StoredBlueprint | null> {
    const found = this.blueprints.get(code);
    return Promise.resolve(found ? { name: found.name, data: found.data } : null);
  }

  private world(worldId: string): StoredWorld | undefined {
    return this.worlds.get(worldId);
  }

  /** Puts a saved state in place directly, for tests that start from an old save. */
  seed(worldId: string, state: WorldSave["state"]): void {
    this.worlds.set(worldId, {
      state,
      chunks: new Map(),
      tileEntities: new Map(),
      characters: new Map(),
      chat: [],
    });
  }

  loadWorld(worldId: string): Promise<WorldSave | null> {
    const world = this.world(worldId);
    if (!world) return Promise.resolve(null);
    return Promise.resolve({
      state: world.state,
      chunks: [...world.chunks.values()],
      tileEntities: [...world.tileEntities.values()].flat(),
    });
  }

  saveWorld(worldId: string, delta: SaveDelta): Promise<void> {
    this.attempts += 1;
    if (this.failing) return Promise.reject(new Error("storage is down"));
    const world = this.world(worldId) ?? {
      state: delta.state,
      chunks: new Map<string, SavedChunk>(),
      tileEntities: new Map<string, SavedTileEntity[]>(),
      characters: new Map<string, SavedCharacter>(),
      chat: [],
    };
    const key = (c: { zoneId: string; cx: number; cy: number }) =>
      `${c.zoneId}|${chunkKey(c.cx, c.cy)}`;
    world.state = delta.state;
    for (const chunk of delta.chunks) world.chunks.set(key(chunk), chunk);
    for (const chunk of delta.removedChunks) world.chunks.delete(key(chunk));
    for (const chunk of delta.tileEntityChunks) {
      world.tileEntities.set(
        key(chunk),
        chunk.entities.map((entity) => ({ ...entity, zoneId: chunk.zoneId })),
      );
    }
    for (const character of delta.characters) world.characters.set(character.profileId, character);
    this.worlds.set(worldId, world);
    this.saves += 1;
    this.deltas.push(delta);
    return Promise.resolve();
  }

  loadCharacter(worldId: string, profileId: string): Promise<SavedCharacter | null> {
    return Promise.resolve(this.world(worldId)?.characters.get(profileId) ?? null);
  }

  appendChat(worldId: string, line: ChatLine): Promise<void> {
    const world = this.world(worldId);
    // A world that has never been saved has nowhere to keep chat yet.
    if (!world) return Promise.resolve();
    world.chat.push(line);
    if (world.chat.length > this.keptLines)
      world.chat.splice(0, world.chat.length - this.keptLines);
    return Promise.resolve();
  }

  loadChat(worldId: string, limit: number): Promise<ChatLine[]> {
    return Promise.resolve(this.world(worldId)?.chat.slice(-limit) ?? []);
  }
}
