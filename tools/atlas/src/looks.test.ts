import { describe, expect, test } from "vitest";
import { recolor, withLooks, type LooksFile } from "./looks";
import type { SpriteSource } from "./sprite";

const RAMPS = { warm: 5, leaf: 4, water: 4, ink: 3 };
const LOOKS: LooksFile = {
  mutation: {
    wet: { tones: ["water_1", "water_2", "water_3", "water_4"], keep: ["leaf"] },
    giant: { tones: [] },
  },
};
const turnip: SpriteSource = {
  id: "item.turnip",
  size: [2, 2],
  anchor: [1, 1],
  legend: { ".": null, a: "warm_1", b: "warm_3", c: "warm_5", d: "leaf_2" },
  frames: [["ab", "cd"]],
  frameMs: 0,
};

describe("look sets", () => {
  test("a tone keeps its place from dark to light, and a kept ramp is left alone", () => {
    const look = LOOKS["mutation"]?.["wet"];
    if (!look) throw new Error("no look");
    expect(recolor("warm_5", look, RAMPS)).toBe("water_4");
    expect(recolor("warm_3", look, RAMPS)).toBe("water_3");
    expect(recolor("leaf_2", look, RAMPS)).toBe("leaf_2");
    // The darkest tone a sprite uses is its outline: it takes the darkest tone of the look.
    expect(recolor("warm_3", look, RAMPS, new Map([["warm", 3]]))).toBe("water_1");
  });

  test("every look of a set is made, on the sprite and on each variant it had", () => {
    const made = withLooks(
      { ...turnip, variants: { pale: { warm_5: "ink_3" } } },
      ["mutation"],
      LOOKS,
      RAMPS,
    );
    expect(made.errors).toEqual([]);
    expect(made.variants["wet"]).toEqual({
      warm_1: "water_1",
      warm_3: "water_3",
      warm_5: "water_4",
    });
    expect(made.variants["giant"]).toEqual({});
    expect(made.variants["pale_wet"]).toEqual({
      warm_1: "water_1",
      warm_3: "water_3",
      warm_5: "water_1",
    });
    expect(made.variants["pale_giant"]).toEqual({ warm_5: "ink_3" });
  });

  test("a set that does not exist is an error", () => {
    expect(withLooks(turnip, ["nope"], LOOKS, RAMPS).errors).toHaveLength(1);
  });
});
