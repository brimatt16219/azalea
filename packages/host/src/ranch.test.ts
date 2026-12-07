import { balance } from "@azalea/content";
import { BIG_LAWN, house, World } from "@azalea/sim/testing";
import type { ItemStack } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Barn animals over real messages (docs/25-milestone-v0.4-spec.md, 5.9 and
 * 6.11): a basket set down in a barn, the animal everyone in the zone sees,
 * petting it for its product, and the animal kept across a restart. The
 * rules are tested in packages/sim.
 */
const Z = 9;
const FEEDER = [10, 1, Z] as const;
const TROUGH = [7, 3, Z] as const;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;

async function barn() {
  const built = house({ without: ["stool", "torch"] });
  const entities = [
    ...built.entities.filter((one) => one.def !== "te.bed"),
    { def: "te.feeder", at: FEEDER },
    { def: "te.trough", at: TROUGH },
  ];
  const world = World.of([BIG_LAWN, ...built.boxes], entities, { hour: 12 });
  const game = world.state;
  const home = game.zones["home"];
  if (!home) throw new Error("no home zone");
  const tileEntities = new Map(home.tileEntities);
  const feeder = tileEntities.get(FEEDER.join(","));
  const trough = tileEntities.get(TROUGH.join(","));
  if (!feeder || !trough) throw new Error("no barn pieces");
  const slots: (ItemStack | null)[] = Array<ItemStack | null>(balance.animals.feederSlots).fill(
    null,
  );
  slots[0] = { item: "item.hay", count: 9 };
  tileEntities.set(FEEDER.join(","), {
    ...feeder,
    state: { ...feeder.state, container: { slots } },
  });
  tileEntities.set(TROUGH.join(","), {
    ...trough,
    state: { ...trough.state, tank: { fluid: "fluid.water", mb: 2000 } },
  });
  return Rig.ofGame(
    {
      ...game,
      blooms: 2,
      flags: { "bloom.1": true, "bloom.2": true },
      zones: { ...game.zones, home: { ...home, tileEntities } },
    },
    { a: { at: [9.5, 2.5], items: [{ item: "item.clucker_basket", count: 1 }] } },
  );
}

describe("barn animals over messages", () => {
  test("a basket set down in a barn is an animal everyone sees, kept across a restart", async () => {
    const rig = await barn();
    const a = await rig.join("a");
    expect(a.send("place", { slot: 0, x: 8, y: 2, z: Z })).toBeUndefined();
    rig.run(2);
    const seen = [...rig.transport.view.animals.values()];
    expect(seen).toEqual([
      expect.objectContaining({
        zoneId: "home",
        def: "animal.clucker",
        asleep: false,
        ready: false,
      }),
    ]);
    await rig.restart();
    await rig.join("a");
    rig.run(2);
    expect([...rig.transport.view.animals.values()]).toHaveLength(1);
  });

  test("fed at dawn, an egg the next morning, picked up by petting", async () => {
    const rig = await barn();
    const a = await rig.join("a");
    a.send("place", { slot: 0, x: 8, y: 2, z: Z });
    const id = Object.keys(rig.host.state.animals)[0] ?? "";
    // Two mornings: breakfast from the feeder, then the egg.
    for (let morning = 0; morning < 2; morning++) {
      rig.patchGame((game) => ({ ...game, clock: { ...game.clock, tickOfDay: DAY - 1 } }));
      rig.run(1);
    }
    rig.patchGame((game) => {
      const animal = game.animals[id];
      if (!animal) return game;
      // Keep it beside the player, where a hand reaches.
      return {
        ...game,
        animals: { [id]: { ...animal, pos: { x: 8.5, y: 2.5, h: 2 * Z }, moveAt: 1e9 } },
      };
    });
    rig.run(2);
    expect(rig.transport.view.animals.get(id)?.ready).toBe(true);
    expect(a.send("interact", { verb: "pet", x: 8, y: 2, z: Z })).toBeUndefined();
    expect(a.has("item.egg")).toBe(1);
    rig.run(2);
    expect(rig.transport.view.animals.get(id)?.ready).toBe(false);
  });
});
