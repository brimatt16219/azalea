import { balance } from "@azalea/content";
import { World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";
import { publicEntity } from "./WorldHost";

/** Rituals over real messages (docs/28-milestone-v0.7-spec.md, 6.6, tests 310 and 313). */

const Z = 9;
const ALTAR = { x: 6, y: 4, z: Z };
const one = (item: string, count = 1) => ({ item, count });

async function circleRig() {
  const world = World.of(
    [
      { block: "block.grass", from: [0, 0, 8], to: [12, 9, 8] },
      { block: "block.livingstone", from: [5, 3, 8], to: [7, 5, 8] },
    ],
    [
      { def: "te.ritual_altar", at: [6, 4, Z] },
      { def: "te.pedestal", at: [5, 4, Z] },
      { def: "te.pedestal", at: [7, 4, Z] },
      { def: "te.living_pool", at: [4, 7, Z] },
      { def: "te.living_pool", at: [8, 7, Z] },
    ],
    { hour: 10 },
  );
  const home = world.state.zones["home"];
  if (!home) throw new Error("no home");
  const tileEntities = new Map(home.tileEntities);
  const set = (x: number, y: number, change: object) => {
    const entity = tileEntities.get(`${x},${y},${Z}`);
    if (!entity) throw new Error(`nothing at ${x},${y}`);
    tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  };
  set(6, 4, { container: { slots: [one("item.bloomsteel_ingot")] } });
  set(5, 4, { container: { slots: [one("item.skysilver_ingot")] } });
  set(7, 4, { container: { slots: [one("item.verdant_blend")] } });
  set(4, 7, { store: { stored: balance.nectar.pool.living, rate: 0 } });
  set(8, 7, { store: { stored: balance.nectar.pool.living, rate: 0 } });
  return Rig.ofGame(
    {
      ...world.state,
      blooms: 3,
      flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
      zones: { ...world.state.zones, home: { ...home, tileEntities } },
    },
    { a: { at: [6.5, 2.5] } },
  );
}

describe("a ritual by message (tests 310 and 313)", () => {
  test("313: opening the altar tells its rituals and what each lacks", async () => {
    const rig = await circleRig();
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "open", ...ALTAR })).toBeUndefined();
    rig.run(1);
    const told = a.got("rituals").at(-1);
    expect(
      told?.list.find((one) => one.ritual === "recipe.ritual_verdant_conclave")?.lacks,
    ).toEqual([]);
    expect(told?.list.find((one) => one.ritual === "recipe.ritual_blossoming")?.lacks).toContain(
      "item.bone_meal",
    );
  });

  test("a ritual message with none named asks for the altar's list (D-254)", async () => {
    const rig = await circleRig();
    const a = await rig.join("a");
    expect(a.send("ritual", { ...ALTAR })).toBeUndefined();
    rig.run(1);
    const told = a.got("rituals").at(-1);
    expect(told).toMatchObject(ALTAR);
    expect(
      told?.list.find((one) => one.ritual === "recipe.ritual_verdant_conclave")?.lacks,
    ).toEqual([]);
    expect(rig.entity(6, 4, Z)?.state.ritual).toBeUndefined();
  });

  test("318: with the scrying lens the altar's list carries an infusion's instability (D-258)", async () => {
    const rig = await Rig.ofGame(
      {
        ...World.of(
          [{ block: "block.grass", from: [0, 0, 8], to: [12, 9, 8] }],
          [
            { def: "te.ritual_altar", at: [6, 4, Z] },
            { def: "te.pedestal", at: [5, 4, Z] },
            { def: "te.pedestal", at: [7, 4, Z] },
          ],
          { hour: 10 },
        ).state,
        blooms: 3,
        flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
      },
      {
        a: {
          at: [6.5, 2.5],
          items: [one("item.scrying_lens")],
          more: { research: { points: {}, known: ["research.thaumium"], scanned: [] } },
        },
      },
    );
    const a = await rig.join("a");
    expect(a.send("ritual", { ...ALTAR })).toBeUndefined();
    rig.run(1);
    const thaumium = a
      .got("rituals")
      .at(-1)
      ?.list.find((one) => one.ritual === "recipe.ritual_thaumium");
    expect(thaumium?.instability).toBe(2);
    const blossoming = a
      .got("rituals")
      .at(-1)
      ?.list.find((one) => one.ritual === "recipe.ritual_blossoming");
    expect(blossoming).toBeDefined();
    expect(blossoming).not.toHaveProperty("instability");
  });

  test("310: the Conclave begun by message is synced while it runs, saved, and makes its ingot", async () => {
    const rig = await circleRig();
    const a = await rig.join("a");
    expect(
      a.send("ritual", { ...ALTAR, ritual: "recipe.ritual_verdant_conclave" }),
    ).toBeUndefined();
    rig.run(1);
    const running = publicEntity(rig.entity(6, 4, Z) ?? never()).state.ritual;
    expect(running).toMatchObject({ recipe: "recipe.ritual_verdant_conclave", paused: false });
    await rig.restart();
    await rig.join("a");
    rig.run(20 * 31);
    expect(rig.entity(6, 4, Z)?.state.container?.slots[0]).toEqual(one("item.verdant_ingot"));
  });
});

function never(): never {
  throw new Error("missing");
}
