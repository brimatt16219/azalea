import { useStore } from "zustand";
import { gameBus } from "./bus";
import { readConfig } from "./config";
import { createApi } from "./net/api";
import { createSupabaseAuth } from "./net/auth";
import { createDevAuth } from "./net/devAuth";
import { createColyseusConnection } from "./net/ColyseusConnection";
import { createLobbyStore, type LobbyState } from "./stores/lobby";
import { createSessionStore, type SessionState } from "./stores/session";
import { createWorldViewStore, type WorldViewState } from "./stores/worldView";
import { createWorldsStore, type WorldsState } from "./stores/worlds";

/** The real services, wired once. Tests build the stores with fakes instead. */
export const config = readConfig(import.meta.env);
const auth = config.devAuth ? createDevAuth(config.serverUrl) : createSupabaseAuth(config);
const api = createApi({ baseUrl: config.serverUrl, getAccessToken: () => auth.getAccessToken() });

const sessionStore = createSessionStore({ auth, api });
const worldsStore = createWorldsStore(api);
const lobbyStore = createLobbyStore({
  api,
  connection: createColyseusConnection(config.serverUrl),
});

/** What the UI asks the game layer to draw. The game layer listens to it in main.tsx. */
export const worldViewStore = createWorldViewStore();
gameBus.on("world:stats", (stats) => worldViewStore.getState().setStats(stats));

/** True when the address asks for the renderer numbers (?debug). */
export const debugMode = new URLSearchParams(globalThis.location?.search ?? "").has("debug");

export const useSession = <T>(pick: (state: SessionState) => T): T => useStore(sessionStore, pick);
export const useWorlds = <T>(pick: (state: WorldsState) => T): T => useStore(worldsStore, pick);
export const useLobby = <T>(pick: (state: LobbyState) => T): T => useStore(lobbyStore, pick);
export const useWorldView = <T>(pick: (state: WorldViewState) => T): T =>
  useStore(worldViewStore, pick);
