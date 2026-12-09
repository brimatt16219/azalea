import { HOME_ZONE, content } from "@azalea/content";
import {
  PROTOCOL_VERSION,
  parseServerMessage,
  type ClientMessageType,
  type RejectReason,
  type ServerMessage,
} from "@azalea/protocol";
import {
  countWhere,
  forEachBlock,
  gameLookups,
  NEW_CHARACTER,
  type GameState,
  type ItemStack,
  type Player,
  type ZoneState,
} from "@azalea/sim";
import { World, type WorldOptions } from "@azalea/sim/testing";
import { WorldHost } from "../WorldHost";
import { MemoryStorage, MemoryTransport, type PayloadOf } from "../memory";
import { wholeSave, type CharacterState } from "../save";

export { wholeSave };

/** Test helpers: a host on in-memory storage and transport, with scripted players. */
export const WORLD = "world-1";

type Boxes = Parameters<typeof World.of>[0];
type Entities = Parameters<typeof World.of>[1];

/** Where a character was when it was last saved, and what it carried, slot by slot. */
export interface Start {
  at: readonly [number, number];
  items?: readonly (ItemStack | null)[];
  h?: number;
  /** Anything else the character had: skills, modifiers, what it claimed. */
  more?: Partial<CharacterState>;
}

/** Everything a new character has beyond its body and bag. */
function migrateCharacterFields() {
  const { lying, fishing, craftGame, placed, aim, statuses, combat, ...fresh } = NEW_CHARACTER;
  void lying;
  void fishing;
  void craftGame;
  void placed;
  void aim;
  void statuses;
  void combat;
  return fresh;
}

export function character(profileId: string, start: Start): CharacterState {
  const items = start.items ?? [];
  return {
    profileId,
    name: profileId,
    appearance: { hair: 0, outfit: 0 },
    zoneId: HOME_ZONE,
    pos: { x: start.at[0], y: start.at[1], h: start.h ?? 18 },
    inventory: Array.from({ length: 36 }, (_, slot) => items[slot] ?? null),
    selected: 0,
    activity: null,
    ...migrateCharacterFields(),
    ...start.more,
  };
}

/**
 * The memory transport, checking each message against the protocol as a
 * client does. A client drops a message it cannot read, so one that breaks
 * the schema (a dev label too long for the welcome) would leave a player
 * waiting forever: here it fails the test instead.
 */
class CheckedTransport extends MemoryTransport {
  override send(sessionId: string, message: ServerMessage): void {
    const parsed = parseServerMessage(message.type, message.payload);
    if (!parsed.ok) throw new Error(`${message.type} breaks the protocol: ${parsed.error}`);
    super.send(sessionId, message);
  }
}

export class Rig {
  readonly transport: MemoryTransport = new CheckedTransport();
  now = 1_000_000;
  seq = 0;
  /** Dev tools (D-086) for the next wake: off, as on a real server. */
  devTools = false;
  private sessions = 0;

  private constructor(
    public host: WorldHost,
    readonly storage: MemoryStorage,
  ) {}

  private static async on(storage: MemoryStorage): Promise<Rig> {
    const rig = new Rig(undefined as unknown as WorldHost, storage);
    await rig.wake();
    return rig;
  }

  /** A world that has never been saved: the real starter island. */
  static fresh(storage = new MemoryStorage()): Promise<Rig> {
    return Rig.on(storage);
  }

  /** A hand-built zone, saved first and then loaded the way any world is. */
  static async of(
    boxes: Boxes,
    entities: Entities = [],
    players: Record<string, Start> = {},
    options: WorldOptions = {},
  ): Promise<Rig> {
    return Rig.ofGame(World.of(boxes, entities, options).state, players);
  }

  /** A game set up by hand (villagers, Blooms, quests), saved first and then loaded. */
  static async ofGame(game: GameState, players: Record<string, Start> = {}): Promise<Rig> {
    const storage = new MemoryStorage();
    const characters = Object.entries(players).map(([id, start]) => character(id, start));
    await storage.saveWorld(WORLD, wholeSave(game, characters));
    storage.saves = 0;
    storage.attempts = 0;
    storage.deltas.length = 0;
    return Rig.on(storage);
  }

  /** The real starter island with its rules running, and characters who have been here before. */
  static async starter(players: Record<string, Start> = {}): Promise<Rig> {
    const storage = new MemoryStorage();
    const characters = Object.entries(players).map(([id, start]) => character(id, start));
    await storage.saveWorld(WORLD, wholeSave(World.starter().state, characters));
    storage.saves = 0;
    storage.attempts = 0;
    storage.deltas.length = 0;
    return Rig.on(storage);
  }

  /** Loads the world again from storage, as after a server restart. */
  async wake(): Promise<void> {
    this.host = await WorldHost.create({
      worldId: WORLD,
      transport: this.transport,
      storage: this.storage,
      seed: 7,
      nowMs: this.now,
      devTools: this.devTools,
    });
  }

  /** Restarts the world with dev tools on (D-086). */
  async allowDevTools(): Promise<void> {
    this.devTools = true;
    await this.restart();
  }

  async restart(): Promise<void> {
    await this.host.stop();
    await this.wake();
  }

