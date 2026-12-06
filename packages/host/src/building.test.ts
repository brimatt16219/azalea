import { balance } from "@azalea/content";
import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Start } from "./testing/rig";

/**
 * Build mode through real messages (docs/24-milestone-v0.3-spec.md, 6.12, 7
 * and 8): acceptance tests 137 and 138. The rules themselves are tested in
 * packages/sim. The lawn is grass at layer 8, so strokes lie on layer 9.
 */
const PLANKS = "item.heartwood_planks";
const PLANK_BLOCK = "block.heartwood_planks";
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };

async function lawn(players: Record<string, Start>) {
  const world = World.of([LAWN], []);
  const rig = await Rig.ofGame(world.state, players);
  return rig;
}

const stroke = (from: [number, number, number], to: [number, number, number], shape = "line") => ({
  from: { x: from[0], y: from[1], z: from[2] },
  to: { x: to[0], y: to[1], z: to[2] },
  shape,
  slot: 0,
});

describe("buildLine over messages (test 137)", () => {
  test("a line and a rectangle are placed, as many as held, with what was skipped", async () => {
    const rig = await lawn({ a: { at: [1.5, 1.5], items: stacks(PLANKS, 9) } });
    const a = await rig.join("a");
    a.send("requestChunks", HOME_CHUNK);
    expect(a.send("buildLine", stroke([2, 3, 9], [5, 3, 9]))).toBeUndefined();
    for (let x = 2; x <= 5; x++) expect(rig.block(x, 3, 9)).toBe(PLANK_BLOCK);
    expect(a.got("event").at(-1)).toEqual({ kind: "built", data: { placed: 4, skipped: [] } });

    // Six cells, one of them under the player, and five planks left: the stroke says what it skipped.
    expect(a.send("buildLine", stroke([1, 1, 9], [3, 2, 9], "rect"))).toBeUndefined();
    expect(a.got("event").at(-1)).toEqual({
      kind: "built",
      data: { placed: 5, skipped: [{ x: 1, y: 1, z: 9, reason: "blocked" }] },
    });
    expect(a.has(PLANKS)).toBe(0);
  });

  test("a stroke out of the zone, across layers, or of something that places nothing is refused", async () => {
    const rig = await lawn({ a: { at: [1.5, 1.5], items: [...stacks("item.twig", 3)] } });
    const a = await rig.join("a");
    expect(a.send("buildLine", stroke([2, 3, 9], [3, 3, 9]))).toBe("wrong_target");
    expect(a.send("buildLine", { ...stroke([2, 3, 9], [3, 3, 9]), shape: "circle" })).toBe(
      "bad_message",
    );
  });

  test("reach counts from where the player walked in the last ticks", async () => {
    const rig = await lawn({ a: { at: [0.5, 3.5], items: stacks(PLANKS, 4) } });
    const a = await rig.join("a");
    // Walk east and come back: the far cells were in reach a moment ago.
    a.walk(1, 0, 10);
    a.walk(-1, 0, 10);
    rig.run(2);
    expect(a.player.body.x).toBeLessThan(2);
    expect(rig.host.state.tick).toBeGreaterThan(0);
    expect(a.send("buildLine", stroke([5, 0, 9], [6, 0, 9]))).toBeUndefined();
    expect(rig.block(6, 0, 9)).toBe(PLANK_BLOCK);

    // Long after, the trail has moved on.
    rig.run(balance.buildMode.reachTrailTicks + 2);
    expect(a.send("buildLine", stroke([5, 2, 9], [6, 2, 9]))).toBe("too_far");
  });
});

describe("undoPlace over messages (test 138)", () => {
  test("undo takes back only the player's own last placements, while the cell still holds them", async () => {
    const rig = await lawn({
      a: { at: [1.5, 1.5], items: stacks(PLANKS, 5) },
      b: { at: [2.5, 3.5], items: stacks(PLANKS, 5) },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("place", { slot: 0, x: 3, y: 2, z: 9 });
    a.send("buildLine", stroke([4, 2, 9], [5, 2, 9]));
    b.send("place", { slot: 0, x: 2, y: 2, z: 9 });
    rig.run();

    expect(a.send("undoPlace")).toBeUndefined();
    expect(rig.block(5, 2, 9)).toBeUndefined();
    expect(rig.block(2, 2, 9)).toBe(PLANK_BLOCK);
    expect(a.has(PLANKS)).toBe(3);

    // b breaks a's plank at (4, 2) and puts their own there: a cannot take it.
    b.send("breakStart", { x: 4, y: 2, z: 9 });
    rig.runUntil(() => rig.block(4, 2, 9) === undefined);
    b.send("place", { slot: 0, x: 4, y: 2, z: 9 });
    rig.run();
    expect(a.send("undoPlace")).toBeUndefined();
    expect(rig.block(3, 2, 9)).toBeUndefined();
    expect(rig.block(4, 2, 9)).toBe(PLANK_BLOCK);
    expect(a.send("undoPlace")).toBe("nothing_to_undo");

    // The list is of the moment: it is never saved.
    expect(b.send("undoPlace")).toBeUndefined();
    b.send("place", { slot: 0, x: 2, y: 3, z: 9 });
    a.leave();
    b.leave();
    await rig.restart();
    const back = await rig.join("b");
    expect(back.player.placed).toEqual([]);
    expect(back.send("undoPlace")).toBe("nothing_to_undo");
  });

  test("place takes the facing build mode turned it to", async () => {
    const rig = await lawn({ a: { at: [1.5, 1.5], items: stacks("item.plank_stairs", 2) } });
    const a = await rig.join("a");
    expect(a.send("place", { slot: 0, x: 3, y: 2, z: 9, facing: "e" })).toBeUndefined();
    expect(rig.block(3, 2, 9)).toMatch(/plank_stairs.*e|e.*plank_stairs/);
  });
});
