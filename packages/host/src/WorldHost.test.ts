import { balance } from "@azalea/content";
import { PROTOCOL_VERSION, parseServerMessage } from "@azalea/protocol";
import { SIM_TICK_MS } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { MemoryStorage, MemoryTransport } from "./memory";
import { MAX_CATCH_UP_TICKS, MESSAGE_BURST, WorldHost, type JoinRequest } from "./WorldHost";

async function setup(storage = new MemoryStorage()) {
  const transport = new MemoryTransport();
  const host = await WorldHost.create({ worldId: "w1", transport, storage, seed: 42, nowMs: 0 });
  return { host, transport, storage };
}

const player = (n: number, overrides: Partial<JoinRequest> = {}): JoinRequest => ({
  sessionId: `s${n}`,
  profileId: `p${n}`,
  name: `Player ${n}`,
  isGuest: true,
  protocolVersion: PROTOCOL_VERSION,
  ...overrides,
});

describe("joining and leaving", () => {
  test("two players join and both appear in the players list", async () => {
    const { host, transport } = await setup();
    expect(host.join(player(1, { name: "Fern" }), 0)).toEqual({ ok: true });
    expect(host.join(player(2, { name: "Bram", isGuest: false }), 0)).toEqual({ ok: true });

    expect(transport.names()).toEqual(["Bram", "Fern"]);
    expect(transport.players.get("s2")).toEqual({
      sessionId: "s2",
      profileId: "p2",
      name: "Bram",
      isGuest: false,
    });
    expect(host.playerCount).toBe(2);
  });

  test("each player is welcomed with their own ids and the protocol version", async () => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    host.join(player(2), 0);
    const welcomes = transport.messages("s1", "welcome");
    expect(welcomes).toHaveLength(1);
    expect(welcomes[0]).toMatchObject({
      protocolVersion: PROTOCOL_VERSION,
      sessionId: "s1",
      profileId: "p1",
      worldId: "w1",
      zoneId: "home",
      bounds: { minX: -22, minY: -22, maxX: 25, maxY: 25 },
    });
    // What the host sends must pass the same check the client runs on it.
    expect(parseServerMessage("welcome", welcomes[0]).ok).toBe(true);
    expect(transport.messages("s2", "welcome")).toHaveLength(1);
  });

  test("when one player leaves, the other no longer sees them", async () => {
    const { host, transport } = await setup();
    host.join(player(1, { name: "Fern" }), 0);
    host.join(player(2, { name: "Bram" }), 0);
    host.leave("s1");
    expect(transport.names()).toEqual(["Bram"]);
    expect(host.playerCount).toBe(1);
  });

  test("leaving twice, or leaving without joining, is harmless", async () => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    host.leave("s1");
    host.leave("s1");
    host.leave("ghost");
    expect(transport.players.size).toBe(0);
  });

  test("a solo player can join an empty world", async () => {
    const { host, transport } = await setup();
    expect(host.join(player(1), 0)).toEqual({ ok: true });
    expect(transport.names()).toEqual(["Player 1"]);
  });
});

describe("refusals", () => {
  test.each([
    ["an older version", PROTOCOL_VERSION - 1],
    ["a newer version", PROTOCOL_VERSION + 1],
    ["a missing version", undefined],
    ["a version of the wrong type", String(PROTOCOL_VERSION)],
  ])("a client with %s is asked to refresh", async (_name, protocolVersion) => {
    const { host, transport } = await setup();
    expect(host.join(player(1, { protocolVersion }), 0)).toEqual({
      ok: false,
      reason: "protocol_mismatch",
    });
    expect(transport.players.size).toBe(0);
    expect(transport.sent.size).toBe(0);
  });

  test("a full world refuses the next player kindly and keeps everyone else", async () => {
    const { host, transport } = await setup();
    for (let n = 1; n <= balance.world.maxMembers; n++) {
      expect(host.join(player(n), 0)).toEqual({ ok: true });
    }
    expect(host.join(player(99), 0)).toEqual({ ok: false, reason: "world_full" });
    expect(transport.players.size).toBe(balance.world.maxMembers);
  });

  test("the same session cannot join twice", async () => {
    const { host } = await setup();
    host.join(player(1), 0);
    expect(host.join(player(1), 0)).toEqual({ ok: false, reason: "not_allowed" });
  });

  test("a profile joining from a second tab takes over from the first", async () => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    expect(host.join(player(1, { sessionId: "s1b" }), 0)).toEqual({ ok: true });
    expect([...transport.players.keys()]).toEqual(["s1b"]);
    expect(transport.closed).toEqual([{ sessionId: "s1", reason: "signed_in_elsewhere" }]);
  });

  test("taking over your own seat works even when the world is full", async () => {
    const { host, transport } = await setup();
    for (let n = 1; n <= balance.world.maxMembers; n++) host.join(player(n), 0);
    expect(host.join(player(1, { sessionId: "s1b" }), 0)).toEqual({ ok: true });
    expect(transport.players.size).toBe(balance.world.maxMembers);
  });
});

