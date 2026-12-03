import { expect, test } from "vitest";
import { PALETTE, hexColor, numColor } from "./palette";

test("palette colors are available by name in both forms", () => {
  expect(Object.keys(PALETTE)).toHaveLength(58);
  expect(hexColor("grass_1")).toBe("#2f5d4a");
  expect(numColor("grass_1")).toBe(0x2f5d4a);
});

test("an unknown color name is an error, never a silent fallback", () => {
  expect(() => hexColor("grass_9")).toThrow(/not a palette color/);
  expect(() => numColor("#ffffff")).toThrow();
});
