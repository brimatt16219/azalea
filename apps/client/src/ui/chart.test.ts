import type { SkyView } from "@azalea/protocol";
import { describe, expect, it } from "vitest";
import { chartEntries, placeName, placeOfZone } from "./chart";

const sky: SkyView = {
  region: "region.home_skies",
  islands: [],
  drifting: [
    { id: "d1", kind: "drift.grove", region: "region.trade_winds", leavesDay: 9 },
    { id: "d2", kind: "drift.outcrop", region: "region.storm_belt", leavesDay: 12 },
  ],
  voyage: null,
  song: false,
};

describe("the sky chart (5.5)", () => {
  it("names where a zone lies", () => {
    expect(placeOfZone("home")).toEqual({ kind: "home" });
    expect(placeOfZone("drift:d1")).toEqual({ kind: "drift", id: "d1" });
    expect(placeOfZone("voyage:1")).toBeNull();
    expect(placeOfZone(null)).toBeNull();
    expect(placeName({ kind: "home" }, sky)).toBe("Home");
  });

  it("lists home and the drifts, and never sails into the storms", () => {
    const entries = chartEntries(sky, [], { kind: "home" }, 5);
    const home = entries.find((entry) => entry.to.kind === "home");
    expect(home?.block).toBe("here");
    const grove = entries.find((entry) => "id" in entry.to && entry.to.id === "d1");
    expect(grove?.block).toBeNull();
    expect(grove?.leavesIn).toBe(4);
    const storm = entries.find((entry) => "id" in entry.to && entry.to.id === "d2");
    expect(storm?.block).toBe("storms");
  });

  it("can always go home from a drift", () => {
    const entries = chartEntries(sky, [], { kind: "drift", id: "d1" }, 5);
    expect(entries.find((entry) => entry.to.kind === "home")?.block).toBeNull();
    expect(entries.find((entry) => "id" in entry.to && entry.to.id === "d1")?.block).toBe("here");
  });
});
