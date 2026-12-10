import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/**
 * Jars and infusion over real messages (docs/28-milestone-v0.7-spec.md, 5.6,
 * D-256). The rules are tested in packages/sim (315 and 318).
 */

const Z = 9;
const ALTAR = { x: 6, y: 4, z: Z };
const JAR_A = { x: 5, y: 2, z: Z };
const JAR_B = { x: 7, y: 2, z: Z };
const one = (item: string, count = 1) => ({ item, count });

async function circleRig() {
  const world = World.of(
    [{ block: "block.grass", from: [0, 0, 8], to: [12, 9, 8] }],
    [
      { def: "te.ritual_altar", at: [6, 4, Z] },
      { def: "te.pedestal", at: [5, 4, Z] },
      { def: "te.pedestal", at: [7, 4, Z] },
      { def: "te.aspect_jar", at: [5, 2, Z] },
      { def: "te.aspect_jar", at: [7, 2, Z] },
    ],
    { hour: 10 },
  );
  const home = world.state.zones["home"];
  if (!home) throw new Error("no home");
  const tileEntities = new Map(home.tileEntities);
  const entity = tileEntities.get(`6,4,${Z}`);
  if (!entity) throw new Error("no altar");
  tileEntities.set(`6,4,${Z}`, {
    ...entity,
    state: { ...entity.state, container: { slots: [one("item.iron_ingot")] } },
  });
  const rig = await Rig.ofGame(
    {
      ...world.state,
      blooms: 3,
      flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
      zones: { ...world.state.zones, home: { ...home, tileEntities } },
    },
    {
      a: {
        at: [6.5, 3.5],
        items: [one("item.phial_craft", 4), one("item.phial_change", 4)],
      },
    },
  );
  return rig;
}

describe("infusion by message (D-256)", () => {
  test("318: jars filled by message are synced and kept, and an infusion takes from them", async () => {
    const rig = await circleRig();
    await rig.allowDevTools();
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "store", ...JAR_A })).toBeUndefined();
    expect(a.send("selectSlot", { slot: 1 })).toBeUndefined();
    expect(a.send("interact", { verb: "store", ...JAR_B })).toBeUndefined();
    rig.run(1);
    const jar = (at: typeof JAR_A) =>
      publicEntity(rig.entity(at.x, at.y, at.z) ?? never()).state.jar;
    expect(jar(JAR_A)).toEqual({ aspect: "aspect.craft", count: 4 });
    expect(jar(JAR_B)).toEqual({ aspect: "aspect.change", count: 4 });

    await rig.restart();
    const back = await rig.join("a");
    expect(jar(JAR_A)).toEqual({ aspect: "aspect.craft", count: 4 });
    // Thaumium waits for its entry of the Field Journal.
    const begin = () => back.send("ritual", { ...ALTAR, ritual: "recipe.ritual_thaumium" });
    expect(begin()).toBe("locked");
    expect(back.send("dev", { do: "kit", kit: "infusion" })).toBeUndefined();
    expect(begin()).toBeUndefined();
    rig.run(1);
    const running = publicEntity(rig.entity(6, 4, Z) ?? never()).state.ritual;
    expect(running).toMatchObject({ recipe: "recipe.ritual_thaumium", instability: 2 });
    expect(jar(JAR_A)).toBeUndefined();
    rig.run(20 * 30);
    expect(rig.entity(6, 4, Z)?.state.container?.slots[0]).toEqual(one("item.thaumium_ingot"));
    for (const event of back.got("event").filter((one) => one.kind === "wobble")) {
      expect(event.data).toMatchObject(ALTAR);
    }
  });
});

function never(): never {
  throw new Error("missing");
}
