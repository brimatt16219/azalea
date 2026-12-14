import { balance } from "@azalea/content";
import {
  WorldHost,
  type SyncCreature,
  type SyncDrop,
  type SyncPlayer,
  type SyncView,
  type SyncVillager,
  type SyncAnimal,
  type SyncBug,
  type SyncCart,
  type Transport,
} from "@azalea/host";
import { closeCodeForReject } from "@azalea/protocol";
import {
  CreatureState,
  AnimalState,
  BugState,
  CartState,
  DropState,
  MemberState,
  PlayerState,
  VillagerState,
  WorldRoomState,
  ZoneSyncState,
} from "@azalea/protocol/colyseus";
import { SIM_TICK_MS } from "@azalea/sim";
import { type Client, Room, ServerError } from "@colyseus/core";
import { StateView } from "@colyseus/schema";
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
  "skin",
  "eyes",
  "dye",
  "pet",
  "petX",
  "petY",
  "petH",
  "lastSeq",
  "woozy",
  "hearts",
  "maxHearts",
  "line",
  "down",
  "statuses",
] as const satisfies readonly (keyof SyncPlayer)[];
const DROP_FIELDS = [
  "item",
  "count",
  "x",
  "y",
  "h",
  "blink",
  "owner",
] as const satisfies readonly (keyof SyncDrop)[];
const MEMBER_FIELDS = [
  "profileId",
  "name",
  "isGuest",
  "zoneId",
] as const satisfies readonly (keyof SyncPlayer)[];
const VILLAGER_FIELDS = [
  "x",
  "y",
  "h",
  "facing",
  "action",
  "health",
] as const satisfies readonly (keyof SyncVillager)[];
const ANIMAL_FIELDS = [
  "def",
  "x",
  "y",
  "h",
  "asleep",
  "ready",
  "coat",
  "young",
  "genes",
] as const satisfies readonly (keyof SyncAnimal)[];
const BUG_FIELDS = ["def", "x", "y", "h"] as const satisfies readonly (keyof SyncBug)[];
const CART_FIELDS = [
  "item",
  "x",
  "y",
  "h",
  "cx",
  "cy",
  "cz",
  "from",
  "t",
  "speed",
  "wind",
  "behind",
  "riders",
  "throttle",
  "charge",
  "schedule",
  "stop",
  "why",
] as const satisfies readonly (keyof SyncCart)[];
const CREATURE_FIELDS = [
  "def",
  "x",
  "y",
  "h",
  "facing",
  "action",
  "health",
  "statuses",
  "strands",
  "sky",
] as const satisfies readonly (keyof SyncCreature)[];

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
    /** The zone state each client's view holds (v0.4, 3.2). */
    readonly watching = new Map<string, ZoneSyncState>();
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
      // Each client sees only the zone its player is in (chapter 02).
      client.view = new StateView();
      const result = await host.join(
        {
          sessionId: client.sessionId,
          profileId: auth.profileId,
          name: auth.name,
          isGuest: auth.isGuest,
          // Only the owner blanks signs and turns the filter (call 26).
          owner: (await deps.repo.getRole(auth.worldId, auth.profileId)) === "owner",
          protocolVersion: parsed.success ? parsed.data.protocolVersion : undefined,
        },
        deps.nowMs(),
      );
      if (!result.ok) {
        this.sockets.delete(client.sessionId);
        this.watching.delete(client.sessionId);
        throw new ServerError(JOIN_REFUSED, result.reason);
      }
      this.linger?.clear();
      this.linger = undefined;
    }

    override onLeave(client: Client): void {
      this.sockets.delete(client.sessionId);
      this.watching.delete(client.sessionId);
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
     * what changed so Colyseus sends small patches. Players, drops and
     * villagers go into their zone's state, and each client's view holds the
     * zone its player is in, so nobody is sent another zone's comings and
     * goings (v0.4, 3.2).
     */
    applyView(view: SyncView): void {
      if (this.state.blooms !== view.blooms) this.state.blooms = view.blooms;
      this.state.tick = view.tick;
      if (this.state.day !== view.day) this.state.day = view.day;
      if (this.state.minute !== view.minute) this.state.minute = view.minute;
      if (this.state.weather !== view.weather) this.state.weather = view.weather;
      if (this.state.current !== view.current) this.state.current = view.current;
      if (this.state.wind !== view.wind) this.state.wind = view.wind;
      if (this.state.forecast !== view.forecast) this.state.forecast = view.forecast;
      mirror(this.state.roster, view.players, () => new MemberState(), MEMBER_FIELDS);

      const byZone = new Map<string, Grouped>();
      const group = (zoneId: string): Grouped => {
        let found = byZone.get(zoneId);
        if (!found) {
          found = {
            players: new Map(),
            drops: new Map(),
            villagers: new Map(),
            creatures: new Map(),
            animals: new Map(),
            bugs: new Map(),
            carts: new Map(),
          };
          byZone.set(zoneId, found);
        }
        return found;
      };
      for (const [key, player] of view.players) group(player.zoneId).players.set(key, player);
      for (const [key, drop] of view.drops) group(drop.zoneId).drops.set(key, drop);
      for (const [key, villager] of view.villagers) {
        group(villager.zoneId).villagers.set(key, villager);
      }
      // A creature is known by its number in its zone, as the combat messages name it.
      for (const creature of view.creatures.values()) {
        group(creature.zoneId).creatures.set(String(creature.id), creature);
      }
      for (const [key, animal] of view.animals) group(animal.zoneId).animals.set(key, animal);
      for (const [key, bug] of view.bugs) {
        group(bug.zoneId).bugs.set(key.slice(bug.zoneId.length + 1), bug);
      }
      // A cart is known by its id in its zone, as the cart message names it.
      for (const [key, cart] of view.carts) {
        group(cart.zoneId).carts.set(key.slice(cart.zoneId.length + 1), cart);
      }
      const { zones } = this.state;
      for (const zoneId of [...zones.keys()]) if (!byZone.has(zoneId)) zones.delete(zoneId);
      for (const [zoneId, grouped] of byZone) {
        let zone = zones.get(zoneId);
        if (!zone) {
          zone = new ZoneSyncState();
          zones.set(zoneId, zone);
        }
        mirror(zone.players, grouped.players, () => new PlayerState(), PLAYER_FIELDS);
        mirror(zone.drops, grouped.drops, () => new DropState(), DROP_FIELDS);
        mirror(zone.villagers, grouped.villagers, () => new VillagerState(), VILLAGER_FIELDS);
        mirror(zone.creatures, grouped.creatures, () => new CreatureState(), CREATURE_FIELDS);
        mirror(zone.animals, grouped.animals, () => new AnimalState(), ANIMAL_FIELDS);
        mirror(zone.carts, grouped.carts, () => new CartState(), CART_FIELDS);
        mirror(zone.bugs, grouped.bugs, () => new BugState(), BUG_FIELDS);
      }

      for (const [sessionId, client] of this.sockets) {
        const zoneId = view.players.get(sessionId)?.zoneId;
        const next = zoneId === undefined ? undefined : zones.get(zoneId);
        const was = this.watching.get(sessionId);
        if (next === was || !client.view) continue;
        if (was && client.view.has(was)) client.view.remove(was);
        if (next) {
          client.view.add(next);
          this.watching.set(sessionId, next);
        } else {
          this.watching.delete(sessionId);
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

interface Grouped {
  players: Map<string, SyncPlayer>;
  drops: Map<string, SyncDrop>;
  villagers: Map<string, SyncVillager>;
  creatures: Map<string, SyncCreature>;
  animals: Map<string, SyncAnimal>;
  carts: Map<string, SyncCart>;
  bugs: Map<string, SyncBug>;
}

/** A Schema map that can be read and written by key, as `MapSchema` is. */
interface SchemaMap<T> {
  keys(): IterableIterator<string>;
  get(key: string): T | undefined;
  set(key: string, value: T): unknown;
  delete(key: string): unknown;
}

/**
 * Makes a Schema map hold what `from` holds, writing only the fields that
 * changed so Colyseus sends small patches.
 */
function mirror<From extends object, To extends object>(
  to: SchemaMap<To>,
  from: ReadonlyMap<string, From>,
  make: () => To,
  fields: readonly (keyof From & keyof To)[],
): void {
  for (const key of [...to.keys()]) if (!from.has(key)) to.delete(key);
  for (const [key, source] of from) {
    let target = to.get(key);
    if (!target) {
      target = make();
      for (const field of fields) Object.assign(target, { [field]: source[field] });
      to.set(key, target);
      continue;
    }
    for (const field of fields) {
      if (target[field] !== (source[field] as unknown)) {
        Object.assign(target, { [field]: source[field] });
      }
    }
  }
}
