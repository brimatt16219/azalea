import { LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Tiny helpers through real messages (docs/23-milestone-v0.2-spec.md, section
 * 7): the `helper` and `feed` verbs and what everyone is told about a slot and
 * about something that naps. The rules themselves are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const BARREL = { x: 2, y: 1, z: 9 };
const MOTH = { x: 4, y: 1, z: 9 };
const one = (item: string, count = 1) => ({ item, count });

describe("helpers (7.1 and 7.2)", () => {
  test("a worm moves in, a moth is fed, everyone sees both, and a restart keeps them", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.compost_barrel", at: [2, 1, 9] },
        { def: "te.silk_moth", at: [4, 1, 9] },
      ],
      {
        a: { at: [3.5, 2.5], items: [one("item.compost_worm"), one("item.leaves", 2)] },
        b: { at: [1.5, 2.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", HOME_CHUNK);
    const first = b.got("chunk")[0]?.tileEntities ?? [];
    expect(first.find((entity) => entity.def === "te.compost_barrel")?.state.helper).toBeNull();
    expect(first.find((entity) => entity.def === "te.silk_moth")?.state.upkeep).toEqual({
      napping: true,
    });

    expect(a.send("interact", { verb: "feed", ...MOTH })).toBe("wrong_target");
    expect(a.send("interact", { verb: "helper", ...BARREL })).toBeUndefined();
    expect(a.has("item.compost_worm")).toBe(0);
    const seen = (def: string) =>
      b
        .got("tileEntityDelta")
        .flatMap((delta) => delta.changes)
        .flatMap((change) => ("def" in change && change.def === def ? [change.state] : []))
        .at(-1);
    expect(seen("te.compost_barrel")?.helper).toEqual({ id: "item.compost_worm" });
    expect(a.send("interact", { verb: "helper", ...BARREL })).toBe("wrong_target");

    a.send("selectSlot", { slot: 1 });
    expect(a.send("interact", { verb: "feed", ...MOTH })).toBeUndefined();
    expect(a.has("item.leaves")).toBe(1);
    expect(seen("te.silk_moth")?.upkeep).toEqual({ napping: false });

    rig.run(3000);
    await rig.restart();
    await rig.join("a");
    rig.run(3100);
    expect(rig.entity(2, 1, 9)?.state.helper).toEqual({ id: "item.compost_worm" });
    expect(rig.entity(4, 1, 9)?.state.container?.slots[0]).toMatchObject({
      item: "item.silk",
      count: 1,
    });
    // The leaf lasts 20 minutes of play, a restart in between or not.
    rig.run(24_000);
    expect(rig.entity(4, 1, 9)?.state.upkeep?.napping).toBe(true);
    expect(rig.entity(4, 1, 9)?.state.container?.slots[0]?.count).toBe(4);
  });
});
