import { balance } from "@azalea/content";
import { LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/** Signals over real messages (docs/27-milestone-v0.6-spec.md, 5.5, 6.5). */

const Z = 9;
const PASS = 20 * balance.signals.everySec;

describe("signals over messages (5.5)", () => {
  test("a lever is flipped, a timer set, the values synced and saved, and the probe answers only its user", async () => {
    const rig = await Rig.of(
      [LAWN],
      [
        { def: "te.lever", at: [2, 2, Z] },
        { def: "te.signal_wire", at: [3, 2, Z] },
        { def: "te.lamp", at: [4, 2, Z] },
        { def: "te.timer_gate", at: [2, 4, Z] },
      ],
      { a: { at: [3.5, 3.5], items: [{ item: "item.probe", count: 1 }] }, b: { at: [3.5, 3.5] } },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "toggle", x: 2, y: 2, z: Z })).toBeUndefined();
    expect(a.send("signalSet", { x: 2, y: 4, z: Z, period: 6 })).toBeUndefined();
    // A setting of another kind is refused.
    expect(a.send("signalSet", { x: 2, y: 4, z: Z, mode: "equal" })).toBe("not_allowed");
    rig.run(PASS * 2);
    const lamp = rig.entity(4, 2, Z);
    expect(lamp && publicEntity(lamp).state.signal).toBe(balance.signals.max);
    const timer = rig.entity(2, 4, Z);
    expect(timer && publicEntity(timer).state.signalSet).toEqual({ period: 6 });

    expect(a.send("probe", { x: 3, y: 2, z: Z })).toBeUndefined();
    rig.run(1);
    const probed = a.got("probed").at(-1);
    expect(probed?.pieces.map((piece) => piece.def)).toEqual(
      expect.arrayContaining(["te.lever", "te.signal_wire", "te.lamp"]),
    );
    expect(b.got("probed")).toHaveLength(0);
    // Without the probe in hand, nothing.
    expect(b.send("probe", { x: 3, y: 2, z: Z })).toBe("wrong_target");

    await rig.restart();
    expect(rig.entity(2, 2, Z)?.state.signal?.mem).toBe(1);
    expect(rig.entity(2, 4, Z)?.state.signalSet?.period).toBe(6);
  });
});
