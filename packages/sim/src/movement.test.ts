import { describe, expect, test } from "vitest";
import {
  bodyAt,
  bodyOverlapsCell,
  inReach,
  settleBody,
  stepMovement,
  type Body,
  type MoveInput,
} from "./movement";
import { config, makeView, strip } from "./testing/zones";
import type { ZoneView } from "./world/zone";

const TICK_MS = 50;

/** Holds one direction for a number of ticks. */
function walk(
  body: Body,
  view: ZoneView,
  ticks: number,
  input: Partial<Omit<MoveInput, "dtMs">> = {},
): Body {
  let next = body;
  for (let i = 0; i < ticks; i++) {
    next = stepMovement(next, { dx: 1, dy: 0, leap: false, dtMs: TICK_MS, ...input }, view, config);
  }
  return next;
}

/** Standing on the layer 8 strip, in the middle row. */
const start = (x = 1.5) => bodyAt(x, 1.5, 18);

describe("walking", () => {
  const flat = makeView([strip(0, 9)]);

  test("covers 4 tiles in a second", () => {
    const end = walk(start(), flat, 20);
    expect(end.x).toBeCloseTo(5.5, 6);
    expect(end).toMatchObject({ y: 1.5, h: 18, pauseMs: 0, fallMs: 0 });
  });

  test("is no faster on a diagonal", () => {
    const end = walk(bodyAt(1.5, 0.5, 18), flat, 10, { dx: 1, dy: 1 });
    expect(Math.hypot(end.x - 1.5, end.y - 0.5)).toBeCloseTo(2, 6);
  });

  test("standing still goes nowhere", () => {
    expect(walk(start(), flat, 5, { dx: 0, dy: 0 })).toEqual(start());
  });

  test("an input that claims too much time is cut to the cap", () => {
    const end = stepMovement(start(), { dx: 1, dy: 0, leap: false, dtMs: 5000 }, flat, config);
    expect(end.x).toBeCloseTo(1.5 + (config.moveSpeed * config.maxInputDtMs) / 1000, 6);
  });

  test("never changes the body it was given", () => {
    const body = start();
    walk(body, flat, 3);
    expect(body).toEqual(start());
  });
});

describe("going up (acceptance test 1)", () => {
  test("a slab and then a block make a stair", () => {
    const stairs = makeView([
      strip(0, 9),
      { block: "block.plank_slab", from: [3, 1, 9] },
      { block: "block.heartwood_planks", from: [4, 1, 9] },
    ]);
    const onSlab = walk(start(), stairs, 9);
    expect(onSlab.h).toBe(19);
    const onBlock = walk(onSlab, stairs, 8);
    expect(onBlock.h).toBe(20);
    expect(onBlock.x).toBeGreaterThan(4);
  });

  test("a full block one layer up is a wall", () => {
    const wall = makeView([strip(0, 9), { block: "block.heartwood_planks", from: [3, 1, 9] }]);
    const end = walk(start(), wall, 40);
    expect(end.h).toBe(18);
    // The body is 0.6 wide, so it stops with its edge against the block.
    expect(end.x).toBeLessThanOrEqual(2.7 + 1e-6);
    expect(end.x).toBeGreaterThan(2.5);
  });

  test("a slab cannot be skipped: ground straight to a block on a slab is a wall", () => {
    const tall = makeView([
      strip(0, 9),
      { block: "block.heartwood_planks", from: [3, 1, 9] },
      { block: "block.plank_slab", from: [3, 1, 10] },
    ]);
    expect(walk(start(), tall, 40).x).toBeLessThan(3);
  });
});

