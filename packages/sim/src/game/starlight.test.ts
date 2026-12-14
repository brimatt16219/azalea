import { balance, lensLoss, mergeCrystals, seasonOfSkyDay, skyTonight } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World, defs, stacks } from "../testing/game";
import { Draft } from "./draft";
import { gatherRate, nightRitualAt } from "./starlight";
import { perkStarEffects } from "./stars";

/**
 * Starlight (docs/30-milestone-v0.9-spec.md 5.3 and 6.3, acceptance 382 to
 * 384, D-356).
 */

const Z = 9;
const GROUND = { block: "block.grass", from: [0, 0, 8], to: [20, 12, 8] } as const;
const crystal = (size: number, purity: number, collectivity: number) => ({
  item: "item.rock_crystal",
  count: 1,
  inst: { crystal: { size, purity, collectivity } },
});
const HOUR = balance.time.ticksPerHour;
const SECONDS = HOUR / 20;

/** A night that is not winter and has no shower. */
function plainNight(): number {
  for (let day = 1; day < 200; day++) {
    if (seasonOfSkyDay(day) !== "season.winter" && !skyTonight(day).shower) return day;
  }
  throw new Error("no plain night");
}

function world(day = plainNight(), hour = 20, boxes: object[] = []) {
  const w = World.of(
    [GROUND, ...(boxes as never[])],
    [
      { def: "te.collector_crystal", at: [2, 2, Z] },
      { def: "te.star_lens", at: [8, 2, Z] },
      { def: "te.starlight_altar", at: [14, 2, Z] },
    ],
    { hour, day },
  );
  w.state = { ...w.state, blooms: 3, flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true } };
  w.join("a", 5.5, 3.5, stacks("item.linking_wand"));
  return w;
}
const setCrystal = (w: World, x: number, stack: ReturnType<typeof crystal> | null) =>
  w.setState(x, 2, Z, { container: { slots: [stack] } });
const bind = (w: World, from: number, to: [number, number, number]) =>
  w.act("a", {
    type: "bind",
    from: { x: from, y: 2, z: Z },
    to: { x: to[0], y: to[1], z: to[2] },
  });
function rate(w: World, x = 2, z = Z): number {
  const draft = new Draft(w.state, w.ctx, w.state.tick);
  const zone = draft.zone("home");
  if (!zone) throw new Error("no home");
  return gatherRate(draft, zone, { x, y: 2, z });
}

describe("collectors (test 382)", () => {
  test("gather by their crystal's collectivity, and nothing with no crystal", () => {
    const w = world();
    expect(rate(w)).toBe(0);
    setCrystal(w, 2, crystal(1, 1, 3));
    expect(rate(w)).toBeCloseTo(3 * balance.starlight.collect);
  });

  test("gather more higher up, twice in winter and three times in a shower", () => {
    const w = world();
    setCrystal(w, 2, crystal(1, 1, 1));
    const plain = rate(w);
    w.state = { ...w.state, clock: { ...w.state.clock, day: 3 * balance.time.daysPerSeason + 1 } };
    const winter = seasonOfSkyDay(w.state.clock.day) === "season.winter";
    expect(winter).toBe(true);
    const shower = skyTonight(w.state.clock.day).shower;
    expect(rate(w)).toBeCloseTo(
      plain * balance.starlight.winter * (shower ? balance.starlight.shower : 1),
    );
  });

  test("collectors close together share", () => {
    const w = World.of(
      [GROUND],
      [
        { def: "te.collector_crystal", at: [2, 2, Z] },
        { def: "te.collector_crystal", at: [3, 2, Z] },
      ],
      { hour: 20, day: plainNight() },
    );
    w.setState(2, 2, Z, { container: { slots: [crystal(1, 1, 2)] } });
    expect(rate(w)).toBeCloseTo((2 * balance.starlight.collect) / 2);
  });

  test("a beam through a lens fills the altar by night, less by the lens's purity, and nothing by day", () => {
    const w = world();
    setCrystal(w, 2, crystal(1, 1, 2));
    setCrystal(w, 8, crystal(1, 4, 1));
    expect(bind(w, 2, [8, 2, Z])).toBeUndefined();
    expect(bind(w, 8, [14, 2, Z])).toBeUndefined();
    w.step({ type: "refresh" });
    const before = rate(w);
    w.tick(HOUR + 1);
    const want = before * SECONDS * (1 - lensLoss(4));
    expect(w.entity(14, 2, Z)?.state.starlight?.stored).toBeCloseTo(want);
    expect(lensLoss(1)).toBeCloseTo(0.1);
    expect(lensLoss(10)).toBe(0);
    // By day nothing comes.
    const day = world(plainNight(), 8);
    setCrystal(day, 2, crystal(1, 1, 2));
    bind(day, 2, [8, 2, Z]);
    day.step({ type: "refresh" });
    day.tick(HOUR + 1);
    expect(day.entity(14, 2, Z)?.state.starlight?.stored ?? 0).toBe(0);
  });
});

