import { describe, expect, test } from "vitest";
import {
  JoinOptionsSchema,
  PROTOCOL_VERSION,
  parseClientMessage,
  parseServerMessage,
  serverMessages,
} from "./index";

describe("client messages", () => {
  test("a valid message parses to a typed message", () => {
    expect(parseClientMessage("ping", { seq: 3 })).toEqual({
      ok: true,
      message: { type: "ping", payload: { seq: 3 } },
    });
  });

  test("an unknown type is refused", () => {
    expect(parseClientMessage("giveItems", { item: "item.gold", count: 999 }).ok).toBe(false);
  });

  test("object prototype keys are not message types", () => {
    expect(parseClientMessage("constructor", {}).ok).toBe(false);
    expect(parseClientMessage("__proto__", {}).ok).toBe(false);
  });

  test.each([
    ["a missing field", {}],
    ["a wrong type", { seq: "3" }],
    ["a negative sequence", { seq: -1 }],
    ["a fractional sequence", { seq: 1.5 }],
    ["an extra field", { seq: 1, admin: true }],
    ["no payload", undefined],
  ])("a payload with %s is refused", (_name, payload) => {
    expect(parseClientMessage("ping", payload).ok).toBe(false);
  });

  test("a non-string type is refused", () => {
    expect(parseClientMessage(7, { seq: 1 }).ok).toBe(false);
  });
});

describe("server messages", () => {
  test("welcome survives a JSON round trip", () => {
    const payload = {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: "s1",
      profileId: "p1",
      worldId: "w1",
    };
    const wire: unknown = JSON.parse(JSON.stringify(payload));
    expect(parseServerMessage("welcome", wire)).toEqual({
      ok: true,
      message: { type: "welcome", payload },
    });
  });

  test("reject only accepts known reasons", () => {
    expect(parseServerMessage("reject", { reason: "protocol_mismatch" }).ok).toBe(true);
    expect(parseServerMessage("reject", { seq: 2, reason: "rate_limited" }).ok).toBe(true);
    expect(parseServerMessage("reject", { reason: "because" }).ok).toBe(false);
  });

  test("every server message type has a schema", () => {
    expect(Object.keys(serverMessages).sort()).toEqual(["pong", "reject", "welcome"]);
  });
});

test("join options require a world and a protocol version, and nothing else", () => {
  const good = { worldId: "w1", protocolVersion: PROTOCOL_VERSION };
  expect(JoinOptionsSchema.safeParse(good).success).toBe(true);
  expect(JoinOptionsSchema.safeParse({ worldId: "w1" }).success).toBe(false);
  expect(JoinOptionsSchema.safeParse({ protocolVersion: 1 }).success).toBe(false);
  expect(JoinOptionsSchema.safeParse({ ...good, name: "x" }).success).toBe(false);
});
