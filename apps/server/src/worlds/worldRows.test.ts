import { MemoryStorage, MemoryTransport, WorldHost, type SaveDelta } from "@azalea/host";
import { PROTOCOL_VERSION } from "@azalea/protocol";
import { expect, test } from "vitest";
import { MemoryRepository } from "./memoryRepository";
import { characterFromRow, chatLinesFromRows, saveWorldArgs, worldSaveFromRow } from "./worldRows";

const WORLD = "00000000-0000-0000-0000-0000000000aa";
const ADA = "00000000-0000-0000-0000-00000000000a";

/** A real first save: the starter island with one character on it, a few ticks in. */
async function firstSave(): Promise<SaveDelta> {
  const storage = new MemoryStorage();
  const host = await WorldHost.create({
    worldId: WORLD,
    transport: new MemoryTransport(),
    storage,
    seed: 42,
    nowMs: 0,
  });
  const join = { sessionId: "s1", profileId: ADA, name: "Ada", isGuest: false };
  await host.join({ ...join, protocolVersion: PROTOCOL_VERSION }, 0);
  for (let ms = 50; ms <= 500; ms += 50) host.advance(ms);
  await host.save();
  const [delta] = storage.deltas;
  if (!delta) throw new Error("no save");
  return delta;
}

/** What Postgres hands back after JSON has been through it. */
function throughJson<T>(value: T): unknown {
  return JSON.parse(JSON.stringify(value));
}

/** What `load_world` returns after one `save_world` with these arguments. */
function rowAfter(args: ReturnType<typeof saveWorldArgs>): unknown {
  return throughJson({
    state: args.p_state,
    save_version: args.p_save_version,
    chunks: args.p_chunks,
    tile_entities: args.p_tile_entities.filter((chunk) => chunk.entities.length > 0),
  });
}

test("a save goes to the database and comes back the same", async () => {
  const delta = await firstSave();
  const args = saveWorldArgs(WORLD, delta);
  expect(args.p_world_id).toBe(WORLD);
  expect(args.p_save_version).toBe(6);
  expect(args.p_chunks).toHaveLength(1);
  expect(typeof args.p_chunks[0]?.data).toBe("string");
  expect(args.p_characters).toEqual([{ profile_id: ADA, data: delta.characters[0] }]);

  const loaded = worldSaveFromRow(rowAfter(args));
  expect(loaded?.state).toEqual(delta.state);
  expect(loaded?.chunks).toEqual(delta.chunks);
  expect(loaded?.tileEntities).toEqual([
    {
      def: "te.azalea",
      x: 2,
      y: 3,
      z: 9,
      // The lost and found basket (D-058).
      state: { container: { slots: Array(27).fill(null) } },
      zoneId: "home",
    },
  ]);
});

test("what was loaded wakes a world that is the one that was saved", async () => {
  const delta = await firstSave();
  const storage = new MemoryStorage();
  const loaded = worldSaveFromRow(rowAfter(saveWorldArgs(WORLD, delta)));
  if (!loaded) throw new Error("nothing loaded");
  storage.loadWorld = () => Promise.resolve(loaded);
  const host = await WorldHost.create({
    worldId: WORLD,
    transport: new MemoryTransport(),
    storage,
    seed: 1,
    nowMs: 0,
  });
  expect(host.tick).toBe(10);
  expect(host.state.zones["home"]?.tileEntities.get("2,3,9")?.def).toBe("te.azalea");
  expect(host.state.zones["home"]?.events).toEqual(delta.state.zones["home"]?.events);
});

test("a v0.2 state still loads, and a character keeps its hearts", async () => {
  const delta = await firstSave();
  const row = rowAfter(saveWorldArgs(WORLD, delta)) as { state: Record<string, unknown> };
  const { sold, ...v3 } = row.state;
  expect(sold).toEqual({});
  const loaded = worldSaveFromRow({ ...row, state: { ...v3, saveVersion: 3 } });
  expect(loaded?.state.saveVersion).toBe(3);
  expect(() => worldSaveFromRow({ ...row, state: { ...v3, saveVersion: 4 } })).toThrow();

  const character = throughJson({ ...delta.characters[0], health: 41, journal: ["item.turnip"] });
  expect(characterFromRow(character)).toMatchObject({ health: 41, journal: ["item.turnip"] });
  // A character saved with energy (before D-087) keeps it, for the host to scale its health.
  const old = throughJson({ ...delta.characters[0], health: 6, energy: 41.5, maxEnergy: 100 });
  expect(characterFromRow(old)).toMatchObject({ health: 6, maxEnergy: 100 });
});

