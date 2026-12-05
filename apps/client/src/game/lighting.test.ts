import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { ambientAt, darkness, depthTint, hexOf, lightOf } from "./lighting";

const at = (hour: number, raining = false) => ambientAt((hour - 6) * 60, raining);

describe("the tint of the hour (11.2)", () => {
  test("the day is untouched, from 8:00 to 17:00", () => {
    for (const hour of [8, 12, 17]) expect(hexOf(at(hour))).toBe(0xffffff);
  });

  test("dawn and dusk are warm, the night is blue, and nothing is ever dark", () => {
    expect(at(6).r).toBeGreaterThan(at(6).b);
    expect(at(19).r).toBeGreaterThan(at(19).b);
    expect(at(23).b).toBeGreaterThan(at(23).r);
    for (let hour = 6; hour <= 26; hour += 0.25) {
      // Never dark enough to hide the island.
      expect(darkness(at(hour))).toBeLessThan(0.6);
    }
  });

  test("the color flows: no jump between one game minute and the next", () => {
    for (let minute = 0; minute < 1200; minute++) {
      const a = ambientAt(minute, false);
      const b = ambientAt(minute + 1, false);
      expect(Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)).toBeLessThan(0.02);
    }
  });

  test("rain cools the day a little", () => {
    expect(at(12, true).r).toBeLessThan(at(12, true).b);
    expect(darkness(at(12, true))).toBeLessThan(0.2);
  });
});

describe("lights", () => {
  const def = (id: string) => {
    const found = lookups.tileEntityDef(id);
    if (!found) throw new Error(id);
    return found;
  };

  test("a torch always glows, a kiln only while it fires", () => {
    expect(lightOf(def("te.torch"), {})).toEqual({ value: 3, color: "warm" });
    expect(lightOf(def("te.bed"), {})).toBeNull();
    const idle = { processor: { working: false, hasOutput: false } };
    const firing = { processor: { working: true, hasOutput: false } };
    expect(lightOf(def("te.kiln"), idle)).toBeNull();
    expect(lightOf(def("te.kiln"), firing)).not.toBeNull();
  });
});

describe("depth shading", () => {
  test("level ground and anything higher keep their colors", () => {
    expect(depthTint(8, 8)).toBe(0xffffff);
    expect(depthTint(12, 8)).toBe(0xffffff);
  });

  test("each layer down is dimmer and cooler, to a floor", () => {
    const shades = [7, 6, 5, 4, 3, 2].map((z) => depthTint(z, 8));
    for (let i = 1; i < shades.length; i++) {
      expect((shades[i] ?? 0) & 0xff).toBeLessThan((shades[i - 1] ?? 0) & 0xff);
    }
    const blue = depthTint(5, 8) & 0xff;
    const red = depthTint(5, 8) >> 16;
    expect(blue).toBeGreaterThan(red);
    expect(depthTint(0, 8)).toBe(depthTint(2, 8));
  });
});
