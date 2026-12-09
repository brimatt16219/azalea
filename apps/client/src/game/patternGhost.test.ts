import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { patternGhost, type CellLook } from "./patternGhost";

describe("a multiblock's missing cells (D-223)", () => {
  const turbine = lookups.pattern("pattern.steam_turbine");
  if (!turbine) throw new Error("no turbine pattern");
  const at = { x: 10, y: 10, z: 9 };

  test("a lone controller needs every cell but the empty ones", () => {
    const missing = patternGhost(turbine, at, () => ({}));
    expect(missing.length).toBe(turbine.cells.filter((one) => !one.empty).length);
  });

  test("the turn that stands most nearly is the one shown", () => {
    // Two shafts laid to the east of the controller: the turn running east wins.
    const world = new Map<string, CellLook>([
      ["11,10,9", { entity: "te.turbine_shaft" }],
      ["12,10,9", { entity: "te.turbine_shaft" }],
    ]);
    const missing = patternGhost(turbine, at, (x, y, z) => world.get(`${x},${y},${z}`) ?? {});
    expect(missing.length).toBe(turbine.cells.filter((one) => !one.empty).length - 2);
    expect(
      missing.some((one) => one.x === 13 && one.y === 10 && one.want === "te.turbine_shaft"),
    ).toBe(true);
  });

  test("a pattern that stands needs nothing", () => {
    const look = new Map<string, CellLook>();
    for (const want of turbine.cells) {
      look.set(`${at.x + want.dx},${at.y + want.dy},${at.z + want.dz}`, {
        block: want.block,
        entity: want.tileEntity,
      });
    }
    expect(patternGhost(turbine, at, (x, y, z) => look.get(`${x},${y},${z}`) ?? {})).toEqual([]);
  });
});