describe("going down (acceptance test 2)", () => {
  const ledge = (lowerLayer: number) => makeView([strip(0, 3), strip(4, 9, lowerLayer)]);

  test("one layer down is a hop with no pause", () => {
    const end = walk(start(2.5), ledge(7), 10);
    expect(end.h).toBe(16);
    expect(end.pauseMs).toBe(0);
    expect(end.x).toBeCloseTo(4.5, 6);
  });

  test("three layers down is allowed, with a short landing pause", () => {
    const view = ledge(5);
    // 8 ticks reach x = 4.1, the first position past the ledge.
    const landed = walk(start(2.5), view, 8);
    expect(landed.h).toBe(12);
    expect(landed.pauseMs).toBe(config.landingPauseSec * 1000);
    // The pause is 4 ticks of standing still.
    const paused = walk(landed, view, 4);
    expect(paused.x).toBe(landed.x);
    expect(paused.pauseMs).toBe(0);
    expect(walk(paused, view, 1).x).toBeGreaterThan(landed.x);
  });

  test("four layers down is blocked without Leap", () => {
    const end = walk(start(2.5), ledge(4), 20);
    expect(end.h).toBe(18);
    expect(end.x).toBeLessThan(4);
  });

  test("with Leap, any drop onto ground is safe, with a longer pause", () => {
    const end = walk(start(2.5), ledge(2), 8, { leap: true });
    expect(end.h).toBe(6);
    expect(end.fallMs).toBe(0);
    expect(end.pauseMs).toBe(config.leapLandingPauseSec * 1000);
  });
});

describe("edge guard", () => {
  const island = makeView([strip(0, 4)]);

  test("walking at the void stops at the edge, leaning over it", () => {
    const end = walk(start(), island, 60);
    expect(end.fallMs).toBe(0);
    expect(end.h).toBe(18);
    // The center never leaves the last column.
    expect(end.x).toBeLessThan(5);
    expect(end.x).toBeGreaterThan(4.7);
  });

  test("it guards every side", () => {
    expect(walk(start(), island, 60, { dx: -1 }).x).toBeGreaterThanOrEqual(0);
    expect(walk(start(), island, 60, { dx: 0, dy: -1 }).y).toBeGreaterThanOrEqual(0);
    expect(walk(start(), island, 60, { dx: 0, dy: 1 }).y).toBeLessThan(3);
  });

  test("with Leap the body falls, then stands at spawn again", () => {
    const falling = walk(start(4.5), island, 3, { leap: true });
    expect(falling.fallMs).toBeGreaterThan(0);
    expect(falling.x).toBeGreaterThanOrEqual(5);

    // Nothing the player presses matters on the way down.
    const still = walk(falling, island, 10, { dx: -1 });
    expect(still.x).toBe(falling.x);

    const back = walk(falling, island, (config.respawnSec * 1000) / TICK_MS);
    expect(back).toEqual(bodyAt(island.spawn.x, island.spawn.y, island.spawn.h));
  });
});

