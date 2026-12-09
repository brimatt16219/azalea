import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import {
  flowMark,
  networkOf,
  overlayTone,
  pieceShare,
  sagPoints,
  wireReject,
  wiresOf,
  wireTone,
} from "./wires";

const defOf = (id: string) => lookups.tileEntityDef(id);
const connector = (x: number, wires: { x: number; y: number; z: number }[], def = "copper") => ({
  def: `te.${def}_connector`,
  x,
  y: 2,
  z: 9,
  state: { wires },
});

describe("wires on screen (D-212)", () => {
  test("a wire kept on both connectors is drawn once, in its tier's tone", () => {
    const a = connector(1, [{ x: 5, y: 2, z: 9 }]);
    const b = connector(5, [{ x: 1, y: 2, z: 9 }]);
    const wires = wiresOf([b, a], defOf);
    expect(wires).toEqual([{ a: { x: 1, y: 2, z: 9 }, b: { x: 5, y: 2, z: 9 }, tier: 1 }]);
    expect(wireTone(1)).toBe("warm_2");
    expect(wireTone(3)).toBe("sky_3");
  });

  test("a wire sags a pixel for every 4 tiles, most at its middle", () => {
    const points = sagPoints({ x: 0, y: 0 }, { x: 160, y: 0 }, 10, 4);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[4]).toEqual({ x: 160, y: 0 });
    // 10 tiles: a sag of 3 pixels at the middle.
    expect(points[2]?.y).toBeCloseTo(3, 6);
  });

  test("the spool reaches a connector of its tier within the first one's span", () => {
    const from = { cell: { x: 0, y: 0, z: 9 }, tier: 1, span: 12 };
    expect(wireReject(from, { cell: { x: 12, y: 0, z: 9 }, tier: 1 }, 1)).toBeNull();
    expect(wireReject(from, { cell: { x: 13, y: 0, z: 9 }, tier: 1 }, 1)).toBe("too_far");
    expect(wireReject(from, { cell: { x: 3, y: 0, z: 9 }, tier: 2 }, 1)).toBe("wrong_tier");
  });

  test("the overlay knows every Torque and Spark piece and marks it by its share", () => {
    expect(networkOf(defOf("te.shaft"))).toBe("torque");
    expect(networkOf(defOf("te.copper_cable"))).toBe("spark");
    expect(networkOf(defOf("te.dynamo"))).toBe("spark");
    expect(networkOf(defOf("te.chest"))).toBeUndefined();
    expect(overlayTone(1)).toBe("leaf_3");
    expect(overlayTone(0.5)).toBe("warm_4");
    expect(overlayTone(0)).toBe("petal_2");
    expect(pieceShare({ torque: { share: 1 }, spark: { share: 0.5 } })).toBe(0.5);
  });
});

describe("item and fluid lines on the overlay (v0.6, 11.1)", () => {
  const def = (id: string) => lookups.tileEntityDef(id);

  test("ducts show their priority, an extractor what it sends, a tank its fill", () => {
    expect(flowMark(def("te.item_duct"), { priority: 2 })).toEqual({
      tone: "sky_3",
      note: { key: "ui.overlay.duct", vars: { priority: 2 } },
    });
    expect(flowMark(def("te.extractor"), { transit: 1 })?.tone).toBe("leaf_3");
    expect(flowMark(def("te.extractor"), {})?.tone).toBe("sky_3");
    expect(
      flowMark(def("te.fluid_tank"), { tank: { fluid: "fluid.water", mb: 4000 } })?.note,
    ).toEqual({ key: "ui.overlay.fluid", vars: { mb: 4000 } });
  });

  test("a shut valve is pink, a filling pump green, and a chest is no line at all", () => {
    expect(flowMark(def("te.valve"), { valveShut: true })?.tone).toBe("petal_2");
    expect(flowMark(def("te.valve"), {})?.tone).toBe("water_3");
    expect(flowMark(def("te.pump"), { pumping: true })?.tone).toBe("leaf_3");
    expect(flowMark(def("te.wood_chest"), {})).toBeUndefined();
  });
});

describe("signals on the overlay (v0.6, 11.1)", () => {
  test("a signal piece shows its value, green while on", () => {
    const def = lookups.tileEntityDef("te.and_gate");
    expect(flowMark(def, { signal: 15 })).toEqual({
      tone: "leaf_3",
      note: { key: "ui.overlay.signal", vars: { n: 15 } },
    });
    expect(flowMark(def, {})?.tone).toBe("sky_3");
  });
});
