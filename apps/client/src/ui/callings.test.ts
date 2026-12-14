import { describe, expect, test } from "vitest";
import type { Callings } from "@azalea/protocol";
import { capstoneCell } from "../game/aim";
import {
  activeCalling,
  callingMoments,
  callingRows,
  capstoneReady,
  compassNeedle,
} from "./callings";

const one = (calling: string, rank: number, capstoneReady = false) => ({
  calling: calling as Callings["ranks"][number]["calling"],
  rank,
  xp: 10,
  next: 200,
  capstoneReady,
});
const of = (active: string | null, ...ranks: ReturnType<typeof one>[]): Callings => ({
  active: active as Callings["active"],
  ranks,
});

/** Callings on screen (docs/28-milestone-v0.7-spec.md, 11.1, D-246). */
describe("the Calling Stone and the HUD (v0.7, 11.1)", () => {
  test("the stone lists all eight callings, with what each rank opens", () => {
    const rows = callingRows(of("calling.engineer", one("calling.engineer", 4)));
    expect(rows).toHaveLength(8);
    const engineer = rows.find((row) => row.def.id === "calling.engineer");
    expect(engineer).toMatchObject({ rank: 4, active: true, capstoneOpen: false });
    expect(engineer?.perks.map((perk) => perk.open)).toEqual([true, true, false, false]);
    expect(engineer?.weapons.map((weapon) => weapon.open)).toEqual([true, false]);
    expect(rows.find((row) => row.def.id === "calling.mason")).toMatchObject({
      rank: 0,
      active: false,
    });
  });

  test("the HUD reads the active calling and whether its capstone is ready", () => {
    expect(activeCalling(of(null))).toBeNull();
    const ready = of("calling.chef", one("calling.chef", 8, true));
    expect(activeCalling(ready)?.def.id).toBe("calling.chef");
    expect(capstoneReady(ready)).toBe(true);
    expect(capstoneReady(of("calling.chef", one("calling.chef", 8)))).toBe(false);
  });

  test("a change brings its moments: taken up, a rank, a capstone used or ready", () => {
    const none = of(null);
    const first = of("calling.engineer", one("calling.engineer", 1));
    expect(callingMoments(none, first, null)).toEqual([
      { kind: "awaken", calling: "calling.engineer" },
    ]);
    const two = of("calling.engineer", one("calling.engineer", 2));
    expect(callingMoments(first, two, { calling: "calling.engineer", rank: 2 })).toEqual([
      { kind: "rankUp", calling: "calling.engineer", rank: 2 },
    ]);
    const ready = of("calling.engineer", one("calling.engineer", 8, true));
    const used = of("calling.engineer", one("calling.engineer", 8));
    expect(callingMoments(ready, used, null)).toEqual([
      { kind: "capstone", calling: "calling.engineer" },
    ]);
    expect(callingMoments(used, ready, null)).toEqual([
      { kind: "ready", calling: "calling.engineer" },
    ]);
    // A switch is not a capstone used, though the new calling's is not ready.
    const switched = of("calling.mason", one("calling.engineer", 8, true), one("calling.mason", 2));
    const back = of("calling.engineer", one("calling.engineer", 8, true), one("calling.mason", 2));
    expect(callingMoments(back, switched, null)).toEqual([]);
  });

  test("a capstone that acts on a place takes the piece aimed at, or the cell over the top", () => {
    const tileEntities = new Map([["3,4,9", {} as never]]);
    const world = { tileEntities };
    expect(capstoneCell(world, { kind: "top", x: 3, y: 4, z: 8 })).toEqual({ x: 3, y: 4, z: 9 });
    expect(capstoneCell(world, { kind: "top", x: 3, y: 4, z: 9 })).toEqual({ x: 3, y: 4, z: 9 });
    expect(capstoneCell(world, { kind: "top", x: 5, y: 4, z: 8 })).toEqual({ x: 5, y: 4, z: 9 });
    expect(capstoneCell(world, { kind: "front", x: 5, y: 4, z: 9 })).toEqual({ x: 5, y: 4, z: 9 });
    expect(capstoneCell(world, { kind: "sky", x: 5 })).toBeNull();
  });
});

describe("the compass needle (D-247)", () => {
  test("points one of eight ways and says how far", () => {
    expect(compassNeedle({ x: 0, y: 0 }, { x: 10, y: 0.5 })).toEqual({ dx: 1, dy: 0, tiles: 10 });
    expect(compassNeedle({ x: 0, y: 0 }, { x: -6, y: -6 })).toEqual({ dx: -1, dy: -1, tiles: 8 });
    expect(compassNeedle({ x: 5, y: 5 }, { x: 5.5, y: 12 })).toEqual({ dx: 0, dy: 1, tiles: 7 });
  });

  test("says we are there once within a tile and a half", () => {
    expect(compassNeedle({ x: 0, y: 0 }, { x: 1, y: 1 })).toEqual({ dx: 0, dy: 0, tiles: 0 });
  });
});
