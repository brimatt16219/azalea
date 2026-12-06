import { balance } from "@azalea/content";
import {
  FACINGS,
  PLAYER_ACTIONS,
  PROTOCOL_VERSION,
  fromCode,
  parseServerMessage,
} from "@azalea/protocol";
import { decodeChunk } from "@azalea/sim";
import { LAWN, defs, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, WORLD, type Client } from "./testing/rig";

const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };

describe("joining (section 8)", () => {
  test("a new player is welcomed onto the starter island with empty hands", async () => {
    const rig = await Rig.fresh();
    const ada = await rig.join("p1", { name: "Ada", guest: true });
    const [welcome] = ada.got("welcome");
    expect(parseServerMessage("welcome", welcome).ok).toBe(true);
    expect(welcome).toMatchObject({
      protocolVersion: PROTOCOL_VERSION,
      sessionId: ada.sessionId,
      profileId: "p1",
      worldId: WORLD,
      zoneId: "home",
      bounds: { minX: -22, minY: -22, maxX: 25, maxY: 25 },
      tick: 0,
      chat: [],
    });
    expect(welcome?.character.inventory).toEqual(Array.from({ length: 36 }, () => null));
    expect(ada.player.body).toMatchObject({ x: 2.5, y: 4.5, h: 18 });
    expect(rig.transport.view.players.get(ada.sessionId)).toMatchObject({
      profileId: "p1",
      name: "Ada",
      isGuest: true,
      x: 2.5,
      y: 4.5,
      h: 18,
      held: "",
    });
    expect(rig.host.playerCount).toBe(1);
  });

  test("new characters are nudged apart along the south row", async () => {
    const rig = await Rig.fresh();
    const spots = [];
    for (const id of ["a", "b", "c"]) {
      const { body } = (await rig.join(id)).player;
      spots.push([body.x, body.y]);
    }
    expect(spots).toEqual([
      [2.5, 4.5],
      [3.2, 4.5],
      [1.8, 4.5],
    ]);
  });

  test("an old client is turned away, and so is a ninth player", async () => {
    const rig = await Rig.fresh();
    const request = { sessionId: "s", profileId: "p", name: "Old", isGuest: false };
    expect(await rig.host.join({ ...request, protocolVersion: 1 }, rig.now)).toEqual({
      ok: false,
      reason: "protocol_mismatch",
    });
    for (let i = 0; i < balance.world.maxMembers; i++) await rig.join(`p${i}`);
    expect(await rig.host.join({ ...request, protocolVersion: PROTOCOL_VERSION }, rig.now)).toEqual(
      { ok: false, reason: "world_full" },
    );
    expect(rig.host.playerCount).toBe(8);
  });

  test("a second window takes over the same character", async () => {
    const rig = await Rig.fresh();
    const first = await rig.join("a");
    first.walk(-1, 0, 3);
    const stood = first.player.body;
    const second = await rig.join("a");
    expect(rig.transport.closed).toEqual([
      { sessionId: first.sessionId, reason: "signed_in_elsewhere" },
    ]);
    expect([...rig.transport.view.players.keys()]).toEqual([second.sessionId]);
    expect(second.player.body).toEqual(stood);
    // The old window is not heard any more.
    first.walk(-1, 0, 3);
    expect(second.player.body).toEqual(stood);
    expect(rig.host.playerCount).toBe(1);
  });

  test("a returning character stands where it was saved, or at spawn if that spot is gone", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [3.5, 2.5], items: stacks("item.twig", 4) },
      b: { at: [20.5, 20.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.player.body).toMatchObject({ x: 3.5, y: 2.5, h: 18 });
    expect(a.got("welcome")[0]?.character.inventory[0]).toEqual({ item: "item.twig", count: 4 });
    expect(b.player.body).toMatchObject({ x: 0.5, y: 0.5, h: 18 });
  });

  test("a look can be changed, is seen by everyone and is kept", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    expect(a.send("setAppearance", { hair: 2, outfit: 1 })).toBeUndefined();
    rig.run(2);
    expect(rig.transport.view.players.get(a.sessionId)).toMatchObject({ hair: 2, outfit: 1 });
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.appearance).toEqual({ hair: 2, outfit: 1 });
  });
});