test("nothing the host saves is dropped on the way back: a frozen dungeon, its links and pieces, a drawer", async () => {
  const delta = await firstSave();
  const home = delta.state.zones["home"];
  if (!home) throw new Error("no home");
  const ZONE = "zone.meadow_shelf";
  const dungeon = {
    id: "dungeon.hollow_burrow",
    cleared: ["room.warren_soft_tunnels"],
    solved: ["room.warren_plate_hall"],
    given: ["room.warren_plate_hall"],
    soothed: ["creature.old_prickle"],
    thanked: { "creature.old_prickle": [ADA] },
    restockDay: 0,
    keys: { warren: 1 },
    keeperKey: false,
    shortcuts: ["root_chute"],
    murals: [1],
    rests: { [ADA]: { x: 78.5, y: 25.5, h: 18 } },
    entries: { [ADA]: { room: "room.warren_burrow_commons", x: 82.5, y: 23.5, h: 18 } },
  };
  const entities = [
    {
      def: "te.burrow_stairs",
      x: 36,
      y: 15,
      z: 9,
      state: {
        link: { to: { zoneId: ZONE, x: 63.5, y: 2.5, h: 18 } },
        fixture: { look: null, pair: "stump" },
      },
    },
    {
      def: "te.burrow_door",
      x: 82,
      y: 21,
      z: 9,
      state: { door: { open: true }, fixture: { look: null, lock: "key" } },
    },
    {
      def: "te.pressure_plate",
      x: 78,
      y: 13,
      z: 9,
      state: { fixture: { look: "pressed", block: "item.dirt", until: 400 } },
    },
    {
      def: "te.root_lift",
      x: 32,
      y: 19,
      z: 9,
      state: { link: { to: null }, fixture: { look: "open", pair: "heart_lift", shortcut: "in" } },
    },
  ];
  const saved = {
    ...delta,
    state: {
      ...delta.state,
      zones: { ...delta.state.zones, [ZONE]: { ...home, template: ZONE, pausedAt: 120, dungeon } },
    },
    tileEntityChunks: [
      ...delta.tileEntityChunks,
      { zoneId: ZONE, cx: 2, cy: 0, entities },
      {
        zoneId: "home",
        cx: 1,
        cy: 1,
        entities: [
          {
            def: "te.drawer",
            x: 20,
            y: 20,
            z: 9,
            state: { drawer: { item: "item.pebble", count: 40 } },
          },
        ],
      },
    ],
  } as SaveDelta;
  const loaded = worldSaveFromRow(rowAfter(saveWorldArgs(WORLD, saved)));
  expect(loaded?.state).toEqual(saved.state);
  expect(loaded?.tileEntities).toEqual(
    expect.arrayContaining([
      ...entities.map((one) => ({ ...one, zoneId: ZONE })),
      expect.objectContaining({
        def: "te.drawer",
        state: { drawer: { item: "item.pebble", count: 40 } },
      }),
    ]),
  );
});

test("a world that was never saved, or does not exist, loads as nothing", () => {
  expect(worldSaveFromRow(null)).toBeNull();
  expect(
    worldSaveFromRow({ state: null, save_version: 1, chunks: [], tile_entities: [] }),
  ).toBeNull();
});

test("states saved before v0.1 still load", () => {
  const m0 = { saveVersion: 1, seed: 7, rngState: 99, time: { tick: 1234 } };
  const row = { save_version: 1, chunks: [], tile_entities: [] };
  expect(worldSaveFromRow({ ...row, state: m0 })?.state).toEqual(m0);
  // What the server wrote between the host PR and this one: version 2 with no zones yet.
  const bridge = { ...m0, saveVersion: 2, zones: {}, pity: {} };
  expect(worldSaveFromRow({ ...row, state: bridge })?.state).toEqual(bridge);
});

