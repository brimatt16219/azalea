import { HOME_ZONE } from "@azalea/content";
import { PROTOCOL_VERSION } from "@azalea/protocol";
import { SIM_TICK_MS } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { KvStorage, MemoryKv } from "./kvStorage";
import { MemoryTransport } from "./memory";
import { WorldHost } from "./WorldHost";

/** An offline world's storage (docs/27-milestone-v0.6-spec.md, call 47, test 260). */

const WORLD = "local-1";

async function open(kv: MemoryKv, transport = new MemoryTransport()) {
  return WorldHost.create({
    worldId: WORLD,
    transport,
    storage: new KvStorage(kv),
    seed: 11,
    nowMs: 0,
  });
}

describe("a world on a key-value store (test 260)", () => {
  test("it runs, is saved, closed and opened again with the same state", async () => {
    const kv = new MemoryKv();
    const transport = new MemoryTransport();
    const host = await open(kv, transport);
    expect(
      await host.join(
        {
          sessionId: "s1",
          profileId: "ada",
          name: "Ada",
          isGuest: true,
          protocolVersion: PROTOCOL_VERSION,
        },
        0,
      ),
    ).toEqual({ ok: true });
    host.handleMessage(
      "s1",
      "pin",
      {
        seq: 2,
        op: { kind: "add", shared: true, zone: HOME_ZONE, x: 0, y: 0, icon: 1, label: "Tree" },
      },
      0,
    );
    let now = 0;
    for (let i = 0; i < 200; i++) host.advance((now += SIM_TICK_MS));
    host.leave("s1", now);
    const before = host.state;
    await host.stop();

    const again = await open(kv);
    const after = again.state;
    expect(after.tick).toBe(before.tick);
    expect(after.clock).toEqual(before.clock);
    expect(after.pins).toEqual(before.pins);
    expect(after.zones[HOME_ZONE]?.grid).toEqual(before.zones[HOME_ZONE]?.grid);
    expect([...(after.zones[HOME_ZONE]?.tileEntities.keys() ?? [])].sort()).toEqual(
      [...(before.zones[HOME_ZONE]?.tileEntities.keys() ?? [])].sort(),
    );
    // Chat is kept once the world has a save.
    await again.join(
      {
        sessionId: "s3",
        profileId: "ada",
        name: "Ada",
        isGuest: true,
        protocolVersion: PROTOCOL_VERSION,
      },
      0,
    );
    again.handleMessage("s3", "chat", { seq: 1, text: "hello sky" }, 0);
    again.leave("s3", 0);
    await again.stop();
    const back = new MemoryTransport();
    const reopened = await open(kv, back);
    await reopened.join(
      {
        sessionId: "s2",
        profileId: "ada",
        name: "Ada",
        isGuest: true,
        protocolVersion: PROTOCOL_VERSION,
      },
      0,
    );
    const welcome = back.messages("s2", "welcome")[0];
    expect(welcome?.chat.map((line) => line.text)).toContain("hello sky");
    expect(welcome?.pins.shared?.map((pin) => pin.label)).toEqual(["Tree"]);
  });

  test("a save is one write: a chunk emptied is taken away", async () => {
    const kv = new MemoryKv();
    const storage = new KvStorage(kv);
    const host = await open(kv);
    await host.stop();
    const saved = await storage.loadWorld(WORLD);
    expect(saved?.chunks.length).toBeGreaterThan(0);
    const [first] = saved?.chunks ?? [];
    if (!first || !saved) throw new Error("nothing saved");
    await storage.saveWorld(WORLD, {
      state: saved.state as never,
      chunks: [],
      removedChunks: [first],
      tileEntityChunks: [],
      characters: [],
    });
    expect((await storage.loadWorld(WORLD))?.chunks).toHaveLength(saved.chunks.length - 1);
  });

  test("a world taken away leaves nothing behind, and other worlds alone", async () => {
    const kv = new MemoryKv();
    const storage = new KvStorage(kv);
    await (await open(kv)).stop();
    await kv.write([["world|other", { keep: true }]], []);
    await storage.remove(WORLD);
    expect(await storage.loadWorld(WORLD)).toBeNull();
    expect([...kv.map.keys()]).toEqual(["world|other"]);
  });
});
