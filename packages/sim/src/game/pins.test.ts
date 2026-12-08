import { balance, HOME_ZONE } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World } from "../testing/game";

/** Pins on the minimap and atlas (docs/27-milestone-v0.6-spec.md, call 44, test 257). */

const add = (shared: boolean, label = "Berries", x = 1, y = 1) =>
  ({
    type: "pin",
    op: { kind: "add", shared, zone: HOME_ZONE, x, y, icon: 3, label },
  }) as const;

describe("pins (test 257)", () => {
  test("a shared pin is the world's, a personal pin only its owner's", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5).join("b", 2.5, 1.5);
    expect(world.act("a", add(true, "Mill"))).toBeUndefined();
    expect(world.act("a", add(false, "My stash"))).toBeUndefined();
    expect(world.state.pins).toEqual([
      { id: "s1", zone: HOME_ZONE, x: 1, y: 1, icon: 3, label: "Mill", by: "a" },
    ]);
    expect(world.player("a").mapPins.map((one) => one.label)).toEqual(["My stash"]);
    expect(world.player("b").mapPins).toEqual([]);
    // Anyone may rename or take off a shared pin; only its owner sees a personal one.
    expect(
      world.act("b", { type: "pin", op: { kind: "edit", id: "s1", icon: 0, label: "Old mill" } }),
    ).toBeUndefined();
    expect(world.state.pins[0]).toMatchObject({ icon: 0, label: "Old mill", by: "a" });
    expect(world.act("b", { type: "pin", op: { kind: "remove", id: "m1" } })).toBe("wrong_target");
    expect(world.act("b", { type: "pin", op: { kind: "remove", id: "s1" } })).toBeUndefined();
    expect(world.state.pins).toEqual([]);
    expect(world.act("a", { type: "pin", op: { kind: "remove", id: "m1" } })).toBeUndefined();
    expect(world.player("a").mapPins).toEqual([]);
  });

  test("both limits refuse with pin_limit", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    for (let i = 0; i < balance.pins.mine; i++) expect(world.act("a", add(false))).toBeUndefined();
    expect(world.act("a", add(false))).toBe("pin_limit");
    for (let i = 0; i < balance.pins.shared; i++) expect(world.act("a", add(true))).toBeUndefined();
    expect(world.act("a", add(true))).toBe("pin_limit");
    // Ids stay unique after one is taken off.
    world.act("a", { type: "pin", op: { kind: "remove", id: "m2" } });
    expect(world.act("a", add(false))).toBeUndefined();
    const ids = world.player("a").mapPins.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("a label is cut to its length and filtered; an icon or a cell off the zone is refused", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    expect(world.act("a", add(false, "x".repeat(40)))).toBeUndefined();
    expect(world.player("a").mapPins[0]?.label).toHaveLength(balance.pins.label);
    expect(world.act("a", add(false, "shit spot"))).toBeUndefined();
    expect(world.player("a").mapPins[1]?.label).toBe("**** spot");
    expect(
      world.act("a", { type: "pin", op: { ...add(false).op, icon: balance.pins.icons } }),
    ).toBe("wrong_target");
    expect(world.act("a", add(false, "far", 5000, 1))).toBe("out_of_bounds");
  });
});
