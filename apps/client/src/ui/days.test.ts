import { describe, expect, test } from "vitest";
import { parseForecast, windName } from "./days";

describe("the vane's forecast (5.2)", () => {
  test("reads each day's weather and wind, tomorrow first", () => {
    expect(parseForecast("weather.rain:windy,weather.clear:calm")).toEqual([
      { weather: "weather.rain", wind: "windy" },
      { weather: "weather.clear", wind: "calm" },
    ]);
  });

  test("no vane, no forecast", () => {
    expect(parseForecast("")).toEqual([]);
    expect(parseForecast(undefined)).toEqual([]);
  });

  test("names a wind it knows and nothing else", () => {
    expect(windName("gale")).not.toBe("");
    expect(windName("tornado")).toBe("");
    expect(windName(undefined)).toBe("");
  });
});
