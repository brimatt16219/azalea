import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * The Enchanting Lectern and armor over real messages
 * (docs/28-milestone-v0.7-spec.md, 5.7, 5.8 and 6.7, D-259). The rules are
 * tested in packages/sim (321 to 323).
 */

const Z = 9;
const LECTERN = { x: 6, y: 4, z: Z };
const one = (item: string, count = 1) => ({ item, count });

async function studyRig() {
  const world = World.of(
    [{ block: "block.grass", from: [0, 0, 8], to: [12, 9, 8] }],
    [
      { def: "te.enchanting_lectern", at: [6, 4, Z] },
      { def: "te.living_pool", at: [3, 6, Z] },
    ],
    { hour: 10 },
  );
  const home = world.state.zones["home"];
  if (!home) throw new Error("no home");
  const tileEntities = new Map(home.tileEntities);
  const lectern = tileEntities.get(`6,4,${Z}`);
  const pool = tileEntities.get(`3,6,${Z}`);
  if (!lectern || !pool) throw new Error("no lectern");
  tileEntities.set(`6,4,${Z}`, {
    ...lectern,
    state: { ...lectern.state, container: { slots: [one("item.twig_blade")] } },
  });
  tileEntities.set(`3,6,${Z}`, {
    ...pool,
    state: { ...pool.state, store: { stored: 20_000, rate: 0 } },
  });
  const families = ["grove", "tide", "blaze", "frost", "zephyr", "solar", "lunar", "stellar"];
  return Rig.ofGame(
    {
      ...world.state,
      blooms: 3,
      flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
      zones: { ...world.state.zones, home: { ...home, tileEntities } },
    },
    {
      a: {
        at: [6.5, 5.5],
        items: [
          one("item.iron_hat"),
          ...families.map((family) => one(`item.essence_${family}`, 10)),
          one("item.essence_arcane", 10),
        ],
      },
    },
  );
}

