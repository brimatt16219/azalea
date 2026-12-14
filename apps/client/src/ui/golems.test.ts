import { describe, expect, test } from "vitest";
import {
  FIRST_STEP,
  addStep,
  bodyTakes,
  familiarRows,
  familiarSees,
  golemAt,
  levelOf,
  partsIn,
  setStep,
  stepOfKind,
  wayTo,
} from "./golems";

/** The golem bench, program card and familiar helpers (v0.9, 11.1, D-365). */
describe("golem and familiar screens", () => {
  test("a bench's golem is the one living there", () => {
    const golem = { id: "golem.1", bench: { x: 1, y: 2, z: 9 } } as never;
    expect(golemAt([golem], { x: 1, y: 2, z: 9 })).toBe(golem);
    expect(golemAt([golem], { x: 2, y: 2, z: 9 })).toBeUndefined();
  });

  test("bodies and cores are found in the bag, and a body takes only its jobs", () => {
    const { bodies, cores } = partsIn([
      { item: "item.golem_body_clay", count: 1 },
      null,
      { item: "item.golem_core_harvest_nectar", count: 1 },
      { item: "item.dirt", count: 4 },
    ]);
    expect(bodies).toEqual([{ slot: 0, item: "item.golem_body_clay" }]);
    expect(cores).toEqual([{ slot: 2, item: "item.golem_core_harvest_nectar" }]);
    expect(bodyTakes("item.golem_body_clay", "item.golem_core_harvest_nectar")).toBe(true);
    expect(bodyTakes("item.golem_body_clay", "item.golem_core_guard_nectar")).toBe(false);
  });

  test("a golem's level follows its steps", () => {
    expect([levelOf(0), levelOf(100), levelOf(399), levelOf(400)]).toEqual([1, 2, 2, 3]);
  });

  test("a program holds six steps at most, and a step keeps its condition when its kind changes", () => {
    let steps = [FIRST_STEP];
    for (let i = 0; i < 8; i++) steps = addStep(steps, FIRST_STEP);
    expect(steps).toHaveLength(6);
    const kept = stepOfKind("wait", { op: "job", if: { kind: "signal" } }, "item.dirt");
    expect(kept).toEqual({ op: "wait", sec: 10, if: { kind: "signal" } });
    expect(setStep(steps, 0, null)).toHaveLength(5);
  });

  test("familiars list with the one beside us, and say what they show", () => {
    const rows = familiarRows(
      ["familiar.owl", "familiar.nope", "familiar.puffbun"],
      "familiar.owl",
    );
    expect(rows.map((row) => [row.id, row.active])).toEqual([
      ["familiar.owl", true],
      ["familiar.puffbun", false],
    ]);
    expect(familiarSees("familiar.owl", "mapSight")).toBe(true);
    expect(familiarSees("familiar.scarab", "mapSight")).toBe(false);
    expect(familiarSees(null, "mapSight")).toBe(false);
  });

  test("a found spot lies one of eight ways, in whole tiles", () => {
    expect(wayTo({ x: 0, y: 0 }, { x: 0, y: -5 })).toEqual({ way: "n", tiles: 5 });
    expect(wayTo({ x: 0, y: 0 }, { x: 3, y: 3 })).toEqual({ way: "se", tiles: 4 });
    expect(wayTo({ x: 0, y: 0 }, { x: -2, y: 0 })).toEqual({ way: "w", tiles: 2 });
  });
});
