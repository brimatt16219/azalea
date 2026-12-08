import type { GameState } from "@azalea/sim";
import { LAWN, World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * v0.5 stage B through real messages (docs/26-milestone-v0.5-spec.md, 6.3 and
 * 7.1): glue and a pull, what friends see of a move, and a move held up too
 * long. The rules themselves are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const GLUE = { item: "item.glue", count: 1 };

/** A crank, a piston facing east, a handle, and planks in front of the piston. */
function works(): GameState {
  const world = World.of(
    [LAWN, { block: "block.heartwood_planks", from: [2, 2, 9], to: [2, 2, 9] }],
    [
      { def: "te.hand_crank", at: [1, 1, 9] },
      { def: "te.piston", at: [1, 2, 9] },
      { def: "te.handle", at: [1, 3, 9] },
    ],
    { hour: 8 },
  );
  const tileEntities = new Map(world.zone.tileEntities);
  const piston = tileEntities.get("1,2,9");
  if (!piston) throw new Error("no piston");
  tileEntities.set("1,2,9", { ...piston, state: { ...piston.state, facing: "e" } });
  return {
    ...world.state,
    blooms: 2,
    flags: { "bloom.1": true, "bloom.2": true },
    zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
  };
}

describe("Contraptions on the wire (6.3, 7.1)", () => {
  test("glue and a pull: friends see the glue and the move, and the planks land", async () => {
    const rig = await Rig.ofGame(works(), {
      a: { at: [3.5, 0.5], items: [GLUE] },
      b: { at: [4.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", HOME_CHUNK);

    expect(a.send("interact", { verb: "glue", x: 2, y: 2, z: 9 })).toBeUndefined();
    expect(a.send("interact", { verb: "work", x: 1, y: 1, z: 9 })).toBeUndefined();
    expect(a.send("interact", { verb: "pull", x: 1, y: 3, z: 9 })).toBeUndefined();
    const seen = b.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen).toContainEqual(
      expect.objectContaining({
        def: "te.piston",
        state: expect.objectContaining({
          contraption: expect.objectContaining({
            glued: [{ x: 2, y: 2, z: 9 }],
            moving: expect.objectContaining({
              dx: 1,
              cells: [{ x: 2, y: 2, z: 9, block: "block.heartwood_planks", entity: null }],
            }),
          }),
        }),
      }),
    );
    rig.run(20);
    expect(rig.block(3, 2, 9)).toBe("block.heartwood_planks");
    expect(rig.entity(1, 2, 9)?.state.contraption).toEqual({
      glued: [{ x: 3, y: 2, z: 9 }],
      out: 1,
    });

    // Kept through a restart, out where it went.
    await rig.restart();
    await rig.join("a");
    expect(rig.entity(1, 2, 9)?.state.contraption?.out).toBe(1);
  });

  test("a friend standing in the way holds the move up, and the puller is told it was refused", async () => {
    const rig = await Rig.ofGame(works(), {
      a: { at: [3.5, 0.5], items: [GLUE] },
      c: { at: [3.5, 2.5] },
    });
    const a = await rig.join("a");
    await rig.join("c");
    a.send("interact", { verb: "glue", x: 2, y: 2, z: 9 });
    a.send("interact", { verb: "work", x: 1, y: 1, z: 9 });
    expect(a.send("interact", { verb: "pull", x: 1, y: 3, z: 9 })).toBeUndefined();
    rig.run(70);
    expect(a.got("reject").map((reject) => reject.reason)).toContain("blocked");
    expect(rig.block(2, 2, 9)).toBe("block.heartwood_planks");
  });
});
