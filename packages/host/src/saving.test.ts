import { content } from "@azalea/content";
import type { Drop } from "@azalea/sim";
import { LAWN, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { migrateWorldState } from "./migrations/index";
import { MemoryStorage } from "./memory";
import { chunkBytes, chunksOf } from "./save";
import { Rig, WORLD } from "./testing/rig";

const at = (x: number, y: number, z: number) => ({ x, y, z });
const twig: Drop = {
  id: 1,
  stack: { item: "item.twig", count: 3 },
  x: 5.5,
  y: 3.5,
  h: 18,
  despawnAtTick: 12_000,
};

/** Every chunk of the home zone as bytes, to compare two worlds block for block. */
function allBytes(rig: Rig) {
  return chunksOf(rig.zone.bounds).map(({ cx, cy }) => chunkBytes(rig.zone.grid, cx, cy, content));
}

describe("saving (section 8)", () => {
  test("after save, shutdown and load, everything is as it was (acceptance test 29)", async () => {
    const rig = await Rig.starter({
      a: {
        at: [2.5, 4.5],
        items: [
          ...stacks("item.wood_axe"),
          ...stacks("item.sapling"),
          ...stacks("item.dirt", 3),
          ...stacks("item.wood_chest"),
          ...stacks("item.twig", 5),
        ],
      },
    });
    const a = await rig.join("a");
    // A bit of everything: a broken log, a chest with dirt in it, a sapling with its timer, a drop.
    a.send("breakStart", at(2, 1, 9));
    rig.run(25);
    expect(a.send("place", { slot: 3, ...at(4, 3, 9) })).toBeUndefined();
    a.send("interact", { verb: "open", ...at(4, 3, 9) });
    a.send("moveItem", { from: { c: "inv", slot: 2 }, to: { c: "container", slot: 7 }, count: 2 });
    expect(a.send("place", { slot: 1, ...at(0, 4, 9) })).toBeUndefined();
    a.walk(-1, 0, 2);
    expect(a.send("dropItem", { slot: 4, count: 5 })).toBeUndefined();
    rig.run(3);

    const was = a.player;
    const old = rig.host;
    await rig.restart();
    const before = old.state.zones["home"];
    const after = rig.zone;
    expect(rig.host.tick).toBe(old.tick);
    expect(rig.host.tick).toBeGreaterThan(0);
    expect(after.tileEntities).toEqual(before?.tileEntities);
    expect(after.tileEntities.get("4,3,9")?.state.container?.slots[7]).toEqual({
      item: "item.dirt",
      count: 2,
    });
    expect(after.events).toEqual(before?.events);
    expect(after.events.some((event) => event.key === "grow:0,4,9")).toBe(true);
    expect(after.drops).toEqual(before?.drops);
    expect(after.drops.length).toBeGreaterThan(0);
    expect(after.nextDropId).toBe(before?.nextDropId);
    expect(rig.host.state.pity).toEqual(old.state.pity);
    expect(after.grid.chunks).toEqual(before?.grid.chunks);
    expect(rig.block(2, 1, 9)).toBeUndefined();

    const back = (await rig.join("a")).player;
    expect(back.body).toEqual(was.body);
    expect(back.inventory).toEqual(was.inventory);
    expect(back.selected).toBe(was.selected);

    // Saving what was loaded writes the same world again, random state included.
    const saved = rig.storage.worlds.get(WORLD)?.state;
    await rig.restart();
    expect(rig.storage.worlds.get(WORLD)?.state).toEqual(saved);
  });

  test("a save writes only what changed", async () => {
    const rig = await Rig.fresh();
    const a = await rig.join("a");
    await rig.host.save();
    const [first] = rig.storage.deltas;
    expect(first?.chunks.map(({ cx, cy }) => [cx, cy])).toEqual([[0, 0]]);
    expect(
      first?.tileEntityChunks.find((chunk) => chunk.cx === 0 && chunk.cy === 0)?.entities,
    ).toHaveLength(1);
    expect(first?.characters.map((character) => character.profileId)).toEqual(["a"]);

    rig.run(10);
    await rig.host.save();
    expect(rig.storage.deltas[1]).toMatchObject({
      chunks: [],
      removedChunks: [],
      tileEntityChunks: [],
    });
    expect(rig.storage.deltas[1]?.state.time.tick).toBe(10);

    a.send("breakStart", at(2, 1, 9));
    rig.run(200);
    await rig.host.save();
    expect(rig.storage.deltas[2]?.chunks).toHaveLength(1);
    expect(rig.storage.deltas[2]?.tileEntityChunks).toEqual([]);
  });

  test("the world saves every 60 s while someone is here", async () => {
    const rig = await Rig.fresh();
    await rig.join("a");
    await rig.runSaving(1199);
    expect(rig.storage.saves).toBe(0);
    await rig.runSaving(1);
    expect(rig.storage.saves).toBe(1);
    await rig.runSaving(1200);
    expect(rig.storage.saves).toBe(2);
  });

  test("an M0 save loads as version 2 with the starter island (acceptance test 30)", async () => {
    const storage = new MemoryStorage();
    storage.seed(WORLD, { saveVersion: 1, seed: 7, rngState: 99, time: { tick: 1234 } });
    const rig = await Rig.fresh(storage);
    expect(rig.host.tick).toBe(1234);
    expect(rig.block(2, 1, 9)).toBe("block.heartwood_log");
    expect(rig.entity(2, 3, 9)?.def).toBe("te.azalea");
    // Its timers start from the tick the world had reached.
    expect(rig.zone.events.every((event) => event.atTick > 1234)).toBe(true);

    const a = await rig.join("a");
    a.leave();
    await rig.host.settled();
    const saved = storage.worlds.get(WORLD);
    expect(saved?.state).toMatchObject({ saveVersion: 6, seed: 7, time: { tick: 1234 } });
    expect(saved?.chunks.size).toBe(1);
    expect(saved?.characters.has("a")).toBe(true);
  });

  test("a world saved with the Azalea bud loads with the Azalea in its place (5.2)", async () => {
    const rig = await Rig.starter({});
    const a = await rig.join("a");
    a.leave();
    await rig.host.settled();
    const stored = rig.storage.worlds.get(WORLD);
    if (!stored) throw new Error("nothing saved");
    for (const [key, entities] of stored.tileEntities) {
      stored.tileEntities.set(
        key,
        entities.map((entity) =>
          entity.def === "te.azalea" ? { ...entity, def: "te.azalea_bud" } : entity,
        ),
      );
    }
    expect([...stored.tileEntities.values()].flat().map((entity) => entity.def)).toContain(
      "te.azalea_bud",
    );
    await rig.restart();
    expect(rig.entity(2, 3, 9)?.def).toBe("te.azalea");
    // The basket keeps what it held.
    expect(rig.entity(2, 3, 9)?.state.container?.slots).toHaveLength(27);
  });

  test("migrations bring an old state up to date and refuse one from the future", () => {
    const v1 = { saveVersion: 1, seed: 7, rngState: 99, time: { tick: 1234 } } as const;
    const v2 = migrateWorldState(v1);
    const v3 = {
      saveVersion: 6,
      seed: 7,
      rngState: 99,
      // Day 1 of spring at 6:00, under a clear sky, with nothing begun.
      time: { tick: 1234, day: 1, tickOfDay: 0 },
      lastActiveAt: null,
      weather: { today: "clear", current: 0 },
      blooms: 0,
      zones: {},
      pity: {},
      flags: {},
      counters: {},
      seen: {},
      quests: {},
      plots: {},
      villagers: {},
      helpers: 0,
      daily: {},
      // v0.3: nothing sold yet today, and nobody is owed a payout.
      sold: {},
      unpaid: {},
      // v0.4: no requests until the first morning.
      requests: { day: 0, list: [] },
    };
    expect(v2).toEqual(v3);
    expect(migrateWorldState(v2)).toBe(v2);
    // A world that was played in v0.1 is marked, so its first quest check is a kind one.
    const played = { ...v1, saveVersion: 2, zones: {}, pity: { "block.leaves>item.sapling": 3 } };
    expect(migrateWorldState(played as Parameters<typeof migrateWorldState>[0])).toEqual({
      ...v3,
      pity: played.pity,
      flags: { "almanac.catch_up": true },
    });
    const future = { ...v2, saveVersion: 7 } as unknown as typeof v2;
    expect(() => migrateWorldState(future)).toThrow();
  });

  test("a failed save is retried and nothing is lost. Players are told after 5 minutes, and again when it works (acceptance test 31)", async () => {
    const rig = await Rig.starter({ a: { at: [2.5, 4.5], items: stacks("item.dirt", 4) } });
    const a = await rig.join("a");
    rig.storage.failing = true;
    expect(a.send("place", { slot: 0, ...at(5, 3, 8) })).toBeUndefined();

    await rig.runSaving(1200);
    expect(rig.storage.attempts).toBe(1);
    // It tries again after 1 s, then 2, then 4.
    await rig.runSaving(20);
    expect(rig.storage.attempts).toBe(2);
    await rig.runSaving(40);
    expect(rig.storage.attempts).toBe(3);
    await rig.runSaving(80);
    expect(rig.storage.attempts).toBe(4);
    expect(a.events("saveTrouble")).toEqual([]);

    expect(a.send("place", { slot: 0, ...at(5, 4, 8) })).toBeUndefined();
    await rig.runSaving(6000);
    expect(a.events("saveTrouble").map((event) => event.data)).toEqual([{ ok: false }]);
    expect(rig.storage.saves).toBe(0);
    await expect(rig.host.save()).rejects.toThrow();

    rig.storage.failing = false;
    await rig.runSaving(600);
    expect(a.events("saveTrouble").map((event) => event.data)).toEqual([
      { ok: false },
      { ok: true },
    ]);
    expect(rig.storage.saves).toBe(1);

    // Both blocks are in what was written, though each was placed before a save that failed.
    const copy = await Rig.fresh(rig.storage);
    // (Grass may have crept onto the new dirt by now.)
    expect(copy.block(5, 3, 8)).toBeDefined();
    expect(copy.block(5, 4, 8)).toBeDefined();
    expect(allBytes(copy)).toEqual(allBytes(rig));
  });
});

describe("an empty world (D-046)", () => {
  test("nothing changes while nobody is here, and the time is owed on return (acceptance tests 32 and 60)", async () => {
    const rig = await Rig.starter({ a: { at: [2.5, 4.5], items: stacks("item.sapling") } });
    const a = await rig.join("a");
    a.send("place", { slot: 0, ...at(0, 4, 9) });
    rig.run(100);
    a.leave();
    await rig.host.settled();
    expect(rig.storage.saves).toBe(1);
    expect(rig.host.state.players.size).toBe(0);

    const asleep = rig.host.state;
    rig.wait(600);
    await rig.host.settled();
    expect(rig.host.state).toBe(asleep);
    expect(rig.host.tick).toBe(100);
    expect(rig.storage.saves).toBe(1);

    // The ten minutes away are banked: growth gets them at once, the calendar does not.
    const clock = asleep.clock;
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.tick).toBe(100 + 600 * 20);
    expect(back.got("welcome")[0]?.clock).toEqual(clock);
    expect(rig.entity(0, 4, 9)).toBeUndefined();
    expect(rig.block(0, 4, 9)).toBe("block.heartwood_log");
    expect(back.got("welcome")[0]?.away).toMatchObject({ awaySec: 600, bankedSec: 600, trees: 1 });
    rig.run(1);
    expect(rig.host.tick).toBe(100 + 600 * 20 + 1);
  });

  test("a drop fades after 600 s of live time, and not at all while the world is empty (acceptance test 28)", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [0.5, 0.5] } }, { drops: [twig] });
    const a = await rig.join("a");
    rig.run(6000);
    a.leave();
    rig.wait(1200);
    expect(rig.zone.drops).toHaveLength(1);

    await rig.join("a");
    rig.run(5990);
    expect(rig.zone.drops).toHaveLength(1);
    expect([...rig.transport.view.drops.values()]).toMatchObject([{ blink: true }]);
    rig.run(10);
    expect(rig.zone.drops).toHaveLength(0);
  });
});
