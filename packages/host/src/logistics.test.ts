import { LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/** Ducts over real messages (docs/27-milestone-v0.6-spec.md, 6.4, test 273). */

const Z = 9;
const at = (x: number) => ({ x, y: 2, z: Z });

describe("ducts (test 273)", () => {
  test("a duct's priority and a filter duct's list are set by message, synced and saved", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.item_duct", at: [2, 2, Z] },
        { def: "te.filter_duct", at: [3, 2, Z] },
      ],
      { a: { at: [2.5, 3.5] } },
    );
    const a = await rig.join("a");
    expect(a.send("ductPriority", { ...at(2), priority: 3 })).toBeUndefined();
    expect(
      a.send("filter", { ...at(3), items: ["item.cobblestone"], allow: false }),
    ).toBeUndefined();
    // A plain duct takes no list.
    expect(a.send("filter", { ...at(2), items: [], allow: true })).toBe("wrong_target");
    rig.run(1);
    const duct = rig.entity(2, 2, Z);
    expect(duct && publicEntity(duct).state.priority).toBe(3);
    const filter = rig.entity(3, 2, Z);
    expect(filter && publicEntity(filter).state.filter).toEqual({
      items: ["item.cobblestone"],
      allow: false,
    });

    await rig.restart();
    expect(rig.entity(2, 2, Z)?.state.priority).toBe(3);
    expect(rig.entity(3, 2, Z)?.state.filter?.allow).toBe(false);
  });
});