describe("things in the way", () => {
  test("a chest blocks, a sapling does not", () => {
    const chest = makeView([strip(0, 9)], [{ def: "te.wood_chest", at: [3, 1, 9] }]);
    expect(walk(start(), chest, 40).x).toBeLessThan(3);

    const sapling = makeView([strip(0, 9)], [{ def: "te.sapling", at: [3, 1, 9] }]);
    expect(walk(start(), sapling, 20).x).toBeCloseTo(5.5, 6);
  });

  test("feet meet a chest closely from the north and the south, and slip a little behind it (issue #187)", () => {
    const south = makeView([strip(0, 9)], [{ def: "te.wood_chest", at: [2, 2, 9] }]);
    const down = walk(bodyAt(2.5, 0.5, 18), south, 40, { dx: 0, dy: 1 });
    expect(down.y).toBeCloseTo(2 - config.bodyFront, 1);
    const north = makeView([strip(0, 9)], [{ def: "te.wood_chest", at: [2, 0, 9] }]);
    const up = walk(bodyAt(2.5, 2.5, 18), north, 40, { dx: 0, dy: -1 });
    expect(up.y).toBeCloseTo(1 + config.bodyBack, 1);
    // From the side, the body keeps its half width.
    const side = makeView([strip(0, 9)], [{ def: "te.wood_chest", at: [4, 1, 9] }]);
    expect(walk(start(), side, 40).x).toBeCloseTo(4 - config.bodyHalfWidth, 1);
  });

  test("the Azalea is walked through (issue #187)", () => {
    const bud = makeView([strip(0, 9)], [{ def: "te.azalea", at: [3, 1, 9] }]);
    expect(walk(start(), bud, 20).x).toBeCloseTo(5.5, 6);
  });

  test("a body needs two clear cells above the ground", () => {
    const low = makeView([strip(0, 9), { block: "block.heartwood_leaves", from: [3, 1, 10] }]);
    expect(walk(start(), low, 40).x).toBeLessThan(3);

    const high = makeView([strip(0, 9), { block: "block.heartwood_leaves", from: [3, 1, 11] }]);
    expect(walk(start(), high, 20).x).toBeCloseTo(5.5, 6);
  });

  test("a block floating at body height over the void is a wall, not a fall", () => {
    const view = makeView([strip(0, 4), { block: "block.heartwood_leaves", from: [5, 1, 9] }]);
    const end = walk(start(4.5), view, 10, { leap: true });
    expect(end.fallMs).toBe(0);
    expect(end.x).toBeLessThan(5);
  });

  test("moving diagonally into a wall slides along it", () => {
    const wall = makeView([
      strip(0, 9),
      { block: "block.heartwood_planks", from: [3, 0, 9], to: [3, 2, 9] },
    ]);
    const end = walk(bodyAt(2.5, 0.5, 18), wall, 10, { dx: 1, dy: 1 });
    expect(end.x).toBeLessThan(3);
    expect(end.y).toBeGreaterThan(1.5);
  });

  test("a body that ends up touching a block can still walk away from it", () => {
    // Hop down beside a pillar, then leave: the pillar must not hold the body.
    const view = makeView([
      strip(0, 3),
      strip(4, 9, 7),
      { block: "block.heartwood_planks", from: [4, 0, 8] },
    ]);
    const down = walk(bodyAt(3.5, 1.2, 18), view, 6);
    expect(down.h).toBe(16);
    const away = walk(down, view, 10);
    expect(away.x).toBeGreaterThan(down.x + 1);
  });
});

describe("when the ground changes", () => {
  test("a body stays put while its ground is there", () => {
    const view = makeView([strip(0, 4)]);
    expect(settleBody(start(), view, config)).toEqual(start());
  });

  test("with the block below gone, it drops to the next ground", () => {
    const view = makeView([strip(0, 4, 5)]);
    const settled = settleBody(start(), view, config);
    expect(settled.h).toBe(12);
    expect(settled.pauseMs).toBe(config.landingPauseSec * 1000);
  });

  test("with nothing below at all, it falls and will respawn", () => {
    const view = makeView([strip(5, 9)]);
    expect(settleBody(start(), view, config).fallMs).toBe(config.respawnSec * 1000);
  });
});

describe("reach (spec 6.3)", () => {
  const body = bodyAt(2.5, 2.5, 18);

  test("4 tiles and half a tile of grace, measured to the cell's center", () => {
    expect(inReach(body, 6, 2, 9, config)).toBe(true);
    expect(inReach(body, 7, 2, 9, config)).toBe(false);
    expect(inReach(body, 5, 5, 9, config)).toBe(true);
    expect(inReach(body, 6, 6, 9, config)).toBe(false);
  });

  test("4 layers above or below the feet", () => {
    expect(inReach(body, 2, 2, 13, config)).toBe(true);
    expect(inReach(body, 2, 2, 14, config)).toBe(false);
    expect(inReach(body, 2, 2, 5, config)).toBe(true);
    expect(inReach(body, 2, 2, 4, config)).toBe(false);
  });
});

describe("bodyOverlapsCell", () => {
  const body = bodyAt(2.5, 2.5, 18);

  test("the two cells the body stands in, and not the ground or the sky", () => {
    expect(bodyOverlapsCell(body, 2, 2, 9, config)).toBe(true);
    expect(bodyOverlapsCell(body, 2, 2, 10, config)).toBe(true);
    expect(bodyOverlapsCell(body, 2, 2, 8, config)).toBe(false);
    expect(bodyOverlapsCell(body, 2, 2, 11, config)).toBe(false);
  });

  test("a neighbor column only when the body leans into it", () => {
    expect(bodyOverlapsCell(body, 3, 2, 9, config)).toBe(false);
    expect(bodyOverlapsCell(bodyAt(2.8, 2.5, 18), 3, 2, 9, config)).toBe(true);
  });
});

