import { balance } from "@azalea/content";
import {
  WorldHost,
  type SyncDrop,
  type SyncPlayer,
  type SyncView,
  type SyncVillager,
  type Transport,
} from "@azalea/host";
import { closeCodeForReject } from "@azalea/protocol";
import { DropState, PlayerState, VillagerState, WorldRoomState } from "@azalea/protocol/colyseus";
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
  /** Local development only: the hour a world wakes up at. Production never sets this. */
  startHour?: (worldId: string) => number | undefined;
  /** Local development only: the weather a world wakes up to. Production never sets this. */
  startWeather?: (worldId: string) => string | undefined;
  /** Local development only: quests a world wakes up with done. */
  startQuests?: (worldId: string) => readonly string[] | undefined;
  /** Local development only: world flags a world wakes up with (the smoke test's forge). */
  startFlags?: (worldId: string) => readonly string[] | undefined;
  /** Dev tools in every world (D-086). Off unless the server is set to allow them. */
  devTools?: boolean;
}

/** Only what the room itself needs. The host checks the protocol version. */
const RoomOptionsSchema = z.object({ worldId: z.uuid(), protocolVersion: z.unknown() });

const PLAYER_FIELDS = [
  "profileId",
  "name",
  "isGuest",
  "x",
  "y",
  "h",
  "facing",
  "action",
  "held",
  "hair",
  "outfit",
  "lastSeq",
  "woozy",
  "hearts",
  "tired",
  "line",
] as const satisfies readonly (keyof SyncPlayer)[];
const DROP_FIELDS = [
  "item",
  "count",
  "x",
  "y",
  "h",
  "blink",
] as const satisfies readonly (keyof SyncDrop)[];
const VILLAGER_FIELDS = [
  "x",
  "y",
  "h",
  "facing",
  "action",
] as const satisfies readonly (keyof SyncVillager)[];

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
        close: (sessionId, reason) => {
          this.sockets.get(sessionId)?.leave(closeCodeForReject(reason));
        },
        sync: (view) => this.applyView(view),
      };

      const host = await WorldHost.create({
        worldId,
        transport,
        storage: deps.repo,
        seed,
        nowMs: deps.nowMs(),
        devTools: deps.devTools === true,
        onSaveError: (error) => {
          deps.log.error("world_save_failed", { worldId, message: String(error) });
        },
      });
      this.host = host;
      const hour = deps.startHour?.(worldId);
      if (hour !== undefined) host.setHour(hour);
      const weather = deps.startWeather?.(worldId);
      if (weather !== undefined) host.setWeather(weather);
      const quests = deps.startQuests?.(worldId);
      if (quests !== undefined) host.finishQuests(quests);
      const flags = deps.startFlags?.(worldId);
      if (flags !== undefined) host.finishQuests([], flags);

      this.setSimulationInterval(() => host.advance(deps.nowMs()), SIM_TICK_MS);
      this.onMessage("*", (client, type, payload: unknown) => {
        host.handleMessage(client.sessionId, type, payload, deps.nowMs());
      });

      this.startLinger();
      deps.log.info("world_awake", { worldId });
    }

    override async onJoin(client: Client, options: unknown, auth: JoinClaims): Promise<void> {
      const host = this.host;
      if (!host) throw new ServerError(JOIN_REFUSED, "not_allowed");
      const parsed = RoomOptionsSchema.safeParse(options);
      this.sockets.set(client.sessionId, client);
      const result = await host.join(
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
      this.host?.leave(client.sessionId, deps.nowMs());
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

    /**
     * Copies the host's shared state into the synced Schema, touching only
     * what changed so Colyseus sends small patches.
     */
    applyView(view: SyncView): void {
      const { players, drops, villagers } = this.state;
      if (this.state.blooms !== view.blooms) this.state.blooms = view.blooms;
      this.state.tick = view.tick;
      if (this.state.day !== view.day) this.state.day = view.day;
      if (this.state.minute !== view.minute) this.state.minute = view.minute;
      if (this.state.weather !== view.weather) this.state.weather = view.weather;
      if (this.state.current !== view.current) this.state.current = view.current;
      for (const key of [...players.keys()]) if (!view.players.has(key)) players.delete(key);
      for (const [key, from] of view.players) {
        let to = players.get(key);
        if (!to) {
          to = new PlayerState();
          Object.assign(to, from);
          players.set(key, to);
          continue;
        }
        for (const field of PLAYER_FIELDS) {
          if (to[field] !== from[field]) (to[field] as SyncPlayer[typeof field]) = from[field];
        }
      }
      for (const key of [...drops.keys()]) if (!view.drops.has(key)) drops.delete(key);
      for (const [key, from] of view.drops) {
        let to = drops.get(key);
        if (!to) {
          to = new DropState();
          Object.assign(to, from);
          drops.set(key, to);
          continue;
        }
        for (const field of DROP_FIELDS) {
          if (to[field] !== from[field]) (to[field] as SyncDrop[typeof field]) = from[field];
        }
      }
      for (const key of [...villagers.keys()]) if (!view.villagers.has(key)) villagers.delete(key);
      for (const [key, from] of view.villagers) {
        let to = villagers.get(key);
        if (!to) {
          to = new VillagerState();
          Object.assign(to, from);
          villagers.set(key, to);
          continue;
        }
        for (const field of VILLAGER_FIELDS) {
          if (to[field] !== from[field]) to[field] = from[field];
        }
      }
    }

    /** The room outlives its last player briefly, so a quick reconnect finds the world loaded. The world itself is frozen meanwhile (D-046). */
    startLinger(): void {
      this.linger?.clear();
      this.linger = this.clock.setTimeout(() => {
        void this.disconnect();
      }, balance.world.emptyLingerSec * 1000);
    }
  };
}
