import { describe, expect, test } from "vitest";
import { buildCells } from "./buildCells";

describe("cells to build in on the Silent Foundry (D-224)", () => {
  const view = (solved: string[]) =>
    ({ dungeon: "dungeon.foundry_works", solved }) as unknown as Parameters<typeof buildCells>[0];

  test("power and logic rooms mark their build cells until solved", () => {
    const all = buildCells(view([]));
    expect(all.length).toBeGreaterThan(0);
    const keys = new Set(all.map((one) => `${one.x},${one.y}`));
    expect(keys.size).toBe(all.length);
  });

  test("a solved room marks nothing", () => {
    const all = buildCells(view([])).length;
    const less = buildCells(view(["room.gal_nell"])).length;
    expect(less).toBeGreaterThan(0);
    expect(less).toBeLessThan(all);
    const every = [
      "room.works_cooling_towers",
      "room.works_logic_yard",
      "room.works_arm_alley",
      "room.asm_sorting",
      "room.fur_power",
      "room.gal_logic",
      "room.gal_nell",
      "room.gal_charge",
    ];
    expect(buildCells(view(every))).toEqual([]);
    expect(buildCells(null)).toEqual([]);
  });
});
