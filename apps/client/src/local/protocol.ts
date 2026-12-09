import type { ClientMessage, PlayerPresence, RejectReason, ServerMessage } from "@azalea/protocol";
import type { RoomSnapshot } from "../net/GameConnection";

/** The page asks the local world's worker (call 47). */
export type ToWorker =
  | {
      kind: "open";
      worldId: string;
      seed: number;
      profileId: string;
      name: string;
      protocolVersion: number;
    }
  | { kind: "send"; message: ClientMessage }
  | { kind: "close" };

/** The worker tells the page. */
export type FromWorker =
  | { kind: "joined"; sessionId: string }
  | { kind: "refused"; reason: RejectReason }
  | { kind: "message"; message: ServerMessage }
  | { kind: "state"; snapshot: RoomSnapshot; players: PlayerPresence[] }
  | { kind: "end"; reason: RejectReason }
  /** The world is saved and the worker may be stopped. */
  | { kind: "closed" };

/** The one session a local world has. */
export const LOCAL_SESSION = "local";