describe("starmetal (test 383)", () => {
  test("iron ore under a beam for two night hours turns to starmetal ore", () => {
    const ore = { block: "block.iron_ore", from: [6, 2, 9], to: [6, 2, 9] } as const;
    const w = world(plainNight(), 20, [ore]);
    setCrystal(w, 2, crystal(1, 1, 1));
    expect(bind(w, 2, [6, 2, Z])).toBeUndefined();
    w.step({ type: "refresh" });
    w.tick(HOUR + 1);
    expect(w.block(6, 2, Z)).toBe("block.iron_ore");
    w.tick(HOUR);
    expect(w.block(6, 2, Z)).toBe("block.starmetal_ore");
  });

  test("a block of iron set down at home turns too, and starmetal ore can be set down (D-373)", () => {
    const iron = { block: "block.iron_block", from: [6, 2, 9], to: [6, 2, 9] } as const;
    const w = world(plainNight(), 20, [iron]);
    setCrystal(w, 2, crystal(1, 1, 1));
    expect(bind(w, 2, [6, 2, Z])).toBeUndefined();
    w.step({ type: "refresh" });
    w.tick(2 * HOUR + 1);
    expect(w.block(6, 2, Z)).toBe("block.starmetal_ore");
    expect(defs.item("item.starmetal_ore")?.places).toBe("block.starmetal_ore");
  });
});

