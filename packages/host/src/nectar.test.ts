import { LAWN, stacks } from "@azalea/sim/testing";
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
