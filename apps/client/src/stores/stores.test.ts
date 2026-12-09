import type { ClientMessage, MeResponse, PlayerPresence, WorldSummary } from "@azalea/protocol";
import { describe, expect, test, vi } from "vitest";
import type { Api, ApiError, ApiResult } from "../net/api";
import type { AuthClient } from "../net/auth";
import {
  FIRST_SKY,
  type GameConnection,
  type JoinOutcome,
  type WorldSessionHandlers,
} from "../net/GameConnection";
import { homeMessages } from "../testing/world";
import { createLobbyStore } from "./lobby";
import { createSessionStore } from "./session";
import { createWorldsStore } from "./worlds";

const ME: MeResponse = {
  profileId: "00000000-0000-4000-8000-00000000000a",
  displayName: "Ada",
  isGuest: true,
};
const WORLD: WorldSummary = {
  id: "00000000-0000-4000-8000-0000000000aa",
  name: "Petal Rock",
  role: "owner",
  blooms: 0,
  day: 1,
};

const ok = <T>(data: T): Promise<ApiResult<T>> => Promise.resolve({ ok: true, data });
const fail = <T>(error: ApiError): Promise<ApiResult<T>> => Promise.resolve({ ok: false, error });

function fakeApi(overrides: Partial<Api> = {}): Api {
  return {
    me: () => ok(ME),
    setName: (displayName) => ok({ ...ME, displayName }),
    listWorlds: () => ok([WORLD]),
    createWorld: (name) => ok({ ...WORLD, name }),
    createInvite: () => ok({ code: "ABCD2345" }),
    redeemInvite: () => ok({ worldId: WORLD.id }),
    joinToken: () => ok({ token: "ticket" }),
    uploadWorld: (request) => ok({ ...WORLD, name: request.name }),
    sendBugReport: () => ok({ id: "00000000-0000-4000-8000-000000000001" }),
    ...overrides,
  };
}

function fakeAuth(signedIn: boolean, overrides: Partial<AuthClient> = {}): AuthClient {
  let token = signedIn ? "access" : null;
  return {
    signsInOutside: false,
    getAccessToken: () => Promise.resolve(token),
    signInAsGuest: () => {
      token = "access";
      return Promise.resolve(true);
    },
    signInWithGoogle: () => Promise.resolve(true),
    linkGoogle: () => Promise.resolve(true),
    signOut: () => {
      token = null;
      return Promise.resolve();
    },
    onReturn: () => undefined,
    ...overrides,
  };
}

describe("session", () => {
  test("in a shell, Google opens outside and the deep link signs in (section 9)", async () => {
    let back: (ok: boolean) => void = () => undefined;
    let token: string | null = null;
    const auth = fakeAuth(false, {
      signsInOutside: true,
      getAccessToken: () => Promise.resolve(token),
      onReturn: (done) => {
        back = done;
      },
    });
    const store = createSessionStore({ auth, api: fakeApi() });
    await store.getState().start();
    await store.getState().signInWithGoogle();
    // The game stays usable while the system browser is open.
    expect(store.getState()).toMatchObject({ status: "signedOut", busy: false });

    back(false);
    expect(store.getState().error).toBe("error.signIn");

    token = "access";
    back(true);
    await vi.waitFor(() => expect(store.getState().status).toBe("ready"));
  });

  test("a new visitor is signed out", async () => {
    const store = createSessionStore({ auth: fakeAuth(false), api: fakeApi() });
    expect(store.getState().status).toBe("loading");
    await store.getState().start();
    expect(store.getState().status).toBe("signedOut");
  });

  test("a returning player with a name goes straight in", async () => {
    const store = createSessionStore({ auth: fakeAuth(true), api: fakeApi() });
    await store.getState().start();
    expect(store.getState()).toMatchObject({ status: "ready", me: ME });
  });

  test("a new guest is asked for a name, then is ready", async () => {
    const api = fakeApi({ me: () => ok({ ...ME, displayName: "Sprout 0042" }) });
    const store = createSessionStore({ auth: fakeAuth(false), api });
    await store.getState().start();
    await store.getState().playAsGuest();
    expect(store.getState().status).toBe("needsName");

    expect(await store.getState().saveName(" A ")).toBe(false);
    expect(store.getState().error).toBe("ui.name.tooShort");
    expect(await store.getState().saveName("A".repeat(17))).toBe(false);
    expect(store.getState().error).toBe("ui.name.tooLong");

    expect(await store.getState().saveName("  Ada ")).toBe(true);
    expect(store.getState()).toMatchObject({ status: "ready", error: null });
    expect(store.getState().me?.displayName).toBe("Ada");
  });

  test("a failed guest sign-in says so and lets you try again", async () => {
    const auth = fakeAuth(false, { signInAsGuest: () => Promise.resolve(false) });
    const store = createSessionStore({ auth, api: fakeApi() });
    await store.getState().start();
    await store.getState().playAsGuest();
    expect(store.getState()).toMatchObject({
      status: "signedOut",
      busy: false,
      error: "error.signIn",
    });
  });

  test("a sign-in the server no longer accepts is cleared", async () => {
    const auth = fakeAuth(true);
    const signOut = vi.spyOn(auth, "signOut");
    const store = createSessionStore({ auth, api: fakeApi({ me: () => fail("unauthorized") }) });
    await store.getState().start();
    expect(store.getState().status).toBe("signedOut");
    expect(signOut).toHaveBeenCalledOnce();
  });

  test("an unreachable server is not treated as signed out", async () => {
    const auth = fakeAuth(true);
    const signOut = vi.spyOn(auth, "signOut");
    const store = createSessionStore({ auth, api: fakeApi({ me: () => fail("offline") }) });
    await store.getState().start();
    expect(store.getState()).toMatchObject({ status: "unreachable", error: "error.offline" });
    expect(signOut).not.toHaveBeenCalled();
  });

  test("a name the server refuses keeps you on the name screen", async () => {
    const api = fakeApi({ setName: () => fail("rate_limited") });
    const store = createSessionStore({ auth: fakeAuth(true), api });
    await store.getState().start();
    expect(await store.getState().saveName("Benjamin")).toBe(false);
    expect(store.getState().error).toBe("error.tooFast");
    expect(store.getState().me?.displayName).toBe("Ada");
  });
});

