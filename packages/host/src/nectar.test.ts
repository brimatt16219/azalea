import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/** Nectar over real messages (docs/28-milestone-v0.7-spec.md, 6.2, tests 304 and 305). */

const Z = 9;
const at = (x: number) => ({ x, y: 2, z: Z });

describe("spreaders and flowers (tests 304, 305)", () => {
  test("a spreader is bound by message, synced, saved, and freed by the same message", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.dayblossom", at: [1, 2, Z] },
        { def: "te.copper_spreader", at: [2, 2, Z] },
        { def: "te.stone_pool", at: [10, 2, Z] },
      ],
      { a: { at: [2.5, 3.5], items: stacks("item.tending_wand") } },
      { hour: 12 },
    );
    const a = await rig.join("a");
    expect(a.send("bind", { from: at(2), to: at(10) })).toBeUndefined();
    rig.run(1);
    expect(rig.entity(2, 2, Z)?.state.bound).toEqual(at(10));
    // Clients are told the binding, a flower's output and a pool's fill, to draw them (11.1).
    const spreader = rig.entity(2, 2, Z);
    expect(spreader && publicEntity(spreader).state.bound).toEqual(at(10));
    const flower = rig.entity(1, 2, Z);
    expect(flower && publicEntity(flower).state.nectar).toEqual({ share: 1, gives: 2 });
    rig.run(200);
    const pool = rig.entity(10, 2, Z);
    expect(pool && publicEntity(pool).state.store?.rate).toBeGreaterThan(0);
    // With the tick its fill was read at, so the client counts the fill on (row 4, D-251).
    expect(pool && publicEntity(pool).state.store?.at).toBe(pool?.state.store?.at);
    expect(pool?.state.store?.at).toBeTypeOf("number");

    await rig.restart();
    expect(rig.entity(2, 2, Z)?.state.bound).toEqual(at(10));
    const again = await rig.join("a");
    expect(again.send("bind", { from: at(2), to: at(10) })).toBeUndefined();
    rig.run(1);
    expect(rig.entity(2, 2, Z)?.state.bound).toBeUndefined();
  });

  test("a bind with no wand in hand, or past the spreader's span, is refused", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.copper_spreader", at: [1, 2, Z] },
        { def: "te.stone_pool", at: [14, 2, Z] },
        { def: "te.stone_pool", at: [4, 2, Z] },
      ],
      { a: { at: [1.5, 3.5], items: stacks("item.tending_wand") }, b: { at: [1.5, 3.5] } },
    );
    const a = await rig.join("a");
    expect(a.send("bind", { from: at(1), to: at(14) })).toBe("too_far");
    const b = await rig.join("b");
    expect(b.send("bind", { from: at(1), to: at(4) })).toBe("missing");
  });
});

describe("the pollen brush and the Harvest Daisy (5.1, test 306)", () => {
  test("a flower brushed by message is synced as brushed, and kept across a restart", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [2.5, 3.5], items: [...stacks("item.pollen_brush"), ...stacks("item.daisy_seeds")] },
    });
    const a = await rig.join("a");
    expect(a.send("place", { slot: 1, ...at(2) })).toBeUndefined();
    expect(a.send("interact", { verb: "brush", ...at(2) })).toBeUndefined();
    rig.run(1);
    const flower = rig.entity(2, 2, Z);
    expect(flower && publicEntity(flower).state.growable?.brushed).toBe(true);
    await rig.restart();
    expect(rig.entity(2, 2, Z)?.state.growable?.brushed).toBe(true);
  });

  test("a Harvest Daisy harvests into the chest beside it over real ticks", async () => {
    const world = World.of(
      [LAWN],
      [
        { def: "te.stone_pool", at: [0, 2, Z] },
        { def: "te.harvest_daisy", at: [3, 2, Z] },
        { def: "te.wood_chest", at: [4, 2, Z] },
      ],
      { hour: 12 },
    );
    const home = world.state.zones["home"];
    if (!home) throw new Error("no home");
    const tileEntities = new Map(home.tileEntities);
    const pool = tileEntities.get(`0,2,${Z}`);
    if (!pool) throw new Error("no pool");
    tileEntities.set(`0,2,${Z}`, {
      ...pool,
      state: { ...pool.state, store: { stored: 1000, rate: 0 } },
    });
    tileEntities.set(`2,2,${Z}`, {
      def: "te.crop_turnip",
      x: 2,
      y: 2,
      z: Z,
      state: { growable: { stage: 4, thirsty: false } },
    });
    const rig = await Rig.ofGame(
      { ...world.state, zones: { ...world.state.zones, home: { ...home, tileEntities } } },
      { a: { at: [4.5, 3.5] } },
    );
    await rig.join("a");
    rig.run(20 * 5);
    expect(rig.entity(2, 2, Z)).toBeUndefined();
    const chest = rig.entity(4, 2, Z)?.state.container?.slots ?? [];
    expect(chest.some((stack) => stack?.item === "item.turnip")).toBe(true);
    expect(rig.entity(0, 2, Z)?.state.store?.stored).toBeCloseTo(960, 5);
  });
});
