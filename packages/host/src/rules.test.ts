import { durabilityOf, type Drop } from "@azalea/sim";
import { LAWN, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Client } from "./testing/rig";

/**
 * The rules themselves are tested in packages/sim. These tests send real
 * messages through the host and check what players are told.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const LOG = { block: "block.heartwood_log", from: [2, 1, 9] } as const;
const DIRT_BELOW = { block: "block.dirt", from: [0, 0, 7], to: [6, 4, 7] } as const;
const axe = () => stacks("item.wood_axe");
const wornAxe = { item: "item.wood_axe", count: 1, inst: { durability: 0 } };
const at = (x: number, y: number, z: number) => ({ x, y, z });
const twig = (id: number, x: number, y: number): Drop => ({
  id,
  stack: { item: "item.twig", count: 3 },
  x,
  y,
  h: 18,
  despawnAtTick: 12_000,
});

/** Breaks whatever is in a cell and returns how many ticks it took. */
function breakIt(rig: Rig, who: Client, x: number, y: number, z: number): number {
  expect(who.send("breakStart", at(x, y, z))).toBeUndefined();
  return rig.runUntil(() => !rig.block(x, y, z) && !rig.entity(x, y, z), 500);
}

describe("breaking and placing", () => {
  test("two players break one log: once, sooner, one drop, each axe wears by 1 (acceptance test 6)", async () => {
    const rig = await Rig.of([LAWN, LOG], [], {
      a: { at: [1.5, 1.5], items: axe() },
      b: { at: [3.5, 1.5], items: axe() },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("requestChunks", HOME_CHUNK);
    expect(b.send("breakStart", at(2, 1, 9))).toBeUndefined();
    expect(breakIt(rig, a, 2, 1, 9)).toBe(10);
    rig.run(20);

    const log = "item.heartwood_log";
    expect(a.has(log) + b.has(log) + rig.onGround(log)).toBe(1);
    expect(durabilityOf(a.player.inventory[0])).toBe(119);
    expect(durabilityOf(b.player.inventory[0])).toBe(119);
    // Only the player who asked for the chunk hears about the block.
    expect(a.got("blockDelta")).toEqual([
      { zoneId: "home", changes: [{ x: 2, y: 1, z: 9, block: null }] },
    ]);
    expect(b.got("blockDelta")).toEqual([]);
    // Each client can rebuild its own inventory from what it was sent.
    expect(a.seen).toEqual(a.player.inventory);
    expect(b.seen).toEqual(b.player.inventory);
    const pickups = [...a.events("pickup"), ...b.events("pickup")];
    expect(pickups.map((event) => event.data)).toEqual([{ item: log, count: 1 }]);
  });

  test("the ground under a standing player can be dug out, and they drop with it (acceptance test 5)", async () => {
    const rig = await Rig.of([LAWN, DIRT_BELOW], [], {
      a: { at: [1.5, 1.5], items: stacks("item.wood_shovel") },
    });
    const a = await rig.join("a");
    breakIt(rig, a, 1, 1, 8);
    expect(a.player.body.h).toBe(16);
    rig.run(2);
    expect(rig.transport.view.players.get(a.sessionId)?.h).toBe(16);
  });

  test("placing is refused out of reach, in a taken cell, in mid air, past the bounds and inside a player (acceptance test 8)", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: stacks("item.dirt", 9) },
      b: { at: [3.5, 1.5] },
    });
    const a = await rig.join("a");
    await rig.join("b");
    const place = (x: number, y: number, z: number, slot = 0) =>
      a.send("place", { slot, ...at(x, y, z) });
    expect(place(6, 4, 9)).toBe("too_far");
    expect(place(2, 1, 8)).toBe("blocked");
    expect(place(2, 1, 11)).toBe("no_support");
    expect(place(1, 1, 9)).toBe("blocked");
    expect(place(3, 1, 9)).toBe("blocked");
    expect(place(2, 1, 9, 5)).toBe("wrong_target");
    // No message can even name a cell outside the widest zone.
    expect(place(26, 1, 8)).toBe("bad_message");
    expect(place(2, 1, 16)).toBe("bad_message");
    expect(a.has("item.dirt")).toBe(9);
    expect(a.got("inventoryDelta")).toEqual([]);
  });

  test("dirt placed in the void beside the island can be walked on (acceptance test 9)", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [6.5, 1.5], items: stacks("item.dirt", 2) } });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    a.walk(1, 0, 10);
    expect(a.player.body.x).toBeLessThan(7);
    expect(a.send("place", { slot: 0, ...at(7, 1, 8) })).toBeUndefined();
    expect(rig.block(7, 1, 8)).toBe("block.dirt");
    expect(a.got("blockDelta")).toEqual([
      { zoneId: "home", changes: [{ x: 7, y: 1, z: 8, block: "block.dirt" }] },
    ]);
    expect(a.seen[0]).toEqual({ item: "item.dirt", count: 1 });
    a.walk(1, 0, 3);
    expect(a.player.body.x).toBeGreaterThan(7);
  });

  test("a chest with items cannot be broken, an empty one gives itself back (acceptance test 10)", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.wood_chest", at: [2, 1, 9] }], {
      a: { at: [1.5, 1.5], items: [...axe(), ...stacks("item.twig", 3)] },
    });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.send("interact", { verb: "open", ...at(2, 1, 9) })).toBeUndefined();
    expect(a.got("containerOpen")).toHaveLength(1);
    const twigs = { count: 3 };
    a.send("moveItem", { ...twigs, from: { c: "inv", slot: 1 }, to: { c: "container", slot: 4 } });
    expect(a.send("breakStart", at(2, 1, 9))).toBe("not_empty");

    a.send("moveItem", { ...twigs, from: { c: "container", slot: 4 }, to: { c: "inv", slot: -1 } });
    expect(breakIt(rig, a, 2, 1, 9)).toBe(10);
    rig.run(20);
    expect(a.has("item.wood_chest") + rig.onGround("item.wood_chest")).toBe(1);
    expect(a.got("containerClosed")).toEqual([at(2, 1, 9)]);
    expect(a.got("tileEntityDelta").at(-1)).toEqual({
      zoneId: "home",
      changes: [{ ...at(2, 1, 9), removed: true }],
    });
  });

  test("the bedrock root and the bud cannot be broken (acceptance test 11)", async () => {
    const rig = await Rig.of(
      [LAWN, { block: "block.bedrock_root", from: [2, 1, 9] }],
      [{ def: "te.azalea", at: [3, 1, 9] }],
      { a: { at: [1.5, 1.5], items: axe() } },
    );
    const a = await rig.join("a");
    expect(a.send("breakStart", at(2, 1, 9))).toBe("not_allowed");
    expect(a.send("breakStart", at(3, 1, 9))).toBe("not_allowed");
    expect(a.send("breakStart", at(3, 1, 8))).toBe("supports_something");
    rig.run(200);
    expect(rig.block(2, 1, 9)).toBe("block.bedrock_root");
    expect(rig.entity(3, 1, 9)?.def).toBe("te.azalea");
  });
});

