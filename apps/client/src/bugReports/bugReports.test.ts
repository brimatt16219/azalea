import { balance } from "@azalea/content";
import { BugContextSchema, type BugReportRequest } from "@azalea/protocol";
import { describe, expect, test } from "vitest";
import type { ApiError, ApiResult } from "../net/api";
import { ErrorLog, describeError } from "./consoleErrors";
import { collectContext, type ContextSources } from "./context";
import { createBugQueue, type ReportStore } from "./queue";
import { base64Bytes, shrinkStep } from "./screenshot";

const NOW = new Date("2026-12-08T12:00:00.000Z");

function sources(overrides: Partial<ContextSources> = {}): ContextSources {
  return {
    release: "abc123",
    protocolVersion: 75,
    platform: "web",
    userAgent: "Mozilla/5.0",
    screen: { width: 1920.4, height: 1080, ratio: 1.25 },
    device: "gamepad",
    errors: [],
    now: NOW,
    ...overrides,
  };
}

describe("a bug report's context", () => {
  test("from the title screen says where and what device, and fits the server's shape", () => {
    const context = collectContext(sources({ sentryEventId: "e1" }));
    expect(context).toEqual({
      clientVersion: "abc123",
      protocolVersion: 75,
      platform: "web",
      userAgent: "Mozilla/5.0",
      screen: { width: 1920, height: 1080, ratio: 1.25 },
      device: "gamepad",
      where: "title",
      errors: [],
      sentryEventId: "e1",
      writtenAt: NOW.toISOString(),
    });
    expect(BugContextSchema.safeParse(context).success).toBe(true);
  });

  test("in a world adds the world, zone, position and game time", () => {
    const context = collectContext(
      sources({
        world: {
          id: "w-1",
          local: true,
          zoneId: "zone.frost_spire",
          position: { x: 3.14159, y: -2.71828 },
          day: 12,
          minute: 615,
        },
      }),
    );
    expect(context).toMatchObject({
      where: "world",
      worldId: "w-1",
      local: true,
      zoneId: "zone.frost_spire",
      position: { x: 3.14, y: -2.72 },
      day: 12,
      minute: 615,
    });
    expect(BugContextSchema.safeParse(context).success).toBe(true);
  });

  test("keeps only the last few errors, each cut short, and leaves out what is missing", () => {
    const errors = Array.from({ length: 9 }, (_, i) => `error ${i} ${"x".repeat(600)}`);
    const context = collectContext(
      sources({
        errors,
        device: undefined,
        userAgent: undefined,
        world: { id: "w", local: false },
      }),
    );
    expect(context.errors).toHaveLength(balance.bugReports.consoleErrors);
    expect(context.errors?.[0]?.startsWith("error 4")).toBe(true);
    expect(context.errors?.every((line) => line.length <= 500)).toBe(true);
    expect(context).not.toHaveProperty("device");
    expect(context).not.toHaveProperty("userAgent");
    expect(context).not.toHaveProperty("zoneId");
    expect(context).not.toHaveProperty("position");
    expect(BugContextSchema.safeParse(context).success).toBe(true);
  });
});

describe("the error log", () => {
  test("keeps the newest few, one line each", () => {
    const log = new ErrorLog(2);
    log.add(new TypeError("first"));
    log.add("second");
    log.add({ code: 3 });
    expect(log.recent()).toEqual(["second", '{"code":3}']);
    expect(describeError(new RangeError("far"))).toMatch(/^RangeError: far/);
  });
});

describe("the screenshot", () => {
  test("shrinks by whole steps and is measured in bytes", () => {
    expect(shrinkStep(800)).toBe(1);
    expect(shrinkStep(1920)).toBe(2);
    expect(shrinkStep(2560, 960)).toBe(3);
    expect(base64Bytes(btoa("abcd"))).toBe(4);
    expect(base64Bytes(btoa("abcde"))).toBe(5);
    expect(base64Bytes(btoa("abcdef"))).toBe(6);
  });
});

const REPORT: BugReportRequest = { text: "The tree floats", category: "visual", context: {} };

/** A store in a map, copying values in and out as IndexedDB does. */
function memoryStore(): ReportStore {
  const map = new Map<string, unknown>();
  return {
    get: (key) => Promise.resolve(structuredClone(map.get(key))),
    write(puts, deletes) {
      for (const key of deletes) map.delete(key);
      for (const [key, value] of puts) map.set(key, structuredClone(value));
      return Promise.resolve();
    },
  };
}

/** A server that answers from a list, then says yes. */
function server(answers: (ApiError | "ok")[]) {
  const sent: BugReportRequest[] = [];
  const send = (report: BugReportRequest): Promise<ApiResult<{ id: string }>> => {
    sent.push(report);
    const answer = answers.shift() ?? "ok";
    return Promise.resolve(
      answer === "ok" ? { ok: true, data: { id: "id" } } : { ok: false, error: answer },
    );
  };
  return { sent, send };
}

describe("the report queue", () => {
  test("a report that goes now is not kept", async () => {
    const kv = memoryStore();
    const { send, sent } = server([]);
    const queue = createBugQueue({ kv, send });
    expect(await queue.submit(REPORT)).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(await queue.pending()).toBe(0);
  });

  test("offline or signed out, a report waits and goes once the server answers", async () => {
    const kv = memoryStore();
    const { send, sent } = server(["offline", "unauthorized", "offline"]);
    const queue = createBugQueue({ kv, send });
    expect(await queue.submit(REPORT)).toBe("queued");
    expect(await queue.submit({ ...REPORT, text: "Second" })).toBe("queued");
    expect(await queue.pending()).toBe(2);
    // Still offline: nothing goes, nothing is lost.
    expect(await queue.flush()).toBe(0);
    expect(await queue.pending()).toBe(2);
    // Back online: both go, oldest first.
    expect(await queue.flush()).toBe(2);
    expect(sent.slice(-2).map((report) => report.text)).toEqual(["The tree floats", "Second"]);
    expect(await queue.pending()).toBe(0);
  });

  test("the queue survives a restart of the app", async () => {
    const kv = memoryStore();
    await createBugQueue({ kv, send: server(["offline"]).send }).submit(REPORT);
    const later = server([]);
    const queue = createBugQueue({ kv, send: later.send });
    expect(await queue.flush()).toBe(1);
    expect(later.sent).toEqual([REPORT]);
  });

  test("too many is said kindly and not kept, and a malformed report is dropped", async () => {
    const kv = memoryStore();
    const { send } = server(["too_many_reports", "bad_request", "server_error", "bad_request"]);
    const queue = createBugQueue({ kv, send });
    expect(await queue.submit(REPORT)).toBe("too_many");
    expect(await queue.submit(REPORT)).toBe("failed");
    expect(await queue.pending()).toBe(0);
    expect(await queue.submit(REPORT)).toBe("queued");
    // The server now finds it malformed: it would never go, so it is not kept.
    expect(await queue.flush()).toBe(0);
    expect(await queue.pending()).toBe(0);
  });

  test("a device keeps a few at most, the oldest going first", async () => {
    const kv = memoryStore();
    const queue = createBugQueue({ kv, send: server(Array(9).fill("offline")).send, max: 3 });
    for (const text of ["a", "b", "c", "d"]) await queue.submit({ ...REPORT, text });
    expect(await queue.pending()).toBe(3);
    const later = server([]);
    await createBugQueue({ kv, send: later.send }).flush();
    expect(later.sent.map((report) => report.text)).toEqual(["b", "c", "d"]);
  });
});
