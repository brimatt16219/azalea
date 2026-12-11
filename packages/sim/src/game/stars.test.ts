import { CONSTELLATIONS, balance, checkTrace, perkId, skyTonight } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World, stacks } from "../testing/game";
import { Draft } from "./draft";
import { addXp } from "./skills";

/**
 * Stargazing, its first part (docs/30-milestone-v0.9-spec.md 5.3 and 6.3,
 * acceptance 380 and 381, D-355).
 */

const Z = 9;
const GROUND = { block: "block.grass", from: [0, 0, 8], to: [12, 12, 8] } as const;
const PLOUGH = "constellation.plough";
const ANVIL = "constellation.anvil";
function shape(id: string) {
  const found = CONSTELLATIONS.find((one) => one.id === id);
  if (!found) throw new Error(id);
  return found;
}
function starsOf(w: World) {
  const stars = w.player("a").stars;
  if (!stars) throw new Error("no stars");
  return stars;
}
const right = (id: string) =>
  shape(id)
    .lines.map(([a, b]) => [b, a] as const)
    .reverse();

/** A night whose sky shows every constellation named. */
function nightWith(...ids: string[]): number {
  for (let day = 1; day < 400; day++) {
    const up = skyTonight(day).up;
    if (ids.every((id) => up.includes(id))) return day;
  }
  throw new Error(`no night shows ${ids.join(", ")}`);
}
/** A night whose sky does not show it. */
function nightWithout(id: string): number {
  for (let day = 1; day < 400; day++) if (!skyTonight(day).up.includes(id)) return day;
  throw new Error(`${id} is always up`);
}

// The altar at (6, 6): a 3 by 3 of starstone under it and a lens pillar at each far corner.
const ALTAR = { x: 6, y: 6, z: Z };
const FLOOR = { block: "block.starstone", from: [5, 5, 8], to: [7, 7, 8] } as const;
const PILLARS = [
  [4, 4],
  [8, 4],
  [4, 8],
] as const;

function world(day: number, hour = 20, items = stacks("item.looking_glass")) {
  const w = World.of(
    [GROUND, FLOOR],
    [
      { def: "te.attunement_altar", at: [ALTAR.x, ALTAR.y, Z] },
      ...PILLARS.map(([x, y]) => ({ def: "te.lens_pillar", at: [x, y, Z] as const })),
    ],
    { hour, day },
  );
  w.state = { ...w.state, blooms: 3, flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true } };
  w.join("a", 7.5, 7.5, [...items, ...stacks("item.lens_pillar")]);
  // The last pillar formed the altar.
  const slot = w.player("a").inventory.findIndex((one) => one?.item === "item.lens_pillar");
  expect(w.act("a", { type: "place", slot, x: 8, y: 8, z: Z })).toBeUndefined();
  expect(w.entity(ALTAR.x, ALTAR.y, Z)?.state.formed).toBeDefined();
  return w;
}

const traceIt = (w: World, id: string, pairs = right(id)) =>
  w.act("a", { type: "trace", constellation: id, pairs });
const attuneTo = (w: World, id: string) =>
  w.act("a", { type: "attune", constellation: id, ...ALTAR });

describe("checkTrace (test 380)", () => {
  test("a right trace in any order and either way round is right", () => {
    for (const one of CONSTELLATIONS) {
      expect(checkTrace(one.id, one.lines)).toBe(true);
      expect(checkTrace(one.id, right(one.id))).toBe(true);
    }
  });

  test("a wrong line, a missing one or a decoy star is wrong", () => {
    const lines = shape(PLOUGH).lines;
    expect(checkTrace(PLOUGH, lines.slice(1))).toBe(false);
    expect(checkTrace(PLOUGH, [...lines, [0, 3]])).toBe(false);
    expect(checkTrace(PLOUGH, [...lines.slice(1), [0, 40]])).toBe(false);
  });
});

describe("tracing (test 380)", () => {
  test("with the glass by night: a constellation up is traced and counted once", () => {
    const w = world(nightWith(PLOUGH));
    expect(traceIt(w, PLOUGH)).toBeUndefined();
    expect(w.player("a").stars?.traced).toEqual([PLOUGH]);
    expect(traceIt(w, PLOUGH)).toBeUndefined();
    expect(w.state.counters[`traced:${PLOUGH}`]).toBe(1);
  });

  test("by day, with a wrong line, without the glass or when it is not up, it is refused", () => {
    expect(traceIt(world(nightWith(PLOUGH), 12), PLOUGH)).toBe("not_night");
    const w = world(nightWith(PLOUGH));
    expect(traceIt(w, PLOUGH, shape(PLOUGH).lines.slice(2))).toBe("wrong_trace");
    expect(traceIt(world(nightWithout(PLOUGH)), PLOUGH)).toBe("not_up");
    expect(traceIt(world(nightWith(PLOUGH), 20, []), PLOUGH)).toBe("missing");
  });

  test("the glass sees the bright ones only", () => {
    const dim = shape(CONSTELLATIONS.find((one) => one.class === "dim")?.id ?? "");
    expect(traceIt(world(nightWith(dim.id)), dim.id)).toBe("not_up");
  });
});