describe("leaving (section 8)", () => {
  test("a dropped player's character waits 30 s while others are here, then leaves", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    await rig.join("b");
    a.leave();
    expect(rig.host.playerCount).toBe(1);
    expect(rig.transport.view.players.has("away:a")).toBe(true);
    rig.run(599);
    expect(rig.host.state.players.has("a")).toBe(true);
    rig.run(2);
    expect(rig.host.state.players.has("a")).toBe(false);
    expect(rig.transport.view.players.size).toBe(1);
  });

  test("coming back inside the window resumes the character where it stood", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    await rig.join("b");
    a.walk(-1, 0, 4);
    const stood = a.player.body;
    a.leave();
    rig.run(100);
    const back = await rig.join("a");
    expect(back.player.body).toEqual(stood);
    expect([...rig.transport.view.players.keys()].sort()).toEqual(["b#2", back.sessionId].sort());
    rig.run(700);
    expect(rig.host.state.players.has("a")).toBe(true);
  });
});

describe("messages (section 7)", () => {
  test("a player gets the chunks they ask for, with what everyone may know", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    expect(a.send("requestChunks", HOME_CHUNK)).toBeUndefined();
    const [chunk] = a.got("chunk");
    expect(parseServerMessage("chunk", chunk).ok).toBe(true);
    expect(decodeChunk(chunk?.bytes ?? new Uint8Array(), defs.blockTable).ok).toBe(true);
    expect(chunk?.tileEntities).toEqual([{ def: "te.azalea", x: 2, y: 3, z: 9, state: {} }]);
    expect(a.send("requestChunks", { zoneId: "elsewhere", coords: [{ cx: 0, cy: 0 }] })).toBe(
      "not_allowed",
    );
  });

  test("ping is answered, and the shared state shows where a player faces and what they do", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [3.5, 2.5], items: stacks("item.wood_axe") } });
    const a = await rig.join("a");
    a.send("ping");
    expect(a.got("pong")).toHaveLength(1);
    a.walk(-1, 0, 1);
    rig.run(2);
    const seen = () => rig.transport.view.players.get(a.sessionId);
    expect(fromCode(FACINGS, seen()?.facing ?? 0)).toBe("left");
    expect(fromCode(PLAYER_ACTIONS, seen()?.action ?? 0)).toBe("walk");
    expect(seen()?.held).toBe("item.wood_axe");
    expect(seen()?.lastSeq).toBe(rig.seq);
    rig.run(10);
    expect(fromCode(PLAYER_ACTIONS, seen()?.action ?? 0)).toBe("idle");
    expect(rig.transport.view.tick).toBe(rig.host.tick);
  });

  test("more input time than has passed is dropped, and three strikes are told (acceptance test 4)", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5] } });
    const a = await rig.join("a");
    const push = () => a.send("input", { dx: 1, dy: 0, leap: false, dtMs: 100 });
    // 250 ms of credit covers two inputs. The next three are dropped.
    expect([push(), push(), push(), push(), push()]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      "too_fast",
    ]);
    expect(a.player.body.x).toBeCloseTo(2.3);
    rig.wait(1);
    expect(push()).toBeUndefined();
    expect(a.player.body.x).toBeCloseTo(2.7);
  });

  test("the edge holds without Leap. With it the player falls and is back at spawn with everything (acceptance test 3)", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [6.5, 1.5], items: stacks("item.twig", 5) } });
    const a = await rig.join("a");
    a.walk(1, 0, 10);
    expect(a.player.body.x).toBeLessThan(7);
    expect(a.player.body.fallMs).toBe(0);

    a.walk(1, 0, 2, true);
    expect(a.player.body.fallMs).toBeGreaterThan(0);
    rig.run(2);
    const action = rig.transport.view.players.get(a.sessionId)?.action ?? 0;
    expect(fromCode(PLAYER_ACTIONS, action)).toBe("falling");
    a.walk(0, 0, 13);
    expect(a.events("respawn")).toHaveLength(0);
    a.walk(0, 0, 3);
    expect(a.events("respawn")).toHaveLength(1);
    expect(a.player.body).toMatchObject({ x: 0.5, y: 0.5, h: 18, fallMs: 0 });
    expect(a.has("item.twig")).toBe(5);
  });

  test("bad shapes, far cells and slots past 44 are refused and change nothing (acceptance test 36)", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5], items: stacks("item.dirt", 3) } });
    const a = await rig.join("a");
    const before = rig.host.state;
    const bad: [unknown, unknown][] = [
      ["dance", {}],
      [7, {}],
      ["place", { seq: 1, slot: 45, x: 2, y: 1, z: 9 }],
      ["place", { seq: 2, slot: 0, x: 999, y: 1, z: 9 }],
      ["place", { seq: 3, slot: 0, x: 2, y: 1, z: 16 }],
      ["breakStart", { seq: 4, x: 2, y: 1, z: 8, extra: true }],
      ["input", { seq: 5, dx: 2, dy: 0, leap: false, dtMs: 100 }],
      ["input", { seq: 6, dx: 1, dy: 0, leap: false, dtMs: 5000 }],
      ["selectSlot", { slot: 9 }],
      ["craft", { seq: 7, recipeId: "recipe.planks", count: 1, x: 2 }],
      ["chat", null],
    ];
    for (const [type, payload] of bad) a.raw(type, payload);
    expect(a.got("reject").map((reject) => reject.reason)).toEqual(bad.map(() => "bad_message"));
    expect(rig.host.state).toBe(before);
    // Someone who is not in the world is not heard at all.
    rig.host.handleMessage("ghost", "place", { seq: 1, slot: 0, x: 2, y: 1, z: 9 }, rig.now);
    expect(rig.host.state).toBe(before);
  });

  test("actions faster than the limit are refused until time has passed", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    const { burst } = balance.net.rates.action;
    for (let i = 0; i < burst; i++) expect(a.send("selectSlot", { slot: i % 9 })).toBeUndefined();
    expect(a.send("selectSlot", { slot: 0 })).toBe("rate_limited");
    expect(a.player.selected).toBe((burst - 1) % 9);
    rig.wait(1);
    expect(a.send("selectSlot", { slot: 0 })).toBeUndefined();
  });
});