describe("gliding with the Gust Cloak (D-195)", () => {
  const cloak = { ...config, glideTiles: 4 };
  const glideWalk = (view: ZoneView, ticks: number, cfg = cloak) => {
    let next = start(3.5);
    for (let i = 0; i < ticks; i++) {
      next = stepMovement(next, { dx: 1, dy: 0, leap: false, dtMs: TICK_MS }, view, cfg);
    }
    return next;
  };

  test("crosses a gap of 4 tiles to the ground beyond and lands there", () => {
    // Ground 0..4, the void 5..8, ground again from 9.
    const view = makeView([strip(0, 4), strip(9, 14)]);
    const end = glideWalk(view, 40);
    expect(end.glide).toBeUndefined();
    expect(end.fallMs).toBe(0);
    expect(end.h).toBe(18);
    expect(end.x).toBeGreaterThan(9);
  });

  test("a gap of 5 tiles is too far: the edge guard holds the body back", () => {
    const view = makeView([strip(0, 4), strip(10, 14)]);
    const end = glideWalk(view, 40);
    expect(end.glide).toBeUndefined();
    expect(end.fallMs).toBe(0);
    expect(end.x).toBeLessThan(5);
  });

  test("without the cloak the edge guard holds at the first gap", () => {
    const view = makeView([strip(0, 4), strip(9, 14)]);
    const end = glideWalk(view, 40, config);
    expect(end.x).toBeLessThan(5);
  });

  test("a glide never ends over the void, whatever the steps", () => {
    const view = makeView([strip(0, 4), strip(9, 14)]);
    let next = start(3.5);
    for (let i = 0; i < 60; i++) {
      next = stepMovement(next, { dx: 1, dy: 0, leap: false, dtMs: 37 }, view, cloak);
      if (!next.glide) expect(next.x < 5 || next.x >= 9).toBe(true);
    }
    expect(next.x).toBeGreaterThan(9);
  });
});

describe("the glider and cloud boots (D-197)", () => {
  const glider = { ...config, glideDrop: 3 };
  const glideWalk = (view: ZoneView, ticks: number, cfg: typeof config) => {
    let next = start(3.5);
    for (let i = 0; i < ticks; i++) {
      next = stepMovement(next, { dx: 1, dy: 0, leap: false, dtMs: TICK_MS }, view, cfg);
    }
    return next;
  };

  test("held, it reaches 3 tiles for each layer it drops", () => {
    // Ground at layer 8 to x 4, then the void, then ground two layers lower from x 11.
    const view = makeView([strip(0, 4), strip(11, 16, 6)]);
    const end = glideWalk(view, 80, glider);
    expect(end.glide).toBeUndefined();
    expect(end.fallMs).toBe(0);
    expect(end.h).toBe(14);
    expect(end.x).toBeGreaterThan(11);
  });

  test("too far for the drop: the edge guard holds the body back", () => {
    // Two layers down is 6 tiles; this ground lies 7 tiles past the edge.
    const view = makeView([strip(0, 4), strip(12, 16, 6)]);
    const end = glideWalk(view, 80, glider);
    expect(end.fallMs).toBe(0);
    expect(end.x).toBeLessThan(5);
  });

  test("on the level it reaches 3 tiles, as one layer would", () => {
    expect(glideWalk(makeView([strip(0, 4), strip(8, 14)]), 60, glider).x).toBeGreaterThan(8);
    expect(glideWalk(makeView([strip(0, 4), strip(9, 14)]), 60, glider).x).toBeLessThan(5);
  });

  test("cloud boots hop up a whole block without stairs", () => {
    const wall = makeView([strip(0, 9), { block: "block.heartwood_planks", from: [3, 1, 9] }]);
    const boots = { ...config, maxStepUpHalf: config.maxStepUpHalf + 1 };
    let next = start();
    for (let i = 0; i < 10; i++) {
      next = stepMovement(next, { dx: 1, dy: 0, leap: false, dtMs: TICK_MS }, wall, boots);
    }
    expect(next.h).toBe(20);
    expect(next.x).toBeGreaterThan(3);
  });
});
