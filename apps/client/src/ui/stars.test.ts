import { checkTrace, constellationDef, skyTonight } from "@azalea/content";
import { describe, expect, test } from "vitest";
import {
  nearestStar,
  nightAt,
  pointsLeft,
  toggleLine,
  traceBoard,
  traceable,
  webOf,
} from "./stars";

/** A night the Plough is up. */
function ploughNight(): number {
  for (let day = 1; day < 200; day++)
    if (skyTonight(day).up.includes("constellation.plough")) return day;
  throw new Error("no night");
}

describe("Stargazing on screen (v0.9, 11.1)", () => {
  test("the board fits the patch to 0 to 1 and keeps the shape's stars first", () => {
    const day = ploughNight();
    const stars = traceBoard("constellation.plough", day);
    const shape = constellationDef("constellation.plough");
    expect(stars.length).toBeGreaterThan(shape?.stars.length ?? 0);
    for (const star of stars) {
      expect(star.x).toBeGreaterThanOrEqual(0);
      expect(star.x).toBeLessThanOrEqual(1);
      expect(star.y).toBeGreaterThanOrEqual(0);
      expect(star.y).toBeLessThanOrEqual(1);
    }
    expect(stars.slice(0, 2).map((one) => one.index)).toEqual([0, 1]);
    const first = stars[0];
    if (!first) throw new Error("no star");
    expect(nearestStar(stars, first.x + 0.001, first.y)?.index).toBe(0);
  });

  test("joining every line of the shape on the board makes a trace the host takes", () => {
    const shape = constellationDef("constellation.plough");
    if (!shape) throw new Error("no shape");
    let lines: (readonly [number, number])[] = [];
    for (const [a, b] of shape.lines) lines = toggleLine(lines, a, b);
    expect(checkTrace("constellation.plough", lines)).toBe(true);
    // Joining a pair again takes it back.
    const [a, b] = shape.lines[0] ?? [0, 1];
    expect(toggleLine(lines, b, a)).toHaveLength(lines.length - 1);
  });

  test("the glass sees only bright constellations up, the telescope every one", () => {
    const day = ploughNight();
    expect(traceable(day, false).every((id) => constellationDef(id)?.class === "bright")).toBe(
      true,
    );
    expect(traceable(day, true)).toEqual(skyTonight(day).up);
    expect(nightAt(20)).toBe(true);
    expect(nightAt(2)).toBe(true);
    expect(nightAt(12)).toBe(false);
  });

  test("the web shows twelve perks and the keystone, the entries open first", () => {
    const stars = { traced: [], attuned: "constellation.plough", xp: 3000, perks: [] };
    const web = webOf(stars);
    expect(web).toHaveLength(13);
    expect(web.filter((one) => one.open).map((one) => one.index)).toEqual([0, 4, 8]);
    expect(pointsLeft(stars)).toBe(3);
    expect(webOf({ traced: [], xp: 0, perks: [] })).toEqual([]);
  });
});
