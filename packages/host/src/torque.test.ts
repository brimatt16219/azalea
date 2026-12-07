import type { GameState } from "@azalea/sim";
import { LAWN, World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * v0.5 stage A through real messages (docs/26-milestone-v0.5-spec.md, 7.2
 * and 7.3): what players are told of Torque pieces, the wind and a weather
 * vane's forecast. The rules themselves are tested in packages/sim.
 */
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const one = (item: string, count = 1) => ({ item, count });

/** A crank beside a belt facing east, with dirt on the belt. */
function works(): GameState {
  const world = World.of(
    [LAWN],
    [
      { def: "te.hand_crank", at: [1, 1, 9] },
      { def: "te.belt", at: [1, 2, 9] },
      { def: "te.belt", at: [2, 2, 9] },
    ],
    { hour: 8 },
  );
  const tileEntities = new Map(world.zone.tileEntities);
  for (const x of [1, 2]) {
    const belt = tileEntities.get(`${x},2,9`);
    if (!belt) throw new Error("no belt");
    const items = x === 1 ? [one("item.dirt", 3)] : [];
    tileEntities.set(`${x},2,9`, {
      ...belt,
      state: { ...belt.state, facing: "e", belt: { items } },
    });
  }
  return {
    ...world.state,
    blooms: 2,
    flags: { "bloom.1": true, "bloom.2": true },
    zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
  };
}

describe("Torque on the wire (7.2, 7.3)", () => {
  test("everyone sees a belt's way, its share and what rides it, and a turned crank sets it going", async () => {
    const rig = await Rig.ofGame(works(), {
      a: { at: [2.5, 3.5] },
      b: { at: [3.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", HOME_CHUNK);
    const first = b.got("chunk")[0]?.tileEntities.find((one) => one.x === 1 && one.y === 2);
    expect(first?.state).toMatchObject({ facing: "e", belt: { items: [one("item.dirt", 3)] } });

    expect(a.send("interact", { verb: "work", x: 1, y: 1, z: 9 })).toBeUndefined();
    const seen = b.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen).toContainEqual(
      expect.objectContaining({
        def: "te.belt",
        x: 1,
        y: 2,
        state: expect.objectContaining({ torque: { share: 1 } }),
      }),
    );
    // The dirt moves on to the next belt within a second.
    rig.run(20);
    expect(rig.entity(2, 2, 9)?.state.belt?.items).toEqual([one("item.dirt", 3)]);
  });

  test("the wind and a weather vane's forecast are shared state, and kept through a restart", async () => {
    const rig = await Rig.of(
      [LAWN],
      [],
      { a: { at: [2.5, 2.5], items: [one("item.weather_vane")] } },
      { hour: 8 },
    );
    const a = await rig.join("a");
    rig.run(1);
    expect(["calm", "breeze", "windy", "gale"]).toContain(rig.transport.view.wind);
    expect(rig.transport.view.forecast).toBe("");

    expect(a.send("place", { slot: 0, x: 1, y: 1, z: 9 })).toBeUndefined();
    rig.run(1);
    const days = rig.transport.view.forecast.split(",");
    expect(days).toHaveLength(3);
    for (const day of days) expect(day).toMatch(/^weather\.[a-z]+:(calm|breeze|windy|gale)$/);

    const told = rig.transport.view.forecast;
    await rig.restart();
    await rig.join("a");
    rig.run(1);
    expect(rig.transport.view.forecast).toBe(told);
  });
});
