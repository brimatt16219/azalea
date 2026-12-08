import type { StringKey } from "@azalea/content";
import { MAX_CHUNKS_PER_REQUEST, type PlayerPresence } from "@azalea/protocol";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiErrorKey, endKey } from "../errors";
import type { Api } from "../net/api";
import type { ConnectionEnd, GameConnection, WorldSession } from "../net/GameConnection";
import { PING_EVERY_MS, createPinger, type Pinger } from "../net/pinger";
import { createSeq, createSnapshotFeed, type WorldLink } from "../net/WorldLink";
import { createWorldMirror } from "../net/WorldMirror";

export type LobbyStatus = "idle" | "connecting" | "connected" | "ended";

export interface LobbyState {
  status: LobbyStatus;
  worldId: string | null;
  players: PlayerPresence[];
  selfSessionId: string | null;
  /** The world itself, once the island has fully arrived. Null while it loads. */
  link: WorldLink | null;
  /** Why the session ended, as a string to show. Null while things are fine. */
  error: StringKey | null;
  /** True when the only fix is a page refresh (the game was updated). */
  needsRefresh: boolean;
  inviteCode: string | null;
  inviteBusy: boolean;
  /** `local` opens an offline world on this device instead (call 47). */
  enter(worldId: string, local?: boolean): Promise<void>;
  leave(): void;
  createInvite(): Promise<string | null>;
}

export interface LobbyDeps {
  api: Api;
  connection: GameConnection;
  /** Offline worlds, run by a worker on this device (call 47). */
  local?: GameConnection;
}

const idle = {
  status: "idle",
  worldId: null,
  players: [],
  selfSessionId: null,
  link: null,
  error: null,
  needsRefresh: false,
  inviteCode: null,
  inviteBusy: false,
} as const satisfies Partial<LobbyState>;

export function createLobbyStore({ api, connection, local }: LobbyDeps): StoreApi<LobbyState> {
  return createStore<LobbyState>((set, get) => {
    let session: WorldSession | null = null;
    let pinger: Pinger | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    const stopPinging = () => {
      if (pingTimer !== null) clearInterval(pingTimer);
      pingTimer = null;
      pinger = null;
    };
    /** Bumped on every enter and leave, so a slow join that lost the race is thrown away. */
    let attempt = 0;

    const end = (reason: ConnectionEnd | "request", error: StringKey) => {
      session = null;
      stopPinging();
      set({
        status: "ended",
        players: [],
        selfSessionId: null,
        link: null,
        error,
        needsRefresh: reason === "protocol_mismatch",
      });
    };

    return {
      ...idle,

      async enter(worldId, offline = false) {
        session?.leave();
        session = null;
        stopPinging();
        const mine = ++attempt;
        set({ ...idle, status: "connecting", worldId });

        // A local world needs no ticket: nobody else can open it.
        const ticket = offline ? null : await api.joinToken(worldId);
        if (mine !== attempt) return;
        if (ticket && !ticket.ok) {
          end("request", apiErrorKey(ticket.error));
          return;
        }
        const via = offline && local ? local : connection;

        const mirror = createWorldMirror();
        const feed = createSnapshotFeed();
        let joinedSession: WorldSession | null = null;
        // The zone whose chunks we asked for: after a gangplank, the new one's are asked for too.
        let asked: string | null = null;
        // The welcome can arrive before the join call returns, so both paths end here.
        const progress = () => {
          const live = joinedSession;
          if (mine !== attempt || !live) return;
          if (mirror.zoneId !== null && asked !== mirror.zoneId) {
            asked = mirror.zoneId;
            const coords = mirror.chunkCoords();
            for (let i = 0; i < coords.length; i += MAX_CHUNKS_PER_REQUEST) {
              live.send({
                type: "requestChunks",
                payload: {
                  zoneId: mirror.zoneId,
                  coords: coords.slice(i, i + MAX_CHUNKS_PER_REQUEST),
                },
              });
            }
          }
          if (mirror.ready && !get().link) {
            set({
              link: {
                mirror,
                sessionId: live.sessionId,
                send: (message) => live.send(message),
                nextSeq: createSeq(),
                snapshot: feed.snapshot,
                onSnapshot: feed.onSnapshot,
                rttMs: () => pinger?.rttMs() ?? 0,
              },
            });
          }
        };

        const joined = await via.join(worldId, ticket?.ok ? ticket.data.token : "", {
          onPlayers: (players) => {
            if (mine === attempt) set({ players });
          },
          onState: (snapshot) => {
            if (mine === attempt) feed.push(snapshot);
          },
          onMessage: (message) => {
            if (mine !== attempt) return;
            if (message.type === "pong") pinger?.pong(message.payload.seq);
            mirror.apply(message);
            progress();
          },
          onEnd: (reason) => {
            if (mine === attempt) end(reason, endKey(reason));
          },
        });
        if (mine !== attempt) {
          if (joined.ok) joined.session.leave();
          return;
        }
        if (!joined.ok) {
          end(joined.reason, endKey(joined.reason));
          return;
        }
        session = joined.session;
        joinedSession = joined.session;
        const live = joined.session;
        pinger = createPinger(
          (message) => live.send(message),
          () => performance.now(),
        );
        pinger.ping();
        pingTimer = setInterval(() => pinger?.ping(), PING_EVERY_MS);
        set({ status: "connected", selfSessionId: joined.session.sessionId });
        progress();
      },

      leave() {
        attempt += 1;
        stopPinging();
        session?.leave();
        session = null;
        set({ ...idle });
      },

      async createInvite() {
        const { worldId, inviteBusy } = get();
        if (!worldId || inviteBusy) return null;
        set({ inviteBusy: true });
        const result = await api.createInvite(worldId);
        if (get().worldId !== worldId) return null;
        if (!result.ok) {
          set({ inviteBusy: false, error: apiErrorKey(result.error) });
          return null;
        }
        set({ inviteBusy: false, inviteCode: result.data.code, error: null });
        return result.data.code;
      },
    };
  });
}