describe("worlds", () => {
  test("loads the list", async () => {
    const store = createWorldsStore(fakeApi());
    expect(store.getState().worlds).toBeNull();
    await store.getState().load();
    expect(store.getState().worlds).toEqual([WORLD]);
  });

  test("creating a world adds it and returns its id", async () => {
    const store = createWorldsStore(fakeApi({ listWorlds: () => ok([]) }));
    await store.getState().load();
    expect(await store.getState().create("  Cloud Nine ")).toBe(WORLD.id);
    expect(store.getState().worlds).toEqual([{ ...WORLD, name: "Cloud Nine" }]);
  });

  test("a world needs a name, and the server is not asked without one", async () => {
    const createWorld = vi.fn(() => ok(WORLD));
    const store = createWorldsStore(fakeApi({ createWorld }));
    expect(await store.getState().create("   ")).toBeNull();
    expect(store.getState().error).toBe("ui.worlds.nameNeeded");
    expect(createWorld).not.toHaveBeenCalled();
  });

  test("a good invite code returns the world, tidied before sending", async () => {
    const redeemInvite = vi.fn(() => ok({ worldId: WORLD.id }));
    const store = createWorldsStore(fakeApi({ redeemInvite }));
    expect(await store.getState().redeem(" abcd2345 ")).toBe(WORLD.id);
    expect(redeemInvite).toHaveBeenCalledWith("ABCD2345");
  });

  test.each([
    ["invite_invalid", "error.invite.invalid"],
    ["invite_expired", "error.invite.expired"],
    ["world_full", "error.world.full"],
    ["offline", "error.offline"],
  ] as const)("a refused invite (%s) shows a kind message", async (error, key) => {
    const store = createWorldsStore(fakeApi({ redeemInvite: () => fail(error) }));
    expect(await store.getState().redeem("ABCD2345")).toBeNull();
    expect(store.getState()).toMatchObject({ error: key, busy: false });
  });

  test("a code that cannot be right is refused without asking the server", async () => {
    const redeemInvite = vi.fn(() => ok({ worldId: WORLD.id }));
    const store = createWorldsStore(fakeApi({ redeemInvite }));
    expect(await store.getState().redeem("no!")).toBeNull();
    expect(store.getState().error).toBe("error.invite.invalid");
    expect(redeemInvite).not.toHaveBeenCalled();
  });
});

/** A connection the test drives by hand. */
function fakeConnection() {
  const joins: { worldId: string; token: string; handlers: WorldSessionHandlers }[] = [];
  const leave = vi.fn();
  const send = vi.fn<(message: ClientMessage) => void>();
  let outcome: JoinOutcome = { ok: true, session: { sessionId: "s1", send, leave } };
  const connection: GameConnection = {
    join: (worldId, token, handlers) => {
      joins.push({ worldId, token, handlers });
      return Promise.resolve(outcome);
    },
  };
  return {
    connection,
    joins,
    leave,
    send,
    refuseWith: (reason: Extract<JoinOutcome, { ok: false }>["reason"]) => {
      outcome = { ok: false, reason };
    },
  };
}

const player = (sessionId: string, name: string): PlayerPresence => ({
  sessionId,
  profileId: `p-${sessionId}`,
  name,
  isGuest: true,
});