describe("the lectern and armor by message (D-259)", () => {
  test("321: a lectern asked tells its offers, an enchant is taken by message and kept", async () => {
    const rig = await studyRig();
    const a = await rig.join("a");
    expect(a.send("enchant", LECTERN)).toBeUndefined();
    rig.run(1);
    const offers = a.got("lectern").at(-1)?.offers ?? [];
    expect(offers).toHaveLength(3);
    expect(a.send("enchant", { ...LECTERN, offer: 1 })).toBeUndefined();
    rig.run(1);
    expect(a.got("enchanted").at(-1)).toEqual({
      item: "item.twig_blade",
      enchant: offers[1]?.enchant,
      level: offers[1]?.level,
    });
    // The next ask is a new roll, since the seed moved on.
    expect(a.got("lectern").at(-1)?.offers).not.toEqual(offers);

    await rig.restart();
    const back = await rig.join("a");
    expect(back.player.enchantSeed).toBe(1);
    const sword = rig.entity(LECTERN.x, LECTERN.y, Z)?.state.container?.slots[0];
    expect(sword?.inst?.gear?.enchants).toEqual([
      { id: offers[1]?.enchant, level: offers[1]?.level },
    ]);
  });

  test("322: an enchanted page is kept through a restart and put on by message", async () => {
    const rig = await studyRig();
    await rig.join("a");
    const page = {
      item: "item.enchanted_page",
      count: 1,
      inst: { page: { id: "enchant.keen", level: 2 } },
    };
    rig.patchGame((game) => {
      const player = game.players.get("a");
      if (!player) return game;
      const players = new Map(game.players);
      players.set("a", { ...player, inventory: [page, ...player.inventory.slice(1)] });
      return { ...game, players };
    });
    await rig.runSaving(5);
    await rig.restart();
    const a = await rig.join("a");
    expect(a.player.inventory[0]).toEqual(page);
    expect(a.send("enchant", { ...LECTERN, page: 0 })).toBeUndefined();
    rig.run(1);
    expect(a.got("enchanted").at(-1)).toEqual({
      item: "item.twig_blade",
      enchant: "enchant.keen",
      level: 2,
    });
    const sword = rig.entity(LECTERN.x, LECTERN.y, Z)?.state.container?.slots[0];
    expect(sword?.inst?.gear?.enchants).toEqual([{ id: "enchant.keen", level: 2 }]);
  });

  test("323: armor put on by message is synced, welcomed and kept", async () => {
    const rig = await studyRig();
    const a = await rig.join("a");
    expect(
      a.send("equip", { from: { c: "inv", slot: 0 }, to: { c: "armor", slot: 0 } }),
    ).toBeUndefined();
    rig.run(1);
    expect(a.got("inventoryDelta").find((one) => one.container === "armor")?.slots).toEqual([
      { slot: 0, stack: one("item.iron_hat") },
    ]);
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.armor).toEqual([one("item.iron_hat"), null, null]);
  });

  test("325: a gem set by message is synced and kept", async () => {
    const rig = await studyRig();
    const a = await rig.join("a");
    const sword = {
      item: "item.twig_blade",
      count: 1,
      inst: { gear: { rarity: "rare" as const, sockets: [null] } },
    };
    rig.patchGame((game) => {
      const player = game.players.get("a");
      if (!player) return game;
      const players = new Map(game.players);
      players.set("a", {
        ...player,
        weapons: [sword, null, null],
        inventory: [one("item.ruby"), ...player.inventory.slice(1)],
      });
      return { ...game, players };
    });
    expect(a.send("socket", { slot: 0, at: { c: "weapon", slot: 0 } })).toBeUndefined();
    rig.run(1);
    expect(a.got("socketed").at(-1)).toEqual({ item: "item.twig_blade", gem: "item.ruby" });
    expect(a.send("socket", { slot: 0, at: { c: "weapon", slot: 0 } })).toBe("wrong_target");
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome").at(-1)?.character.weapons[0]?.inst).toEqual({
      gear: { rarity: "rare", sockets: ["item.ruby"] },
    });
  });
});

describe("the wrench's pick-up by message (row 9d, D-262)", () => {
  test("9d: a kiln lifted with the wrench comes into the bag with its slots, synced and kept", async () => {
    const world = World.of(
      [{ block: "block.grass", from: [0, 0, 8], to: [8, 6, 8] }],
      [{ def: "te.kiln", at: [3, 2, Z] }],
    );
    const home = world.state.zones["home"];
    const kiln = home?.tileEntities.get(`3,2,${Z}`);
    if (!home || !kiln?.state.processor) throw new Error("no kiln");
    const tileEntities = new Map(home.tileEntities).set(`3,2,${Z}`, {
      ...kiln,
      state: {
        ...kiln.state,
        processor: { ...kiln.state.processor, in: [one("item.clay", 5), null] },
      },
    });
    const rig = await Rig.ofGame(
      { ...world.state, zones: { ...world.state.zones, home: { ...home, tileEntities } } },
      { a: { at: [2.5, 3.5], items: [one("item.wrench")] } },
    );
    const a = await rig.join("a");
    expect(a.send("interact", { seq: 1, verb: "lift", x: 3, y: 2, z: Z })).toBeUndefined();
    rig.run(1);
    expect(rig.entity(3, 2, Z)).toBeUndefined();
    const lifted = a
      .got("inventoryDelta")
      .flatMap((one) => one.slots)
      .find((one) => one.stack?.item === "item.kiln")?.stack;
    expect(lifted?.inst).toEqual({ machine: { in: [one("item.clay", 5), null], out: [null] } });
    await rig.restart();
    const back = await rig.join("a");
    const kept = back
      .got("welcome")
      .at(-1)
      ?.character.inventory.find((s) => s?.item === "item.kiln");
    expect(kept?.inst).toEqual(lifted?.inst);
  });
});
