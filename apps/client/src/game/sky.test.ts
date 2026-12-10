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

  test("a region lays its own base and recolors the bands by its ramp (D-192)", () => {
    expect(skyBands(1, "sky")).toEqual([]);
    expect(skyBands(1, "warm")).toEqual([
      { from: 0, to: 1, color: "glow_2" },
      { from: 0.66, to: 1, color: "glow_3" },
    ]);
    expect(skyBands(2, "stone")).toEqual([
      { from: 0, to: 1, color: "stone_3" },
      { from: 0.66, to: 1, color: "stone_4" },
    ]);
    // The petal accent keeps its own color in every sky.
    expect(skyBands(5, "water").at(-1)?.color).toBe("petal_4");
    // A ramp nobody drew a sky for is the plain sky.
    expect(skyBands(2, "metal")).toEqual(skyBands(2));
  });
});

describe("Wisteria Reach's own sky (v0.7, 10.2, D-269)", () => {
  test("a petal sky lays a violet base and fades to pale pink at the horizon", () => {
    expect(skyBands(1, "petal")).toEqual([
      { from: 0, to: 1, color: "petal_3" },
      { from: 0.66, to: 1, color: "petal_4" },
    ]);
  });
});
