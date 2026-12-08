import { WORLD_ROOM_NAME } from "@azalea/protocol";
import { Server, matchMaker } from "@colyseus/core";
import type { Application } from "express";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { type HttpDeps, mountHttp } from "./http/app";
import { createWorldRoom } from "./rooms/WorldRoom";

export interface ServerDeps extends HttpDeps {
  /** Extra routes for local development only. The production entry never sets this. */
  extraRoutes?: (app: Application) => void;
  /** Local development only: the hour a world wakes up at (the smoke test's night). */
  startHour?: (worldId: string) => number | undefined;
  /** Local development only: the weather a world wakes up to (the smoke test's rain). */
  startWeather?: (worldId: string) => string | undefined;
  /** Local development only: quests a world wakes up with done (the smoke test's Blooming). */
  startQuests?: (worldId: string) => readonly string[] | undefined;
  /** Local development only: world flags a world wakes up with (the smoke test's forge). */
  startFlags?: (worldId: string) => readonly string[] | undefined;
  /** Dev tools in every world (D-086): stage presets, items, the hour, Pels. Off unless set. */
  devTools?: boolean;
}

/** Wires the HTTP endpoints and the world room into one Colyseus server. Does not listen yet. */
export function createGameServer(deps: ServerDeps): Server {
  // Colyseus answers every browser origin by default. Only the game's own site may call.
  matchMaker.controller.getCorsHeaders = (headers) => {
    const origin = headers.get("origin");
    const allowed = origin !== null && deps.clientOrigins.includes(origin);
    return {
      "Access-Control-Allow-Origin": allowed ? origin : (deps.clientOrigins[0] ?? "null"),
      // An uploaded world is sent gzipped (call 46).
      "Access-Control-Allow-Headers": "Authorization, Content-Type, Content-Encoding",
      Vary: "Origin",
    };
  };

  const server = new Server({
    greet: false,
    transport: new WebSocketTransport(),
    express: (app) => {
      // One proxy (the host's edge) sits in front of the server.
      app.set("trust proxy", 1);
      app.disable("x-powered-by");
      mountHttp(app, deps);
      deps.extraRoutes?.(app);
    },
  });
  // joinOrCreate with a worldId finds that world's room, or wakes the world up.
  server.define(WORLD_ROOM_NAME, createWorldRoom(deps)).filterBy(["worldId"]);
  return server;
}
