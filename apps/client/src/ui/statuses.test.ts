import { describe, expect, test } from "vitest";
import { statusFields } from "../net/ColyseusConnection";
import { statusSecondsLeft } from "./DayScreens";

/** What is on a character, read from the sync (issue #182). */
describe("statuses on screen", () => {
  test("the synced field gives ids and the ticks they end, in order", () => {
    expect(statusFields("status.slowed@120,status.soaked@200")).toEqual({
      statuses: ["status.slowed", "status.soaked"],
      statusEnds: [120, 200],
    });
    expect(statusFields("")).toEqual({ statuses: [], statusEnds: [] });
  });

  test("seconds left count up to the whole second, and never show 0 while on", () => {
    expect(statusSecondsLeft(120, 60)).toBe(3);
    expect(statusSecondsLeft(120, 101)).toBe(1);
    expect(statusSecondsLeft(120, 130)).toBe(1);
  });
});
