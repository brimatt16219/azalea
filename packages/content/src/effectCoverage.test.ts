import { describe, expect, test } from "vitest";
import {
  BLOCK_FAMILIES,
  EFFECTS,
  GROUND_FAMILIES,
  MACHINE_FAMILIES,
  SET_PIECES,
  effectFor,
} from "./defs/effects";
import { ATTACK_PATTERNS, WEAPON_CLASSES } from "./schema";
import { statuses } from "./defs/combat";

/** Test 368 (v0.9, 5.1): every group the coverage table names has its effect. */
describe("effects cover every group of 5.1 (test 368)", () => {
  test("every attack pattern has a cast, the slash its own swing", () => {
    for (const pattern of ATTACK_PATTERNS) {
      if (pattern === "slash") continue;
      expect(effectFor(`pattern:${pattern}`), pattern).toBeDefined();
    }
  });

  test("every weapon class, a crit, a guard and a heal have a hit", () => {
    for (const cls of WEAPON_CLASSES) expect(effectFor(`hit:${cls}`)?.on).toContain(`hit:${cls}`);
    for (const hook of ["crit:sword", "hit:guard", "hit:heal"])
      expect(effectFor(hook), hook).toBeDefined();
  });

  test("every status loops on whoever has it", () => {
    for (const status of statuses)
      expect(effectFor(`status:${status.id}`), status.id).toBeDefined();
  });

  test("every block family breaks, every ground has a step and every machine family finishes", () => {
    for (const family of BLOCK_FAMILIES) expect(effectFor(`break:${family}`), family).toBeDefined();
    for (const ground of GROUND_FAMILIES) expect(effectFor(`step:${ground}`), ground).toBeDefined();
    for (const family of MACHINE_FAMILIES)
      expect(effectFor(`machine:done_${family}`), family).toBeDefined();
  });

  test("the night sky, the festivals and every owed set piece have theirs", () => {
    for (const what of ["moon", "meteor", "aurora"])
      expect(effectFor(`sky:${what}`), what).toBeDefined();
    expect(effectFor("event:festival")).toBeDefined();
    for (const name of SET_PIECES) {
      expect(effectFor(`set:${name}`)?.sprite, name).toBe(`fx.${name}`);
    }
    // The 31 owed since v0.7, Heartcraft's three of v0.9 and the eleven of row 16 (10.4).
    expect(SET_PIECES.length).toBe(45);
  });

  test("no two effects share a hook", () => {
    const hooks = EFFECTS.flatMap((one) => one.on);
    expect(new Set(hooks).size).toBe(hooks.length);
  });
});
