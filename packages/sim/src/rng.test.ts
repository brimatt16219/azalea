import { describe, expect, test } from "vitest";
import { createRng } from "./rng";

const take = (seed: number, n: number) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe("seeded rng", () => {
  test("the same seed gives the same sequence", () => {
    expect(take(12345, 50)).toEqual(take(12345, 50));
  });

  test("different seeds give different sequences", () => {
    expect(take(1, 10)).not.toEqual(take(2, 10));
  });

  test("the sequence is pinned, so saves stay valid across releases", () => {
    const rng = createRng(42);
    expect([rng.int(0, 999), rng.int(0, 999), rng.int(0, 999)]).toMatchInlineSnapshot(`
      [
        601,
        448,
        852,
      ]
    `);
  });

  test("values are in [0, 1) and roughly uniform", () => {
    const values = take(7, 10_000);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });

  test("int covers both ends of its range and nothing outside", () => {
    const rng = createRng(99);
    const seen = new Set(Array.from({ length: 500 }, () => rng.int(1, 6)));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test("int rejects bad ranges", () => {
    expect(() => createRng(1).int(5, 1)).toThrow(RangeError);
    expect(() => createRng(1).int(0.5, 2)).toThrow(RangeError);
  });

  test("chance respects 0 and 1", () => {
    const rng = createRng(3);
    expect(Array.from({ length: 100 }, () => rng.chance(0)).some(Boolean)).toBe(false);
    expect(Array.from({ length: 100 }, () => rng.chance(1)).every(Boolean)).toBe(true);
  });

  test("pick returns an element and refuses an empty array", () => {
    const rng = createRng(5);
    expect(["a", "b", "c"]).toContain(rng.pick(["a", "b", "c"]));
    expect(() => rng.pick([])).toThrow(RangeError);
  });

  test("a generator resumed from saved state continues the same sequence", () => {
    const original = createRng(2024);
    original.next();
    original.next();
    const resumed = createRng(original.state);
    expect([resumed.next(), resumed.next()]).toEqual([original.next(), original.next()]);
  });
});
