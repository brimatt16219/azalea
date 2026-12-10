import { BIG_LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Research over real messages (docs/28-milestone-v0.7-spec.md, 5.6 and 6.5):
 * a scan told to its character alone, a puzzle asked for, and the research
 * kept across a restart. The rules are tested in packages/sim (316 to 320).
 */

const DESK = { x: 4, y: 1, z: 9 };

describe("research over messages", () => {
  test("a scan is told to its character alone, a puzzle comes on asking, and both are kept", async () => {
    const rig = await Rig.of([BIG_LAWN], [{ def: "te.research_desk", at: [4, 1, 9] }], {
      a: { at: [2.5, 2.5], items: [{ item: "item.lens_of_inquiry", count: 1 }] },
      b: { at: [5.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome")[0]?.research).toEqual({ points: {}, known: [], scanned: [] });

    expect(a.send("interact", { verb: "scan", x: 6, y: 2, z: 8 })).toBeUndefined();
    const view = a.got("research").at(-1);
    expect(view?.scanned).toEqual(["block.grass"]);
    expect(Object.keys(view?.points ?? {}).length).toBeGreaterThan(0);
    expect(b.got("research")).toEqual([]);
    expect(a.send("interact", { verb: "scan", x: 7, y: 3, z: 8 })).toBe("already_known");

    expect(a.send("research", { ...DESK, entry: "research.first_steps" })).toBeUndefined();
    const puzzle = a.got("researchPuzzle").at(-1);
    expect(puzzle?.entry).toBe("research.first_steps");
    expect(puzzle?.ends.length).toBeGreaterThanOrEqual(2);
    expect(puzzle?.hint).toBeNull();
    expect(
      a.send("research", {
        ...DESK,
        entry: "research.first_steps",
        placements: [{ q: 0, r: 0, aspect: "aspect.stone" }],
      }),
      // Every entry waits for the third Blooming.
    ).toBe("locked");

    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.research.scanned).toEqual(["block.grass"]);
  });

  test("the aspectry preset gives the lens and the desk", async () => {
    const rig = await Rig.starter({ ada: { at: [2.5, 4.5] } });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "aspectry" })).toBeUndefined();
    expect(ada.has("item.lens_of_inquiry")).toBe(1);
    expect(ada.has("item.research_desk")).toBe(1);
  });
});
