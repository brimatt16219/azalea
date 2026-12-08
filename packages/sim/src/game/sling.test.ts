import { describe, expect, test } from "vitest";
import { LAWN, World } from "../testing/game";
import type { GameEvent } from "./state";
import { facedWay } from "./sling";

/** The Seed Sling and the Ember Lantern shoot the way the character faces (#168). */

describe("the way a shot goes", () => {
  test("one of the four ways: the larger part of the aim, sideways on a diagonal", () => {
    expect(facedWay({ dx: 0, dy: -1 })).toEqual([0, -1]);
    expect(facedWay({ dx: 0, dy: 1 })).toEqual([0, 1]);
    expect(facedWay({ dx: 1, dy: 0 })).toEqual([1, 0]);
    expect(facedWay({ dx: -1, dy: 0 })).toEqual([-1, 0]);
    expect(facedWay({ dx: 0.7071, dy: 0.7071 })).toEqual([1, 0]);
    expect(facedWay({ dx: -0.7071, dy: -0.7071 })).toEqual([-1, 0]);
    expect(facedWay({ dx: 0.2, dy: -0.9 })).toEqual([0, -1]);
    expect(facedWay({ dx: 0, dy: 0 })).toEqual([0, 1]);
  });

  const shot = (dx: -1 | 0 | 1, dy: -1 | 0 | 1, item: string) => {
    const world = World.of([LAWN], []);
    world.join("ada", 3.5, 2.5, [{ item, count: 1 }]);
    world.act("ada", { type: "move", input: { dx, dy, leap: false, dtMs: 50 } });
    world.events = [];
    expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    const slung = world.events.find(
      (one): one is Extract<GameEvent, { type: "slung" }> => one.type === "slung",
    );
    if (!slung) throw new Error("nothing flew");
    return [Math.sign(Math.round(slung.tx - slung.x)), Math.sign(Math.round(slung.ty - slung.y))];
  };

  for (const item of ["item.seed_sling", "item.ember_lantern"]) {
    test(`${item} after walking each way, and diagonally`, () => {
      expect(shot(0, -1, item)).toEqual([0, -1]);
      expect(shot(0, 1, item)).toEqual([0, 1]);
      expect(shot(1, 0, item)).toEqual([1, 0]);
      expect(shot(-1, 0, item)).toEqual([-1, 0]);
      expect(shot(1, 1, item)).toEqual([1, 0]);
      expect(shot(-1, -1, item)).toEqual([-1, 0]);
    });
  }
});
