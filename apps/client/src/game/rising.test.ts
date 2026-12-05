import { expect, test } from "vitest";
import { RISE, riseAt } from "./rising";

test("a rising plot comes up from below, fades in and settles in its place (11.4)", () => {
  expect(riseAt(0)).toEqual({ dy: RISE.fromPx, alpha: 0.2 });
  const half = riseAt(RISE.ms / 2);
  expect(half.dy).toBeGreaterThan(0);
  expect(half.dy).toBeLessThan(RISE.fromPx / 2);
  expect(riseAt(RISE.ms)).toEqual({ dy: 0, alpha: 1 });
  expect(riseAt(RISE.ms * 3)).toEqual({ dy: 0, alpha: 1 });
  // Never moves back down on the way up.
  const steps = Array.from({ length: 16 }, (_, i) => riseAt((i * RISE.ms) / 15).dy);
  expect(steps).toEqual([...steps].sort((a, b) => b - a));
});