describe("inventory and crafting", () => {
  const bench = { def: "te.workbench", at: [2, 1, 9] } as const;
  const chest = { def: "te.wood_chest", at: [2, 1, 9] } as const;
  const station = at(2, 1, 9);

  test("crafting takes exactly the inputs and gives exactly the outputs, or changes nothing (acceptance test 13)", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: stacks("item.heartwood_log", 3) },
    });
    const a = await rig.join("a");
    expect(a.send("craft", { recipeId: "recipe.planks", count: 2 })).toBeUndefined();
    expect(a.has("item.heartwood_log")).toBe(1);
    expect(a.has("item.heartwood_planks")).toBe(8);
    expect(a.seen).toEqual(a.player.inventory);

    const before = rig.host.state;
    expect(a.send("craft", { recipeId: "recipe.planks", count: 2 })).toBe("missing_items");
    expect(rig.host.state).toBe(before);
    expect(a.got("inventoryDelta")).toHaveLength(1);
  });

  test("two players take one stack from a chest in the same tick: one gets it (acceptance test 14)", async () => {
    const rig = await Rig.of([LAWN], [chest], {
      a: { at: [1.5, 1.5], items: stacks("item.heartwood_log") },
      b: { at: [3.5, 1.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", HOME_CHUNK);
    const open = { verb: "open", ...station };
    const take = { from: { c: "container", slot: 4 }, to: { c: "inv", slot: -1 }, count: 1 };
    a.send("interact", open);
    a.send("moveItem", { from: { c: "inv", slot: 0 }, to: { c: "container", slot: 4 }, count: 1 });
    // What a chest holds is told only to those who have it open.
    expect(b.got("inventoryDelta")).toEqual([]);
    expect(JSON.stringify(b.got("tileEntityDelta"))).not.toContain("heartwood_log");
    expect(a.got("inventoryDelta").some((delta) => delta.container !== "inv")).toBe(true);

    b.send("interact", open);
    expect(b.got("containerOpen")[0]?.slots[4]).toEqual({ item: "item.heartwood_log", count: 1 });
    expect(a.send("moveItem", take)).toBeUndefined();
    expect(b.send("moveItem", take)).toBeDefined();
    expect(a.has("item.heartwood_log")).toBe(1);
    expect(b.has("item.heartwood_log")).toBe(0);
    // The one who lost the race saw the slot empty out.
    expect(b.got("inventoryDelta").at(-1)).toEqual({
      container: station,
      slots: expect.arrayContaining([{ slot: 4, stack: null }]) as unknown,
    });

    const before = rig.host.state;
    expect(b.send("craft", { recipeId: "recipe.planks", count: 1 })).toBe("missing_items");
    expect(rig.host.state).toBe(before);
  });

  test("a 2 s craft delivers after 40 ticks, also when its player drops out part-way (acceptance test 15)", async () => {
    const rig = await Rig.of([LAWN], [bench], {
      a: {
        at: [1.5, 1.5],
        items: [...stacks("item.heartwood_planks", 6), ...stacks("item.twig", 4)],
      },
      b: { at: [3.5, 1.5] },
    });
    const a = await rig.join("a");
    await rig.join("b");
    const craft = { recipeId: "recipe.wood_axe", count: 1, ...station };
    expect(a.send("craft", craft)).toBeUndefined();
    expect(a.events("activity").at(-1)?.data).toMatchObject({ activity: { endsAtTick: 40 } });
    expect(a.send("craft", craft)).toBe("busy");
    rig.run(10);
    a.leave();
    rig.run(29);
    const axes = () =>
      rig.host.state.players.get("a")?.inventory.filter((stack) => stack?.item === "item.wood_axe")
        .length;
    expect(axes()).toBe(0);
    rig.run(1);
    expect(axes()).toBe(1);

    const back = await rig.join("a");
    const { character } = back.got("welcome")[0] ?? {};
    expect(character?.activity).toBeNull();
    expect(character?.inventory).toContainEqual({
      item: "item.wood_axe",
      count: 1,
      inst: { durability: 120 },
    });
  });

  test("a craft is not lost when its player is the last to leave", async () => {
    const rig = await Rig.of([LAWN], [bench], {
      a: { at: [1.5, 1.5], items: stacks("item.heartwood_planks", 8) },
    });
    const a = await rig.join("a");
    a.send("craft", { recipeId: "recipe.wood_chest", count: 1, ...station });
    rig.run(10);
    a.leave();
    await rig.host.settled();
    const back = await rig.join("a");
    expect(back.has("item.wood_chest")).toBe(1);
    expect(back.has("item.heartwood_planks")).toBe(0);
    expect(back.player.activity).toBeNull();
  });

  test("a worn axe breaks at hand speed. Repair takes 1 planks and restores 120 (acceptance test 16)", async () => {
    const rig = await Rig.of([LAWN, { block: "block.heartwood_log", from: [2, 2, 9] }], [bench], {
      a: { at: [1.5, 1.5], items: [wornAxe, ...stacks("item.heartwood_planks", 2)] },
    });
    const a = await rig.join("a");
    expect(breakIt(rig, a, 2, 2, 9)).toBe(120);
    expect(a.player.inventory[0]).toEqual(wornAxe);
    expect(a.send("repair", { slot: 0, ...station })).toBeUndefined();
    expect(durabilityOf(a.player.inventory[0])).toBe(120);
    expect(a.has("item.heartwood_planks")).toBe(1);
    expect(a.send("repair", { slot: 0, ...station })).toBe("not_allowed");
    expect(a.seen).toEqual(a.player.inventory);
  });

  test("moving to slot -1 fills matching stacks first, then an empty slot (acceptance test 17)", async () => {
    const rig = await Rig.of([LAWN], [chest], {
      a: {
        at: [1.5, 1.5],
        items: [
          { item: "item.twig", count: 90 },
          { item: "item.twig", count: 20 },
        ],
      },
    });
    const a = await rig.join("a");
    a.send("interact", { verb: "open", ...station });
    const move = (from: object, to: object) => a.send("moveItem", { from, to, count: 20 });
    expect(move({ c: "inv", slot: 1 }, { c: "container", slot: 0 })).toBeUndefined();
    expect(a.player.inventory[1]).toBeNull();
    expect(move({ c: "container", slot: 0 }, { c: "inv", slot: -1 })).toBeUndefined();
    expect(a.player.inventory.slice(0, 3)).toEqual([
      { item: "item.twig", count: 99 },
      { item: "item.twig", count: 11 },
      null,
    ]);
    expect(a.seen).toEqual(a.player.inventory);
    expect(a.send("containerClose")).toBeUndefined();
    expect(a.got("containerClosed")).toEqual([station]);
    expect(a.send("dropItem", { slot: 1, count: 11 })).toBeUndefined();
    expect(rig.onGround("item.twig")).toBe(11);
  });
});

describe("growing", () => {
  const use = (who: Client, verb: string, x: number, y: number, z = 8) =>
    who.send("interact", { verb, ...at(x, y, z) });

  test("a sapling becomes a tree after 240 s (192 s in spring), and everyone watching sees it (acceptance test 18)", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [0.5, 4.5], items: stacks("item.sapling") } });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.send("place", { slot: 0, ...at(2, 2, 9) })).toBeUndefined();
    expect(a.got("tileEntityDelta")).toEqual([
      {
        zoneId: "home",
        changes: [
          { def: "te.sapling", ...at(2, 2, 9), state: { growable: { stage: 1, thirsty: false } } },
        ],
      },
    ]);
    rig.run(3839);
    expect(rig.entity(2, 2, 9)?.def).toBe("te.sapling");
    rig.run(1);
    expect(rig.entity(2, 2, 9)).toBeUndefined();
    expect(rig.count("block.heartwood_log")).toBe(3);
    expect(rig.count("block.heartwood_leaves")).toBe(13);
    expect(a.got("blockDelta").at(-1)?.changes).toHaveLength(16);
    expect(a.got("tileEntityDelta").at(-1)?.changes).toEqual([{ ...at(2, 2, 9), removed: true }]);
  });

  test("it waits while a block is in the way, then grows once that is gone (acceptance test 18)", async () => {
    const rig = await Rig.of([LAWN, { block: "block.heartwood_planks", from: [3, 2, 11] }], [], {
      a: { at: [2.5, 4.5], items: [...stacks("item.sapling"), ...axe()] },
    });
    const a = await rig.join("a");
    a.send("place", { slot: 0, ...at(2, 2, 9) });
    rig.run(6000);
    expect(rig.entity(2, 2, 9)?.def).toBe("te.sapling");
    a.send("selectSlot", { slot: 1 });
    a.send("breakStart", at(3, 2, 11));
    rig.run(1200);
    expect(rig.entity(2, 2, 9)).toBeUndefined();
    expect(rig.count("block.heartwood_log")).toBe(3);
  });

  test("a turnip grows only on wet ground, dries it, and drinks at once when thirsty (acceptance test 19)", async () => {
    const water = { item: "item.wood_bucket_water", count: 1, inst: { charges: 4 } };
    const rig = await Rig.of([LAWN, { block: "block.farmland_wet", from: [2, 1, 8] }], [], {
      a: { at: [1.5, 1.5], items: [...stacks("item.turnip_seeds"), water] },
    });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    a.send("place", { slot: 0, ...at(2, 1, 9) });
    a.send("selectSlot", { slot: 1 });
    const stage = () => rig.entity(2, 1, 9)?.state.growable;

    rig.run(2400);
    expect(stage()).toEqual({ stage: 2, thirsty: false });
    expect(rig.block(2, 1, 8)).toBe("block.farmland");
    rig.run(2400 + 5000);
    expect(stage()).toEqual({ stage: 2, thirsty: true });
    expect(use(a, "harvest", 2, 1, 9)).toBe("wrong_target");

    expect(use(a, "water", 2, 1)).toBeUndefined();
    expect(stage()).toEqual({ stage: 3, thirsty: false });
    use(a, "water", 2, 1);
    rig.run(2400);
    expect(stage()).toEqual({ stage: 4, thirsty: false });
    const shown = a.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(shown).toContainEqual({
      def: "te.crop_turnip",
      ...at(2, 1, 9),
      state: { growable: { stage: 2, thirsty: true } },
    });

    expect(use(a, "harvest", 2, 1, 9)).toBeUndefined();
    expect(rig.entity(2, 1, 9)).toBeUndefined();
    expect(a.has("item.turnip")).toBe(1);
    expect([1, 2]).toContain(a.has("item.turnip_seeds"));
    expect(a.seen).toEqual(a.player.inventory);
  });

  test("farmland left empty for 300 s settles back to dirt, planted farmland does not (acceptance test 20)", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: [...stacks("item.wood_hoe"), ...stacks("item.turnip_seeds", 2)] },
    });
    const a = await rig.join("a");
    expect(use(a, "till", 2, 1)).toBeUndefined();
    expect(use(a, "till", 2, 1)).toBe("wrong_target");
    use(a, "till", 3, 1);
    a.send("place", { slot: 1, ...at(3, 1, 9) });
    rig.run(5999);
    expect(rig.block(2, 1, 8)).toBe("block.farmland");
    rig.run(1);
    expect(rig.block(2, 1, 8)).toBe("block.dirt");
    expect(rig.block(3, 1, 8)).toBe("block.farmland");

    // Pulling the crop up starts the wait again.
    breakIt(rig, a, 3, 1, 9);
    rig.run(5990);
    expect(rig.block(3, 1, 8)).toBe("block.farmland");
    rig.run(10);
    expect(rig.block(3, 1, 8)).toBe("block.dirt");
  });

  test("8 compost units make exactly 1 dirt after 10 s (acceptance test 21)", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.compost_barrel", at: [2, 1, 9] }], {
      a: {
        at: [1.5, 1.5],
        items: [
          ...stacks("item.leaves", 7),
          ...stacks("item.sapling", 3),
          ...stacks("item.twig", 5),
        ],
      },
    });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    const shown = () => {
      const last = a.got("tileEntityDelta").at(-1)?.changes[0];
      return last && "state" in last ? last.state.accumulator : undefined;
    };
    expect(use(a, "deposit", 2, 1, 9)).toBeUndefined();
    expect(shown()).toEqual({ units: 7, working: false, hasOutput: false });
    // A sapling is worth 2 and does not fit in the last unit.
    a.send("selectSlot", { slot: 1 });
    expect(use(a, "deposit", 2, 1, 9)).toBe("not_empty");
    a.send("selectSlot", { slot: 2 });
    expect(use(a, "deposit", 2, 1, 9)).toBeUndefined();
    expect(a.has("item.twig")).toBe(4);
    expect(shown()).toEqual({ units: 8, working: true, hasOutput: false });
    // A ninth unit is refused.
    expect(use(a, "deposit", 2, 1, 9)).toBe("not_empty");

    rig.run(199);
    expect(use(a, "collect", 2, 1, 9)).toBe("wrong_target");
    rig.run(1);
    expect(shown()).toEqual({ units: 0, working: false, hasOutput: true });
    expect(use(a, "collect", 2, 1, 9)).toBeUndefined();
    expect(a.has("item.dirt")).toBe(1);
    expect(shown()).toEqual({ units: 0, working: false, hasOutput: false });
  });

  test("leaves with no log near are gone within 40 s of the last log (acceptance test 23)", async () => {
    const rig = await Rig.starter({ a: { at: [2.5, 4.5], items: axe() } });
    const a = await rig.join("a");
    for (const z of [9, 10, 11]) breakIt(rig, a, 2, 1, z);
    expect(rig.count("block.heartwood_leaves")).toBe(13);
    rig.run(399);
    expect(rig.count("block.heartwood_leaves")).toBe(13);
    rig.run(401);
    expect(rig.count("block.heartwood_leaves")).toBe(0);
    expect(rig.onGround("item.leaves") + a.has("item.leaves")).toBe(13);
    expect(rig.onGround("item.sapling") + a.has("item.sapling")).toBeGreaterThanOrEqual(1);
  });

  test("leaves near another trunk stay (acceptance test 23)", async () => {
    const rig = await Rig.starter({
      a: { at: [2.5, 4.5], items: [...axe(), ...stacks("item.heartwood_log")] },
    });
    const a = await rig.join("a");
    expect(a.send("place", { slot: 1, ...at(4, 3, 9) })).toBeUndefined();
    for (const z of [9, 10, 11]) breakIt(rig, a, 2, 1, z);
    rig.run(1000);
    expect(rig.count("block.heartwood_leaves")).toBe(13);
  });

  test("a world with no trees and no soil gets one sapling and one dirt from the bud, and no second (acceptance test 25)", async () => {
    const rig = await Rig.of(
      [{ block: "block.heartwood_planks", from: [2, 0, 8], to: [2, 4, 8] }],
      [{ def: "te.azalea", at: [2, 3, 9] }],
      { a: { at: [2.5, 0.5] } },
      { rules: true },
    );
    const a = await rig.join("a");
    rig.run(1201); // two ticks past the minute (ruleEvents)
    expect(a.events("gift")).toEqual([]);
    rig.run(1);
    const gifts = a.events("gift").map((event) => event.data);
    expect(gifts).toHaveLength(2);
    expect(gifts).toContainEqual({ item: "item.sapling", ...at(2, 3, 9) });
    expect(gifts).toContainEqual({ item: "item.dirt", ...at(2, 3, 9) });
    rig.run(1200 * 3);
    expect(rig.onGround("item.sapling") + a.has("item.sapling")).toBe(1);
    expect(rig.onGround("item.dirt") + a.has("item.dirt")).toBe(1);
    expect(a.events("gift")).toHaveLength(2);
  });

  test("a bucket fills only from open sky, takes 2 s, waters 4 tiles, then is empty (acceptance test 26)", async () => {
    const rig = await Rig.of(
      [LAWN, { block: "block.farmland", from: [3, 0, 8], to: [6, 0, 8] }],
      [],
      {
        a: { at: [5.5, 1.5], items: stacks("item.wood_bucket") },
      },
    );
    const a = await rig.join("a");
    expect(use(a, "fill", 5, 2)).toBe("wrong_target");
    expect(use(a, "fill", 7, 1)).toBeUndefined();
    expect(use(a, "fill", 7, 1)).toBe("busy");
    rig.run(39);
    expect(a.has("item.wood_bucket")).toBe(1);
    rig.run(1);
    expect(a.player.inventory[0]).toEqual({
      item: "item.wood_bucket_water",
      count: 1,
      inst: { charges: 4 },
    });
    expect(a.events("activity").map((event) => event.data)).toEqual([
      { activity: { kind: "fill", slot: 0, endsAtTick: 40 } },
      { activity: null },
    ]);
    for (const x of [3, 4, 5, 6]) expect(use(a, "water", x, 0)).toBeUndefined();
    expect(rig.block(6, 0, 8)).toBe("block.farmland_wet");
    expect(a.player.inventory[0]).toEqual({ item: "item.wood_bucket", count: 1 });
    expect(a.seen).toEqual(a.player.inventory);
  });
});

