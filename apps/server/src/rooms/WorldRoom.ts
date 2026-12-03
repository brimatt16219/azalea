import { balance } from "@azalea/content";
import { WorldHost, type Transport } from "@azalea/host";
import { closeCodeForReject } from "@azalea/protocol";
import { PlayerPresenceState, WorldRoomState } from "@azalea/protocol/colyseus";
import { SIM_TICK_MS } from "@azalea/sim";
import { type Client, Room, ServerError } from "@colyseus/core";
import { z } from "zod";
import type { JoinClaims, JoinTokens } from "../auth/joinToken";
import type { Logger } from "../log";
import type { WorldRepository } from "../worlds/repository";

export interface WorldRoomDeps {
  repo: WorldRepository;
  joinTokens: JoinTokens;
  nowMs: () => number;
  log: Logger;
}

/** Only what the room itself needs. The host checks the protocol version. */
const RoomOptionsSchema = z.object({ worldId: z.uuid(), protocolVersion: z.unknown() });

/** Join refusals reach the client as an error whose message is a RejectReason. */
const JOIN_REFUSED = 4000;

/**
 * Builds the room class for worlds. One room per active world. The room is a
 * thin adapter: Colyseus carries messages and syncs the players list, and
 * WorldHost makes every decision (D-035).
 */
export function createWorldRoom(deps: WorldRoomDeps) {
  return class WorldRoom extends Room<{ state: WorldRoomState }> {
    override state = new WorldRoomState();
    // The 8 member limit is enforced on invites and by the host. The room allows
    // extra sockets so a second tab can connect before the first is closed.
    override maxClients = balance.world.maxMembers * 2;
    // The room outlives its last player for a while (see linger below).
    override autoDispose = false;

    host: WorldHost | undefined;
    readonly sockets = new Map<string, Client>();
    linger: { clear(): void } | undefined;

    /** Runs before a seat is given: is this a real, fresh ticket for this world? */
    static override async onAuth(token: string, options: unknown): Promise<JoinClaims> {
      const claims = token ? await deps.joinTokens.verify(token) : null;
      const parsed = RoomOptionsSchema.safeParse(options);
      if (!claims || !parsed.success || parsed.data.worldId !== claims.worldId) {
        throw new ServerError(JOIN_REFUSED, "not_allowed");
      }
      return claims;
    }

    override async onCreate(options: unknown): Promise<void> {
      const { worldId } = RoomOptionsSchema.parse(options);
      const seed = await deps.repo.getSeed(worldId);
      if (seed === null) throw new ServerError(JOIN_REFUSED, "not_allowed");

      const transport: Transport = {
        send: (sessionId, message) => {
          this.sockets.get(sessionId)?.send(message.type, message.payload);
        },
        playerJoined: (presence) => {
          const player = new PlayerPresenceState();
          player.profileId = presence.profileId;
          player.name = presence.name;
          player.isGuest = presence.isGuest;
          this.state.players.set(presence.sessionId, player);
        },
        playerLeft: (sessionId) => {
          this.state.players.delete(sessionId);
        },
        close: (sessionId, reason) => {
          this.sockets.get(sessionId)?.leave(closeCodeForReject(reason));
        },
      };

      const host = await WorldHost.create({
        worldId,
        transport,
        storage: deps.repo,
        seed,
        nowMs: deps.nowMs(),
      });
      this.host = host;

      this.setSimulationInterval(() => host.advance(deps.nowMs()), SIM_TICK_MS);
      this.clock.setInterval(() => {
        if (host.playerCount > 0) this.save(host);
      }, balance.world.saveIntervalSec * 1000);
      this.onMessage("*", (client, type, payload: unknown) => {
        host.handleMessage(client.sessionId, type, payload, deps.nowMs());
      });

      this.startLinger();
      deps.log.info("world_awake", { worldId });
    }

    override onJoin(client: Client, options: unknown, auth: JoinClaims): void {
      const host = this.host;
      if (!host) throw new ServerError(JOIN_REFUSED, "not_allowed");
      const parsed = RoomOptionsSchema.safeParse(options);
      this.sockets.set(client.sessionId, client);
      const result = host.join(
        {
          sessionId: client.sessionId,
          profileId: auth.profileId,
          name: auth.name,
          isGuest: auth.isGuest,
          protocolVersion: parsed.success ? parsed.data.protocolVersion : undefined,
        },
        deps.nowMs(),
      );
      if (!result.ok) {
        this.sockets.delete(client.sessionId);
        throw new ServerError(JOIN_REFUSED, result.reason);
      }
      this.linger?.clear();
      this.linger = undefined;
    }

    override onLeave(client: Client): void {
      this.sockets.delete(client.sessionId);
      this.host?.leave(client.sessionId);
      if (this.host?.playerCount === 0) this.startLinger();
    }

    override async onDispose(): Promise<void> {
      const host = this.host;
      if (!host) return;
      try {
        await host.stop();
        deps.log.info("world_asleep", { worldId: host.worldId, tick: host.tick });
      } catch (error) {
        deps.log.error("world_save_failed", { worldId: host.worldId, message: String(error) });
      }
    }

    /** An empty world keeps running briefly, so a quick reconnect finds it awake. */
    startLinger(): void {
      this.linger?.clear();
      this.linger = this.clock.setTimeout(() => {
        void this.disconnect();
      }, balance.world.emptyLingerSec * 1000);
    }

    save(host: WorldHost): void {
      host.save().catch((error: unknown) => {
        deps.log.error("world_save_failed", { worldId: host.worldId, message: String(error) });
      });
    }
  };
}
