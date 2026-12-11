import { balance, riteDef } from "@azalea/content";
import { World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Heartcraft through real messages (docs/30-milestone-v0.9-spec.md, 5.2 and
 * 8): acceptance 378, taps and the totem fill through banked time. The rules
 * are tested in packages/sim.
 */
const HOUR = balance.time.ticksPerHour;
const v = balance.vitality;
const GROUND = { block: "block.grass", from: [0, 0, 8], to: [12, 8, 8] } as const;
const LOG = { block: "block.heartwood_log", from: [2, 2, 9], to: [2, 2, 10] } as const;
const TAP = { x: 3, y: 2, z: 9 };
const FONT = { x: 8, y: 4, z: 9 };
const TOTEM = { x: 9, y: 4, z: 9 };

function island() {
  const world = World.of(
    [GROUND, LOG],
    [
      { def: "te.sap_tap", at: [TAP.x, TAP.y, TAP.z] },
      { def: "te.vitality_font", at: [FONT.x, FONT.y, FONT.z] },
      { def: "te.hearth_totem", at: [TOTEM.x, TOTEM.y, TOTEM.z] },
    ],
  );
  // Two happy cluckers near the totem.
  const animal = (id: string, x: number) => ({
    id,
    def: "animal.clucker",
    zoneId: "home",
    barn: { x: 10, y: 6, z: 9 },
    pos: { x, y: 6.5, h: 18 },
    affection: 100,
    fedDay: 0,
    pettedDay: 0,
    madeDay: 0,
    ready: null,
    moveAt: 1e9,
    out: null,
  });
  return {
    ...world.state,
    animals: { c1: animal("c1", 9.5), c2: animal("c2", 10.5) },
  };
}

describe("taps and the totem (5.2, acceptance 378)", () => {
  test("they fill hour by hour, and through banked time while the world is empty", async () => {
    const rig = await Rig.ofGame(island(), { a: { at: [5.5, 5.5] } });
    const a = await rig.join("a");
    rig.run(HOUR);
    const sap = () => rig.entity(TAP.x, TAP.y, TAP.z)?.state.tank?.mb ?? 0;
    const vt = () => rig.entity(FONT.x, FONT.y, FONT.z)?.state.font?.vt ?? 0;
    const hours = () => Math.floor(rig.host.tick / HOUR);
    expect(sap()).toBe(v.tap * hours());
    expect(vt()).toBe(2 * v.totem * hours());

    a.leave();
    await rig.host.settled();
    rig.wait(balance.bankedTime.baseCapSec);
    await rig.join("a");
    // An hour or more passed while nobody was here, and every one of them counted.
    expect(hours()).toBeGreaterThan(1);
    expect(sap()).toBe(Math.min(v.tapMax, v.tap * hours()));
    expect(vt()).toBe(2 * v.totem * hours());
  });

  test("a heart given with the thorn message tells its giver, and the Font syncs its Vitality", async () => {
    const rig = await Rig.ofGame(island(), {
      a: { at: [FONT.x - 1.5, FONT.y + 0.5], items: stacks("item.thorn_charm") },
    });
    const a = await rig.join("a");
    expect(a.got("vitality").at(-1)).toEqual({ stored: 0, cap: 0, heartsGiven: 0 });
    expect(a.send("thorn", FONT)).toBeUndefined();
    rig.run(1);
    expect(a.got("vitality").at(-1)).toEqual({ stored: 0, cap: 0, heartsGiven: 1 });
    expect(rig.entity(FONT.x, FONT.y, FONT.z)?.state.font?.vt).toBe(v.heart);
  });

  test("a charm put in the pouch is told to its character, saved, and comes back off", async () => {
    const rig = await Rig.ofGame(island(), {
      a: {
        at: [5.5, 5.5],
        items: [...stacks("item.charm_pouch"), ...stacks("item.charm_swiftness")],
      },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    rig.run(1);
    expect(a.got("charms").at(-1)).toEqual({
      slots: [null, null, null, null],
      on: [false, false, false, false],
    });
    expect(a.send("charm", { op: "put", slot: 2, from: 1 })).toBeUndefined();
    rig.run(1);
    expect(a.got("charms").at(-1)?.slots[2]?.item).toBe("item.charm_swiftness");
    a.leave();
    await rig.host.settled();
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("charms").at(-1)?.slots[2]?.item).toBe("item.charm_swiftness");
    expect(back.got("charms").at(-1)?.on).toEqual([false, false, false, false]);
  });

  test("a rite begun at a Master Stone is told to everyone, and saved", async () => {
    const def = riteDef("rite.deep_well");
    if (!def) throw new Error("no rite");
    const at = { x: 6, y: 2, z: 9 };
    const stones = def.stones.map((one) => {
      const cell = [at.x + one.dx, at.y + one.dy, 9] as const;
      return { block: `block.ritual_stone_${one.stone}`, from: cell, to: cell };
    });
    const world = World.of(
      [{ block: "block.grass", from: [0, 0, 8], to: [12, 8, 8] }, ...stones],
      [{ def: "te.master_stone", at: [at.x, at.y, at.z] }],
    );
    const rig = await Rig.ofGame(world.state, {
      a: {
        at: [at.x - 0.5, at.y + 1.5],
        items: stacks("item.activation_crystal"),
        more: { vitality: { stored: def.start, orb: 1 } },
      },
      b: { at: [2.5, 6.5] },
    });
    const back = await rig.join("a");
    const b = await rig.join("b");
    expect(back.send("rite", { ...at, start: true })).toBeUndefined();
    rig.run(1);
    expect(b.got("rites").at(-1)?.list).toEqual([
      { zoneId: "home", ...at, rite: "rite.deep_well", by: "a", paused: false },
    ]);
    back.leave();
    await rig.host.settled();
    await rig.restart();
    const again = await rig.join("b");
    expect(again.got("rites").at(-1)?.list).toHaveLength(1);
  });
});
