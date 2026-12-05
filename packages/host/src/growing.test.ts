import { LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Stage D of v0.2 through real messages (docs/23-milestone-v0.2-spec.md,
 * section 7): the `plant` and `fertilize` verbs, picking ripe leaves, and what
 * everyone is told about a pot. The rules themselves are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const POT = { x: 2, y: 1, z: 9 };
const pot = { def: "te.bonsai_pot", at: [2, 1, 9] } as const;
const one = (item: string, count = 1) => ({ item, count });

describe("growing (7.1 and 7.2)", () => {
  test("everyone sees what grows in a pot and when it is ready, and it is still growing after a restart", async () => {
    const rig = await Rig.of([LAWN], [pot], {
      a: { at: [1.5, 2.5], items: [one("item.sapling")] },
      b: { at: [3.5, 2.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("requestChunks", HOME_CHUNK);
    b.send("requestChunks", HOME_CHUNK);
    expect(b.got("chunk")[0]?.tileEntities).toEqual([
      { def: "te.bonsai_pot", ...POT, state: { planter: null } },
    ]);

    expect(a.send("interact", { verb: "plant", ...POT })).toBeUndefined();
    expect(a.has("item.sapling")).toBe(0);
    const seen = () => b.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen().at(-1)).toEqual({
      def: "te.bonsai_pot",
      ...POT,
      state: { planter: { species: "species.heartwood", ready: false } },
    });
    expect(a.send("interact", { verb: "harvest", ...POT })).toBe("not_done");

    rig.run(3000);
    await rig.restart();
    const again = await rig.join("a");
    const other = await rig.join("b");
    other.send("requestChunks", HOME_CHUNK);
    rig.run(4200);
    expect(rig.entity(2, 1, 9)?.state.planter?.ready).toBe(true);
    expect(
      other
        .got("tileEntityDelta")
        .flatMap((delta) => delta.changes)
        .at(-1),
    ).toEqual({
      def: "te.bonsai_pot",
      ...POT,
      state: { planter: { species: "species.heartwood", ready: true } },
    });
    expect(again.send("interact", { verb: "harvest", ...POT })).toBeUndefined();
    expect(again.has("item.heartwood_log")).toBe(2);
    expect(again.has("item.leaves")).toBe(7);
  });

  test("bone meal on a flower and a picked leaf reach the other player", async () => {
    const leaf = { x: 4, y: 1, z: 9 };
    const rig = await Rig.of([LAWN, { block: "block.claybark_leaves_ripe", from: [4, 1, 9] }], [], {
      a: {
        at: [2.5, 2.5],
        items: [one("item.daisy_seeds"), one("item.bone_meal", 2)],
      },
      b: { at: [3.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("requestChunks", HOME_CHUNK);
    b.send("requestChunks", HOME_CHUNK);

    const flower = { x: 2, y: 1, z: 9 };
    expect(a.send("place", { slot: 0, ...flower })).toBeUndefined();
    a.send("selectSlot", { slot: 1 });
    expect(a.send("interact", { verb: "fertilize", ...flower })).toBeUndefined();
    expect(a.has("item.bone_meal")).toBe(1);
    expect(
      b
        .got("tileEntityDelta")
        .flatMap((delta) => delta.changes)
        .at(-1),
    ).toEqual({
      def: "te.flower_daisy",
      ...flower,
      state: { growable: { stage: 2, thirsty: false } },
    });
    // In bloom already: the second bone meal stays in the bag.
    expect(a.send("interact", { verb: "fertilize", ...flower })).toBe("wrong_target");
    expect(a.has("item.bone_meal")).toBe(1);

    expect(a.send("interact", { verb: "harvest", ...leaf })).toBeUndefined();
    expect(a.has("item.clay")).toBeGreaterThanOrEqual(1);
    expect(rig.block(4, 1, 9)).toBe("block.claybark_leaves");
    expect(a.got("skillDelta").at(-1)?.skill).toBe("skill.foraging");
    expect(JSON.stringify(b.got("blockDelta"))).toContain("block.claybark_leaves");
  });
});
