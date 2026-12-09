import { balance } from "@azalea/content";
import {
  PROTOCOL_VERSION,
  WORLD_ROOM_NAME,
  closeCodeForReject,
  parseServerMessage,
  type HttpErrorCode,
} from "@azalea/protocol";
import {
  KvStorage,
  MemoryKv,
  MemoryTransport,
  WorldHost,
  wholeSave,
  type WorldState,
} from "@azalea/host";
import type { WorldRoomState } from "@azalea/protocol/colyseus";
import type { GameState, LinkEnd, ZoneState } from "@azalea/sim";
import { LAWN, World } from "@azalea/sim/testing";
import type { Room as ClientRoom } from "@colyseus/sdk";
import { type ColyseusTestServer, boot } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { createAccessTokenVerifier } from "./auth/accessToken";
import { MemoryBugReportStore } from "./bugReports/store";
import { JOIN_TOKEN_TTL_SEC, createJoinTokens } from "./auth/joinToken";
import { createGameServer } from "./createServer";
import { silentLogger } from "./log";
import { TEST_ISSUER, createTestAuth } from "./testing/tokens";
import { MemoryRepository } from "./worlds/memoryRepository";

// The test helper always listens here when given a ready-made server.
const PORT = 2568;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "https://azalea.test";

let colyseus: ColyseusTestServer;
let auth: Awaited<ReturnType<typeof createTestAuth>>;
let repo: MemoryRepository;
let bugReports: MemoryBugReportStore;
/** Added to the real clock, so a test can make time pass. */
let clockSkewMs = 0;
const nowMs = () => Date.now() + clockSkewMs;

interface Player {
  profileId: string;
  token: string;
}

async function player(name: string, isGuest = true): Promise<Player> {
  const profile = repo.addProfile(name);
  return { profileId: profile.id, token: await auth.accessToken(profile.id, { isGuest }) };
}

interface Reply {
  status: number;
  body: Record<string, unknown>;
}

