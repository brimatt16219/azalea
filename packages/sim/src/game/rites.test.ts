import { balance, riteDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World, stacks } from "../testing/game";
import { matchRite, plentyMul } from "./rites";
import { Draft } from "./draft";

/**
 * Heartcraft's lasting rites (docs/30-milestone-v0.9-spec.md, 5.2 and 6.2,
 * acceptance 376).
 */

const Z = 9;
const AT = { x: 6, y: 6, z: Z };
const HOUR = balance.time.ticksPerHour;

/** A lawn with a Master Stone and the stones of a rite round it. */
function world(
  rite: string,
  stored: number,
  extra: { def: string; at: [number, number, number] }[] = [],
  missing = 0,
) {
  const def = riteDef(rite);
  if (!def) throw new Error(rite);
  const stones = def.stones.slice(missing).map((one) => {
    const at = [AT.x + one.dx, AT.y + one.dy, Z] as const;
    return { block: `block.ritual_stone_${one.stone}`, from: at, to: at };
  });
  const w = World.of(
    [{ block: "block.grass", from: [0, 0, 8], to: [12, 12, 8] }, ...stones],
    [{ def: "te.master_stone", at: [AT.x, AT.y, AT.z] }, ...extra],
    { hour: 8 },
  );
  w.join("a", AT.x - 0.5, AT.y + 1.5, stacks("item.activation_crystal"));
  w.patch("a", { vitality: { stored, orb: 2 } });
  return w;
}

/** A rite's def, which every test here knows is there. */
function rite(id: string) {
  const def = riteDef(id);
  if (!def) throw new Error(id);
  return def;
}

const begin = (w: World) => w.act("a", { type: "rite", start: true, ...AT });

describe("the pattern (5.2)", () => {
  test("the rite whose stones stand is found, the largest first", () => {
    const w = world("rite.mending", 0);
    const draft = new Draft(w.state, w.ctx, w.state.tick);
    // Mending's stones hold Plenty's, but Mending is the larger rite.
    const zone = draft.zone("home");
    expect(zone && matchRite(zone, AT)?.id).toBe("rite.mending");
  });

  test("a rite begins with the crystal and its start, and is refused short of either", () => {
    const start = riteDef("rite.deep_well")?.start ?? 0;
    const w = world("rite.deep_well", start - 1);
    expect(begin(w)).toBe("no_vitality");
    w.patch("a", { vitality: { stored: start, orb: 2 } });
    w.patch("a", { inventory: w.player("a").inventory.map(() => null) });
    expect(begin(w)).toBe("missing");
    w.patch("a", {
      inventory: [...stacks("item.activation_crystal"), ...w.player("a").inventory.slice(1)],
    });
    expect(begin(w)).toBeUndefined();
    expect(w.player("a").vitality?.stored).toBe(0);
    expect(w.state.rites).toEqual([
      { zone: "home", at: AT, kind: "rite.deep_well", by: "a", paused: false },
    ]);
    expect(begin(w)).toBe("busy");
  });

  test("stones that make no rite are refused", () => {
    const w = world("rite.deep_well", 10_000, [], 1);
    expect(begin(w)).toBe("rite_incomplete");
  });
});

describe("upkeep (acceptance 376)", () => {
  test("each game hour of play takes the upkeep; a dry Wellspring pauses it and a refill wakes it", () => {
    const def = rite("rite.plenty");
    const w = world("rite.plenty", def.start + def.upkeep);
    expect(begin(w)).toBeUndefined();
    w.ticksUntil(() => w.state.clock.tickOfDay % HOUR === 0, HOUR + 1);
    expect(w.player("a").vitality?.stored).toBe(0);
    expect(w.state.rites?.[0]?.paused).toBe(false);
    w.tick(HOUR);
    // Dry: paused, nothing else lost.
    expect(w.state.rites?.[0]?.paused).toBe(true);
    expect(w.player("a").vitality?.stored).toBe(0);
    w.patch("a", { vitality: { stored: def.upkeep * 2, orb: 2 } });
    w.tick(HOUR);
    expect(w.state.rites?.[0]?.paused).toBe(false);
    expect(w.player("a").vitality?.stored).toBe(def.upkeep);
  });

  test("banked time draws nothing: only hours of play pass", () => {
    const def = rite("rite.plenty");
    const w = world("rite.plenty", def.start + def.upkeep * 3);
    begin(w);
    const before = w.player("a").vitality?.stored;
    w.catchUp(HOUR * 3);
    expect(w.player("a").vitality?.stored).toBe(before);
  });

  test("its starter away, it pauses", () => {
    const def = rite("rite.plenty");
    const w = world("rite.plenty", def.start + def.upkeep * 3);
    begin(w);
    w.join("b", 2.5, 2.5, []);
    w.step({ type: "leave", profileId: "a" });
    w.tick(HOUR + 1);
    expect(w.state.rites?.[0]?.paused).toBe(true);
  });

  test("its starter ends it, and nobody else can", () => {
    const def = rite("rite.deep_well");
    const w = world("rite.deep_well", def.start);
    begin(w);
    w.join("b", AT.x + 0.5, AT.y + 1.5, []);
    expect(w.act("b", { type: "rite", start: false, ...AT })).toBe("not_allowed");
    expect(w.act("a", { type: "rite", start: false, ...AT })).toBeUndefined();
    expect(w.state.rites ?? []).toEqual([]);
  });
});

describe("what rites do (5.2)", () => {
  test("the Deep Well fills a tank beside its stone with water", () => {
    const def = rite("rite.deep_well");
    const w = world("rite.deep_well", def.start, [
      { def: "te.fluid_tank", at: [AT.x + 1, AT.y, Z] },
    ]);
    expect(begin(w)).toBeUndefined();
    expect(w.entity(AT.x + 1, AT.y, Z)?.state.tank?.fluid).toBe("fluid.water");
  });

  test("Plenty grows crops near it faster, and only while it runs", () => {
    const def = rite("rite.plenty");
    const w = world("rite.plenty", def.start);
    begin(w);
    const near = { x: AT.x + 3, y: AT.y, z: Z };
    const far = { x: AT.x + def.radius + 1, y: AT.y, z: Z };
    const draft = new Draft(w.state, w.ctx, w.state.tick);
    expect(plentyMul(draft, "home", near)).toBe(balance.rites.plenty);
    expect(plentyMul(draft, "home", far)).toBe(1);
    w.tick(HOUR + 1);
    // Dry, it pauses, and pauses its growth with it.
    expect(plentyMul(new Draft(w.state, w.ctx, w.state.tick), "home", near)).toBe(1);
  });
});
