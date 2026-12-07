import { Decoder, Encoder, type Schema } from "@colyseus/schema";
import { expect, test } from "vitest";
import {
  CreatureState,
  DropState,
  MemberState,
  PlayerState,
  WorldRoomState,
  ZoneSyncState,
} from "./colyseus";
import { CREATURE_ACTIONS, FACINGS, PLAYER_ACTIONS, codeOf, fromCode } from "./state";

function addPlayer(state: ZoneSyncState, sessionId: string, name: string, isGuest: boolean) {
  const player = new PlayerState();
  player.profileId = `profile-${sessionId}`;
  player.name = name;
  player.isGuest = isGuest;
  player.x = 2.5;
  player.y = 4.5;
  player.h = 18;
  player.facing = codeOf(FACINGS, "left");
  player.action = codeOf(PLAYER_ACTIONS, "walk");
  player.held = "item.wood_axe";
  player.hair = 1;
  player.outfit = 2;
  player.lastSeq = 70_000;
  state.players.set(sessionId, player);
}

/**
 * An encoder and a decoder over one root. A zone's state is tested as a root
 * of its own: which zone a client is sent is the room's view, tested over a
 * real connection in the server's tests.
 */
function link<T extends Schema>(make: () => T) {
  const server = make();
  const encoder = new Encoder(server);
  const client = make();
  const decoder = new Decoder(client);
  return {
    server,
    client,
    /** Sends everything once, then only what changed. */
    full: () => {
      decoder.decode(encoder.encodeAll());
      encoder.discardChanges();
    },
    patch: () => {
      decoder.decode(encoder.encode());
      encoder.discardChanges();
    },
  };
}

const zone = () => new ZoneSyncState();
const room = () => new WorldRoomState();

test("players round-trip through encode and decode, including later changes", () => {
  const { server, client, full, patch } = link(zone);
  addPlayer(server, "s1", "Fern", true);
  full();
  expect(client.players.size).toBe(1);
  expect(client.players.get("s1")?.name).toBe("Fern");
  expect(client.players.get("s1")?.isGuest).toBe(true);

  addPlayer(server, "s2", "Bram", false);
  patch();
  expect([...client.players.keys()].sort()).toEqual(["s1", "s2"]);
  expect(client.players.get("s2")?.profileId).toBe("profile-s2");

  server.players.delete("s1");
  patch();
  expect([...client.players.keys()]).toEqual(["s2"]);
});

test("a player's place, look and last input arrive as sent", () => {
  const { server, client, full, patch } = link(zone);
  addPlayer(server, "s1", "Fern", false);
  full();
  const seen = client.players.get("s1");
  expect(seen?.x).toBe(2.5);
  expect(seen?.y).toBe(4.5);
  expect(seen?.h).toBe(18);
  expect(fromCode(FACINGS, seen?.facing ?? 0)).toBe("left");
  expect(fromCode(PLAYER_ACTIONS, seen?.action ?? 0)).toBe("walk");
  expect(seen?.held).toBe("item.wood_axe");
  expect([seen?.hair, seen?.outfit]).toEqual([1, 2]);
  expect(seen?.lastSeq).toBe(70_000);

  const moving = server.players.get("s1");
  if (!moving) throw new Error("no player");
  moving.x = 3.25;
  moving.h = 17;
  moving.held = "";
  moving.lastSeq = 70_001;
  patch();
  expect(client.players.get("s1")?.x).toBe(3.25);
  expect(client.players.get("s1")?.h).toBe(17);
  expect(client.players.get("s1")?.held).toBe("");
  expect(client.players.get("s1")?.lastSeq).toBe(70_001);
});

test("drops are synced, and a merged pile can pass 255", () => {
  const { server, client, full, patch } = link(zone);
  full();
  const drop = new DropState();
  drop.item = "item.leaves";
  drop.count = 300;
  drop.x = 2.5;
  drop.y = 1.5;
  drop.h = 18;
  drop.blink = false;
  server.drops.set("7", drop);
  patch();
  expect(client.drops.get("7")?.item).toBe("item.leaves");
  expect(client.drops.get("7")?.count).toBe(300);

  drop.blink = true;
  patch();
  expect(client.drops.get("7")?.blink).toBe(true);
  server.drops.delete("7");
  patch();
  expect(client.drops.size).toBe(0);
});

test("creatures are synced with their health and statuses", () => {
  const { server, client, full, patch } = link(zone);
  full();
  const creature = new CreatureState();
  creature.def = "creature.puffbun";
  creature.x = 4.5;
  creature.y = 6.25;
  creature.h = 18;
  creature.action = codeOf(CREATURE_ACTIONS, "windup");
  creature.health = 128;
  creature.statuses = "status.slowed";
  server.creatures.set("3", creature);
  patch();
  expect(client.creatures.get("3")).toMatchObject({
    def: "creature.puffbun",
    x: 4.5,
    h: 18,
    health: 128,
    statuses: "status.slowed",
  });
  expect(fromCode(CREATURE_ACTIONS, client.creatures.get("3")?.action ?? 0)).toBe("windup");
  server.creatures.delete("3");
  patch();
  expect(client.creatures.size).toBe(0);
});

test("the roster and the calendar reach everyone", () => {
  const { server, client, full, patch } = link(room);
  full();
  const member = new MemberState();
  member.profileId = "profile-s1";
  member.name = "Fern";
  member.isGuest = false;
  member.zoneId = "zone.meadow_shelf";
  server.roster.set("s1", member);
  server.tick = 4_000_000;
  server.day = 300;
  server.minute = 1199;
  server.weather = "weather.rain";
  server.current = 3;
  patch();
  expect(client.roster.get("s1")).toMatchObject({ name: "Fern", zoneId: "zone.meadow_shelf" });
  expect(client.tick).toBe(4_000_000);
  expect([client.day, client.minute, client.weather, client.current]).toEqual([
    300,
    1199,
    "weather.rain",
    3,
  ]);
});

test("facings and actions keep their numbers, and unknown numbers read as the first", () => {
  expect(FACINGS).toEqual(["down", "up", "left", "right"]);
  expect(PLAYER_ACTIONS).toEqual(["idle", "walk", "tool", "falling", "sleep", "sit"]);
  expect(codeOf(PLAYER_ACTIONS, "falling")).toBe(3);
  expect(fromCode(FACINGS, 3)).toBe("right");
  expect(fromCode(FACINGS, 9)).toBe("down");
});
