import { describe, expect, test } from "vitest";
import { worldProgress } from "./worldProgress";

describe("the world list shows how far a world has come (9)", () => {
  test("the day and the Azalea's petals", () => {
    expect(worldProgress({ blooms: 0, day: 1 })).toBe("Day 1, the bud is closed");
    expect(worldProgress({ blooms: 1, day: 12 })).toBe("Day 12, 1 petal open");
    expect(worldProgress({ blooms: 3, day: 80 })).toBe("Day 80, 3 petals open");
    expect(worldProgress({ blooms: 5, day: 200 })).toBe("Day 200, in full bloom");
  });
});