describe("crystals (test 384)", () => {
  test("a merge keeps the higher of each stat and raises one, never past the top", () => {
    expect(
      mergeCrystals(
        { size: 3, purity: 2, collectivity: 5 },
        { size: 4, purity: 2, collectivity: 1 },
        10,
      ),
    ).toEqual({
      size: 4,
      purity: 3,
      collectivity: 5,
    });
    expect(
      mergeCrystals(
        { size: 10, purity: 10, collectivity: 10 },
        { size: 1, purity: 1, collectivity: 1 },
        10,
      ),
    ).toEqual({
      size: 10,
      purity: 10,
      collectivity: 10,
    });
  });

  test("cutting at the grindstone trades a size for a step of purity, and a size 1 crystal is kept", () => {
    const w = World.of([GROUND], [{ def: "te.grindstone", at: [3, 2, Z] }], { hour: 12 });
    w.join("a", 3.5, 3.5, [crystal(3, 2, 2), crystal(1, 2, 2)]);
    expect(w.act("a", { type: "crystal", op: "cut", slot: 0, x: 3, y: 2, z: Z })).toBeUndefined();
    const cut = w
      .player("a")
      .inventory.find((one) => one?.inst && "crystal" in one.inst && one.inst.crystal.purity === 3);
    expect(cut?.inst).toEqual({ crystal: { size: 2, purity: 3, collectivity: 2 } });
    const small = w
      .player("a")
      .inventory.findIndex(
        (one) => one?.inst && "crystal" in one.inst && one.inst.crystal.size === 1,
      );
    expect(w.act("a", { type: "crystal", op: "cut", slot: small, x: 3, y: 2, z: Z })).toBe(
      "not_allowed",
    );
    expect(w.player("a").inventory[small]?.count).toBe(1);
  });

  test("merging at the altar takes both and gives one better", () => {
    const w = World.of([GROUND], [{ def: "te.starlight_altar", at: [3, 2, Z] }], { hour: 12 });
    w.join("a", 3.5, 3.5, [crystal(3, 2, 5), crystal(4, 2, 1)]);
    expect(
      w.act("a", { type: "crystal", op: "merge", slot: 0, other: 1, x: 3, y: 2, z: Z }),
    ).toBeUndefined();
    const crystals = w.player("a").inventory.filter((one) => one?.item === "item.rock_crystal");
    expect(crystals).toEqual([
      {
        item: "item.rock_crystal",
        count: 1,
        inst: { crystal: { size: 4, purity: 3, collectivity: 5 } },
      },
    ]);
  });

  test("a crystal in a lightwell grows a size a night it gets Starlight", () => {
    const w = World.of(
      [GROUND],
      [
        { def: "te.collector_crystal", at: [2, 2, Z] },
        { def: "te.lightwell", at: [6, 2, Z] },
      ],
      { hour: 20, day: plainNight() },
    );
    w.join("a", 4.5, 3.5, stacks("item.linking_wand"));
    w.setState(2, 2, Z, { container: { slots: [crystal(1, 1, 2)] } });
    w.setState(6, 2, Z, { container: { slots: [crystal(2, 1, 1), crystal(1, 1, 1)] } });
    expect(bind(w, 2, [6, 2, Z])).toBeUndefined();
    w.step({ type: "refresh" });
    w.tick(HOUR + 1);
    w.tick(HOUR);
    const well = w.entity(6, 2, Z);
    expect(well?.state.container?.slots[0]?.inst).toEqual({
      crystal: { size: 3, purity: 1, collectivity: 1 },
    });
    expect(well?.state.tank?.mb).toBe(balance.starlight.wellMb * 2);
  });
});

