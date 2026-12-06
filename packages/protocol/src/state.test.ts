import { describe, expect, test } from "vitest";
import { lineCode, lineOf } from "./state";

describe("a fishing line in the synced state", () => {
  test("packs into one number and back, and none is 0", () => {
    expect(lineCode("none", 4, 2)).toBe(0);
    expect(lineOf(0)).toBeNull();
    for (const [state, x, y] of [
      ["waiting", 4, 2],
      ["bite", -30, 47],
      ["reeling", 0, -511],
    ] as const) {
      const code = lineCode(state, x, y);
      expect(code).toBeGreaterThan(0);
      expect(code).toBeLessThan(2 ** 32);
      expect(lineOf(code)).toEqual({ state, x, y });
    }
  });
});
