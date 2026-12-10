import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { azaleaLook, bloomReady, isAzalea } from "./azalea";

const CAPSTONE = "quest.sprout.ready_to_bloom";

describe("the Azalea's looks (6.12)", () => {
  test("a closed bud, ready once the capstone is done, then one petal for each Bloom", () => {
    expect(azaleaLook({ blooms: 0, quests: { done: [] } }, lookups)).toBeNull();
    expect(azaleaLook({ blooms: 0, quests: { done: [CAPSTONE] } }, lookups)).toBe("ready");
    expect(azaleaLook({ blooms: 1, quests: { done: [CAPSTONE] } }, lookups)).toBe("petal1");
    expect(azaleaLook({ blooms: 5, quests: { done: [] } }, lookups)).toBe("petal5");
  });

  test("Canopy's first bud shows beside the third petal, and the fourth petal takes its place (6.10)", () => {
    expect(azaleaLook({ blooms: 3, buds: 0 }, lookups)).toBe("petal3");
    expect(azaleaLook({ blooms: 3, buds: 1 }, lookups)).toBe("bud1");
    expect(azaleaLook({ blooms: 4, buds: 1 }, lookups)).toBe("petal4");
  });

  test("only the next Bloom's capstone makes it ready, and only while that Bloom exists", () => {
    expect(bloomReady({ blooms: 0, quests: { done: [CAPSTONE] } }, lookups)).toBe(true);
    expect(bloomReady({ blooms: 1, quests: { done: [CAPSTONE] } }, lookups)).toBe(false);
    expect(bloomReady({}, lookups)).toBe(false);
  });

  test("the Azalea is the tile entity with the lost and found, and every look is a sprite it has", () => {
    const azalea = lookups.tileEntityDef("te.azalea");
    expect(azalea && isAzalea(azalea)).toBe(true);
    const chest = lookups.tileEntityDef("te.wood_chest");
    expect(chest && isAzalea(chest)).toBe(false);
    for (const look of ["ready", "petal1", "petal2", "petal3", "petal4", "petal5", "bud1"]) {
      expect(azalea?.looks?.[look]).toMatch(/^te\.azalea\./);
    }
  });
});
