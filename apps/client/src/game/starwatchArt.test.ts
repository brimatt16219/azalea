import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { SPRITES } from "@azalea/art";
import {
  blockSprites,
  content,
  type BlockDef,
  type DungeonDef,
  type TileEntityDef,
} from "@azalea/content";
import { lookups } from "../net/WorldMirror";
import { selfSetPieces, type SelfCounts } from "./starwatchLooks";

/**
 * Acceptance 404 (v0.9, 10.3 and 10.4), the drawing check of row 16: Starwatch's
 * natural blocks have their top looks, its rooms name decor, and every set piece
 * of 10.4 is in the atlas. The owner's look in play is section 16's (D-371).
 */
describe("404: Starwatch is drawn, varied and dressed, and 10.4's set pieces are baked", () => {
  const island = content.islands.find((one) => one.id === "island.starwatch");
  const def = content.dungeons.find((one) => one.id === island?.dungeon) as DungeonDef;
  const rooms = def.floors.flatMap((floor) => floor.rooms.map((one) => one.room));
  const sprites = new Set(Object.keys(SPRITES));
  const block = (id: string) => content.blocks.find((one) => one.id === id) as BlockDef;

  test("each ring's ground has 3 or 4 top looks of its own, each in the atlas", () => {
    const grounds = new Set<string>();
    for (const id of rooms) {
      const ground = lookups.room(id)?.ground;
      if (ground && /^room\.sw_/.test(id)) grounds.add(ground);
    }
    expect([...grounds].sort()).toEqual(["block.sw_deck", "block.sw_grove", "block.sw_mosaic"]);
    for (const id of [...grounds, "block.sw_brass"]) {
      const tops = blockSprites(block(id)).filter((one) => one.includes(".top"));
      expect(tops.length, id).toBeGreaterThanOrEqual(3);
      expect(tops.length, id).toBeLessThanOrEqual(4);
      for (const top of tops) {
        expect(sprites.has(top), top).toBe(true);
        // New drawings, not ramp swaps of another block (D-286).
        expect(top.includes("@"), top).toBe(false);
        expect(top.startsWith(`${id}.top`), top).toBe(true);
      }
    }
  });

  test("the floors below and every piece of the island are drawings of their own", () => {
    for (const id of [
      "block.clock_floor",
      "block.clock_wall",
      "block.roots_floor",
      "block.roots_wall",
      "block.starvault_floor",
      "block.starvault_wall",
    ]) {
      const faces = block(id).faces;
      expect(faces?.top, id).toBe(`${id}.top`);
      expect(faces?.front, id).toBe(`${id}.front`);
    }
    const pieces = (content.tileEntities as readonly TileEntityDef[]).filter((one) =>
      one.tags.includes("starwatch"),
    );
    expect(pieces.length).toBeGreaterThanOrEqual(10);
    for (const piece of pieces) {
      for (const sprite of [piece.sprite, ...Object.values(piece.looks ?? {})]) {
        expect(sprites.has(sprite), sprite).toBe(true);
        // Only the old lightwell is an earlier drawing, used as it is.
        if (piece.id !== "te.star_window") expect(sprite.includes("@"), sprite).toBe(false);
      }
    }
  });

  test("every room names a decor set in the atlas, and the floors below are dim", () => {
    for (const id of rooms) {
      const look = lookups.room(id)?.look;
      expect(look?.decor, id).toBeDefined();
      for (const sprite of look?.decor?.sprites ?? [])
        expect(sprites.has(sprite), sprite).toBe(true);
      if (!/^room\.sw_/.test(id)) expect(look?.dim ?? 0, id).toBeGreaterThan(0);
    }
    // The Star Vault holds the darkest night in the game (10.3).
    const vault = rooms.filter((id) => id.startsWith("room.starvault_"));
    const darkest = Math.max(
      ...content.rooms.map((one) => (one as { look?: { dim?: number } }).look?.dim ?? 0),
    );
    for (const id of vault) expect(lookups.room(id)?.look?.dim, id).toBe(darkest);
  });

  test("every set piece of 10.4 is in the atlas", () => {
    const spec = readFileSync(
      new URL("../../../../docs/30-milestone-v0.9-spec.md", import.meta.url),
      "utf8",
    );
    const section = spec.slice(spec.indexOf("### 10.4"), spec.indexOf("### 10.5"));
    const pieces = [...section.matchAll(/`(fx\.[a-z_0-9]+)`/g)].map((match) => match[1] ?? "");
    expect(pieces).toHaveLength(14);
    for (const piece of pieces) expect(sprites.has(piece), piece).toBe(true);
  });

  test("our own trace, attunement, glyph, familiar and golem each play their set piece", () => {
    const base: SelfCounts = { traced: 1, attuned: null, glyphs: 2, bound: 0, golems: 0 };
    expect(selfSetPieces(undefined, base)).toEqual([]);
    expect(selfSetPieces(base, base)).toEqual([]);
    expect(selfSetPieces(base, { ...base, traced: 2 })).toEqual(["fx.trace_done"]);
    expect(selfSetPieces(base, { ...base, attuned: "constellation.plough" })).toEqual([
      "fx.attune",
    ]);
    expect(selfSetPieces(base, { ...base, glyphs: 3, bound: 1, golems: 1 })).toEqual([
      "fx.glyph_learn",
      "fx.familiar_bind",
      "fx.golem_wake",
    ]);
  });
});
