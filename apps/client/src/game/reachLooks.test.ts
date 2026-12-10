import { describe, expect, test } from "vitest";
import {
  AIR_SPRITES,
  STRAND_ORBIT,
  airMote,
  decorOf,
  dimmed,
  parseStrands,
  pieceMarks,
  roomLookAt,
  strandSpot,
} from "./reachLooks";
import { content, layoutOf, type DungeonDef } from "@azalea/content";
import { lookups } from "../net/WorldMirror";

describe("Wisteria Reach on screen (v0.7, row 12, D-268)", () => {
  test("strands are read from the synced field, an undone one marked with a tilde", () => {
    expect(parseStrands("aspect.flame,~aspect.water,aspect.dream")).toEqual([
      { aspect: "aspect.flame", undone: false },
      { aspect: "aspect.water", undone: true },
      { aspect: "aspect.dream", undone: false },
    ]);
    expect(parseStrands("")).toEqual([]);
    expect(parseStrands(undefined)).toEqual([]);
  });

  test("strands turn evenly round their creature, and hold still with less motion", () => {
    const spots = [0, 1, 2].map((i) => strandSpot(i, 3, 0, true));
    expect(spots[0]).toEqual({ dx: 0, dy: -Math.round(STRAND_ORBIT.radius * 0.6) });
    for (const spot of spots) {
      const r = Math.hypot(spot.dx, spot.dy / 0.6);
      expect(Math.abs(r - STRAND_ORBIT.radius)).toBeLessThanOrEqual(2);
    }
    expect(strandSpot(0, 3, 1200, true)).not.toEqual(strandSpot(0, 3, 0, true));
    expect(strandSpot(0, 3, 1200, false)).toEqual(strandSpot(0, 3, 0, false));
  });

  test("every lock and well of the Study shows its aspect's phial, and every shelf its reagent", () => {
    const marks = pieceMarks({ dungeon: "dungeon.reach_study" } as Parameters<
      typeof pieceMarks
    >[0]);
    const kinds = new Set(marks.map((one) => one.kind));
    expect(kinds).toEqual(new Set(["lock", "well", "shelf"]));
    for (const mark of marks.filter((one) => one.kind !== "shelf")) {
      expect(mark.sprite).toMatch(/^item\.poison_flask@phial/);
    }
    expect(marks.some((one) => one.kind === "shelf" && one.sprite.length > 0)).toBe(true);
    expect(pieceMarks(null)).toEqual([]);
  });
});

describe("the Reach's look (v0.7, row 12b, D-269)", () => {
  const STUDY = "dungeon.reach_study";
  const def = content.dungeons.find((one) => one.id === STUDY) as DungeonDef;
  const placed = (id: string) => {
    const found = layoutOf(def, lookups.room).find((one) => one.def.id === id);
    if (!found) throw new Error(id);
    return found;
  };

  test("the room under a point says its look: the wood is dim with fireflies, the garden is not dim", () => {
    const wood = placed("room.reach_lantern_grove");
    expect(roomLookAt(STUDY, wood.x + 2.5, wood.y + 2.5)).toMatchObject({
      dim: 0.35,
      air: "fireflies",
    });
    const lawn = placed("room.reach_arrival_lawn");
    const look = roomLookAt(STUDY, lawn.x + 1.5, lawn.y + 1.5);
    expect(look?.air).toBe("petals");
    expect(look?.dim).toBeUndefined();
    const knot = placed("room.knot_unraveled");
    expect(roomLookAt(STUDY, knot.x + 1, knot.y + 1)?.dim).toBeLessThan(
      roomLookAt(STUDY, placed("room.knot_landing").x + 1, placed("room.knot_landing").y + 1)
        ?.dim ?? 0,
    );
    expect(roomLookAt(null, 0, 0)).toBeUndefined();
  });

  test("a dim room darkens the light by its share, never past 0.7", () => {
    expect(dimmed({ r: 1, g: 1, b: 1 }, 0.35)).toEqual({ r: 0.65, g: 0.65, b: 0.65 });
    expect(dimmed({ r: 1, g: 0.5, b: 1 }, 2).g).toBeCloseTo(0.15);
    expect(dimmed({ r: 1, g: 1, b: 1 }, 0)).toEqual({ r: 1, g: 1, b: 1 });
  });

  test("decor is scattered on plain ground by the room's density, the same every time, never on a chest", () => {
    const decor = decorOf(STUDY);
    expect(decor).toEqual(decorOf(STUDY));
    expect(decor.length).toBeGreaterThan(40);
    for (const one of decor) {
      const room = layoutOf(def, lookups.room).find(
        (r) => one.x >= r.x && one.y >= r.y && one.x < r.x + r.w && one.y < r.y + r.h,
      );
      expect(room?.def.look?.decor?.sprites).toContain(one.sprite);
      expect(room?.def.rows[one.y - (room?.y ?? 0)]?.[one.x - (room?.x ?? 0)]).toBe(".");
      expect(
        (room?.def.chests ?? []).some(
          (c) => c.at[0] === one.x - (room?.x ?? 0) && c.at[1] === one.y - (room?.y ?? 0),
        ),
      ).toBe(false);
      expect(Math.abs(one.dx)).toBeLessThanOrEqual(3);
    }
    expect(decorOf(null)).toEqual([]);
  });

  test("a mote of air is worked out from the time alone, stays near the view and fades in and out", () => {
    const rect = { left: 100, top: 50, width: 320, height: 180 };
    for (const air of Object.keys(AIR_SPRITES) as (keyof typeof AIR_SPRITES)[]) {
      for (let i = 0; i < 6; i++) {
        const mote = airMote(air, i, 12345 + i * 300, rect);
        expect(mote).toEqual(airMote(air, i, 12345 + i * 300, rect));
        expect(AIR_SPRITES[air]).toContain(mote.sprite);
        expect(mote.px).toBeGreaterThan(rect.left - 40);
        expect(mote.px).toBeLessThan(rect.left + rect.width + 40);
        expect(mote.py).toBeGreaterThan(rect.top - 40);
        expect(mote.py).toBeLessThan(rect.top + rect.height + 50);
        expect(mote.alpha).toBeGreaterThanOrEqual(0);
        expect(mote.alpha).toBeLessThanOrEqual(1);
      }
    }
    // A petal drifts down over its life.
    const early = airMote("petals", 0, 100, rect);
    const later = airMote("petals", 0, 2500, rect);
    expect(later.py).toBeGreaterThan(early.py);
  });
});
