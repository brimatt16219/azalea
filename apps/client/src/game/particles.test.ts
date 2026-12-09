import { describe, expect, test } from "vitest";
import {
  SPRAY,
  sprayArc,
  sprayDue,
  sprayOffsets,
  DRIFT,
  GLINTS,
  RAIN,
  countFor,
  driftPiece,
  glintBurst,
  callingRing,
  CALLING_RING,
  glintTravel,
  hash01,
  rainDrop,
  rainSplash,
  type View,
} from "./particles";

const view: View = { left: 40, top: -200, width: 320, height: 180 };

describe("engine particles (D-064)", () => {
  test("the steady number is steady, and spread between 0 and 1", () => {
    expect(hash01(3, 7)).toBe(hash01(3, 7));
    const many = Array.from({ length: 500 }, (_, i) => hash01(i, 1));
    expect(Math.min(...many)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...many)).toBeLessThan(1);
    const mean = many.reduce((sum, value) => sum + value, 0) / many.length;
    expect(mean).toBeGreaterThan(0.4);
    expect(mean).toBeLessThan(0.6);
  });

  test("a bigger view holds more, the low setting half", () => {
    expect(countFor(view, 100, false)).toBe(100);
    expect(countFor({ ...view, width: 640 }, 100, false)).toBe(200);
    expect(countFor(view, 100, true)).toBe(50);
    expect(countFor({ ...view, width: 1, height: 1 }, 100, false)).toBe(1);
  });
});

describe("rain (D-064)", () => {
  test("every drop stays on screen, give or take its own height", () => {
    for (let i = 0; i < 200; i++) {
      for (const timeMs of [0, 333, 5_000, 987_654]) {
        const { px, py } = rainDrop(i, timeMs, view);
        expect(px).toBeGreaterThanOrEqual(view.left - RAIN.margin);
        expect(px).toBeLessThanOrEqual(view.left + view.width + RAIN.margin);
        expect(py).toBeGreaterThanOrEqual(view.top - RAIN.margin);
        expect(py).toBeLessThanOrEqual(view.top + view.height + RAIN.margin);
      }
    }
  });

  test("a drop falls, and leans the way its sprite leans", () => {
    const before = rainDrop(1, 1000, view);
    const after = rainDrop(1, 1050, view);
    const fell = after.py - before.py;
    // Unless it just wrapped around, it went down by its speed and a little to the left.
    if (fell > 0) {
      expect(fell).toBeGreaterThanOrEqual(Math.floor(RAIN.speed[0] * 0.05) - 1);
      expect(fell).toBeLessThanOrEqual(Math.ceil(RAIN.speed[1] * 0.05) + 1);
      expect(after.px).toBeLessThanOrEqual(before.px);
    }
  });

  test("rain belongs to the world: when the camera moves, a drop does not move with it", () => {
    const here = rainDrop(5, 2000, view);
    const there = rainDrop(5, 2000, { ...view, left: view.left + 3 });
    // The same place in the world, unless the move pushed it over the edge and around.
    const span = view.width + 2 * RAIN.margin;
    expect([0, span, -span]).toContain(there.px - here.px);
  });

  test("a splash spot stays put for one turn, then moves", () => {
    const first = rainSplash(2, 10_000, view);
    const soon = rainSplash(2, 10_000 + 50, view);
    if (soon.turn === first.turn) {
      expect([soon.px, soon.py]).toEqual([first.px, first.py]);
      expect(soon.ageMs).toBeCloseTo(first.ageMs + 50);
    }
    const later = rainSplash(2, 10_000 + RAIN.splashEveryMs, view);
    expect(later.turn).toBe(first.turn + 1);
    expect([later.px, later.py]).not.toEqual([first.px, first.py]);
    expect(first.ageMs).toBeGreaterThanOrEqual(0);
    expect(first.ageMs).toBeLessThan(RAIN.splashEveryMs);
  });
});

describe("pickup glints (D-064)", () => {
  test("a few fly out, upward, each pickup a little differently", () => {
    const burst = glintBurst(42);
    expect(burst).toHaveLength(GLINTS.count);
    for (const { vx, vy } of burst) {
      expect(vy).toBeLessThan(0);
      const speed = Math.hypot(vx, vy);
      expect(speed).toBeGreaterThanOrEqual(GLINTS.speed[0]);
      expect(speed).toBeLessThanOrEqual(GLINTS.speed[1]);
    }
    // Some go left and some go right.
    expect(burst.some(({ vx }) => vx < 0) && burst.some(({ vx }) => vx > 0)).toBe(true);
    expect(glintBurst(42)).toEqual(burst);
    expect(glintBurst(43)).not.toEqual(burst);
  });

  test("a glint starts fast and is still when it fades", () => {
    expect(glintTravel(0)).toBe(0);
    const early = glintTravel(60) - glintTravel(0);
    const late = glintTravel(GLINTS.lifeMs) - glintTravel(GLINTS.lifeMs - 60);
    expect(early).toBeGreaterThan(late * 3);
    expect(glintTravel(GLINTS.lifeMs + 500)).toBe(glintTravel(GLINTS.lifeMs));
  });
});