describe("drops (acceptance test 27)", () => {
  test("a drop drifts to a player with room and is picked up, and everyone sees it go", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5] } }, { drops: [twig(1, 3.4, 1.5)] });
    const a = await rig.join("a");
    expect(rig.transport.view.drops.get("1")).toMatchObject({
      item: "item.twig",
      count: 3,
      blink: false,
    });
    expect(rig.runUntil(() => rig.zone.drops.length === 0, 20)).toBeLessThanOrEqual(7);
    expect(a.events("pickup").map((event) => event.data)).toEqual([
      { item: "item.twig", count: 3 },
    ]);
    expect(a.seen[0]).toEqual({ item: "item.twig", count: 3 });
    rig.run(2);
    expect(rig.transport.view.drops.size).toBe(0);
  });

  test("it never crosses the island edge, and a full inventory leaves it floating", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [6.9, 1.5] } }, { drops: [twig(1, 8.6, 1.5)] });
    const a = await rig.join("a");
    rig.run(200);
    expect(rig.zone.drops[0]?.x).toBeGreaterThanOrEqual(8);
    expect(a.has("item.twig")).toBe(0);

    const full = await Rig.of(
      [LAWN],
      [],
      { a: { at: [1.5, 1.5], items: stacks("item.wood_axe", 36) } },
      { drops: [twig(1, 2.5, 1.5)] },
    );
    await full.join("a");
    full.run(100);
    expect(full.zone.drops).toEqual([twig(1, 2.5, 1.5)]);
  });
});
