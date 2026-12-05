import { balance } from "@azalea/content";
import { toolOf } from "@azalea/sim";
import { LAWN, defs, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Modular tools through real messages (docs/24-milestone-v0.3-spec.md, 6.3
 * and 7): building and modifying at the Tool Bench, and a level-up event.
 * The rules themselves are tested in packages/sim.
 */
const BENCH = { def: "te.tool_bench", at: [3, 1, 9] } as const;
const AT = { x: 3, y: 1, z: 9 };

describe("the Tool Bench through the wire", () => {
  test("toolBuild makes the tool, toolModify refuses what cannot apply and keeps it", async () => {
    const rig = await Rig.of([LAWN], [BENCH], {
      a: {
        at: [1.5, 1.5],
        items: [
          ...stacks("item.flint_axe_head"),
          ...stacks("item.wood_handle"),
          ...stacks("item.wood_binding"),
          ...stacks("item.glass_lens"),
        ],
      },
    });
    const a = await rig.join("a");
    expect(a.send("toolBuild", { ...AT, head: 1, handle: 1, binding: 2 })).toBe("not_allowed");
    expect(a.send("toolBuild", { ...AT, head: 0, handle: 1, binding: 2 })).toBeUndefined();
    expect(a.has("item.flint_axe")).toBe(1);
    expect(a.seen).toEqual(a.player.inventory);

    const axe = a.player.inventory.findIndex((stack) => stack?.item === "item.flint_axe");
    const lens = a.player.inventory.findIndex((stack) => stack?.item === "item.glass_lens");
    // A new tool has no modifier slot yet.
    expect(a.send("toolModify", { ...AT, tool: axe, item: lens })).toBe("no_slot");
    expect(a.has("item.glass_lens")).toBe(1);
  });

  test("a level-up is told to its owner only", async () => {
    const xp = (balance.tools.xpToLevel[0] ?? 0) - 1;
    const [axe] = stacks("item.wood_axe");
    const tool = toolOf(defs, balance.tools, axe);
    if (!axe || !tool) throw new Error("no axe");
    const rig = await Rig.of([LAWN, { block: "block.heartwood_log", from: [2, 1, 9] }], [], {
      a: { at: [1.5, 1.5], items: [{ ...axe, inst: { tool: { ...tool, xp } } }] },
      b: { at: [1.5, 2.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("breakStart", { x: 2, y: 1, z: 9 })).toBeUndefined();
    rig.runUntil(() => !rig.block(2, 1, 9));
    expect(a.events("toolLevel")).toEqual([{ kind: "toolLevel", data: { slot: 0, level: 2 } }]);
    expect(b.events("toolLevel")).toEqual([]);
  });
});
