import { HOME_ZONE } from "@azalea/content";
import { blockAt, cellKey } from "@azalea/sim";
import { describe, expect, test, vi } from "vitest";
import { homeMessages, homeMirror } from "../testing/world";
import { asSeen, createWorldMirror, lookups, type MirrorChange } from "./WorldMirror";

const idAt = (mirror: ReturnType<typeof homeMirror>, x: number, y: number, z: number) =>
  lookups.blockTable.defOf(blockAt(mirror.grid, x, y, z))?.id ?? null;

describe("world mirror", () => {
  test("knows nothing before the welcome", () => {
    const mirror = createWorldMirror();
    expect(mirror.ready).toBe(false);
    expect(mirror.chunkCoords()).toEqual([]);
  });

  test("the welcome names every chunk of the zone, and they fit one request", () => {
    const mirror = createWorldMirror();
    mirror.apply(homeMessages().welcome);
    expect(mirror.zoneId).toBe(HOME_ZONE);
    expect(mirror.chunkCoords()).toHaveLength(16);
    expect(mirror.inventory).toHaveLength(36);
    expect(mirror.ready).toBe(false);
  });

  test("is ready only when every chunk has arrived, empty ones included", () => {
    const mirror = createWorldMirror();
    const { welcome, chunks } = homeMessages();
    mirror.apply(welcome);
    for (const chunk of chunks.slice(0, -1)) mirror.apply(chunk);
    expect(mirror.ready).toBe(false);
    const last = chunks.at(-1);
    if (last) mirror.apply(last);
    expect(mirror.ready).toBe(true);
  });

  test("a zone message drops the old zone and waits for the new one's chunks", () => {
    const mirror = homeMirror();
    const changes: MirrorChange[] = [];
    mirror.onChange((change) => changes.push(change));
    const bounds = { minX: 0, minY: 0, maxX: 239, maxY: 47 };
    mirror.apply({ type: "zone", payload: { zoneId: "zone.meadow_shelf", bounds } });
    expect(changes).toEqual([{ kind: "zone" }]);
    expect(mirror.zoneId).toBe("zone.meadow_shelf");
    expect(mirror.ready).toBe(false);
    expect(mirror.grid.chunks.size).toBe(0);
    expect(mirror.tileEntities.size).toBe(0);
    expect(mirror.chunkCoords()).toHaveLength(15 * 3);
    // A chunk of home that was on its way is not the new zone's.
    const [late] = homeMessages().chunks;
    if (late) mirror.apply(late);
    expect(mirror.grid.chunks.size).toBe(0);
  });

  test("keeps what the group did in the dungeon it stands in, and passes on the dungeon's news (row 8)", () => {
    const mirror = homeMirror();
    const changes: MirrorChange[] = [];
    mirror.onChange((change) => changes.push(change));
    const view = {
      zoneId: "zone.meadow_shelf",
      dungeon: "dungeon.hollow_burrow",
      keys: { warren: 1 },
      keeperKey: false,
      cleared: [],
      solved: [],
      murals: [],
      soothed: [],
      visited: [],
      mapFound: false,
    };
    // News of a dungeon we are not in is stale.
    mirror.apply({ type: "dungeon", payload: view });
    expect(mirror.dungeon).toBeNull();
    const bounds = { minX: 0, minY: 0, maxX: 239, maxY: 47 };
    mirror.apply({ type: "zone", payload: { zoneId: "zone.meadow_shelf", bounds } });
    mirror.apply({ type: "dungeon", payload: view });
    expect(mirror.dungeon?.keys).toEqual({ warren: 1 });

    changes.length = 0;
    const event = { kind: "mural", fragment: 2 } as const;
    mirror.apply({ type: "dungeonEvent", payload: event });
    const shot = {
      profileId: "ada",
      tool: "sling",
      x: 1.5,
      y: 2.5,
      tx: 5.5,
      ty: 2.5,
      hit: "bell",
    } as const;
    mirror.apply({ type: "slung", payload: shot });
    mirror.apply({
      type: "docked",
      payload: { dungeon: "dungeon.hollow_burrow", zoneId: "zone.meadow_shelf" },
    });
    expect(changes).toEqual([
      { kind: "dungeonEvent", event },
      { kind: "slung", shot },
      { kind: "docked", dungeon: "dungeon.hollow_burrow", zoneId: "zone.meadow_shelf" },
    ]);

    // A fight's news is passed on as it came, for the scene to draw.
    changes.length = 0;
    const hit = {
      type: "hit",
      payload: {
        target: { kind: "creature", id: 3 },
        amount: 4,
        crit: true,
        heal: false,
        x: 3,
        y: 4,
      },
    } as const;
    mirror.apply(hit);
    expect(changes).toEqual([{ kind: "fight", message: hit }]);

    // Back home, the dungeon is behind us.
    mirror.apply({ type: "zone", payload: { zoneId: "home", bounds } });
    expect(mirror.dungeon).toBeNull();
  });

  test("holds the island the host sent", () => {
    const mirror = homeMirror();
    expect(idAt(mirror, 2, 4, 8)).toBe("block.grass");
    expect(idAt(mirror, 2, 1, 9)).toBe("block.heartwood_log");
    expect(idAt(mirror, 10, 10, 8)).toBeNull();
    expect(mirror.tileEntities.get(cellKey(2, 3, 9))?.def).toBe("te.azalea");
  });

  test("movement sees the same ground the host does", () => {
    const { view } = homeMirror();
    expect(view.walkableTop(2, 4, 8)).toBe(18);
    expect(view.solidity(2, 1, 9)).toBe("cube");
    expect(view.solidity(9, 9, 8)).toBe("empty");
    expect(view.spawn).toEqual({ x: 2.5, y: 4.5, h: 18 });
  });

  test("a block delta changes blocks and says which cells, and what each held", () => {
    const mirror = homeMirror();
    const changes: MirrorChange[] = [];
    mirror.onChange((change) => changes.push(change));
    mirror.apply({
      type: "blockDelta",
      payload: {
        zoneId: HOME_ZONE,
        changes: [
          { x: 2, y: 4, z: 8, block: null },
          { x: 6, y: 4, z: 8, block: "block.dirt" },
        ],
      },
    });
    expect(idAt(mirror, 2, 4, 8)).toBeNull();
    expect(idAt(mirror, 6, 4, 8)).toBe("block.dirt");
    expect(changes).toEqual([
      {
        kind: "blocks",
        cells: [
          { x: 2, y: 4, z: 8 },
          { x: 6, y: 4, z: 8 },
        ],
        swaps: [
          { was: "block.grass", now: null },
          { was: null, now: "block.dirt" },
        ],
      },
    ]);
  });

  test("tile entities come, change and go", () => {
    const mirror = homeMirror();
    const chest = { def: "te.wood_chest", x: 1, y: 4, z: 9, state: {} };
    mirror.apply({ type: "tileEntityDelta", payload: { zoneId: HOME_ZONE, changes: [chest] } });
    expect(mirror.tileEntities.get(cellKey(1, 4, 9))?.def).toBe("te.wood_chest");
    expect(mirror.view.blockedByEntity(1, 4, 9)).toBe(true);
    mirror.apply({
      type: "tileEntityDelta",
      payload: { zoneId: HOME_ZONE, changes: [{ x: 1, y: 4, z: 9, removed: true }] },
    });
    expect(mirror.tileEntities.has(cellKey(1, 4, 9))).toBe(false);
  });

  test("messages about another zone are left alone", () => {
    const mirror = homeMirror();
    const listener = vi.fn();
    mirror.onChange(listener);
    mirror.apply({
      type: "blockDelta",
      payload: { zoneId: "elsewhere", changes: [{ x: 2, y: 4, z: 8, block: null }] },
    });
    expect(idAt(mirror, 2, 4, 8)).toBe("block.grass");
    expect(listener).not.toHaveBeenCalled();
  });

  test("the bag and an open chest follow their deltas", () => {
    const mirror = homeMirror();
    const log = { item: "item.heartwood_log", count: 3 };
    mirror.apply({
      type: "inventoryDelta",
      payload: { container: "inv", slots: [{ slot: 2, stack: log }] },
    });
    expect(mirror.inventory[2]).toEqual(log);

    mirror.apply({
      type: "containerOpen",
      payload: { x: 1, y: 4, z: 9, slots: [null, null] },
    });
    mirror.apply({
      type: "inventoryDelta",
      payload: { container: { x: 1, y: 4, z: 9 }, slots: [{ slot: 1, stack: log }] },
    });
    expect(mirror.container?.slots).toEqual([null, log]);
    mirror.apply({ type: "containerClosed", payload: { x: 1, y: 4, z: 9 } });
    expect(mirror.container).toBeNull();
  });

  test("an open machine follows what the host says about it", () => {
    const mirror = homeMirror();
    const seen: string[] = [];
    mirror.onChange((change) => seen.push(change.kind));
    const cell = { x: 3, y: 3, z: 9 };
    mirror.apply({ type: "machineOpen", payload: { ...cell, in: [null, null], out: [null] } });
    expect(mirror.machine?.in).toEqual([null, null]);
    const working = {
      ...cell,
      in: [null, null],
      out: [null],
      recipe: "recipe.brick",
      doneAtTick: 240,
    };
    mirror.apply({ type: "machineState", payload: working });
    expect(mirror.machine).toEqual(working);
    expect(mirror.container).toBeNull();
    mirror.apply({ type: "machineClosed", payload: cell });
    expect(mirror.machine).toBeNull();
    expect(seen).toEqual(["machine", "machine", "machine"]);
  });

  test("a new welcome starts over", () => {
    const mirror = homeMirror();
    mirror.apply(homeMessages().welcome);
    expect(mirror.ready).toBe(false);
    expect(idAt(mirror, 2, 4, 8)).toBeNull();
    expect(mirror.tileEntities.size).toBe(0);
  });

  test("the Almanac follows its deltas: what is done leaves the open quests, claims and pins are our own", () => {
    const mirror = homeMirror();
    const heard = vi.fn<(change: MirrorChange) => void>();
    mirror.onChange(heard);
    expect(mirror.quests).toEqual({ done: [], claimed: [], pins: [], progress: {} });

    const LEAVES = "quest.sprout.first_leaves";
    const TIMBER = "quest.sprout.timber";
    mirror.apply({ type: "questDelta", payload: { done: [], progress: { [LEAVES]: [3] } } });
    expect(mirror.quests.progress).toEqual({ [LEAVES]: [3] });
    mirror.apply({
      type: "questDelta",
      payload: { done: [LEAVES], progress: { [TIMBER]: [0] } },
    });
    expect(mirror.quests.done).toEqual([LEAVES]);
    expect(mirror.quests.progress).toEqual({ [TIMBER]: [0] });
    // A list that is left out stays as it was.
    mirror.apply({
      type: "questDelta",
      payload: { done: [], progress: {}, claimed: [LEAVES], pins: [TIMBER] },
    });
    mirror.apply({ type: "questDelta", payload: { done: [LEAVES], progress: {} } });
    expect(mirror.quests).toEqual({
      done: [LEAVES],
      claimed: [LEAVES],
      pins: [TIMBER],
      progress: { [TIMBER]: [0] },
    });
    expect(heard).toHaveBeenCalledWith({ kind: "almanac" });
  });

  test("skills, flags and modifiers follow their deltas", () => {
    const mirror = homeMirror();
    mirror.apply({
      type: "skillDelta",
      payload: { skill: "skill.foraging", level: 2, xp: 4, gained: 6 },
    });
    expect(mirror.skills).toEqual({ "skill.foraging": { level: 2, xp: 4 } });

    mirror.apply({ type: "flagDelta", payload: { set: ["age.sprout"] } });
    mirror.apply({ type: "flagDelta", payload: { set: ["age.sprout", "bloom.1"] } });
    expect(mirror.flags).toEqual(["age.sprout", "bloom.1"]);

    const woozy = { id: "modifier.woozy", untilTick: 50 };
    mirror.apply({ type: "modifierDelta", payload: { added: [woozy], removed: [] } });
    mirror.apply({
      type: "modifierDelta",
      payload: { added: [{ ...woozy, untilTick: 90 }], removed: [] },
    });
    expect(mirror.modifiers).toEqual([{ id: "modifier.woozy", untilTick: 90 }]);
    mirror.apply({ type: "modifierDelta", payload: { added: [], removed: ["modifier.woozy"] } });
    expect(mirror.modifiers).toEqual([]);
  });
});