describe("attunement and the web (test 381)", () => {
  function attuned(): World {
    const w = world(nightWith(PLOUGH));
    traceIt(w, PLOUGH);
    expect(attuneTo(w, PLOUGH)).toBeUndefined();
    return w;
  }

  test("attuning needs the constellation traced, and the altar formed", () => {
    const w = world(nightWith(PLOUGH));
    expect(attuneTo(w, PLOUGH)).toBe("locked");
    traceIt(w, PLOUGH);
    expect(attuneTo(w, PLOUGH)).toBeUndefined();
    expect(w.player("a").stars?.attuned).toBe(PLOUGH);
    expect(attuneTo(w, PLOUGH)).toBe("already_claimed");
  });

  test("a tenth of all XP earned is star XP, and a level gives a point", () => {
    const w = attuned();
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, 0) })).toBe("no_points");
    w.patch("a", { stars: { ...starsOf(w), xp: balance.stars.levelXp * 2 } });
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, 0) })).toBeUndefined();
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, 1) })).toBeUndefined();
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, 4) })).toBe("no_points");
  });

  test("a perk needs a neighbor taken first, the keystone six", () => {
    const w = attuned();
    w.patch("a", { stars: { ...starsOf(w), xp: balance.stars.levelXp * 13 } });
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, 2) })).toBe("locked");
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, "key") })).toBe("locked");
    for (const index of [0, 1, 2, 3, 4, 5]) {
      expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, index) })).toBeUndefined();
    }
    expect(w.act("a", { type: "perk", perk: perkId(PLOUGH, "key") })).toBeUndefined();
    // Another web's perks are never open.
    expect(w.act("a", { type: "perk", perk: perkId(ANVIL, 0) })).toBe("locked");
  });

  test("a shifting star re-attunes and refunds every point, keeping the star XP", () => {
    const day = nightWith(PLOUGH, "constellation.shield");
    const w = world(day, 20, [...stacks("item.looking_glass"), ...stacks("item.shifting_star")]);
    traceIt(w, PLOUGH);
    traceIt(w, "constellation.shield");
    attuneTo(w, PLOUGH);
    w.patch("a", { stars: { ...starsOf(w), xp: 3000 } });
    w.act("a", { type: "perk", perk: perkId(PLOUGH, 0) });
    expect(attuneTo(w, "constellation.shield")).toBeUndefined();
    const stars = starsOf(w);
    expect(stars.attuned).toBe("constellation.shield");
    expect(stars.perks).toEqual([]);
    expect(stars.xp).toBe(3000);
    expect(w.player("a").inventory.some((one) => one?.item === "item.shifting_star")).toBe(false);
    // Without another star it cannot shift again.
    expect(attuneTo(w, PLOUGH)).toBe("already_claimed");
  });

  test("XP earned while attuned feeds the web, a tenth of it", () => {
    const w = attuned();
    const draft = new Draft(w.state, w.ctx, w.state.tick);
    addXp(draft, "a", { skill: "skill.farming", amount: 500 });
    w.state = draft.finish();
    expect(w.player("a").stars?.xp).toBeCloseTo(500 * balance.stars.xpShare);
  });
});

describe("the keystones (5.3)", () => {
  test("the Plough's: a crop planted starts one stage in", () => {
    const farm = { block: "block.farmland", from: [3, 3, 8], to: [4, 3, 8] } as const;
    const w = World.of([GROUND, farm], [], { hour: 8, day: 2 });
    w.join("a", 3.5, 4.5, stacks("item.turnip_seeds", 2));
    expect(w.act("a", { type: "place", slot: 0, x: 3, y: 3, z: Z })).toBeUndefined();
    expect(w.entity(3, 3, Z)?.state.growable?.stage).toBe(1);
    w.patch("a", {
      stars: { traced: [PLOUGH], attuned: PLOUGH, xp: 0, perks: [perkId(PLOUGH, "key")] },
    });
    expect(w.act("a", { type: "place", slot: 0, x: 4, y: 3, z: Z })).toBeUndefined();
    expect(w.entity(4, 3, Z)?.state.growable?.stage).toBe(2);
  });
});
