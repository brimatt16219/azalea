import { describe, expect, test } from "vitest";
import { skyBands } from "./sky";

describe("the sky behind the islands (call 35)", () => {
  test("it is flat until the second Blooming, which lays the first band", () => {
    expect(skyBands(0)).toEqual([]);
    expect(skyBands(1)).toEqual([]);
    expect(skyBands(2)).toEqual([{ from: 0.66, to: 1, color: "sky_3" }]);
  });

  test("each later Blooming adds one more band, and never more than four", () => {
    expect(skyBands(3)).toHaveLength(2);
    expect(skyBands(5)).toHaveLength(4);
    expect(skyBands(9)).toHaveLength(4);
  });
});
