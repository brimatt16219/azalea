import { Decoder, Encoder } from "@colyseus/schema";
import { expect, test } from "vitest";
import { PlayerPresenceState, WorldRoomState } from "./colyseus";

function addPlayer(state: WorldRoomState, sessionId: string, name: string, isGuest: boolean) {
  const player = new PlayerPresenceState();
  player.profileId = `profile-${sessionId}`;
  player.name = name;
  player.isGuest = isGuest;
  state.players.set(sessionId, player);
}

test("room state round-trips through encode and decode, including later changes", () => {
  const server = new WorldRoomState();
  addPlayer(server, "s1", "Fern", true);

  const encoder = new Encoder(server);
  const client = new WorldRoomState();
  const decoder = new Decoder(client);

  decoder.decode(encoder.encodeAll());
  expect(client.players.size).toBe(1);
  expect(client.players.get("s1")?.name).toBe("Fern");
  expect(client.players.get("s1")?.isGuest).toBe(true);
  encoder.discardChanges();

  addPlayer(server, "s2", "Bram", false);
  decoder.decode(encoder.encode());
  encoder.discardChanges();
  expect([...client.players.keys()].sort()).toEqual(["s1", "s2"]);
  expect(client.players.get("s2")?.profileId).toBe("profile-s2");

  server.players.delete("s1");
  decoder.decode(encoder.encode());
  expect([...client.players.keys()]).toEqual(["s2"]);
});