  async join(
    profileId: string,
    options: { name?: string; guest?: boolean; owner?: boolean } = {},
  ): Promise<Client> {
    this.sessions += 1;
    const sessionId = `${profileId}#${this.sessions}`;
    const result = await this.host.join(
      {
        sessionId,
        profileId,
        name: options.name ?? profileId,
        isGuest: options.guest ?? false,
        ...(options.owner ? { owner: true } : {}),
        protocolVersion: PROTOCOL_VERSION,
      },
      this.now,
    );
    if (!result.ok) throw new Error(`join refused: ${result.reason}`);
    return new Client(this, sessionId, profileId);
  }

  /**
   * Changes the live game between two ticks, as a rule would (a creature at
   * 0 health, as from a last hit). Only for what a test cannot reach by messages.
   */
  patchGame(change: (game: GameState) => GameState): void {
    const host = this.host as unknown as { game: GameState };
    host.game = change(host.game);
  }

  /** Runs the world for a number of ticks of real time. */
  run(count = 1): this {
    for (let i = 0; i < count; i++) {
      this.now += 50;
      this.host.advance(this.now);
    }
    return this;
  }

  /** Like `run`, but lets saves finish between ticks. */
  async runSaving(count: number): Promise<void> {
    for (let i = 0; i < count; i++) {
      this.run();
      await this.host.settled();
    }
  }

  runUntil(check: () => boolean, max = 2000): number {
    for (let count = 1; count <= max; count++) {
      this.run();
      if (check()) return count;
    }
    throw new Error(`still not true after ${max} ticks`);
  }

  /** Real time passes with nobody driving the world on, as for a sleeping one. */
  wait(seconds: number): this {
    for (let i = 0; i < seconds; i++) {
      this.now += 1000;
      this.host.advance(this.now);
    }
    return this;
  }

  get zone(): ZoneState {
    const zone = this.host.state.zones[HOME_ZONE];
    if (!zone) throw new Error("no home zone");
    return zone;
  }

  /** The live world wrapped in the sim's test helper, for its lookups. */
  private get world(): World {
    return new World(this.host.state);
  }

  block(x: number, y: number, z: number): string | undefined {
    return this.world.block(x, y, z);
  }

  entity(x: number, y: number, z: number) {
    return this.world.entity(x, y, z);
  }

  onGround(item: string): number {
    return this.world.onGround(item);
  }

  /** How many cells hold a block. */
  count(block: string): number {
    let count = 0;
    const table = gameLookups(content).blockTable;
    forEachBlock(this.zone.grid, (_x, _y, _z, found) => {
      if (table.idOf(found) === block) count += 1;
    });
    return count;
  }
}

export class Client {
  constructor(
    private readonly rig: Rig,
    readonly sessionId: string,
    readonly profileId: string,
  ) {}

  /** Sends a raw message, exactly as given. */
  raw(type: unknown, payload: unknown): void {
    this.rig.host.handleMessage(this.sessionId, type, payload, this.rig.now);
  }

  got<T extends ServerMessage["type"]>(type: T): PayloadOf<T>[] {
    return this.rig.transport.messages(this.sessionId, type);
  }

  events(kind: PayloadOf<"event">["kind"]): PayloadOf<"event">[] {
    return this.got("event").filter((event) => event.kind === kind);
  }

  /** Sends a message with the next seq and returns why it was refused, if it was. */
  send(type: ClientMessageType, payload: Record<string, unknown> = {}): RejectReason | undefined {
    const before = this.got("reject").length;
    const seq = ++this.rig.seq;
    const bare = [
      "breakCancel",
      "containerClose",
      "selectSlot",
      "requestChunks",
      "setAppearance",
      "pinQuest",
      "pinQuests",
      "sleepVote",
      "fishInput",
      "reelCancel",
      "minigameInput",
      "minigameSkip",
      "setEasy",
      "setBindings",
      "setCombatMode",
      "draw",
    ];
    this.raw(type, bare.includes(type) ? payload : { seq, ...payload });
    const reject = this.got("reject")[before];
    if (reject && reject.seq !== undefined && reject.seq !== seq) {
      throw new Error(`refusal for seq ${reject.seq}, expected ${seq}`);
    }
    return reject?.reason;
  }

  /** Sends 100 ms inputs in one direction, with real time passing for each. */
  walk(dx: -1 | 0 | 1, dy: -1 | 0 | 1, inputs: number, leap = false): this {
    for (let i = 0; i < inputs; i++) {
      this.rig.run(2);
      this.send("input", { dx, dy, leap, dtMs: 100 });
    }
    return this;
  }

  get player(): Player {
    const player = this.rig.host.state.players.get(this.profileId);
    if (!player) throw new Error(`no player ${this.profileId}`);
    return player;
  }

  has(item: string): number {
    return countWhere(this.player.inventory, (id) => id === item);
  }

  /** The inventory as this client knows it from the welcome and the deltas since. */
  get seen(): PayloadOf<"welcome">["character"]["inventory"] {
    const welcome = this.got("welcome")[0];
    if (!welcome) throw new Error("no welcome");
    const slots = [...welcome.character.inventory];
    for (const delta of this.got("inventoryDelta")) {
      if (delta.container !== "inv") continue;
      for (const { slot, stack } of delta.slots) slots[slot] = stack;
    }
    return slots;
  }

  leave(): void {
    this.rig.host.leave(this.sessionId, this.rig.now);
  }
}