describe("land plots in the mirror (protocol 7)", () => {
  test("the welcome brings the petals and the raised plots, offers and risings follow", () => {
    const mirror = createWorldMirror();
    const { welcome } = homeMessages();
    mirror.apply({
      ...welcome,
      payload: { ...welcome.payload, blooms: 1, plots: [{ px: 1, py: 0, feature: "plot.pond" }] },
    });
    expect(mirror.blooms).toBe(1);
    expect([...mirror.plots]).toEqual([["1,0", { feature: "plot.pond" }]]);

    const changes: MirrorChange[] = [];
    mirror.onChange((change) => changes.push(change));
    const features = ["plot.grove", "plot.cove", "plot.hilltop"];
    mirror.apply({ type: "plotOffer", payload: { px: 2, py: 1, features } });
    expect(mirror.offers.get("2,1")).toEqual(features);
    mirror.apply({ type: "plotRaised", payload: { px: 2, py: 1, feature: "plot.cove" } });
    expect(mirror.plots.get("2,1")).toEqual({ feature: "plot.cove" });
    // A raised plot has nothing on offer any more.
    expect(mirror.offers.has("2,1")).toBe(false);
    expect(changes).toEqual([
      { kind: "plots" },
      { kind: "plots" },
      { kind: "plotRaised", px: 2, py: 1, feature: "plot.cove" },
    ]);

    // A new welcome starts again from what it says.
    mirror.apply(welcome);
    expect(mirror.blooms).toBe(0);
    expect(mirror.plots.size).toBe(0);
  });

  test("when home grows, the plots and offers move in the grid and the bounds widen (call 35)", () => {
    const mirror = createWorldMirror();
    const { welcome } = homeMessages();
    mirror.apply({
      ...welcome,
      payload: { ...welcome.payload, blooms: 2, plots: [{ px: 2, py: 1, feature: "plot.grove" }] },
    });
    mirror.apply({ type: "plotOffer", payload: { px: 1, py: 0, features: ["plot.pond"] } });
    const bounds = { minX: -34, minY: -34, maxX: 37, maxY: 37 };
    mirror.apply({ type: "zoneGrew", payload: { zoneId: "home", bounds, shift: [1, 1] } });
    expect([...mirror.plots]).toEqual([["3,2", { feature: "plot.grove" }]]);
    expect([...mirror.offers]).toEqual([["2,1", ["plot.pond"]]]);
    expect(mirror.bounds).toEqual(bounds);
  });

  test("a line keeps the cell it was cast at through the bite and the reel (6.8)", () => {
    const mirror = homeMirror();
    const at = { x: 3, y: 9, z: 8 };
    mirror.apply({ type: "fishing", payload: { state: "waiting", at } });
    mirror.apply({ type: "fishing", payload: { state: "bite" } });
    expect(mirror.line).toMatchObject({ state: "bite", at });
    const pattern = { periodTicks: 30, zoneFrom: 0.2, zoneTo: 0.5, hits: 0, misses: 0 };
    mirror.apply({ type: "fishing", payload: { state: "reeling", startTick: 40, pattern } });
    expect(mirror.line).toMatchObject({ state: "reeling", at, startTick: 40 });
  });
});

