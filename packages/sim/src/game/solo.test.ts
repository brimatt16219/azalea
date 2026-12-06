import { describe, expect, test } from "vitest";
import { World } from "../testing/game";
import { ROOTS, STONE, rootsAndStone } from "../testing/solo";

describe("a scripted solo run (v0.2 spec, build order 17)", () => {
  test("one player on the starter island finishes Roots and Stone with only what the island gives", () => {
    const world = World.starter({ seed: 5 });
    const me = rootsAndStone(world);
    // The two chapters and nothing else, every reward claimed, in well under a week:
    // about 100 minutes of play on this seed.
    expect(Object.keys(world.state.quests).sort()).toEqual([...ROOTS, ...STONE].sort());
    expect(me.actions["claimQuest"]).toBe(ROOTS.length + STONE.length);
    expect(world.state.clock.day).toBeLessThanOrEqual(7);
  }, 60_000);
});
