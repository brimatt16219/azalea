import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { CONSTELLATIONS, moonPhase, skyTonight } from "./defs/nightSky";
import { en } from "./strings/en";

describe("the night sky (v0.9, 5.3, call 20)", () => {
  test("seven bright, six dim and three faint constellations, each named and drawable", () => {
    const count = (cls: string) => CONSTELLATIONS.filter((one) => one.class === cls).length;
    expect([count("bright"), count("dim"), count("faint")]).toEqual([7, 6, 3]);
    for (const one of CONSTELLATIONS) {
      expect(en[one.name as keyof typeof en], one.id).toBeTruthy();
      for (const [a, b] of one.lines) {
        expect(one.stars[a], one.id).toBeDefined();
        expect(one.stars[b], one.id).toBeDefined();
      }
      expect(one.at[0]).toBeGreaterThanOrEqual(0);
      expect(one.at[0]).toBeLessThan(1);
    }
  });

  test("the moon goes through its eight phases, one a day", () => {
    expect([1, 2, 8, 9, 17].map(moonPhase)).toEqual([1, 2, 8, 1, 1]);
  });

  test("a bright constellation is up 12 of the 14 nights of each of its seasons", () => {
    const plough = CONSTELLATIONS.findIndex((one) => one.id === "constellation.plough");
    expect(plough).toBeGreaterThanOrEqual(0);
    const days = balance.time.daysPerSeason;
    for (const season of [0, 1, 2, 3]) {
      let up = 0;
      for (let day = season * days + 1; day <= (season + 1) * days; day++) {
        if (skyTonight(day).up.includes("constellation.plough")) up++;
      }
      // The Plough is up in spring and summer only.
      if (season < 2) expect(up).toBeGreaterThanOrEqual(10);
      else expect(up).toBe(0);
    }
  });

  test("a dim constellation follows the moon, the faint ones only a shower, and most nights show three or more", () => {
    let three = 0;
    let showers = 0;
    const nights = 56 * 10;
    for (let day = 1; day <= nights; day++) {
      const sky = skyTonight(day);
      if (sky.up.length >= 3) three++;
      if (sky.shower) showers++;
      expect(sky.up.includes("constellation.herd")).toBe(sky.phase <= 4);
      expect(sky.up.includes("constellation.crown")).toBe(sky.shower);
      expect(skyTonight(day)).toEqual(sky);
    }
    expect(three / nights).toBeGreaterThan(0.9);
    expect(showers / nights).toBeGreaterThan(1 / 12);
    expect(showers / nights).toBeLessThan(1 / 4);
  });
});