describe("lobby", () => {
  test("entering a world connects and shows who is here", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    expect(fake.joins[0]).toMatchObject({ worldId: WORLD.id, token: "ticket" });
    expect(store.getState()).toMatchObject({ status: "connected", selfSessionId: "s1" });

    fake.joins[0]?.handlers.onPlayers([player("s1", "Ada"), player("s2", "Ben")]);
    expect(store.getState().players.map((p) => p.name)).toEqual(["Ada", "Ben"]);
  });

  test("asks for the island once, and shows the world when all of it is here", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    const { welcome, chunks } = homeMessages();
    const handlers = fake.joins[0]?.handlers;

    handlers?.onMessage(welcome);
    // Beside the pings that measure the round trip (D-085), one request for chunks.
    expect(chunkAsks(fake.send)).toHaveLength(1);
    const asked = chunkAsks(fake.send)[0];
    expect(asked?.type === "requestChunks" && asked.payload.coords).toHaveLength(16);
    expect(store.getState().link).toBeNull();

    for (const chunk of chunks) handlers?.onMessage(chunk);
    expect(chunkAsks(fake.send)).toHaveLength(1);
    const { link } = store.getState();
    expect(link?.sessionId).toBe("s1");
    expect(link?.mirror.ready).toBe(true);

    const patch = { tick: 5, players: [], drops: [], villagers: [], creatures: [], sky: FIRST_SKY };
    handlers?.onState(patch);
    expect(link?.snapshot()).toBe(patch);
    const before = fake.send.mock.calls.length;
    link?.send({ type: "ping", payload: { seq: 1 } });
    expect(fake.send).toHaveBeenCalledTimes(before + 1);
  });

  test("a welcome that beats the join answer still gets its chunks asked for", async () => {
    const fake = fakeConnection();
    const { welcome } = homeMessages();
    const join = fake.connection.join;
    fake.connection.join = (worldId, token, handlers) => {
      handlers.onMessage(welcome);
      return join(worldId, token, handlers);
    };
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    expect(chunkAsks(fake.send)).toHaveLength(1);
  });

  test("leaving takes the world down", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    const { welcome, chunks } = homeMessages();
    for (const message of [welcome, ...chunks]) fake.joins[0]?.handlers.onMessage(message);
    expect(store.getState().link).not.toBeNull();
    store.getState().leave();
    expect(store.getState().link).toBeNull();
  });

  test("a non-member is told so and never opens a connection", async () => {
    const fake = fakeConnection();
    const api = fakeApi({ joinToken: () => fail("not_member") });
    const store = createLobbyStore({ api, connection: fake.connection });
    await store.getState().enter(WORLD.id);
    expect(store.getState()).toMatchObject({ status: "ended", error: "error.world.notMember" });
    expect(fake.joins).toHaveLength(0);
  });

  test("a local world opens through the worker with no ticket from the server (call 47)", async () => {
    const online = fakeConnection();
    const local = fakeConnection();
    const api = fakeApi({ joinToken: () => fail("offline") });
    const store = createLobbyStore({ api, connection: online.connection, local: local.connection });
    await store.getState().enter(WORLD.id, true);
    expect(online.joins).toHaveLength(0);
    expect(local.joins).toHaveLength(1);
    expect(store.getState().status).toBe("connected");
  });

  test("an out-of-date client is asked to refresh", async () => {
    const fake = fakeConnection();
    fake.refuseWith("protocol_mismatch");
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    expect(store.getState()).toMatchObject({
      status: "ended",
      error: "error.pleaseRefresh",
      needsRefresh: true,
    });
  });

  test("being replaced by another window ends the session with a kind note", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    fake.joins[0]?.handlers.onEnd("signed_in_elsewhere");
    expect(store.getState()).toMatchObject({
      status: "ended",
      error: "error.signedInElsewhere",
      needsRefresh: false,
      players: [],
    });
  });

  test("a dropped connection can be retried", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    fake.joins[0]?.handlers.onEnd("lost");
    expect(store.getState().error).toBe("error.offline");
    await store.getState().enter(WORLD.id);
    expect(store.getState()).toMatchObject({ status: "connected", error: null });
  });

  test("leaving closes the connection and ignores anything it says afterwards", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    store.getState().leave();
    expect(fake.leave).toHaveBeenCalledOnce();
    fake.joins[0]?.handlers.onPlayers([player("s1", "Ada")]);
    fake.joins[0]?.handlers.onEnd("lost");
    expect(store.getState()).toMatchObject({ status: "idle", players: [], error: null });
  });

  test("leaving while still connecting drops the late connection", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    const entering = store.getState().enter(WORLD.id);
    store.getState().leave();
    await entering;
    expect(store.getState().status).toBe("idle");
    expect(fake.joins).toHaveLength(0);
  });

  test("the owner can make an invite", async () => {
    const fake = fakeConnection();
    const store = createLobbyStore({ api: fakeApi(), connection: fake.connection });
    await store.getState().enter(WORLD.id);
    expect(await store.getState().createInvite()).toBe("ABCD2345");
    expect(store.getState().inviteCode).toBe("ABCD2345");
  });

  test("a refused invite request shows a message and keeps you in the world", async () => {
    const fake = fakeConnection();
    const api = fakeApi({ createInvite: () => fail("not_member") });
    const store = createLobbyStore({ api, connection: fake.connection });
    await store.getState().enter(WORLD.id);
    expect(await store.getState().createInvite()).toBeNull();
    expect(store.getState()).toMatchObject({
      status: "connected",
      error: "error.world.notMember",
      inviteCode: null,
    });
  });
});

/** The chunk requests among everything a fake connection was asked to send. */
function chunkAsks(send: ReturnType<typeof vi.fn<(message: ClientMessage) => void>>) {
  return send.mock.calls
    .map(([message]) => message)
    .filter((message) => message.type === "requestChunks");
}
