import { describe, expect, test } from "vitest";
import { LAWN } from "@azalea/sim/testing";
import { Rig } from "./testing/rig";

/**
 * The Phial Sling over messages (docs/28-milestone-v0.7-spec.md, 5.10 and
 * 6.10, D-266): a loaded sling is saved with what it holds, and a shot at
 * home goes to everyone in the zone as a `slung` with its aspect.
 */

const FARM = { block: "block.farmland", from: [4, 2, 8], to: [5, 3, 8] } as const;

describe("the Phial Sling (5.10)", () => {
  test("a shot at home: the flight with its aspect to everyone there, the farmland wet, a phial spent", async () => {
    const rig = await Rig.of([LAWN, FARM], [], {
      ada: {
        at: [0.5, 2.5],
        items: [
          { item: "item.phial_sling", count: 1, inst: { loaded: "aspect.water" } },
          { item: "item.phial_water", count: 2 },
        ],
      },
      bo: { at: [1.5, 4.5] },
    });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    // Ada walks east a step, so she faces the field.
    ada.walk(1, 0, 1);
    rig.transport.clear();
    expect(ada.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(bo.got("slung")).toEqual([
      expect.objectContaining({
        profileId: "ada",
        tool: "phial",
        aspect: "aspect.water",
        hit: "watered",
      }),
    ]);
    rig.run(1);
    expect(rig.block(4, 2, 8)).toBe("block.farmland_wet");
    expect(ada.has("item.phial_water")).toBe(1);
  });

  test("a shot of Light at home: the lamp it leaves goes to everyone there as a piece (D-268)", async () => {
    const rig = await Rig.of([LAWN], [], {
      ada: {
        at: [0.5, 2.5],
        items: [
          { item: "item.phial_sling", count: 1, inst: { loaded: "aspect.light" } },
          { item: "item.phial_light", count: 1 },
        ],
      },
      bo: { at: [1.5, 4.5] },
    });
    const ada = await rig.join("ada");
    const bo = await rig.join("bo");
    bo.send("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: 0 }] });
    ada.walk(1, 0, 1);
    rig.transport.clear();
    expect(ada.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(bo.got("slung")).toEqual([
      expect.objectContaining({ tool: "phial", aspect: "aspect.light", hit: "lamp" }),
    ]);
    rig.run(1);
    const lamps = bo
      .got("tileEntityDelta")
      .flatMap((one) => one.changes)
      .filter((one) => "def" in one && one.def === "te.phial_lamp");
    expect(lamps).toHaveLength(1);
    expect(ada.has("item.phial_light")).toBe(0);
  });

  test("what a sling is loaded with survives a restart", async () => {
    const rig = await Rig.of([LAWN], [], {
      ada: {
        at: [1.5, 1.5],
        items: [{ item: "item.phial_sling", count: 1, inst: { loaded: "aspect.air" } }],
      },
    });
    await rig.join("ada");
    await rig.runSaving(5);
    await rig.restart();
    await rig.join("ada");
    expect(rig.host.state.players.get("ada")?.inventory[0]?.inst).toEqual({ loaded: "aspect.air" });
  });
});
