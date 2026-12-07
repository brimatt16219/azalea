import { balance } from "@azalea/content";
import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * The second Blooming over real messages (docs/25-milestone-v0.4-spec.md,
 * call 35, acceptance 192, D-143): home grows for everyone, and the save
 * keeps its new bounds.
 */
const AZALEA = { x: 2, y: 3, z: 9 } as const;
const GROWN = { minX: -34, minY: -34, maxX: 37, maxY: 37 };

describe("the second Blooming over messages (192)", () => {
  test("everyone hears home grow, plots move in the grid, and a restart keeps it", async () => {
    const world = World.starter();
    world.state = {
      ...world.state,
      blooms: 1,
      flags: { "bloom.1": true },
      plots: { "2,1": { raised: true, feature: "plot.grove" } },
    };
    const rig = await Rig.ofGame(world.state, { a: { at: [2.5, 4.5] } });
    const a = await rig.join("a");
    rig.host.finishQuests(["quest.hearth.ready_to_bloom"]);
    rig.run(2);
    expect(a.send("interact", { verb: "bloom", ...AZALEA })).toBeUndefined();
    await rig.runSaving(Math.ceil(balance.bloom.ritualSec * 20) + 5);
    expect(a.got("zoneGrew")).toEqual([{ zoneId: "home", bounds: GROWN, shift: [1, 1] }]);
    await rig.restart();
    const again = await rig.join("a");
    const welcome = again.got("welcome").slice(-1)[0];
    expect(welcome?.bounds).toEqual(GROWN);
    expect(welcome?.plots).toContainEqual(expect.objectContaining({ px: 3, py: 2 }));
  });
});
