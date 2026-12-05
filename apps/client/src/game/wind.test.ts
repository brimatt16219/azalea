import { describe, expect, test } from "vitest";
import { GUST_MS, swayAt } from "./wind";

describe("leaves in the wind (D-068)", () => {
  test("a leaf leans one pixel now and then, and is back in place most of the time", () => {
    const leans = Array.from({ length: 100 }, (_, i) => swayAt((i * GUST_MS) / 100, 0, 0));
    expect(new Set(leans)).toEqual(new Set([0, 1]));
    const share = leans.filter((lean) => lean === 1).length / leans.length;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.5);
  });

  test("the same moment comes round every gust", () => {
    for (const t of [0, 1000, 2700, 3900]) expect(swayAt(t + GUST_MS, 3, 4)).toBe(swayAt(t, 3, 4));
  });

  test("a gust reaches cells to the south east a little later", () => {
    const start = (x: number, y: number) => {
      for (let t = 0; t < GUST_MS * 2; t += 10) if (swayAt(t, x, y) === 1) return t;
      return -1;
    };
    expect(start(1, 1)).toBeGreaterThan(start(0, 0));
  });
});
