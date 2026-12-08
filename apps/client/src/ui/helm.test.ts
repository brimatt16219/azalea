import { describe, expect, test } from "vitest";
import { helmHeadings, windOfSky } from "./helm";

const home = { region: "region.home_skies", voyage: null, song: false };

describe("the Helm (D-192)", () => {
  test("every region next to home is offered, with days held to one to three", () => {
    const headings = helmHeadings(home, { day: 5, minute: 0 }, "breeze", 32);
    expect(headings.map((one) => one.region).sort()).toEqual([
      "region.shallows",
      "region.storm_belt",
      "region.trade_winds",
    ]);
    for (const heading of headings) {
      expect(heading.days).toBeGreaterThanOrEqual(1);
      expect(heading.days).toBeLessThanOrEqual(3);
      expect(heading.arriveDay).toBe(Math.ceil(5 + heading.days - 1e-9));
      expect(heading.block).toBeNull();
    }
  });

  test("more sail and a stronger wind make a voyage no longer, and the song quicker", () => {
    const days = (sails: number, wind: "calm" | "gale", song = false) =>
      helmHeadings({ ...home, song }, { day: 1, minute: 0 }, wind, sails).find(
        (one) => one.region === "region.trade_winds",
      )?.days ?? 0;
    expect(days(64, "gale")).toBeLessThanOrEqual(days(8, "calm"));
    expect(days(16, "calm", true)).toBeLessThanOrEqual(days(16, "calm"));
  });

  test("no sails blocks every heading, and the one under way says so", () => {
    expect(
      helmHeadings(home, { day: 1, minute: 0 }, "breeze", 0).every(
        (one) => one.block === "no_sails",
      ),
    ).toBe(true);
    const sailing = { ...home, voyage: { to: "region.shallows" as const, arriveDay: 4 } };
    const under = helmHeadings(sailing, { day: 1, minute: 0 }, "breeze", 16);
    expect(under.find((one) => one.region === "region.shallows")?.block).toBe("under_way");
    expect(under.find((one) => one.region === "region.trade_winds")?.block).toBeNull();
  });

  test("the wind is read from the snapshot, calm when unknown", () => {
    expect(windOfSky("gale")).toBe("gale");
    expect(windOfSky(undefined)).toBe("calm");
    expect(windOfSky("storm")).toBe("calm");
  });
});
