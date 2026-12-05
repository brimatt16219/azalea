import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Land plots and mystery pods through real messages
 * (docs/23-milestone-v0.2-spec.md, section 7): `plotLook`, `plotRaise`,
 * `plotOffer`, `plotRaised` and the `pod` event. The rules themselves are
 * tested in packages/sim.
 */
const one = (item: string, count = 1) => ({ item, count });
const NORTH = { px: 1, py: 0 };

describe("plots and pods (7.1 and 7.2)", () => {
  test("only the one who looked gets the offer, everyone hears of the plot rising, and a restart and the welcome keep both", async () => {
    const rig = await Rig.starter({
      a: { at: [2.5, 3.5], items: [one("item.land_seed", 2)] },
      b: { at: [1.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("plotLook", NORTH)).toBeUndefined();
    const [offer] = a.got("plotOffer");
    expect(offer).toMatchObject(NORTH);
    expect(offer?.features).toHaveLength(3);
    expect(b.got("plotOffer")).toEqual([]);
    expect(a.send("plotLook", { px: 1, py: 1 })).toBe("wrong_target");
    expect(a.send("plotLook", { px: 0, py: 2 })).toBeUndefined();
    const corner = a.got("plotOffer").at(-1);

    // The offers are in the save.
    await rig.restart();
    const again = await rig.join("a");
    const other = await rig.join("b");
    // A plot that was only looked at is not in the welcome (protocol 7).
    expect(again.got("welcome")[0]).toMatchObject({ blooms: 0, plots: [] });
    expect(other.send("plotLook", NORTH)).toBeUndefined();
    expect(other.got("plotOffer")).toEqual([offer]);

    const feature = offer?.features[0];
    expect(other.send("plotRaise", { slot: 0, ...NORTH, feature })).toBe("wrong_target");
    expect(again.send("plotRaise", { slot: 0, px: 0, py: 2, feature: corner?.features[0] })).toBe(
      "not_adjacent",
    );
    other.send("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: -1 }] });
    const blocks = rig.count("block.grass");
    expect(again.send("plotRaise", { slot: 0, ...NORTH, feature })).toBeUndefined();
    expect(again.has("item.land_seed")).toBe(1);
    expect(other.got("plotRaised")).toEqual([{ ...NORTH, feature }]);
    expect(again.got("plotRaised")).toEqual([{ ...NORTH, feature }]);
    expect(rig.count("block.grass")).toBeGreaterThan(blocks + 25);
    // The new ground is told as block changes like any other.
    expect(other.got("blockDelta").length).toBeGreaterThan(0);

    await rig.restart();
    const last = await rig.join("a");
    expect(last.got("welcome")[0]).toMatchObject({ blooms: 0, plots: [{ ...NORTH, feature }] });
    expect(last.send("plotLook", NORTH)).toBe("wrong_target");
    expect(last.send("plotRaise", { slot: 0, ...NORTH, feature })).toBe("wrong_target");
    expect(rig.count("block.grass")).toBeGreaterThan(blocks + 25);
  });

  test("a pod opens for everyone to see", async () => {
    const rig = await Rig.starter({
      a: { at: [2.5, 3.5], items: [one("item.mystery_pod")] },
      b: { at: [1.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(a.has("item.mystery_pod")).toBe(0);
    const [seen] = b.events("pod");
    expect(seen).toMatchObject({
      kind: "pod",
      data: { outcome: expect.stringMatching(/^pod\./), x: 2.5 },
    });
    expect(a.events("pod")).toEqual(b.events("pod"));
  });
});
