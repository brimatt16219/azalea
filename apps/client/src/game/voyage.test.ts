import { describe, expect, it } from "vitest";
import { boatFromHelm, cloudScale } from "./voyage";

describe("a voyage on screen (5.5)", () => {
  it("scales a cloud by whole steps", () => {
    expect(cloudScale(1)).toBe(1);
    expect(cloudScale(4)).toBe(2);
    expect(cloudScale(8)).toBe(4);
  });

  it("puts the boat's middle ahead of its helmsman", () => {
    expect(boatFromHelm({ x: 3, y: 10 })).toEqual({ x: 3, y: 10.4 });
  });
});
