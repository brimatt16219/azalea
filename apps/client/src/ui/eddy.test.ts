import { describe, expect, test } from "vitest";
import { boonText, depthRows, eddySecondsLeft } from "./eddy";

describe("the Eddy on screen (5.10)", () => {
  test("depths open one past the Blooms done", () => {
    const rows = depthRows(2);
    expect(rows.map((row) => row.open)).toEqual([true, true, true, false, false]);
    expect(rows[3]?.opensAt).toBe(3);
    expect(rows[0]?.tokens).toBeGreaterThan(0);
  });

  test("the seconds count down from when the view came", () => {
    const view = { depth: 1, wave: 2, waves: 10, sec: 30, tokens: 4, offers: [], picked: [] };
    expect(eddySecondsLeft(view, 1000, 1000)).toBe(30);
    expect(eddySecondsLeft(view, 1000, 6500)).toBe(25);
    expect(eddySecondsLeft(view, 1000, 99_000)).toBe(0);
  });

  test("a boon's card has its name, its text and an icon", () => {
    expect(boonText("might")).toMatchObject({ name: "eddy.boon.might.name" });
    expect(boonText("nothing")).toBeNull();
  });
});