async function call(method: string, path: string, who?: Player, body?: unknown): Promise<Reply> {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      ...(who ? { Authorization: `Bearer ${who.token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

async function createWorld(owner: Player, name = "Petal Rock"): Promise<string> {
  const reply = await call("POST", "/worlds", owner, { name });
  expect(reply.status).toBe(200);
  return (reply.body["world"] as { id: string }).id;
}

async function invite(worldId: string, from: Player): Promise<string> {
  const reply = await call("POST", `/worlds/${worldId}/invites`, from);
  expect(reply.status).toBe(200);
  return reply.body["code"] as string;
}

async function joinToken(worldId: string, who: Player): Promise<string> {
  const reply = await call("POST", `/worlds/${worldId}/join-token`, who);
  expect(reply.status).toBe(200);
  return reply.body["token"] as string;
}

type WorldClientRoom = ClientRoom<unknown, WorldRoomState>;

async function connect(worldId: string, token: string, options?: object): Promise<WorldClientRoom> {
  colyseus.sdk.auth.token = token;
  const room = await colyseus.sdk.joinOrCreate<WorldRoomState>(
    WORLD_ROOM_NAME,
    options ?? { worldId, protocolVersion: PROTOCOL_VERSION },
  );
  room.onMessage("welcome", () => undefined);
  return room;
}

async function enter(worldId: string, who: Player): Promise<WorldClientRoom> {
  return connect(worldId, await joinToken(worldId, who));
}

function names(room: WorldClientRoom): string[] {
  // The first state sync can arrive a moment after the join resolves.
  const players = (room.state as Partial<WorldRoomState> | undefined)?.roster;
  // A character waiting out a disconnect is not in the room any more.
  return [...(players?.entries() ?? [])]
    .filter(([key]) => !key.startsWith("away:"))
    .map(([, p]) => p.name)
    .sort();
}

/** The players of the zone this client is in: its view holds that zone alone (v0.4, 3.2). */
function zonePlayers(room: WorldClientRoom) {
  const zones = [...((room.state as Partial<WorldRoomState> | undefined)?.zones?.values() ?? [])];
  return zones[0]?.players;
}

/** A lawn for home with a gangplank to a small island, and the plank back. */
function islandGame(): GameState {
  const plank = (at: [number, number, number]) => [{ def: "te.gangplank", at }];
  const linked = (zone: ZoneState | undefined, key: string, to: LinkEnd): ZoneState => {
    const entity = zone?.tileEntities.get(key);
    if (!zone || !entity) throw new Error(`no link at ${key}`);
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.set(key, { ...entity, state: { ...entity.state, link: { to } } });
    return { ...zone, tileEntities };
  };
  const home = World.of([LAWN], plank([3, 1, 9])).state;
  const island = World.of([LAWN], plank([1, 1, 9])).state.zones["home"];
  return {
    ...home,
    zones: {
      home: linked(home.zones["home"], "3,1,9", { zoneId: "zone.t_island", x: 2.5, y: 1.5, h: 18 }),
      "zone.t_island": linked(island, "1,1,9", { zoneId: "home", x: 4.5, y: 1.5, h: 18 }),
    },
  };
}

async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** The eight bytes every PNG starts with. */
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function expectError(reply: Reply, status: number, code: HttpErrorCode): void {
  expect(reply.status).toBe(status);
  expect(reply.body).toEqual({ error: code });
}

beforeAll(async () => {
  auth = await createTestAuth();
  repo = new MemoryRepository(nowMs);
  bugReports = new MemoryBugReportStore(nowMs);
  const server = createGameServer({
    repo,
    bugReports,
    verifyAccessToken: createAccessTokenVerifier({ issuer: TEST_ISSUER, keys: auth.keys }),
    joinTokens: createJoinTokens(new Uint8Array(32).fill(3), nowMs),
    clientOrigins: [ORIGIN],
    nowMs,
    log: silentLogger,
  });
  colyseus = await boot(server, PORT);
});

afterEach(async () => {
  clockSkewMs = 0;
  await colyseus.cleanup();
});

afterAll(async () => {
  await colyseus.shutdown();
});

describe("http", () => {
  test("health needs no sign-in and reports the protocol version", async () => {
    expect(await call("GET", "/health")).toEqual({
      status: 200,
      body: { ok: true, protocolVersion: PROTOCOL_VERSION },
    });
  });

  test("everything else needs a valid access token", async () => {
    expectError(await call("GET", "/worlds"), 401, "unauthorized");
    const ada = await player("Ada");
    expectError(await call("GET", "/worlds", { ...ada, token: "nope" }), 401, "unauthorized");
    const expired = await auth.accessToken(ada.profileId, { expiresInSec: -5 });
    expectError(await call("GET", "/me", { ...ada, token: expired }), 401, "unauthorized");
  });

  test("a valid token for an account with no profile is refused", async () => {
    const ghost = { profileId: crypto.randomUUID(), token: "" };
    ghost.token = await auth.accessToken(ghost.profileId);
    expectError(await call("GET", "/me", ghost), 401, "unauthorized");
    expectError(await call("POST", "/worlds", ghost, { name: "Nowhere" }), 401, "unauthorized");
  });

  test("a player can read their profile and pick a name", async () => {
    const ada = await player("Sprout 0042");
    expect((await call("GET", "/me", ada)).body).toEqual({
      profileId: ada.profileId,
      displayName: "Sprout 0042",
      isGuest: true,
    });
    const renamed = await call("PUT", "/me/name", ada, { displayName: "  Ada  " });
    expect(renamed.body["displayName"]).toBe("Ada");
    expect((await call("GET", "/me", ada)).body["displayName"]).toBe("Ada");

    expectError(await call("PUT", "/me/name", ada, { displayName: "A" }), 400, "bad_request");
    expectError(
      await call("PUT", "/me/name", ada, { displayName: "A".repeat(17) }),
      400,
      "bad_request",
    );
    expectError(
      await call("PUT", "/me/name", ada, { displayName: "Ada", profileId: "someone-else" }),
      400,
      "bad_request",
    );
  });

  test("creating a world makes you its owner, and only members see it", async () => {
    const ada = await player("Ada");
    const ben = await player("Ben");
    const worldId = await createWorld(ada, "  Petal Rock ");
    expect((await call("GET", "/worlds", ada)).body).toEqual({
      worlds: [{ id: worldId, name: "Petal Rock", role: "owner", blooms: 0, day: 1 }],
    });
    expect((await call("GET", "/worlds", ben)).body).toEqual({ worlds: [] });
    expectError(await call("POST", "/worlds", ada, { name: "" }), 400, "bad_request");
    expectError(await call("POST", "/worlds", ada, { name: "x", seed: 1 }), 400, "bad_request");
  });

  test("an uploaded offline world becomes the uploader's, flagged uploaded (test 261)", async () => {
    const ada = await player("Ada");
    const local = "00000000-0000-4000-8000-00000000abcd";
    const kv = new MemoryKv();
    const storage = new KvStorage(kv);
    const host = await WorldHost.create({
      worldId: "local-1",
      transport: new MemoryTransport(),
      storage,
      seed: 5,
      nowMs: 0,
    });
    await host.join(
      {
        sessionId: "s",
        profileId: local,
        name: "Me",
        isGuest: true,
        protocolVersion: PROTOCOL_VERSION,
      },
      0,
    );
    host.handleMessage(
      "s",
      "pin",
      {
        seq: 1,
        op: { kind: "add", shared: true, zone: "home", x: 0, y: 0, icon: 0, label: "Here" },
      },
      0,
    );
    host.leave("s", 0);
    await host.stop();
    const rows = await storage.exportRows("local-1", local);
    if (!rows) throw new Error("nothing to upload");

    const reply = await call("POST", "/worlds/upload", ada, {
      name: "Sky Garden",
      localProfileId: local,
      ...rows,
    });
    expect(reply.status).toBe(200);
    const { id } = reply.body["world"] as { id: string };
    expect((await call("GET", "/worlds", ada)).body["worlds"]).toContainEqual(
      expect.objectContaining({ id, name: "Sky Garden", role: "owner" }),
    );
    const saved = await repo.loadWorld(id);
    expect((saved?.state as WorldState | undefined)?.uploaded?.at).toBeTypeOf("string");
    expect(saved?.state.seed).toBe(5);
    expect((saved?.state as WorldState | undefined)?.pins?.[0]?.by).toBe(ada.profileId);
    const character = await repo.loadCharacter(id, ada.profileId);
    expect(character?.name).toBe("Ada");
    expect(await repo.loadCharacter(id, local)).toBeNull();

    // A save from a newer server is refused, and so is one that cannot be read.
    const newer = {
      ...rows.world,
      state: { ...rows.world.state, saveVersion: 99 },
      save_version: 99,
    };
    const body = { name: "Later", localProfileId: local, character: rows.character };
    expectError(
      await call("POST", "/worlds/upload", ada, { ...body, world: newer }),
      400,
      "bad_request",
    );
    expectError(
      await call("POST", "/worlds/upload", ada, { ...body, world: { state: 1 } }),
      400,
      "bad_request",
    );
  });

  test("an invite code lets a friend in, and using it twice is harmless", async () => {
    const ada = await player("Ada");
    const ben = await player("Ben");
    const worldId = await createWorld(ada);
    const code = await invite(worldId, ada);
    expect(code).toMatch(/^[A-Z2-9]{8}$/);

    const lower = await call("POST", `/invites/${code.toLowerCase()}/redeem`, ben);
    expect(lower).toEqual({ status: 200, body: { worldId } });
    expect((await call("POST", `/invites/${code}/redeem`, ben)).body).toEqual({ worldId });
    expect(repo.invites.get(code)?.uses).toBe(balance.invites.uses - 1);
    expect((await call("GET", "/worlds", ben)).body).toEqual({
      worlds: [{ id: worldId, name: "Petal Rock", role: "member", blooms: 0, day: 1 }],
    });
    // Members cannot hand out codes. That is the owner's job.
    expectError(await call("POST", `/worlds/${worldId}/invites`, ben), 403, "not_member");
  });

  test("bad, unknown and expired invite codes are refused kindly", async () => {
    const ada = await player("Ada");
    const ben = await player("Ben");
    const worldId = await createWorld(ada);
    expectError(await call("POST", "/invites/ZZZZ2222/redeem", ben), 404, "invite_invalid");
    expectError(await call("POST", "/invites/no/redeem", ben), 400, "bad_request");

    const code = await invite(worldId, ada);
    clockSkewMs = (balance.invites.expiresSec + 1) * 1000;
    expectError(await call("POST", `/invites/${code}/redeem`, ben), 410, "invite_expired");
  });

  test("outsiders cannot invite or get a join token", async () => {
    const ada = await player("Ada");
    const cy = await player("Cy");
    const worldId = await createWorld(ada);
    expectError(await call("POST", `/worlds/${worldId}/invites`, cy), 403, "not_member");
    expectError(await call("POST", `/worlds/${worldId}/join-token`, cy), 403, "not_member");
    expectError(await call("POST", "/worlds/not-a-uuid/join-token", cy), 400, "bad_request");
  });

  test("a world takes 8 members and the ninth is refused", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const codeA = await invite(worldId, ada);
    const codeB = await invite(worldId, ada);
    for (let i = 2; i <= balance.world.maxMembers; i++) {
      const friend = await player(`Friend ${i}`);
      const reply = await call("POST", `/invites/${codeA}/redeem`, friend);
      expect(reply.status).toBe(200);
    }
    const ninth = await player("Ninth");
    expectError(await call("POST", `/invites/${codeB}/redeem`, ninth), 409, "world_full");
    expectError(await call("POST", `/worlds/${worldId}/join-token`, ninth), 403, "not_member");
  });

  test("a caller in a hurry is asked to slow down", async () => {
    const ada = await player("Ada");
    const replies = await Promise.all(
      Array.from({ length: 45 }, () => call("GET", "/worlds", ada)),
    );
    const limited = replies.filter((reply) => reply.status === 429);
    expect(limited.length).toBeGreaterThan(0);
    expect(limited[0]?.body).toEqual({ error: "rate_limited" });
    expect(replies.filter((reply) => reply.status === 200).length).toBeGreaterThanOrEqual(30);
  });

  test("a guest sends a bug report with a screenshot, kept with its context", async () => {
    const gil = await player("Gil");
    const png = Buffer.concat([PNG_HEAD, Buffer.alloc(64, 7)]);
    const reply = await call("POST", "/bug-reports", gil, {
      text: "  The chest will not open  ",
      category: "controls",
      context: { device: "gamepad", worldId: "w-1", zoneId: "home", day: 4, minute: 600 },
      screenshot: png.toString("base64"),
    });
    expect(reply.status).toBe(200);
    const id = reply.body["id"] as string;
    const saved = bugReports.reports.get(id);
    expect(saved).toMatchObject({
      accountId: gil.profileId,
      text: "The chest will not open",
      category: "controls",
      context: { device: "gamepad", zoneId: "home", day: 4 },
      screenshotPath: `${id}.png`,
      githubIssueUrl: null,
    });
    expect(bugReports.screenshots.get(`${id}.png`)).toEqual(new Uint8Array(png));
    // Nothing but the account id says who sent it.
    expect(JSON.stringify(saved)).not.toContain("Gil");
  });

  test("a bug report is checked before it is kept", async () => {
    const gil = await player("Gil");
    const good = { text: "Oops", category: "other", context: {} };
    expectError(await call("POST", "/bug-reports", undefined, good), 401, "unauthorized");
    for (const bad of [
      { ...good, text: "   " },
      { ...good, text: "a".repeat(2001) },
      { ...good, category: "spam" },
      { ...good, context: { email: "gil@example.test" } },
      { ...good, accountId: crypto.randomUUID() },
      { ...good, screenshot: Buffer.from("not a png at all").toString("base64") },
      { ...good, screenshot: "data:image/png;base64,AAAA" },
      {
        ...good,
        screenshot: Buffer.concat([PNG_HEAD, Buffer.alloc(1_500_001)]).toString("base64"),
      },
    ]) {
      expectError(await call("POST", "/bug-reports", gil, bad), 400, "bad_request");
    }
    expect([...bugReports.reports.values()].filter((r) => r.accountId === gil.profileId)).toEqual(
      [],
    );
  });

  test("a sixth bug report in an hour is refused kindly, and the hour passes", async () => {
    const gil = await player("Gil");
    const send = () =>
      call("POST", "/bug-reports", gil, { text: "Again", category: "quest", context: {} });
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(200);
    expectError(await send(), 429, "too_many_reports");
    // Another player is not held up by Gil's reports.
    const hal = await player("Hal");
    expect(
      (await call("POST", "/bug-reports", hal, { text: "Hi", category: "other", context: {} }))
        .status,
    ).toBe(200);
    clockSkewMs = 60 * 60 * 1000;
    expect((await send()).status).toBe(200);
  });

  test("old bug reports and their screenshots are cleaned up", async () => {
    const gil = await player("Gil");
    const png = Buffer.concat([PNG_HEAD, Buffer.alloc(8)]).toString("base64");
    const old = await call("POST", "/bug-reports", gil, {
      text: "Old",
      category: "other",
      context: {},
      screenshot: png,
    });
    clockSkewMs = 181 * 24 * 60 * 60 * 1000;
    const fresh = await call("POST", "/bug-reports", gil, {
      text: "New",
      category: "other",
      context: {},
    });
    expect(await bugReports.cleanup(balance.bugReports.keepDays)).toBeGreaterThanOrEqual(1);
    expect(bugReports.reports.has(old.body["id"] as string)).toBe(false);
    expect(bugReports.screenshots.has(`${String(old.body["id"])}.png`)).toBe(false);
    expect(bugReports.reports.has(fresh.body["id"] as string)).toBe(true);
  });

  test("only the game's own site may call from a browser", async () => {
    const ours = await fetch(`${BASE}/health`, { headers: { Origin: ORIGIN } });
    expect(ours.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const theirs = await fetch(`${BASE}/health`, { headers: { Origin: "https://evil.test" } });
    expect(theirs.headers.get("access-control-allow-origin")).not.toBe("https://evil.test");
    expect(theirs.headers.get("access-control-allow-origin")).not.toBe("*");
    const matchmake = await fetch(BASE + "/matchmake/joinOrCreate/world", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.test" },
    });
    expect(matchmake.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const preflight = await fetch(`${BASE}/worlds`, {
      method: "OPTIONS",
      headers: { Origin: ORIGIN },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");
  });
});

describe("world room", () => {
  test("two friends join one world and each sees both names", async () => {
    const ada = await player("Ada", false);
    const ben = await player("Ben");
    const worldId = await createWorld(ada);
    await call("POST", `/invites/${await invite(worldId, ada)}/redeem`, ben);

    const adaRoom = await enter(worldId, ada);
    const welcomes: unknown[] = [];
    adaRoom.onMessage("welcome", (payload: unknown) => welcomes.push(payload));
    const benRoom = await enter(worldId, ben);

    expect(benRoom.roomId).toBe(adaRoom.roomId);
    await until(() => names(adaRoom).length === 2 && names(benRoom).length === 2, "both names");
    expect(names(adaRoom)).toEqual(["Ada", "Ben"]);
    expect(names(benRoom)).toEqual(["Ada", "Ben"]);
    const me = adaRoom.state.roster.get(adaRoom.sessionId);
    expect(me?.profileId).toBe(ada.profileId);
    expect(me?.isGuest).toBe(false);
    expect(me?.zoneId).toBe("home");
    expect(benRoom.state.roster.get(benRoom.sessionId)?.isGuest).toBe(true);
    // Both stand at home, so each is sent the home zone, with both in it.
    await until(() => zonePlayers(adaRoom)?.size === 2, "both in the home zone");
    expect([...adaRoom.state.zones.keys()]).toEqual(["home"]);
    expect(zonePlayers(benRoom)?.get(adaRoom.sessionId)?.name).toBe("Ada");

    await until(() => welcomes.length === 1, "welcome");
    const welcome = parseServerMessage("welcome", welcomes[0]);
    expect(welcome.ok && welcome.message.payload).toMatchObject({
      worldId,
      profileId: ada.profileId,
      sessionId: adaRoom.sessionId,
      protocolVersion: PROTOCOL_VERSION,
    });

    await benRoom.leave();
    await until(() => names(adaRoom).length === 1, "Ben to leave the list");
    expect(names(adaRoom)).toEqual(["Ada"]);
  });

  test("a solo player has a world to themself", async () => {
    const ada = await player("Ada");
    const room = await enter(await createWorld(ada), ada);
    await until(() => names(room).length === 1, "own name");
    expect(names(room)).toEqual(["Ada"]);
  });

  test("messages go through the host: ping gets pong, junk gets a kind refusal", async () => {
    const ada = await player("Ada");
    const room = await enter(await createWorld(ada), ada);
    const pongs: unknown[] = [];
    const rejects: unknown[] = [];
    room.onMessage("pong", (payload: unknown) => pongs.push(payload));
    room.onMessage("reject", (payload: unknown) => rejects.push(payload));

    room.send("ping", { seq: 7 });
    room.send("ping", { seq: "seven" });
    room.send("give_me_items", { item: "diamond", count: 999 });
    await until(() => pongs.length === 1 && rejects.length === 2, "replies");
    expect(pongs).toEqual([{ seq: 7 }]);
    expect(rejects).toEqual([{ reason: "bad_message" }, { reason: "bad_message" }]);
  });

  test("different worlds get different rooms", async () => {
    const ada = await player("Ada");
    const ben = await player("Ben");
    const adaRoom = await enter(await createWorld(ada, "One"), ada);
    const benRoom = await enter(await createWorld(ben, "Two"), ben);
    expect(benRoom.roomId).not.toBe(adaRoom.roomId);
    await until(() => names(adaRoom).length === 1 && names(benRoom).length === 1, "names");
    expect(names(adaRoom)).toEqual(["Ada"]);
    expect(names(benRoom)).toEqual(["Ben"]);
  });

  test("no token, a made-up token or an access token cannot join", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    await expect(connect(worldId, "")).rejects.toThrow();
    await expect(connect(worldId, "made.up.token")).rejects.toThrow("not_allowed");
    await expect(connect(worldId, ada.token)).rejects.toThrow("not_allowed");
    expect(colyseus.server).toBeDefined();
  });

  test("an expired join token cannot join", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const token = await joinToken(worldId, ada);
    clockSkewMs = (JOIN_TOKEN_TTL_SEC + 5) * 1000;
    await expect(connect(worldId, token)).rejects.toThrow("not_allowed");
  });

  test("a join token for one world does not open another", async () => {
    const ada = await player("Ada");
    const ben = await player("Ben");
    const mine = await createWorld(ada, "Mine");
    const theirs = await createWorld(ben, "Theirs");
    const token = await joinToken(mine, ada);
    await expect(connect(theirs, token)).rejects.toThrow("not_allowed");
  });

  test("a non-member cannot get in", async () => {
    const ada = await player("Ada");
    const cy = await player("Cy");
    const worldId = await createWorld(ada);
    expectError(await call("POST", `/worlds/${worldId}/join-token`, cy), 403, "not_member");
    // And a token for a world that does not exist opens nothing.
    await expect(connect(crypto.randomUUID(), await joinToken(worldId, ada))).rejects.toThrow();
  });

  test("an out-of-date client is told to refresh", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const token = await joinToken(worldId, ada);
    const old = { worldId, protocolVersion: PROTOCOL_VERSION + 1 };
    await expect(connect(worldId, token, old)).rejects.toThrow("protocol_mismatch");
  });

  test("opening the game in a second window takes over from the first", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const first = await enter(worldId, ada);
    let closedWith: number | undefined;
    first.onLeave((code) => {
      closedWith = code;
    });
    const second = await enter(worldId, ada);
    await until(() => closedWith !== undefined, "first window to close");
    expect(closedWith).toBe(closeCodeForReject("signed_in_elsewhere"));
    await until(() => names(second).length === 1, "one Ada");
    expect([...second.state.roster.keys()]).toEqual([second.sessionId]);
  });

  test("a player who crosses the gangplank is sent only the island's state, and home stops seeing them", async () => {
    const ada = await player("Ada");
    const ben = await player("Ben");
    const worldId = await createWorld(ada);
    await call("POST", `/invites/${await invite(worldId, ada)}/redeem`, ben);
    await repo.storage.saveWorld(worldId, wholeSave(islandGame()));
    const adaRoom = await enter(worldId, ada);
    const benRoom = await enter(worldId, ben);
    const zones: unknown[] = [];
    adaRoom.onMessage("zone", (payload: unknown) => zones.push(payload));
    await until(() => zonePlayers(benRoom)?.size === 2, "both at home");

    adaRoom.send("interact", { seq: 1, verb: "travel", x: 3, y: 1, z: 9 });
    await until(() => zones.length === 1, "the zone message");
    expect(zones[0]).toMatchObject({ zoneId: "zone.t_island" });
    await until(() => zonePlayers(benRoom)?.size === 1, "Ada to leave Ben's zone");
    expect([...benRoom.state.zones.keys()]).toEqual(["home"]);
    await until(() => adaRoom.state.zones.has("zone.t_island"), "the island in Ada's view");
    await until(() => !adaRoom.state.zones.has("home"), "home out of Ada's view");
    expect([...(zonePlayers(adaRoom)?.keys() ?? [])]).toEqual([adaRoom.sessionId]);
    // Both are still on everyone's players list, with where they are.
    expect(benRoom.state.roster.get(adaRoom.sessionId)?.zoneId).toBe("zone.t_island");
    expect(names(benRoom)).toEqual(["Ada", "Ben"]);
  });

  test("a world saves at once when the last player leaves, and its room waits a moment", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const first = await enter(worldId, ada);
    const roomId = first.roomId;
    await first.leave();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const back = await enter(worldId, ada);
    expect(back.roomId).toBe(roomId);
    expect(repo.storage.saves).toBeGreaterThan(0);
  });

  test("a player asks for a chunk, breaks a leaf and sees it go, over the real connection", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const room = await enter(worldId, ada);
    const got: Record<string, unknown[]> = { chunk: [], blockDelta: [], reject: [] };
    for (const type of Object.keys(got)) {
      room.onMessage(type, (payload: unknown) => got[type]?.push(payload));
    }

    room.send("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: 0 }] });
    await until(() => got["chunk"]?.length === 1, "the chunk");
    const chunk = parseServerMessage("chunk", got["chunk"]?.[0]);
    if (!chunk.ok || chunk.message.type !== "chunk") throw new Error("the chunk did not parse");
    expect(chunk.message.payload.bytes.byteLength).toBeGreaterThan(0);
    expect(chunk.message.payload.tileEntities.map((entity) => entity.def)).toEqual(["te.azalea"]);

    // The lowest leaf on the south side of the tree, in reach from spawn.
    room.send("breakStart", { seq: 1, x: 2, y: 2, z: 11 });
    await until(() => got["blockDelta"]?.length === 1, "the leaf to break");
    expect(got["blockDelta"]?.[0]).toEqual({
      zoneId: "home",
      changes: [{ x: 2, y: 2, z: 11, block: null }],
    });
    expect(got["reject"]).toEqual([]);
    // The leaf drifts over and lands in the inventory, and the shared state says so.
    await until(() => zonePlayers(room)?.get(room.sessionId)?.held === "item.leaves", "the pickup");
    expect(room.state.tick).toBeGreaterThan(0);
  });

  test("a room that is closed under its players saves them first, as on shutdown", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const room = await enter(worldId, ada);
    let left = false;
    room.onLeave(() => {
      left = true;
    });
    room.send("setAppearance", { hair: 2, outfit: 1 });
    await new Promise((resolve) => setTimeout(resolve, 100));

    // What Colyseus does to every room when the server gets SIGTERM.
    await colyseus.getRoomById(room.roomId).disconnect();
    await until(() => left, "the player to be sent away");
    await until(() => repo.storage.worlds.has(worldId), "the save");
    const saved = repo.storage.worlds.get(worldId);
    expect(saved?.state.time.tick).toBeGreaterThan(0);
    expect(saved?.characters.get(ada.profileId)?.appearance).toEqual({ hair: 2, outfit: 1 });
    expect(saved?.chunks.size).toBe(1);
  });

  test("a world saves when it goes to sleep and wakes where it left off", async () => {
    const ada = await player("Ada");
    const worldId = await createWorld(ada);
    const room = await enter(worldId, ada);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await room.leave();
    await colyseus.cleanup();

    const saved = repo.storage.worlds.get(worldId)?.state;
    expect(saved?.time.tick).toBeGreaterThan(0);

    const again = await enter(worldId, ada);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await again.leave();
    await colyseus.cleanup();
    expect(repo.storage.worlds.get(worldId)?.state.time.tick).toBeGreaterThan(
      saved?.time.tick ?? 0,
    );
  });
});
