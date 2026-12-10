import { balance, content } from "@azalea/content";
import { VILLAGER_MOOD, type Villager } from "@azalea/sim";
import { BIG_LAWN, house, stacks, World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Start } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/**
 * The Town for a character over real messages (docs/25-milestone-v0.4-spec.md,
 * 5.5, 5.6, 3.1 and section 7): Merit in the welcome and as it changes, a
 * license bought, a house kit put up and kept, and the locker. The rules are
 * tested in packages/sim.
 */
const PIP = "villager.pip";
const LAWN = 8;

async function town(players: Record<string, Start>) {
  const home = house({ at: [6, 0] });
  const world = World.of(
    [BIG_LAWN, ...home.boxes],
    [...home.entities, { def: "te.locker", at: [2, 6, LAWN + 1] }],
    { hour: 7 },
  );
  const pip: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 7.5, y: 2.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  return {
    rig: await Rig.ofGame(
      { ...world.state, blooms: 1, flags: { "bloom.1": true }, villagers: { [PIP]: pip } },
      players,
    ),
    bed: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
  };
}

describe("Merit and licenses over messages", () => {
  test("the welcome has today's milestones, and a license is bought and kept", async () => {
    const { rig } = await town({
      a: { at: [2.5, 3.5], more: { merit: 300, meritEarned: 300 } },
      b: { at: [3.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    const welcome = a.got("welcome")[0];
    expect(welcome?.merit.merit).toBe(300);
    expect(welcome?.merit.today).toHaveLength(balance.merit.dailyCount);
    for (const one of welcome?.merit.today ?? []) {
      expect(one).toMatchObject({ value: 0, done: false });
      expect(one.target).toBeGreaterThan(0);
    }

    expect(a.send("licenseBuy", { license: "license.cozy_bench" })).toBeUndefined();
    const [merit] = a.got("merit").slice(-1);
    expect(merit).toMatchObject({ merit: 150, earned: 300, licenses: ["license.cozy_bench"] });
    expect(b.got("merit")).toEqual([]);
    expect(a.send("licenseBuy", { license: "license.cozy_bench" })).toBe("licensed");
    expect(a.send("licenseBuy", { license: "license.shop_stock" })).toBe("no_merit");

    await rig.restart();
    const again = await rig.join("a");
    expect(again.got("welcome")[0]?.merit).toMatchObject({
      merit: 150,
      licenses: ["license.cozy_bench"],
    });
  });

  test("a milestone reached sends Merit and what was reached", async () => {
    const { rig } = await town({ a: { at: [2.5, 3.5], items: stacks("item.dirt", 4) } });
    const a = await rig.join("a");
    const today = a.got("welcome")[0]?.merit.today ?? [];
    expect(today).toHaveLength(3);
    const need = content.milestones.find((one) => one.id === "milestone.daily.place");
    if (!need || !("atLeast" in need.objective)) throw new Error("no place milestone");
    const atLeast = need.objective.atLeast;
    // Make the day's draw one about placing, with all but one block already placed.
    rig.patchGame((game) => {
      const player = game.players.get("a");
      if (!player) return game;
      const players = new Map(game.players);
      const ids = ["milestone.daily.place", ...player.milestones.ids.slice(1)];
      const placed = game.counters["placed"] ?? 0;
      const base = [placed, ...player.milestones.base.slice(1)];
      players.set("a", { ...player, milestones: { ...player.milestones, ids, base } });
      return { ...game, players, counters: { ...game.counters, placed: placed + atLeast - 1 } };
    });
    expect(a.send("place", { slot: 0, x: 2, y: 4, z: LAWN + 1 })).toBeUndefined();
    const sent = a.got("merit").flatMap((one) => one.reached);
    expect(sent).toContainEqual({ milestone: "milestone.daily.place", merit: balance.merit.daily });
    const last = a.got("merit").slice(-1)[0];
    expect(last?.today.find((one) => one.milestone === "milestone.daily.place")).toMatchObject({
      done: true,
    });
  });
});

describe("house kits and the locker over messages", () => {
  test("a kit goes up for everyone and stays through a restart", async () => {
    const { rig } = await town({
      a: { at: [1.5, 9.5], items: stacks("item.kit_room") },
      b: { at: [3.5, 3.5] },
    });
    const a = await rig.join("a");
    await rig.join("b");
    expect(a.send("kitPlace", { slot: 0, x: 0, y: 10, z: LAWN, rotation: 0 })).toBeUndefined();
    expect(a.has("item.kit_room")).toBe(0);
    const shape = content.structures.find((one) => one.id === "structure.kit_room");
    const wall = shape?.cells.find((cell) => cell.dz === 1);
    if (!wall) throw new Error("no wall");
    expect(rig.block(wall.dx, 10 + wall.dy, LAWN + 1)).toBe(wall.block);
    expect(a.send("kitPlace", { slot: 0, x: 0, y: 10, z: LAWN, rotation: 0 })).toBe("wrong_target");
    await rig.runSaving(1);
    await rig.restart();
    expect(rig.block(wall.dx, 10 + wall.dy, LAWN + 1)).toBe(wall.block);
  });

  test("the locker opens for a character with a home and keeps their things", async () => {
    const { rig, bed } = await town({ a: { at: [2.5, 5.5], items: stacks("item.dirt", 4) } });
    const a = await rig.join("a");
    const open = { verb: "open", x: 2, y: 6, z: LAWN + 1 };
    expect(a.send("interact", open)).toBe("no_home");
    rig.patchGame((game) => {
      const player = game.players.get("a");
      if (!player) return game;
      const players = new Map(game.players);
      players.set("a", { ...player, bed });
      return { ...game, players };
    });
    expect(a.send("interact", open)).toBeUndefined();
    expect(a.got("locker").slice(-1)[0]?.slots).toHaveLength(balance.home.lockerSlots);
    expect(
      a.send("moveItem", {
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: -1 },
        count: 4,
      }),
    ).toBeUndefined();
    expect(a.got("locker").slice(-1)[0]?.slots[0]).toMatchObject({ item: "item.dirt", count: 4 });
    await rig.runSaving(1);
    await rig.restart();
    const again = await rig.join("a");
    expect(again.got("welcome")[0]?.locker[0]).toMatchObject({ item: "item.dirt", count: 4 });
  });
});

describe("community projects and orders over messages", () => {
  async function square(players: Record<string, Start>) {
    const world = World.of([BIG_LAWN], [{ def: "te.notice_board", at: [0, 2, LAWN + 1] }], {
      hour: 9,
    });
    return Rig.ofGame(
      {
        ...world.state,
        blooms: 1,
        flags: { "bloom.1": true },
        counters: { "met:villager.linden": 1 },
      },
      players,
    );
  }

  test("a project is placed and given to for everyone, and stays through a restart", async () => {
    const rig = await square({
      a: { at: [5.5, 6.5], items: stacks("item.cobblestone", 40) },
      b: { at: [6.5, 6.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome")[0]?.projects).toEqual({});
    expect(a.got("welcome")[0]?.orders).toEqual([]);
    const at = { x: 4, y: 4, z: LAWN };
    expect(
      a.send("projectPlace", { project: "project.town_hearth", rotation: 0, ...at }),
    ).toBeUndefined();
    const placed = b.got("projects").slice(-1)[0]?.projects["project.town_hearth"];
    expect(placed).toMatchObject({ mul: 1 + balance.projects.perMember, full: false });
    if (!placed) throw new Error("placed");
    expect({ x: placed.x, y: placed.y, z: placed.z }).toEqual(at);
    // The site stands where the oven will, one step in from the origin.
    const site = { x: at.x + 3, y: at.y + 1, z: at.z + 1 };
    expect(a.send("interact", { verb: "donate", ...site })).toBeUndefined();
    expect(b.got("projects").slice(-1)[0]?.projects["project.town_hearth"]?.given).toEqual({
      "item.cobblestone": 40,
    });
    expect(a.send("interact", { verb: "donate", ...site })).toBe("wrong_target");
    await rig.runSaving(1);
    await rig.restart();
    const again = await rig.join("a");
    expect(again.got("welcome")[0]?.projects["project.town_hearth"]?.given).toEqual({
      "item.cobblestone": 40,
    });
  });

  test("a project's cell must be free", async () => {
    const rig = await square({ a: { at: [5.5, 6.5], items: stacks("item.cobblestone", 1) } });
    const a = await rig.join("a");
    expect(a.send("place", { slot: 0, x: 7, y: 5, z: LAWN + 1 })).toBeUndefined();
    expect(
      a.send("projectPlace", { project: "project.town_hearth", rotation: 0, x: 4, y: 4, z: LAWN }),
    ).toBe("project_blocked");
  });
});

describe("services and Tally over messages", () => {
  test("Odette tempers a weapon for its character alone", async () => {
    const home = house({ at: [6, 0] });
    const world = World.of([BIG_LAWN, ...home.boxes], home.entities, { hour: 9 });
    const odette: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: 3.5, y: 3.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const [ingot, count] = balance.temper.ingots[0] ?? [];
    if (!ingot || !count) throw new Error("no first level");
    const hearts = {
      "villager.odette": {
        points: 3 * balance.villagers.pointsPerHeart,
        talkedDay: 0,
        giftWeek: -1,
        gifts: 0,
        scenes: [],
      },
    };
    const rig = await Rig.ofGame(
      {
        ...world.state,
        blooms: 1,
        flags: { "bloom.1": true },
        villagers: { "villager.odette": odette },
      },
      {
        a: {
          at: [2.5, 3.5],
          items: [{ item: "item.twig_blade", count: 1 }, ...stacks(ingot, count)],
          more: { pels: 1000, friendship: hearts },
        },
        b: { at: [4.5, 3.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("service", { service: "service.odette.temper", slot: 0 })).toBeUndefined();
    expect(a.got("walletDelta").slice(-1)[0]).toMatchObject({ gained: -250, reason: "service" });
    expect(b.got("walletDelta")).toEqual([]);
    expect(a.has(ingot)).toBe(0);
    expect(b.send("service", { service: "service.odette.temper", slot: 0 })).toBe("few_hearts");
  });

  test("Pip tells only the asker what is in a chest, then brings what was picked (D-126)", async () => {
    const home = house({ at: [6, 0] });
    const world = World.of(
      [BIG_LAWN, ...home.boxes],
      [...home.entities, { def: "te.wood_chest", at: [12, 12, LAWN + 1] }],
      { hour: 9 },
    );
    const zone = world.state.zones["home"];
    const chest = world.entity(12, 12, LAWN + 1);
    if (!zone || !chest) throw new Error("no chest");
    const tileEntities = new Map(zone.tileEntities);
    tileEntities.set(`12,12,${LAWN + 1}`, {
      ...chest,
      state: { container: { slots: [{ item: "item.cobblestone", count: 9 }, null] } },
    });
    const pip: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: 3.5, y: 3.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const hearts = {
      "villager.pip": {
        points: 3 * balance.villagers.pointsPerHeart,
        talkedDay: 0,
        giftWeek: -1,
        gifts: 0,
        scenes: [],
      },
    };
    const rig = await Rig.ofGame(
      {
        ...world.state,
        zones: { ...world.state.zones, home: { ...zone, tileEntities } },
        blooms: 1,
        flags: { "bloom.1": true },
        villagers: { "villager.pip": pip },
      },
      {
        a: { at: [2.5, 3.5], more: { pels: 100, friendship: hearts } },
        b: { at: [4.5, 3.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    const cell = { x: 12, y: 12, z: LAWN + 1 };
    expect(a.send("service", { service: "service.pip.fetch", cell })).toBeUndefined();
    expect(a.got("service")).toEqual([
      { service: "service.pip.fetch", items: ["item.cobblestone"] },
    ]);
    expect(b.got("service")).toEqual([]);
    expect(
      a.send("service", { service: "service.pip.fetch", cell, item: "item.cobblestone" }),
    ).toBeUndefined();
    expect(a.has("item.cobblestone")).toBe(9);
  });
});

describe("villager jobs over messages", () => {
  test("a job is sent to everyone and kept through a restart, with its next step", async () => {
    const home = house({ at: [10, 0] });
    const world = World.of(
      [BIG_LAWN, { block: "block.farmland", from: [4, 4, LAWN], to: [6, 6, LAWN] }, ...home.boxes],
      [...home.entities, { def: "te.wood_chest", at: [3, 5, LAWN + 1] }],
      { hour: 9 },
    );
    const fern: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: 5.5, y: 3.5, h: 18 },
      goal: "work",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const rig = await Rig.ofGame(
      {
        ...world.state,
        blooms: 1,
        flags: { "bloom.1": true },
        villagers: { "villager.fern": fern },
      },
      { a: { at: [2.5, 3.5] }, b: { at: [3.5, 2.5] } },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome")[0]?.jobs).toEqual([]);
    const job = {
      villager: "villager.fern",
      kind: "field",
      site: { x: 5, y: 5, z: LAWN },
      chest: { x: 3, y: 5, z: LAWN + 1 },
    };
    expect(a.send("jobAssign", job)).toBeUndefined();
    expect(b.got("jobs").slice(-1)[0]?.list).toEqual([
      { ...job, waiting: null, level: 1, steps: 0, asks: null },
    ]);
    await rig.runSaving(1);
    await rig.restart();
    const again = await rig.join("a");
    expect(again.got("welcome")[0]?.jobs).toEqual([
      { ...job, waiting: null, level: 1, steps: 0, asks: null },
    ]);
    expect(again.send("jobAssign", { villager: "villager.fern", kind: null })).toBeUndefined();
    expect(again.got("jobs").slice(-1)[0]?.list).toEqual([]);
  });
});

describe("districts over messages (v0.8, 5.8)", () => {
  test("a banner set sends home's districts to everyone, and the welcome has them", async () => {
    const world = World.of(
      [BIG_LAWN, { block: "block.farmland", from: [-2, -2, LAWN], to: [2, 2, LAWN] }],
      [{ def: "te.district_banner", at: [0, 0, LAWN + 1] }],
      { hour: 9 },
    );
    const rig = await Rig.ofGame(world.state, {
      a: { at: [1.5, 1.5] },
      b: { at: [2.5, 1.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome")[0]?.districts).toEqual([]);
    expect(a.send("banner", { x: 0, y: 0, z: LAWN + 1, kind: "farm" })).toBeUndefined();
    expect(b.got("districts").slice(-1)[0]?.list).toEqual([
      { x: 0, y: 0, z: LAWN + 1, kind: "farm", points: 25, level: 2 },
    ]);
    const c = await rig.join("a");
    expect(c.got("welcome")[0]?.districts[0]).toMatchObject({ kind: "farm", level: 2 });
  });
});

describe("workshop signs over messages (v0.8, 5.7)", () => {
  test("a sign's kind is set and shown to everyone", async () => {
    const world = World.of([BIG_LAWN], [{ def: "te.workshop_sign", at: [2, 2, LAWN + 1] }], {
      hour: 9,
    });
    const rig = await Rig.ofGame(world.state, { a: { at: [1.5, 1.5] } });
    const a = await rig.join("a");
    expect(a.send("workshopSign", { x: 2, y: 2, z: LAWN + 1, kind: "bakery" })).toBeUndefined();
    const sign = rig.entity(2, 2, LAWN + 1);
    if (!sign) throw new Error("no sign");
    expect(publicEntity(sign).state.workshop).toEqual({ kind: "bakery" });
  });
});

describe("cafe staff over messages (v0.8, call 38)", () => {
  test("a cafe job keeps its role, sent to everyone", async () => {
    const home = house({ at: [10, 0] });
    const world = World.of(
      [BIG_LAWN, ...home.boxes],
      [
        ...home.entities,
        { def: "te.cafe_bell", at: [3, 3, LAWN + 1] },
        { def: "te.wood_chest", at: [3, 5, LAWN + 1] },
      ],
      { hour: 9 },
    );
    const fern: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: 4.5, y: 3.5, h: 18 },
      goal: "work",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const rig = await Rig.ofGame(
      {
        ...world.state,
        blooms: 1,
        flags: { "bloom.1": true },
        villagers: { "villager.fern": fern },
      },
      { a: { at: [2.5, 3.5] } },
    );
    const a = await rig.join("a");
    expect(
      a.send("jobAssign", {
        villager: "villager.fern",
        kind: "cafe",
        role: "cook",
        site: { x: 3, y: 3, z: LAWN + 1 },
        chest: { x: 3, y: 5, z: LAWN + 1 },
      }),
    ).toBeUndefined();
    expect(a.got("jobs").slice(-1)[0]?.list[0]).toMatchObject({ kind: "cafe", role: "cook" });
    expect(a.send("interact", { verb: "clear", x: 3, y: 3, z: LAWN + 1 })).toBe("wrong_target");
  });
});

describe("the codex and the museum over messages (v0.8, 5.10)", () => {
  test("a held thing opens our codex, and a donation is told to everyone", async () => {
    const world = World.of([BIG_LAWN], [{ def: "te.museum_pedestal", at: [3, 3, LAWN + 1] }], {
      hour: 9,
    });
    const rig = await Rig.ofGame(
      { ...world.state, flags: { "project.museum": true } },
      {
        a: { at: [3.5, 4.5], items: [{ item: "item.turnip", count: 2 }] },
        b: { at: [5.5, 4.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    rig.run(1);
    expect(a.got("codex").at(-1)?.entries).toContain("item.turnip");
    expect(b.got("codex").at(-1)?.entries ?? []).not.toContain("item.turnip");
    expect(a.send("interact", { verb: "donate", x: 3, y: 3, z: LAWN + 1 })).toBeUndefined();
    expect(b.got("museum").at(-1)?.items).toEqual(["item.turnip"]);
    const shown = rig.entity(3, 3, LAWN + 1);
    if (!shown) throw new Error("no pedestal");
    expect(publicEntity(shown).state.display).toEqual({ item: "item.turnip" });
  });
});
