import type { PlayerPresence, RejectReason, ServerMessage } from "@azalea/protocol";

/**
 * How a WorldHost talks to players. The server implements this with a Colyseus
 * room. Offline worlds implement it with messages to the page from a worker.
 */
export interface Transport {
  /** Send a message to one player. */
  send(sessionId: string, message: ServerMessage): void;
  /** A player is now in the world. Everyone should see them in the players list. */
  playerJoined(presence: PlayerPresence): void;
  /** A player is gone from the world. */
  playerLeft(sessionId: string): void;
  /** Disconnect a session that the host no longer wants connected. */
  close(sessionId: string, reason: RejectReason): void;
}
