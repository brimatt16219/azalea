import { expect, test } from "vitest";
import { TokenBucket } from "./rateLimiter";

test("allows a burst up to capacity, then refuses", () => {
  const bucket = new TokenBucket(3, 1, 0);
  expect([1, 2, 3, 4].map(() => bucket.tryTake(0))).toEqual([true, true, true, false]);
});

test("refills over time, but never above capacity", () => {
  const bucket = new TokenBucket(2, 1, 0);
  bucket.tryTake(0);
  bucket.tryTake(0);
  expect(bucket.tryTake(500)).toBe(false);
  expect(bucket.tryTake(1000)).toBe(true);
  expect(bucket.tryTake(1_000_000)).toBe(true);
  expect(bucket.tryTake(1_000_000)).toBe(true);
  expect(bucket.tryTake(1_000_000)).toBe(false);
});

test("a clock that jumps backwards does not grant tokens", () => {
  const bucket = new TokenBucket(1, 1, 5000);
  expect(bucket.tryTake(5000)).toBe(true);
  expect(bucket.tryTake(0)).toBe(false);
});
