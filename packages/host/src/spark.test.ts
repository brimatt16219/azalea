import { LAWN, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/** Wires over real messages (docs/27-milestone-v0.6-spec.md, 6.2, test 265). */

const Z = 9;
const at = (x: number) => ({ x, y: 2, z: Z });

describe("wires (test 265)", () => {
  test("a wire is strung by message, synced, saved, and cut by the same message", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.copper_connector", at: [1, 2, Z] },
        { def: "te.copper_connector", at: [5, 2, Z] },
      ],
      { a: { at: [4.5, 1.5], items: stacks("item.copper_spool", 2) } },
    );
    const a = await rig.join("a");
    expect(a.send("wire", { from: at(1), to: at(5) })).toBeUndefined();
    rig.run(1);
    expect(rig.entity(1, 2, Z)?.state.wires).toEqual([at(5)]);
    expect(rig.entity(5, 2, Z)?.state.wires).toEqual([at(1)]);
    // Clients are told the wires, to draw them (11.1).
    const piece = rig.entity(1, 2, Z);
    expect(piece && publicEntity(piece).state.wires).toEqual([at(5)]);

    await rig.restart();
    expect(rig.entity(1, 2, Z)?.state.wires).toEqual([at(5)]);
    const again = await rig.join("a");
    expect(again.send("wire", { from: at(5), to: at(1) })).toBeUndefined();
    rig.run(1);
    expect(rig.entity(1, 2, Z)?.state.wires).toBeUndefined();
  });

  test("a wire to a connector of another tier is refused", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.copper_connector", at: [1, 2, Z] },
        { def: "te.iron_connector", at: [5, 2, Z] },
      ],
      { a: { at: [4.5, 1.5], items: stacks("item.copper_spool", 2) } },
    );
    const a = await rig.join("a");
    expect(a.send("wire", { from: at(1), to: at(5) })).toBe("wrong_tier");
  });
});

describe("cards and sides (tests 270, 271)", () => {
  test("a card goes in by the machine move, sides are set by message, and both are synced and saved", async () => {
    const rig = await Rig.of([LAWN], [{ def: "te.pulverizer", at: [2, 2, Z] }], {
      a: { at: [2.5, 3.5], items: stacks("item.speed_card", 2) },
    });
    const a = await rig.join("a");
    expect(
      a.send("machineMove", {
        ...at(2),
        from: { c: "inv", slot: 0 },
        to: { c: "cards", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
    expect(a.send("sides", { ...at(2), sides: ["off", "out", "in", "both"] })).toBeUndefined();
    rig.run(1);
    const machine = rig.entity(2, 2, Z);
    expect(machine?.state.cards?.[0]).toEqual({ item: "item.speed_card", count: 1 });
    expect(machine && publicEntity(machine).state.sides).toEqual(["off", "out", "in", "both"]);
    expect(machine && publicEntity(machine).state.cards?.[0]?.item).toBe("item.speed_card");

    await rig.restart();
    expect(rig.entity(2, 2, Z)?.state.sides).toEqual(["off", "out", "in", "both"]);
    expect(rig.entity(2, 2, Z)?.state.cards?.[0]?.count).toBe(1);
    const again = await rig.join("a");
    expect(
      again.send("machineMove", {
        ...at(2),
        from: { c: "inv", slot: 0 },
        to: { c: "cards", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
    expect(
      again.send("machineMove", {
        ...at(2),
        from: { c: "cards", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 2,
      }),
    ).toBeUndefined();
    rig.run(1);
    expect(rig.entity(2, 2, Z)?.state.cards?.[0] ?? null).toBeNull();
  });
});

describe("backpack cards (test 258)", () => {
  test("a card goes into the worn backpack by message, is synced and comes back after a save", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [2.5, 3.5], items: [...stacks("item.backpack"), ...stacks("item.magnet_card")] },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(a.send("card", { put: true, slot: 1 })).toBeUndefined();
    rig.run(1);
    expect(a.player.backpackCards?.[0]).toEqual({ item: "item.magnet_card", count: 1 });
    expect(a.got("inventoryDelta")).toContainEqual({
      container: "card",
      slots: [{ slot: 0, stack: { item: "item.magnet_card", count: 1 } }],
    });
    a.leave();
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.character.backpackCards).toEqual([
      { item: "item.magnet_card", count: 1 },
      null,
    ]);
  });
});