describe("chat (7.6, acceptance test 35)", () => {
  test("a line is cleaned, stamped by the host and sent to everyone", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a", { name: "Ada" });
    const b = await rig.join("b");
    expect(a.send("chat", { text: "  hi\u0007 there  " })).toBeUndefined();
    const line = { from: { profileId: "a", name: "Ada" }, text: "hi there", ts: rig.now };
    // Ada heard Ben come in.
    expect(a.got("chat")).toEqual([
      { from: { profileId: "b", name: "b" }, text: "", ts: rig.now, about: "join" },
      line,
    ]);
    expect(b.got("chat")).toEqual([line]);
    expect(a.send("chat", { text: "x".repeat(200) })).toBeUndefined();
    expect(a.send("chat", { text: "x".repeat(201) })).toBe("chat_too_long");
    expect(a.send("chat", { text: "   " })).toBe("bad_message");
    expect(b.got("chat")).toHaveLength(2);
  });

  test("everyone else hears when someone joins or leaves, and the history keeps none of it", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a", { name: "Ada" });
    // Nobody else is here to tell.
    expect(a.got("chat")).toEqual([]);
    const b = await rig.join("b", { name: "Ben" });
    const about = (client: Client) =>
      client.got("chat").map((line) => [line.from.name, line.about]);
    expect(about(a)).toEqual([["Ben", "join"]]);
    expect(b.got("chat")).toEqual([]);

    // A second tab takes over without a word.
    const again = await rig.join("b", { name: "Ben" });
    expect(about(a)).toEqual([["Ben", "join"]]);

    again.leave();
    expect(about(a)).toEqual([
      ["Ben", "join"],
      ["Ben", "leave"],
    ]);
    // Coming back within the grace period is still news.
    await rig.join("b", { name: "Ben" });
    expect(about(a).at(-1)).toEqual(["Ben", "join"]);

    const c = await rig.join("c");
    expect(c.got("welcome")[0]?.chat).toEqual([]);
    expect(rig.storage.worlds.get(WORLD)?.chat ?? []).toEqual([]);
  });

  test("too many lines at once are refused, and a new joiner gets the last 50", async () => {
    const rig = await Rig.of([LAWN]);
    const a = await rig.join("a");
    const { burst } = balance.net.rates.chat;
    for (let i = 0; i < burst; i++) expect(a.send("chat", { text: "hello" })).toBeUndefined();
    expect(a.send("chat", { text: "hello" })).toBe("rate_limited");

    for (let i = 0; i < 60; i++) {
      rig.wait(2);
      expect(a.send("chat", { text: `line ${i}` })).toBeUndefined();
    }
    const c = await rig.join("c");
    const history = c.got("welcome")[0]?.chat ?? [];
    expect(history).toHaveLength(50);
    expect(history[0]?.text).toBe("line 10");
    expect(history[49]?.text).toBe("line 59");

    // The lines outlive the server.
    await rig.restart();
    const later = await rig.join("d");
    expect(later.got("welcome")[0]?.chat.map((line) => line.text)).toEqual(
      history.map((line) => line.text),
    );
  });
});
