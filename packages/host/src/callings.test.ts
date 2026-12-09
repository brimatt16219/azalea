import { HOME_ZONE } from "@azalea/content";
import { BIG_LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Callings over real messages (docs/28-milestone-v0.7-spec.md, 5.1 and 6.1):
 * a calling chosen at a Calling Stone, the view only its character is sent,
 * the ranks kept across a restart, the `callings` dev preset and a capstone
 * used. The rules are tested in packages/sim (acceptance 298 to 301).
 */

const STONE = { x: 2, y: 1, z: 9 };

describe("callings over messages", () => {
  test("a calling is chosen at a stone, told to its character alone and kept across sessions", async () => {
    const rig = await Rig.of([BIG_LAWN], [{ def: "te.calling_stone", at: [2, 1, 9] }], {
      a: { at: [2.5, 2.5] },
      b: { at: [4.5, 2.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome")[0]?.callings).toEqual({ active: null, ranks: [] });

    expect(a.send("calling", { ...STONE, calling: "calling.engineer" })).toBeUndefined();
    expect(a.got("callings").at(-1)).toEqual({
      active: "calling.engineer",
      ranks: [{ calling: "calling.engineer", rank: 1, xp: 0, next: 150, capstoneReady: false }],
      rankUp: null,
    });
    expect(b.got("callings")).toEqual([]);
    expect(a.has("item.wrench")).toBe(1);
    expect(a.send("calling", { ...STONE, calling: "calling.engineer" })).toBe("same");

    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.callings.active).toBe("calling.engineer");
    expect(back.got("welcome")[0]?.callings.ranks).toHaveLength(1);
  });

  test("the callings preset wakes the stones and readies three capstones", async () => {
    const rig = await Rig.starter({ ada: { at: [2.5, 4.5] } });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "callings" })).toBeUndefined();
    const view = ada.got("callings").at(-1);
    expect(view?.active).toBe("calling.engineer");
    expect(view?.ranks.map((one) => [one.calling, one.rank, one.capstoneReady])).toEqual([
      ["calling.engineer", 8, true],
      ["calling.mason", 8, true],
      ["calling.wayfarer", 8, true],
    ]);
    expect(ada.has("item.trowel")).toBe(1);
    const stones = [...(rig.host.state.zones[HOME_ZONE]?.tileEntities.values() ?? [])].filter(
      (one) => one.def === "te.calling_stone",
    );
    expect(stones).toHaveLength(3);
    expect(stones.every((one) => one.state.fixture?.look === "awake")).toBe(true);
  });

  test("a capstone is used by message, told to its character, and refused again that day", async () => {
    const rig = await Rig.of([BIG_LAWN], [{ def: "te.calling_stone", at: [2, 1, 9] }], {
      a: { at: [2.5, 2.5] },
    });
    await rig.allowDevTools();
    const a = await rig.join("a");
    expect(a.send("capstone", {})).toBe("locked");
    expect(a.send("dev", { do: "kit", kit: "callings" })).toBeUndefined();
    // The Engineer's Overdrive needs a network to touch.
    expect(a.send("capstone", {})).toBe("wrong_target");
    expect(a.send("capstone", { at: { x: 6, y: 6, z: 9 } })).toBe("wrong_target");
    expect(a.send("calling", { ...STONE, calling: "calling.wayfarer" })).toBeUndefined();
    expect(a.send("capstone", {})).toBeUndefined();
    const view = a.got("callings").at(-1);
    const wayfarer = view?.ranks.find((one) => one.calling === "calling.wayfarer");
    expect(wayfarer?.capstoneReady).toBe(false);
    expect(view?.ranks.find((one) => one.calling === "calling.mason")?.capstoneReady).toBe(true);
    expect(a.send("capstone", {})).toBe("capstone_used");
  });

  test("the wrench turns a block with interact and the trowel swaps one with swap", async () => {
    const rig = await Rig.of([BIG_LAWN, { block: "block.plank_stairs@n", from: [3, 2, 9] }], [], {
      a: {
        at: [2.5, 2.5],
        items: [
          { item: "item.wrench", count: 1 },
          { item: "item.cobblestone", count: 1 },
          { item: "item.trowel", count: 1 },
        ],
      },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "turn", x: 3, y: 2, z: 9 })).toBeUndefined();
    expect(rig.block(3, 2, 9)).toBe("block.plank_stairs@e");
    expect(a.send("swap", { slot: 1, x: 3, y: 2, z: 9 })).toBeUndefined();
    expect(rig.block(3, 2, 9)).toBe("block.cobblestone");
    expect(a.has("item.plank_stairs")).toBe(1);
  });

  test("a new day tells a character their capstone is ready again (v0.7, 11.1)", async () => {
    const rig = await Rig.of([BIG_LAWN], [{ def: "te.calling_stone", at: [2, 1, 9] }], {
      a: { at: [2.5, 2.5] },
    });
    await rig.allowDevTools();
    const a = await rig.join("a");
    expect(a.send("dev", { do: "kit", kit: "callings" })).toBeUndefined();
    expect(a.send("calling", { ...STONE, calling: "calling.wayfarer" })).toBeUndefined();
    expect(a.send("capstone", {})).toBeUndefined();
    const ready = () =>
      a
        .got("callings")
        .at(-1)
        ?.ranks.find((one) => one.calling === "calling.wayfarer")?.capstoneReady;
    expect(ready()).toBe(false);
    rig.host.setHour(25.99);
    rig.runUntil(() => ready() === true, 4000);
    expect(ready()).toBe(true);
  });
});
