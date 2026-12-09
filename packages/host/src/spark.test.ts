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