describe("night rituals, celestial crystals and mantles (D-357)", () => {
  /** A night the Hourglass is up. */
  function hourglassNight(): number {
    for (let day = 1; day < 200; day++) {
      if (skyTonight(day).up.includes("constellation.hourglass")) return day;
    }
    throw new Error("no night");
  }
  const attuned = {
    item: "item.rock_crystal",
    count: 1,
    inst: {
      crystal: { size: 1, purity: 1, collectivity: 2, constellation: "constellation.hourglass" },
    },
  };

  test("a crystal is attuned to a dim constellation at the attunement altar", () => {
    const day = hourglassNight();
    const w = World.of([GROUND], [{ def: "te.attunement_altar", at: [3, 2, Z] }], {
      hour: 20,
      day,
    });
    w.join("a", 3.5, 3.5, [crystal(2, 2, 2)]);
    w.setState(3, 2, Z, { formed: { turn: 0 } } as never);
    const act = () =>
      w.act("a", {
        type: "crystal",
        op: "attune",
        slot: 0,
        x: 3,
        y: 2,
        z: Z,
        constellation: "constellation.hourglass",
      });
    expect(act()).toBe("locked");
    w.patch("a", { stars: { traced: ["constellation.hourglass"], xp: 0, perks: [] } });
    expect(act()).toBeUndefined();
    const held = w.player("a").inventory.find((one) => one?.item === "item.rock_crystal");
    expect(held?.inst).toEqual({
      crystal: { size: 2, purity: 2, collectivity: 2, constellation: "constellation.hourglass" },
    });
  });

  test("a fed pedestal works its ritual within 4 plus its collectivity, by night", () => {
    const day = hourglassNight();
    const w = World.of(
      [GROUND],
      [
        { def: "te.collector_crystal", at: [2, 2, Z] },
        { def: "te.ritual_pedestal", at: [8, 2, Z] },
      ],
      { hour: 20, day },
    );
    w.join("a", 5.5, 3.5, stacks("item.linking_wand"));
    w.setState(2, 2, Z, { container: { slots: [crystal(1, 1, 2)] } });
    w.setState(8, 2, Z, { container: { slots: [attuned] } });
    expect(bind(w, 2, [8, 2, Z])).toBeUndefined();
    w.step({ type: "refresh" });
    const works = (x: number) => {
      const draft = new Draft(w.state, w.ctx, w.state.tick);
      const zone = draft.zone("home");
      if (!zone) throw new Error("no home");
      return nightRitualAt(draft, zone, { x, y: 2, z: Z }, "hourglass");
    };
    expect(works(10)).toBe(false);
    w.tick(HOUR + 1);
    expect(works(10)).toBe(true);
    expect(works(8 + 4 + 2 + 1)).toBe(false);
    expect(w.state.counters["night_rituals:constellation.hourglass"]).toBeGreaterThan(0);
  });

  test("a lightwell on starmetal ore turns a rock crystal celestial with stardust", () => {
    const ore = { block: "block.starmetal_ore", from: [6, 2, 8], to: [6, 2, 8] } as const;
    const w = World.of(
      [GROUND, ore],
      [
        { def: "te.collector_crystal", at: [2, 2, Z] },
        { def: "te.lightwell", at: [6, 2, Z] },
      ],
      { hour: 20, day: plainNight() },
    );
    w.join("a", 4.5, 3.5, stacks("item.linking_wand"));
    w.setState(2, 2, Z, { container: { slots: [crystal(1, 1, 2)] } });
    w.setState(6, 2, Z, {
      container: { slots: [crystal(3, 2, 2), { item: "item.stardust", count: 1 }] },
      tank: { fluid: "fluid.liquid_starlight", mb: balance.starlight.celestialMb },
    });
    expect(bind(w, 2, [6, 2, Z])).toBeUndefined();
    w.step({ type: "refresh" });
    w.tick(HOUR + 1);
    const slots = w.entity(6, 2, Z)?.state.container?.slots ?? [];
    expect(slots[0]?.item).toBe("item.celestial_crystal");
    expect(slots[1]).toBeNull();
  });

  test("a celestial crystal merges up to 12", () => {
    const w = World.of([GROUND], [{ def: "te.starlight_altar", at: [3, 2, Z] }], { hour: 12 });
    const celestial = {
      item: "item.celestial_crystal",
      count: 1,
      inst: { crystal: { size: 10, purity: 10, collectivity: 10 } },
    };
    w.join("a", 3.5, 3.5, [celestial, crystal(10, 10, 10)]);
    expect(
      w.act("a", { type: "crystal", op: "merge", slot: 0, other: 1, x: 3, y: 2, z: Z }),
    ).toBeUndefined();
    const out = w.player("a").inventory.find((one) => one !== null);
    expect(out?.item).toBe("item.celestial_crystal");
    expect(out?.inst).toEqual({ crystal: { size: 11, purity: 10, collectivity: 10 } });
  });

  test("the Crown's mantle makes every perk count half again", () => {
    const w = World.of([GROUND], [], { hour: 12 });
    w.join("a", 3.5, 3.5, []);
    w.patch("a", {
      stars: {
        traced: [],
        attuned: "constellation.plough",
        xp: 0,
        perks: ["constellation.plough:0"],
      },
    });
    const effects = perkStarEffects(w.player("a"));
    const boosted = perkStarEffects(w.player("a"), 0.5);
    const first = effects[0];
    const second = boosted[0];
    if (!first || !second) throw new Error("no perk");
    if (first.op === "add") expect(second.value).toBeCloseTo(first.value * 1.5);
    else expect(second.value - 1).toBeCloseTo((first.value - 1) * 1.5);
  });
});
