import { describe, expect, test } from "vitest";
import { STRAND_ORBIT, parseStrands, pieceMarks, strandSpot } from "./reachLooks";

describe("Wisteria Reach on screen (v0.7, row 12, D-268)", () => {
  test("strands are read from the synced field, an undone one marked with a tilde", () => {
    expect(parseStrands("aspect.flame,~aspect.water,aspect.dream")).toEqual([
      { aspect: "aspect.flame", undone: false },
      { aspect: "aspect.water", undone: true },
      { aspect: "aspect.dream", undone: false },
    ]);
    expect(parseStrands("")).toEqual([]);
    expect(parseStrands(undefined)).toEqual([]);
  });

  test("strands turn evenly round their creature, and hold still with less motion", () => {
    const spots = [0, 1, 2].map((i) => strandSpot(i, 3, 0, true));
    expect(spots[0]).toEqual({ dx: 0, dy: -Math.round(STRAND_ORBIT.radius * 0.6) });
    for (const spot of spots) {
      const r = Math.hypot(spot.dx, spot.dy / 0.6);
      expect(Math.abs(r - STRAND_ORBIT.radius)).toBeLessThanOrEqual(2);
    }
    expect(strandSpot(0, 3, 1200, true)).not.toEqual(strandSpot(0, 3, 0, true));
    expect(strandSpot(0, 3, 1200, false)).toEqual(strandSpot(0, 3, 0, false));
  });

  test("every lock and well of the Study shows its aspect's phial, and every shelf its reagent", () => {
    const marks = pieceMarks({ dungeon: "dungeon.reach_study" } as Parameters<
      typeof pieceMarks
    >[0]);
    const kinds = new Set(marks.map((one) => one.kind));
    expect(kinds).toEqual(new Set(["lock", "well", "shelf"]));
    for (const mark of marks.filter((one) => one.kind !== "shelf")) {
      expect(mark.sprite).toMatch(/^item\.poison_flask@phial/);
    }
    expect(marks.some((one) => one.kind === "shelf" && one.sprite.length > 0)).toBe(true);
    expect(pieceMarks(null)).toEqual([]);
  });
});
