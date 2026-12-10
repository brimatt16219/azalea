import { balance } from "@azalea/content";
import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Canopy's first bud over real messages (docs/28-milestone-v0.7-spec.md,
 * 6.10, acceptance 332, D-270): everyone hears it open at dawn, and a
 * restart keeps it in the welcome.
 */
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const CAPSTONES = [
  "quest.canopy.heart_of_the_storm",
  "quest.canopy.the_ore_line",
  "quest.canopy.the_verdant_conclave",
  "quest.canopy.the_thaum_core",
];

describe("Canopy's first bud over messages (332)", () => {
  test("it opens at dawn for everyone, and the welcome carries it after a restart", async () => {
    const world = World.starter();
    world.state = {
      ...world.state,
      blooms: 3,
      flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
      quests: Object.fromEntries(CAPSTONES.map((id) => [id, { doneOnDay: 1 }])),
    };
    world.step({ type: "setClock", day: 1, tickOfDay: DAY - 4 });
    const rig = await Rig.ofGame(world.state, { a: { at: [2.5, 4.5] }, b: { at: [3.5, 4.5] } });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome").slice(-1)[0]?.buds).toBe(0);
    await rig.runSaving(10);
    for (const client of [a, b]) {
      expect(client.got("event").filter((one) => one.kind === "bud")).toEqual([
        { kind: "bud", data: { count: 1 } },
      ]);
    }
    await rig.restart();
    const again = await rig.join("a");
    expect(again.got("welcome").slice(-1)[0]?.buds).toBe(1);
  });

  test("the bud preset closes the four chapters and opens the bud at its dawn", async () => {
    const rig = await Rig.starter({ ada: { at: [2.5, 4.5] } });
    await rig.allowDevTools();
    const ada = await rig.join("ada");
    expect(ada.send("dev", { do: "kit", kit: "bud" })).toBeUndefined();
    rig.run(2);
    expect(rig.host.state.buds).toBe(1);
    expect(ada.got("event").filter((one) => one.kind === "bud")).toHaveLength(1);
  });
});
