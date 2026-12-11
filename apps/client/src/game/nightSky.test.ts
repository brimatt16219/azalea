import { describe, expect, test } from "vitest";
import {
  constellationStars,
  dawnShare,
  duskShare,
  endHour,
  meteorOf,
  nightShare,
  parallax,
  starCount,
  starField,
  twinkling,
} from "./nightSky";

describe("the drawn sky (v0.9 row 5, 5.3)", () => {
  test("the night fades in at dusk and out over its last hour", () => {
    expect(nightShare(12)).toBe(0);
    expect(nightShare(18)).toBe(0);
    expect(nightShare(18.75)).toBeCloseTo(0.5);
    expect(nightShare(22)).toBe(1);
    expect(nightShare(endHour() - 0.5)).toBeCloseTo(0.5);
    expect(nightShare(endHour())).toBe(0);
  });

  test("sunrise shows at the start of the day, dusk around 18:00", () => {
    expect(dawnShare(6)).toBe(1);
    expect(dawnShare(8)).toBe(0);
    expect(duskShare(12)).toBe(0);
    expect(duskShare(18)).toBe(1);
    expect(duskShare(20)).toBe(0);
  });

  test("the stars are the same every time, inside the field, and fewer on low lighting", () => {
    const far = starField(0, 320, 120, starCount(0, 320, 120, false));
    expect(far).toEqual(starField(0, 320, 120, starCount(0, 320, 120, false)));
    for (const star of far) {
      expect(star.x).toBeGreaterThanOrEqual(0);
      expect(star.x).toBeLessThan(320);
      expect(star.y).toBeLessThan(120);
    }
    expect(starCount(0, 320, 120, true)).toBeLessThan(starCount(0, 320, 120, false));
    expect(starCount(1, 320, 120, false)).toBeLessThan(starCount(0, 320, 120, false));
  });

  test("the near layer moves more with the camera than the far one, and both wrap", () => {
    const star = { x: 10, y: 10, tone: 1, phaseMs: 1 };
    const far = parallax(star, 0, 1000, 0, 320, 120);
    const near = parallax(star, 1, 1000, 0, 320, 120);
    expect(10 - far.x).toBeLessThan((10 - near.x + 320) % 320);
    expect(parallax(star, 1, -100000, 0, 320, 120).x).toBeGreaterThanOrEqual(0);
  });

  test("only some stars twinkle", () => {
    const steady = { x: 0, y: 0, tone: 1, phaseMs: 7 };
    for (let t = 0; t < 6000; t += 50) expect(twinkling(steady, t)).toBe(true);
    const twinkler = { x: 0, y: 0, tone: 1, phaseMs: 10 };
    const off = Array.from({ length: 120 }, (_, i) => twinkling(twinkler, i * 50)).filter(
      (on) => !on,
    );
    expect(off.length).toBeGreaterThan(0);
  });

  test("tonight's constellations are placed on the dome", () => {
    const shapes = constellationStars(["constellation.plough", "constellation.herd"], 320, 160);
    expect(shapes.map((one) => one.id)).toEqual(["constellation.plough", "constellation.herd"]);
    for (const point of shapes.flatMap((one) => one.points)) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThan(320);
      expect(point.y).toBeLessThan(160);
    }
  });

  test("shooting stars fall now and then, far more often in a shower", () => {
    const count = (shower: boolean) =>
      Array.from({ length: 2000 }, (_, i) => meteorOf(i, shower)).filter(Boolean).length;
    expect(count(false)).toBeGreaterThan(50);
    expect(count(true)).toBeGreaterThan(count(false) * 3);
  });
});
