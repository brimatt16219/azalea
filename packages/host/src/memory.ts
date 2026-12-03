import type { PlayerPresence, RejectReason, ServerMessage } from "@azalea/protocol";
import type { WorldState } from "@azalea/sim";
import type { Storage } from "./storage";
import type { Transport } from "./transport";

type PayloadOf<T extends ServerMessage["type"]> = Extract<ServerMessage, { type: T }>["payload"];

/** In-memory Transport. Used by host integration tests and as the base for offline worlds. */
export class MemoryTransport implements Transport {
  /** Every message sent, per session, in order. */
  readonly sent = new Map<string, ServerMessage[]>();
  /** The players list as clients would see it. */
  readonly players = new Map<string, PlayerPresence>();
  readonly closed: { sessionId: string; reason: RejectReason }[] = [];

  send(sessionId: string, message: ServerMessage): void {
    const list = this.sent.get(sessionId) ?? [];
    list.push(message);
    this.sent.set(sessionId, list);
  }

  playerJoined(presence: PlayerPresence): void {
    this.players.set(presence.sessionId, presence);
  }

  playerLeft(sessionId: string): void {
    this.players.delete(sessionId);
  }

  close(sessionId: string, reason: RejectReason): void {
    this.closed.push({ sessionId, reason });
  }

  /** Payloads of one message type sent to one session. */
  messages<T extends ServerMessage["type"]>(sessionId: string, type: T): PayloadOf<T>[] {
    const payloads: PayloadOf<T>[] = [];
    for (const message of this.sent.get(sessionId) ?? []) {
      if (message.type === type) payloads.push(message.payload as PayloadOf<T>);
    }
    return payloads;
  }

  names(): string[] {
    return [...this.players.values()].map((p) => p.name).sort();
  }
}

/** In-memory Storage. */
export class MemoryStorage implements Storage {
  readonly worlds = new Map<string, WorldState>();
  saves = 0;

  loadWorld(worldId: string): Promise<WorldState | null> {
    return Promise.resolve(this.worlds.get(worldId) ?? null);
  }

  saveWorld(worldId: string, state: WorldState): Promise<void> {
    this.worlds.set(worldId, state);
    this.saves += 1;
    return Promise.resolve();
  }
}
