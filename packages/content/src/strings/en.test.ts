import { expect, test } from "vitest";
import { en } from "./en";

test("no string is empty or uses an em-dash", () => {
  for (const [key, value] of Object.entries(en)) {
    expect(value.trim(), key).not.toBe("");
    expect(value, key).not.toMatch(/\u2014/);
  }
});
