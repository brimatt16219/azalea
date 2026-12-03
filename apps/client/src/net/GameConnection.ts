import type { PlayerPresence, RejectReason } from "@azalea/protocol";

/** Why a world session is over. "lost" is anything unplanned (network, server restart). */
export type ConnectionEnd = RejectReason | "left" | "lost";

export interface WorldSessionHandlers {
  /** The full players list, every time it changes. */
  onPlayers(players: PlayerPresence[]): void;
  /** Called once, when the session is over for any reason other than leave(). */
  onEnd(reason: ConnectionEnd): void;
}

export interface WorldSession {
  /** Our own id in the players list. */
  sessionId: string;
  leave(): void;
}

export type JoinOutcome =
  { ok: true; session: WorldSession } | { ok: false; reason: RejectReason | "lost" };

/**
 * A live link to a running world. The online game implements it with Colyseus.
 * Offline worlds will implement it with a local worker running the same host.
 */
export interface GameConnection {
  join(worldId: string, joinToken: string, handlers: WorldSessionHandlers): Promise<JoinOutcome>;
}
