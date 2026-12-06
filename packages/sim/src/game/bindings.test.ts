import { describe, expect, test } from "vitest";
import { LAWN, World } from "../testing/game";

/** Remapped controls (docs/24-milestone-v0.3-spec.md, 12): kept with the character. */
describe("bindings", () => {
  test("a new character has none, and each set replaces the last whole", () => {
    const world = World.of([LAWN], [], { seed: 5 });
    world.join("a", 1.5, 1.5, []);
    expect(world.player("a").bindings).toEqual({});

    expect(world.act("a", { type: "setBindings", bindings: { "key.openBag": "KeyB" } })).toBe(
      undefined,
    );
    expect(world.player("a").bindings).toEqual({ "key.openBag": "KeyB" });

    world.act("a", { type: "setBindings", bindings: { "pad.leap": "b1" } });
    expect(world.player("a").bindings).toEqual({ "pad.leap": "b1" });
  });
});
