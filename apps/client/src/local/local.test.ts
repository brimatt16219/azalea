import { HOME_ZONE } from "@azalea/content";
import { KvStorage, MemoryKv, MemoryTransport, WorldHost } from "@azalea/host";
import { PROTOCOL_VERSION } from "@azalea/protocol";
import { SIM_TICK_MS } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import type { Api } from "../net/api";
import { parseRoute, pathOf } from "../router";
import { createLocalWorldsStore, localSeedOf } from "./localWorlds";
import { LOCAL_SESSION } from "./protocol";
import { playersOfView, snapshotOfView } from "./viewSnapshot";

/** Offline worlds (call 47) as the page sees them. */

const ME = { id: "00000000-0000-4000-8000-000000000001", name: "Me" };

describe("the worker's view of the host", () => {
  test("it sends the zone our player is in, as the Colyseus connection does", async () => {
    const transport = new MemoryTransport();
    const host = await WorldHost.create({
      worldId: "w",
      transport,
      storage: new KvStorage(new MemoryKv()),
      seed: 3,
      nowMs: 0,
    });
    await host.join(
      {
        sessionId: LOCAL_SESSION,
        profileId: ME.id,
        name: ME.name,
        isGuest: true,
        protocolVersion: PROTOCOL_VERSION,
      },
      0,
    );
    host.advance(SIM_TICK_MS * 4);
    const snapshot = snapshotOfView(transport.view, LOCAL_SESSION);
    expect(snapshot.players.map((p) => p.profileId)).toEqual([ME.id]);
    expect(snapshot.sky.day).toBe(1);
    expect(playersOfView(transport.view)).toEqual([
      { sessionId: LOCAL_SESSION, profileId: ME.id, name: "Me", isGuest: true },
    ]);
    // Someone in another zone is not drawn here.
    const elsewhere = new Map(transport.view.players);
    const mine = elsewhere.get(LOCAL_SESSION);
    if (!mine) throw new Error("not joined");
    elsewhere.set("other", { ...mine, profileId: "x", zoneId: "island:far" });
    const seen = snapshotOfView({ ...transport.view, players: elsewhere }, LOCAL_SESSION);
    expect(seen.players).toHaveLength(1);
    expect(mine.zoneId).toBe(HOME_ZONE);
  });
});

describe("local worlds on this device", () => {
  const fakeApi = (uploads: unknown[]): Api =>
    ({
      uploadWorld: (request) => {
        uploads.push(request);
        return Promise.resolve({
          ok: true,
          data: { id: "online-1", name: request.name, role: "owner", blooms: 0, day: 1 },
        });
      },
    }) as Api;

  test("a world is made, listed with its seed, played, and uploaded once played", async () => {
    const kv = new MemoryKv();
    const uploads: unknown[] = [];
    let n = 0;
    const store = createLocalWorldsStore({
      kv,
      api: fakeApi(uploads),
      profile: () => ME,
      newId: () => `00000000-0000-4000-8000-00000000000${++n}`,
      newSeed: () => 42,
      now: () => n,
    });
    expect(await store.getState().create("   ")).toBeNull();
    expect(store.getState().error).toBe("ui.worlds.nameNeeded");
    const id = await store.getState().create(" Pocket Sky ");
    if (!id) throw new Error("no world");
    expect(store.getState().worlds?.map((w) => [w.name, w.day, w.blooms])).toEqual([
      ["Pocket Sky", 1, 0],
    ]);
    expect(await localSeedOf(kv, id)).toBe(42);
    expect(await localSeedOf(kv, "nope")).toBeNull();

    // Nothing to send before the world has been played.
    expect(await store.getState().upload(id)).toBeNull();
    expect(store.getState().error).toBe("ui.local.nothingToUpload");

    const host = await WorldHost.create({
      worldId: id,
      transport: new MemoryTransport(),
      storage: new KvStorage(kv),
      seed: 42,
      nowMs: 0,
    });
    await host.join(
      {
        sessionId: "s",
        profileId: ME.id,
        name: "Me",
        isGuest: true,
        protocolVersion: PROTOCOL_VERSION,
      },
      0,
    );
    host.leave("s", 0);
    await host.stop();

    expect(await store.getState().upload(id)).toBe("online-1");
    expect(uploads).toEqual([
      expect.objectContaining({ name: "Pocket Sky", localProfileId: ME.id }),
    ]);
    expect(store.getState().worlds?.[0]?.uploadedAs).toBe("online-1");
  });

  test("local worlds have routes of their own", () => {
    const worldId = "00000000-0000-4000-8000-00000000abcd";
    expect(parseRoute("/local")).toEqual({ screen: "local" });
    expect(parseRoute(`/local/${worldId.toUpperCase()}`)).toEqual({
      screen: "localWorld",
      worldId,
    });
    expect(pathOf({ screen: "localWorld", worldId })).toBe(`/local/${worldId}`);
  });
});
