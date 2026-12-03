import { HOME_TEMPLATE, HOME_ZONE, balance, content } from "@azalea/content";
import {
  INVENTORY_SLOTS,
  PROTOCOL_VERSION,
  parseClientMessage,
  type PlayerPresence,
  type RejectReason,
} from "@azalea/protocol";
import {
  SIM_TICK_MS,
  applyAction,
  createRng,
  createWorldState,
  type Rng,
  type WorldState,
} from "@azalea/sim";
import { TokenBucket } from "./rateLimiter";
import type { Storage } from "./storage";
import type { Transport } from "./transport";

/** Message allowance per player: a burst of 20, refilled at 10 per second. */
export const MESSAGE_BURST = 20;
export const MESSAGE_REFILL_PER_SEC = 10;
/** The limits of the home zone, from its template. */
const HOME_BOUNDS = content.zoneTemplates.find((zone) => zone.id === HOME_TEMPLATE)?.bounds ?? {
  minX: 0,
  minY: 0,
  maxX: 0,
  maxY: 0,
};
/** After a stall, run at most this many catch-up ticks per advance and drop the rest. */
export const MAX_CATCH_UP_TICKS = 10;

export interface WorldHostOptions {
  worldId: string;
  transport: Transport;
  storage: Storage;
  /** Seed for a world that has never been saved. */
  seed: number;
  /** Current time in milliseconds, from whoever drives the host. The host never reads a clock. */
  nowMs: number;
}

export interface JoinRequest {
  sessionId: string;
  profileId: string;
  name: string;
  isGuest: boolean;
  /** As claimed by the client. Checked, never trusted. */
  protocolVersion: unknown;
}

export type JoinResult = { ok: true } | { ok: false; reason: RejectReason };

interface Session {
  presence: PlayerPresence;
  bucket: TokenBucket;
}

/**
 * Runs one world: owns its state, steps the simulation at a fixed rate,
 * validates what players send, and saves. It knows nothing about Colyseus or
 * Postgres. Those sit behind Transport and Storage, so the same host runs on
 * the server and in an offline worker.
 */
export class WorldHost {
  private readonly sessions = new Map<string, Session>();
  private readonly rng: Rng;
  private state: WorldState;
  private lastAdvanceMs: number;
  private accumulatorMs = 0;
  private stopped = false;

  private constructor(
    private readonly options: WorldHostOptions,
    state: WorldState,
  ) {
    this.state = state;
    this.rng = createRng(state.rngState);
    this.lastAdvanceMs = options.nowMs;
  }

  /** Loads the world from storage, or starts a new one if it has never been saved. */
  static async create(options: WorldHostOptions): Promise<WorldHost> {
    const saved = await options.storage.loadWorld(options.worldId);
    return new WorldHost(options, saved ?? createWorldState(options.seed));
  }

  get worldId(): string {
    return this.options.worldId;
  }

  get tick(): number {
    return this.state.time.tick;
  }

  get playerCount(): number {
    return this.sessions.size;
  }

  players(): PlayerPresence[] {
    return [...this.sessions.values()].map((s) => s.presence);
  }

  /** A player asks to enter the world. Membership is checked before this, by the server. */
  join(request: JoinRequest, nowMs: number): JoinResult {
    if (this.stopped) return { ok: false, reason: "not_allowed" };
    if (request.protocolVersion !== PROTOCOL_VERSION) {
      return { ok: false, reason: "protocol_mismatch" };
    }
    if (this.sessions.has(request.sessionId)) return { ok: false, reason: "not_allowed" };

    // One body per profile: a second tab or device takes over from the first.
    const previous = [...this.sessions.values()].find(
      (s) => s.presence.profileId === request.profileId,
    );
    if (previous) {
      this.options.transport.close(previous.presence.sessionId, "signed_in_elsewhere");
      this.leave(previous.presence.sessionId);
    }

    if (this.sessions.size >= balance.world.maxMembers) return { ok: false, reason: "world_full" };

    const presence: PlayerPresence = {
      sessionId: request.sessionId,
      profileId: request.profileId,
      name: request.name,
      isGuest: request.isGuest,
    };
    this.sessions.set(request.sessionId, {
      presence,
      bucket: new TokenBucket(MESSAGE_BURST, MESSAGE_REFILL_PER_SEC, nowMs),
    });
    this.options.transport.playerJoined(presence);
    this.options.transport.send(request.sessionId, {
      type: "welcome",
      payload: {
        protocolVersion: PROTOCOL_VERSION,
        sessionId: request.sessionId,
        profileId: request.profileId,
        worldId: this.options.worldId,
        // The host does not run the v0.1 rules yet (that is the next PR), so a
        // character has nothing: the home zone's limits and empty hands.
        zoneId: HOME_ZONE,
        bounds: HOME_BOUNDS,
        tick: this.state.time.tick,
        character: {
          inventory: Array<null>(INVENTORY_SLOTS).fill(null),
          selected: 0,
          appearance: { hair: 0, outfit: 0 },
          activity: null,
        },
        chat: [],
      },
    });
    return { ok: true };
  }

  leave(sessionId: string): void {
    if (!this.sessions.delete(sessionId)) return;
    this.options.transport.playerLeft(sessionId);
  }

  /** Handles one raw message from a player: rate limit, validate, then act. */
  handleMessage(sessionId: string, type: unknown, payload: unknown, nowMs: number): void {
    const session = this.sessions.get(sessionId);
    if (!session || this.stopped) return;

    if (!session.bucket.tryTake(nowMs)) {
      this.options.transport.send(sessionId, {
        type: "reject",
        payload: { reason: "rate_limited" },
      });
      return;
    }

    const parsed = parseClientMessage(type, payload);
    if (!parsed.ok) {
      this.options.transport.send(sessionId, {
        type: "reject",
        payload: { reason: "bad_message" },
      });
      return;
    }

    const { message } = parsed;
    switch (message.type) {
      case "ping":
        this.options.transport.send(sessionId, {
          type: "pong",
          payload: { seq: message.payload.seq },
        });
        return;
    }
  }

  /**
   * Moves the world forward to `nowMs` in fixed steps. Call this often (the
   * server calls it from the room's timer). Returns the number of ticks run.
   */
  advance(nowMs: number): number {
    if (this.stopped) return 0;
    this.accumulatorMs += Math.max(0, nowMs - this.lastAdvanceMs);
    this.lastAdvanceMs = Math.max(this.lastAdvanceMs, nowMs);

    let ticks = 0;
    while (this.accumulatorMs >= SIM_TICK_MS && ticks < MAX_CATCH_UP_TICKS) {
      this.accumulatorMs -= SIM_TICK_MS;
      const result = applyAction(
        this.state,
        { type: "tick" },
        {
          clock: { tick: this.state.time.tick + 1, dtMs: SIM_TICK_MS },
          rng: this.rng,
          content,
          balance,
        },
      );
      this.state = result.state;
      ticks += 1;
    }
    // Time is never owed after a stall: a hiccup must not fast-forward the world.
    if (this.accumulatorMs >= SIM_TICK_MS) this.accumulatorMs = 0;
    return ticks;
  }

  async save(): Promise<void> {
    await this.options.storage.saveWorld(this.options.worldId, this.state);
  }

  /** Saves and shuts down. The host accepts nothing afterwards. */
  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    for (const sessionId of [...this.sessions.keys()]) this.leave(sessionId);
    await this.save();
  }
}