test("rows the server cannot understand fail loudly", async () => {
  const delta = await firstSave();
  const good = rowAfter(saveWorldArgs(WORLD, delta)) as Record<string, unknown>;
  expect(() => worldSaveFromRow({ ...good, state: { saveVersion: 4 } })).toThrow();
  expect(() => worldSaveFromRow({ ...good, chunks: [{ zone_id: "home", cx: 0 }] })).toThrow();
  expect(() =>
    worldSaveFromRow({
      ...good,
      tile_entities: [{ zone_id: "home", cx: 0, cy: 0, entities: [{ def: "te.wood_chest" }] }],
    }),
  ).toThrow();
});

test("a character comes back as it was saved, and a broken one is refused", async () => {
  const [character] = (await firstSave()).characters;
  expect(characterFromRow(throughJson(character))).toEqual(character);
  expect(() => characterFromRow({ ...character, inventory: [] })).toThrow();
  expect(() => characterFromRow({ ...character, selected: 9 })).toThrow();
});

test("a character saved by v0.1 still loads, and one from v0.2 keeps its Almanac", async () => {
  const [character] = (await firstSave()).characters;
  if (!character) throw new Error("no character");
  const { skills, bed, hasSlept, modifiers, claimed, pins, ...old } = character;
  expect({ skills, bed, hasSlept, modifiers, claimed, pins }).toEqual({
    skills: {},
    bed: null,
    hasSlept: false,
    modifiers: [],
    claimed: [],
    pins: [],
  });
  expect(characterFromRow(throughJson(old))).toEqual(old);
  const grown = {
    ...character,
    skills: { "skill.foraging": { level: 3, xp: 12 } },
    claimed: ["quest.sprout.first_leaves"],
    pins: ["quest.sprout.timber"],
  };
  expect(characterFromRow(throughJson(grown))).toEqual(grown);
  expect(() =>
    characterFromRow({ ...character, skills: { "skill.foraging": { level: 0, xp: 0 } } }),
  ).toThrow();
});

test("chat rows come back oldest first, stamped in milliseconds", () => {
  const rows = [
    { ts: "2026-12-03T10:00:02+00:00", profile_id: ADA, name: "Ada", body: "second" },
    { ts: "2026-12-03T10:00:01+00:00", profile_id: ADA, name: "Ada", body: "first" },
  ];
  expect(chatLinesFromRows(rows)).toEqual([
    { from: { profileId: ADA, name: "Ada" }, text: "first", ts: Date.UTC(2026, 11, 3, 10, 0, 1) },
    { from: { profileId: ADA, name: "Ada" }, text: "second", ts: Date.UTC(2026, 11, 3, 10, 0, 2) },
  ]);
  expect(chatLinesFromRows([])).toEqual([]);
});

test("the state carries the petals and the day where save_world copies them from (85)", async () => {
  const args = saveWorldArgs(WORLD, await firstSave());
  // save_world reads p_state ->> 'blooms' and p_state -> 'time' ->> 'day'.
  const state = throughJson(args.p_state) as { blooms: unknown; time: { day: unknown } };
  expect(state.blooms).toBe(0);
  expect(state.time.day).toBe(1);
});

test("the world list follows each save, as the database does", async () => {
  const repo = new MemoryRepository();
  const ada = repo.addProfile("Ada");
  const worldId = await repo.createWorld(ada.id, "Petal Rock", 42);
  const delta = await firstSave();
  expect(await repo.listWorlds(ada.id)).toEqual([
    { id: worldId, name: "Petal Rock", role: "owner", blooms: 0, day: 1 },
  ]);
  await repo.saveWorld(worldId, {
    ...delta,
    state: { ...delta.state, blooms: 2, time: { ...delta.state.time, day: 31 } },
  });
  expect(await repo.listWorlds(ada.id)).toEqual([
    { id: worldId, name: "Petal Rock", role: "owner", blooms: 2, day: 31 },
  ]);
});
