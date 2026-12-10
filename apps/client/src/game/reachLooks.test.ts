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
import { readFileSync } from "node:fs";
import { SPRITES } from "@azalea/art";
import {
  blockSprites,
  content,
  layoutOf,
  walkDungeon,
  type BlockDef,
  type DungeonDef,
  type ItemDef,
  type TileEntityDef,
} from "@azalea/content";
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

/**
 * Acceptance 334 (v0.7, 10.1 to 10.3), the drawing check of row 14a: what
 * the island and the magic look like is all declared in content and the atlas.
 * The draw calls at 1920x1080 and the phone's frame rate are the owner's
 * check in play (section 16, D-271).
 */
describe("334: Wisteria Reach and the magic are all lit, varied, dressed and in the atlas", () => {
  const island = content.islands.find((one) => one.id === "island.wisteria_reach");
  const def = content.dungeons.find((one) => one.id === island?.dungeon) as DungeonDef;
  const rooms = def.floors.flatMap((floor) => floor.rooms.map((one) => one.room));
  const sprites = new Set(Object.keys(SPRITES));

  test("every magic piece, calling tool and glowing block of the Reach declares a light", () => {
    const tes = content.tileEntities as readonly TileEntityDef[];
    const magic = tes.filter(
      (one) => one.tags.includes("magic") || one.tags.includes("magic_flower"),
    );
    expect(magic.length).toBeGreaterThan(40);
    for (const piece of magic) {
      expect(
        piece.components.some((c) => c.kind === "light"),
        piece.id,
      ).toBe(true);
    }
    const tools = (content.items as readonly ItemDef[]).filter((one) =>
      one.tags.includes("calling_tool"),
    );
    expect(tools).toHaveLength(8);
    for (const tool of tools) expect(tool.light, tool.id).toBeDefined();
    for (const id of ["block.glow_moss_patch", "block.geode"]) {
      const block = (content.blocks as readonly BlockDef[]).find((one) => one.id === id);
      expect(block?.light, id).toBeDefined();
    }
  });

  test("every natural ground of the island has 3 or 4 top looks, each in the atlas", () => {
    const grounds = new Set<string>();
    for (const floor of def.floors.slice(0, 1)) grounds.add(floor.ground);
    for (const id of rooms) {
      const room = lookups.room(id);
      if (room?.ground && /^room\.reach_/.test(id)) grounds.add(room.ground);
    }
    expect([...grounds].sort()).toEqual([
      "block.reach_geode",
      "block.reach_moss",
      "block.reach_turf",
    ]);
    for (const id of grounds) {
      const block = content.blocks.find((one) => one.id === id) as BlockDef;
      const tops = blockSprites(block).filter((one) => one.includes(".top"));
      expect(tops.length, id).toBeGreaterThanOrEqual(3);
      expect(tops.length, id).toBeLessThanOrEqual(4);
      for (const top of tops) expect(sprites.has(top), top).toBe(true);
    }
  });

  test("every room names a decor set, and with the decor laid the map still walks whole", () => {
    for (const id of rooms) {
      const decor = lookups.room(id)?.look?.decor;
      expect(decor, id).toBeDefined();
      for (const sprite of decor?.sprites ?? []) expect(sprites.has(sprite), sprite).toBe(true);
    }
    // Decor lies only on plain ground and never under a chest, a link or a
    // captive, and it is drawing only, so the walk the content check proves
    // is the walk a player has with every decor on screen.
    const laid = layoutOf(def, lookups.room);
    const decor = decorOf(def.id);
    expect(decor.length).toBeGreaterThan(100);
    for (const one of decor) {
      const room = laid.find(
        (r) => one.x >= r.x && one.y >= r.y && one.x < r.x + r.w && one.y < r.y + r.h,
      );
      expect(room?.def.rows[one.y - (room?.y ?? 0)]?.[one.x - (room?.x ?? 0)]).toBe(".");
    }
    const te = (id: string) => content.tileEntities.find((one) => one.id === id);
    const walk = walkDungeon(def, {
      room: lookups.room,
      role: (id) => te(id)?.components.find((c) => c.kind === "fixture")?.role,
      blocksMovement: (id) => te(id)?.blocksMovement === true,
      isDock: (id) => te(id)?.components.some((c) => c.kind === "dock") === true,
      parents: (id) => {
        const parents = content.aspects.find((one) => one.id === id)?.parents;
        return parents?.length === 2 ? parents : undefined;
      },
    });
    expect(walk.problems).toEqual([]);
    expect(new Set(walk.order)).toEqual(new Set(rooms));
  });

  test("every set piece of 10.3 is in the atlas, or waits for its bake in section 17", () => {
    const spec = readFileSync(
      new URL("../../../../docs/28-milestone-v0.7-spec.md", import.meta.url),
      "utf8",
    );
    const table = spec.slice(spec.indexOf("### 10.3"), spec.indexOf("### 10.4"));
    const pieces = [...table.matchAll(/^\| `(fx\.[a-z_]+)` \|/gm)].map((one) => one[1] ?? "");
    expect(pieces).toHaveLength(11);
    const waiting = spec.slice(spec.indexOf("### Art waiting for Dotquill and pixelfx"));
    for (const piece of pieces) {
      const baked = sprites.has(piece);
      const listed = waiting.includes(`\`${piece}\``);
      expect(baked || listed, piece).toBe(true);
    }
  });
});