describe("the town in the mirror (v0.4, row 11)", () => {
  test("an open locker shows our own slots, and follows them when they change (3.1)", () => {
    const mirror = homeMirror();
    const locker = { def: "te.locker", x: 1, y: 4, z: 9, state: {} };
    mirror.apply({ type: "tileEntityDelta", payload: { zoneId: HOME_ZONE, changes: [locker] } });
    const seeds = { item: "item.turnip_seeds", count: 4 };
    mirror.apply({ type: "containerOpen", payload: { x: 1, y: 4, z: 9, slots: [] } });
    mirror.apply({ type: "locker", payload: { slots: [seeds, null] } });
    expect(mirror.container?.slots).toEqual([seeds, null]);
    mirror.apply({ type: "containerClosed", payload: { x: 1, y: 4, z: 9 } });
    // Opened again, it shows the slots it already knows before any news.
    mirror.apply({ type: "containerOpen", payload: { x: 1, y: 4, z: 9, slots: [] } });
    expect(mirror.container?.slots).toEqual([seeds, null]);
  });

  test("Merit, projects, orders and jobs follow their messages, and say what changed", () => {
    const mirror = homeMirror();
    const changes: MirrorChange[] = [];
    mirror.onChange((change) => changes.push(change));
    const merit = { merit: 20, earned: 30, today: [], lifetime: [], licenses: [] };
    const reached = [{ milestone: "milestone.daily.cook", merit: 10 }];
    mirror.apply({ type: "merit", payload: { ...merit, reached } });
    expect(mirror.merit).toEqual(merit);
    const hearth = {
      x: 3,
      y: 3,
      z: 9,
      rotation: 0,
      mul: 1,
      given: { "item.brick": 4 },
      full: false,
      done: false,
    };
    mirror.apply({
      type: "projects",
      payload: { projects: { "project.town_hearth": hearth }, opened: null },
    });
    expect(mirror.projects["project.town_hearth"]?.given).toEqual({ "item.brick": 4 });
    const order = { id: 1, item: "item.brick", count: 10, lastDay: 5, given: {} };
    mirror.apply({ type: "orders", payload: { list: [order] } });
    expect(mirror.orders).toEqual([order]);
    mirror.apply({ type: "jobs", payload: { list: [] } });
    expect(changes.map((change) => change.kind)).toEqual(["merit", "projects", "orders", "jobs"]);
    expect(changes[0]).toEqual({ kind: "merit", reached });
  });
});

describe("a chest some friends have opened (v0.6, call 43)", () => {
  const chest = (opened?: string[]) => ({
    def: "te.dungeon_chest",
    x: 1,
    y: 2,
    z: 9,
    state: { fixture: { look: "open", ...(opened ? { opened } : {}) } },
  });

  test("looks open only to a character who opened it", () => {
    expect(asSeen(chest(["ada"]), "ada").state.fixture?.look).toBe("open");
    expect(asSeen(chest(["ada"]), "bea").state.fixture?.look).toBeNull();
    expect(asSeen(chest(["ada"]), null).state.fixture?.look).toBeNull();
  });

  test("a piece with no list keeps the look the host sent", () => {
    expect(asSeen(chest(), "bea").state.fixture?.look).toBe("open");
  });
});