describe("the drift (11.4)", () => {
  const inView = (piece: { px: number; py: number }) =>
    piece.px >= view.left - DRIFT.margin &&
    piece.px <= view.left + view.width + DRIFT.margin &&
    piece.py >= view.top - DRIFT.margin &&
    piece.py <= view.top + view.height + DRIFT.margin;

  test("a piece floats away from the edge the current comes from", () => {
    // North, east, south, west: down, left, up and right across the screen.
    const ways = [0, 1, 2, 3].map((current) => {
      const from = driftPiece(2, 1000, view, current);
      const to = driftPiece(2, 1500, view, current);
      return [Math.sign(to.px - from.px), Math.sign(to.py - from.py)];
    });
    expect(ways[0]?.[1]).toBe(1);
    expect(ways[1]?.[0]).toBe(-1);
    expect(ways[2]?.[1]).toBe(-1);
    expect(ways[3]?.[0]).toBe(1);
  });

  test("pieces stay around the view, wrap forever and use every kind of piece", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      for (const timeMs of [0, 12_345, 9_999_999]) {
        const piece = driftPiece(i, timeMs, view, i % 4);
        expect(inView(piece)).toBe(true);
        seen.add(piece.sprite);
      }
    }
    expect(seen).toEqual(new Set(DRIFT.sprites));
  });

  test("a windy day moves it faster, and the same moment is the same place", () => {
    const calm = Math.abs(driftPiece(5, 400, view, 3).px - driftPiece(5, 0, view, 3).px);
    const windy = Math.abs(driftPiece(5, 400, view, 3, 1.5).px - driftPiece(5, 0, view, 3, 1.5).px);
    expect(windy).toBeGreaterThan(calm);
    expect(driftPiece(7, 777, view, 1)).toEqual(driftPiece(7, 777, view, 1));
  });

  test("only a few on screen", () => {
    expect(countFor(view, DRIFT.per320x180, false)).toBe(4);
    expect(countFor(view, DRIFT.per320x180, true)).toBe(2);
  });
});

describe("a sprinkler's spray (docs/24-milestone-v0.3-spec.md, 10)", () => {
  test("a drop reaches each tile the sprinkler waters", () => {
    expect(sprayOffsets("sides")).toHaveLength(4);
    expect(sprayOffsets("square")).toHaveLength(8);
    expect(sprayOffsets("sides").every(({ dx, dy }) => Math.abs(dx) + Math.abs(dy) === 1)).toBe(
      true,
    );
  });

  test("a drop leaves the head, arcs up and lands on its tile", () => {
    expect(sprayArc(0)).toEqual({ share: 0, lift: 0 });
    expect(sprayArc(SPRAY.lifeMs / 2)).toEqual({ share: 0.5, lift: SPRAY.arcPx });
    expect(sprayArc(SPRAY.lifeMs * 2)).toEqual({ share: 1, lift: 0 });
  });

  test("each sprinkler sprays once a turn, at a moment of its own", () => {
    let count = 0;
    for (let t = 0; t < SPRAY.everyMs * 3; t += 100) if (sprayDue(7, t, t + 100)) count++;
    expect(count).toBe(3);
    const moment = (seed: number) => {
      for (let t = 0; t < SPRAY.everyMs; t += 100) if (sprayDue(seed, t, t + 100)) return t;
      return -1;
    };
    expect(moment(1)).not.toBe(moment(2));
  });
});

describe("a calling's ring (v0.7, 10.4, D-246)", () => {
  test("glints go all the way round, every one lifting off the ground, the same for one seed", () => {
    const ring = callingRing(7, 50);
    expect(ring).toHaveLength(CALLING_RING.count);
    for (const { vy } of ring) expect(vy).toBeLessThan(0);
    expect(ring.some(({ vx }) => vx < -10) && ring.some(({ vx }) => vx > 10)).toBe(true);
    expect(callingRing(7, 50)).toEqual(ring);
    expect(callingRing(8, 50)).not.toEqual(ring);
  });
});
