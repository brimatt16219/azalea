import { describe, expect, test } from "vitest";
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
  type SpeciesDef,
} from "@azalea/content";
import { decorOf } from "./reachLooks";
import { lookups } from "../net/WorldMirror";

/**
 * Acceptance 366 (v0.8, 10.2 and 10.3): the Overgrown Ark's natural grounds
 * have 3 or 4 top looks, its rooms name decor, and every set piece is in the
 * atlas or waits for its bake in section 17. The owner's visual review of the
 * rings and set pieces is theirs, in play (10.5).
 */
describe("366: the Overgrown Ark is varied, dressed and its set pieces accounted for", () => {
  const island = content.islands.find((one) => one.id === "island.overgrown_ark");
  const def = content.dungeons.find((one) => one.id === island?.dungeon) as DungeonDef;
  const rooms = def.floors.flatMap((floor) => floor.rooms.map((one) => one.room));
  const sprites = new Set(Object.keys(SPRITES));

  test("every natural ground of the island has 3 or 4 top looks, each in the atlas", () => {
    const grounds = new Set<string>();
    for (const floor of def.floors.slice(0, 1)) grounds.add(floor.ground);
    for (const id of rooms) {
      const room = lookups.room(id);
      if (room?.ground && /^room\.ark_/.test(id)) grounds.add(room.ground);
    }
    expect([...grounds].sort()).toEqual([
      "block.ark_deck",
      "block.ark_glade",
      "block.ark_meadow",
      "block.ark_soil",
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
      crosses: (id) => {
        const grown = (content.species as readonly SpeciesDef[]).find((one) => one.id === id);
        const crosses = grown && grown.kind !== "tree" ? (grown.crosses ?? []) : [];
        return crosses.map((one) => [one.a, one.b] as const);
      },
      seedOf: (id) =>
        (content.items as readonly ItemDef[]).find((item) => {
          const placed = item.places ? te(item.places) : undefined;
          return placed?.components.some((c) => c.kind === "growable" && c.species === id);
        })?.id,
    });
    expect(walk.problems).toEqual([]);
  });

  test("every set piece of 10.3 is in the atlas, or waits for its bake in section 17", () => {
    const spec = readFileSync(
      new URL("../../../../docs/29-milestone-v0.8-spec.md", import.meta.url),
      "utf8",
    );
    const table = spec.slice(spec.indexOf("### 10.3"), spec.indexOf("### 10.4"));
    const pieces = [...new Set([...table.matchAll(/`(fx\.[a-z_]+)`/g)].map((one) => one[1] ?? ""))];
    expect(pieces).toHaveLength(6);
    const waiting = spec.slice(spec.indexOf("### Art waiting for pixelfx"));
    for (const piece of pieces) {
      const baked = sprites.has(piece);
      const listed = waiting.includes(`\`${piece}\``);
      expect(baked || listed, piece).toBe(true);
    }
  });
});