describe("messages", () => {
  test("ping is answered with a pong carrying the same sequence number", async () => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    host.handleMessage("s1", "ping", { seq: 7 }, 0);
    expect(transport.messages("s1", "pong")).toEqual([{ seq: 7 }]);
  });

  test.each([
    ["an unknown type", "giveItems", { item: "item.gold", count: 999 }],
    ["a malformed payload", "ping", { seq: "seven" }],
    ["an extra field", "ping", { seq: 1, admin: true }],
    ["a non-string type", 42, {}],
  ])("%s is rejected and changes nothing", async (_name, type, payload) => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    host.handleMessage("s1", type, payload, 0);
    expect(transport.messages("s1", "reject")).toEqual([{ reason: "bad_message" }]);
    expect(transport.messages("s1", "pong")).toEqual([]);
  });

  test("messages from a session that never joined are ignored", async () => {
    const { host, transport } = await setup();
    host.handleMessage("stranger", "ping", { seq: 1 }, 0);
    expect(transport.sent.size).toBe(0);
  });

  test("a flood is rate limited, and only for the player flooding", async () => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    host.join(player(2), 0);
    for (let i = 0; i < MESSAGE_BURST + 30; i++) host.handleMessage("s1", "ping", { seq: i }, 0);

    expect(transport.messages("s1", "pong")).toHaveLength(MESSAGE_BURST);
    expect(transport.messages("s1", "reject")).toHaveLength(30);
    expect(transport.messages("s1", "reject")[0]).toEqual({ reason: "rate_limited" });

    host.handleMessage("s2", "ping", { seq: 1 }, 0);
    expect(transport.messages("s2", "pong")).toEqual([{ seq: 1 }]);
  });

  test("the allowance comes back after a short wait", async () => {
    const { host, transport } = await setup();
    host.join(player(1), 0);
    for (let i = 0; i < MESSAGE_BURST; i++) host.handleMessage("s1", "ping", { seq: i }, 0);
    host.handleMessage("s1", "ping", { seq: 100 }, 0);
    host.handleMessage("s1", "ping", { seq: 101 }, 1000);
    expect(transport.messages("s1", "pong").at(-1)).toEqual({ seq: 101 });
  });
});

describe("tick loop", () => {
  test("runs fixed steps for the time that has passed and keeps the remainder", async () => {
    const { host } = await setup();
    expect(host.advance(SIM_TICK_MS * 3)).toBe(3);
    expect(host.advance(SIM_TICK_MS * 3 + 20)).toBe(0);
    expect(host.advance(SIM_TICK_MS * 4)).toBe(1);
    expect(host.tick).toBe(4);
  });

  test("a long stall does not fast-forward the world", async () => {
    const { host } = await setup();
    expect(host.advance(60_000)).toBe(MAX_CATCH_UP_TICKS);
    expect(host.advance(60_000 + SIM_TICK_MS)).toBe(1);
  });

  test("a clock that goes backwards runs nothing", async () => {
    const { host } = await setup();
    host.advance(1000);
    const before = host.tick;
    expect(host.advance(500)).toBe(0);
    expect(host.tick).toBe(before);
  });
});

describe("saving", () => {
  test("stop saves the world, removes players and refuses new ones", async () => {
    const { host, transport, storage } = await setup();
    host.join(player(1), 0);
    host.advance(SIM_TICK_MS * 5);
    await host.stop();

    expect(storage.worlds.get("w1")?.time.tick).toBe(5);
    expect(transport.players.size).toBe(0);
    expect(host.join(player(2), 0)).toEqual({ ok: false, reason: "not_allowed" });
    expect(host.advance(10_000)).toBe(0);
  });

  test("stopping twice saves once", async () => {
    const { host, storage } = await setup();
    await host.stop();
    await host.stop();
    expect(storage.saves).toBe(1);
  });

  test("a world resumes from its save, not from scratch", async () => {
    const storage = new MemoryStorage();
    const first = await setup(storage);
    first.host.advance(SIM_TICK_MS * 8);
    await first.host.stop();

    const second = await setup(storage);
    expect(second.host.tick).toBe(8);
    second.host.advance(SIM_TICK_MS * 2);
    expect(second.host.tick).toBe(10);
  });
});
