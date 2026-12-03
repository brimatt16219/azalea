import {
  PROTOCOL_VERSION,
  RejectReasonSchema,
  WORLD_ROOM_NAME,
  rejectForCloseCode,
  type JoinOptions,
  type PlayerPresence,
} from "@azalea/protocol";
import type { WorldRoomState } from "@azalea/protocol/colyseus";
import { ColyseusSDK } from "@colyseus/sdk";
import type { GameConnection, JoinOutcome } from "./GameConnection";

function playersOf(state: Partial<WorldRoomState> | undefined): PlayerPresence[] {
  const players: PlayerPresence[] = [];
  state?.players?.forEach((player, sessionId) => {
    // A character waiting out a disconnect is still in the world, but not in the lobby.
    if (sessionId.startsWith("away:")) return;
    players.push({
      sessionId,
      profileId: player.profileId,
      name: player.name,
      isGuest: player.isGuest,
    });
  });
  return players;
}

/** GameConnection over a Colyseus room on the live server. */
export function createColyseusConnection(serverUrl: string): GameConnection {
  const sdk = new ColyseusSDK(serverUrl);

  return {
    async join(worldId, joinToken, handlers): Promise<JoinOutcome> {
      const options: JoinOptions = { worldId, protocolVersion: PROTOCOL_VERSION };
      sdk.auth.token = joinToken;
      try {
        const room = await sdk.joinOrCreate<WorldRoomState>(WORLD_ROOM_NAME, options);
        let left = false;

        room.onStateChange((state) => handlers.onPlayers(playersOf(state)));
        // Messages the lobby does not use yet. Registered so the SDK stays quiet.
        room.onMessage("welcome", () => undefined);
        room.onMessage("pong", () => undefined);
        room.onMessage("reject", () => undefined);
        room.onLeave((code) => {
          if (!left) handlers.onEnd(rejectForCloseCode(code) ?? "lost");
        });
        handlers.onPlayers(playersOf(room.state));

        return {
          ok: true,
          session: {
            sessionId: room.sessionId,
            leave: () => {
              left = true;
              void room.leave();
            },
          },
        };
      } catch (error) {
        // The server refuses a join with a RejectReason as the error message.
        const reason = RejectReasonSchema.safeParse(error instanceof Error ? error.message : "");
        return { ok: false, reason: reason.success ? reason.data : "lost" };
      }
    },
  };
}
