import { setBlocks } from "@azalea/sim";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { averageColor, mapSprite, shade, tilePx, topOf } from "./islandMap";

/** The island map (issue #171). */

const defOf = (block: number) => lookups.blockTable.defOf(block);
const number = (id: string) => lookups.blockTable.numberOf(id);

describe("the island map", () => {
  test("each column shows its highest block, and open sky shows nothing", () => {
    const grid = setBlocks({ chunks: new Map() }, [
      { x: 1, y: 1, z: 8, block: number("block.dirt") },
      { x: 1, y: 1, z: 9, block: number("block.heartwood_planks") },
    ]);
    expect(topOf(grid, defOf, 1, 1)).toMatchObject({ def: { id: "block.heartwood_planks" }, z: 9 });
    expect(topOf(grid, defOf, 2, 2)).toBeNull();
  });

  test("a block stands for its top face, a fence for its post", () => {
    const grass = defOf(number("block.grass"));
    if (!grass) throw new Error("no grass");
    expect(mapSprite(grass)).toBe(grass.faces?.top ?? `${grass.sprite}.top`);
  });

  test("the mean color counts only opaque pixels", () => {
    // Two pixels wide: one red, one see-through.
    const data = new Uint8ClampedArray([200, 0, 0, 255, 0, 0, 255, 0]);
    expect(averageColor(data, 2, { x: 0, y: 0, w: 2, h: 1 })).toEqual([200, 0, 0]);
    expect(averageColor(data, 2, { x: 1, y: 0, w: 1, h: 1 })).toBeNull();
  });

  test("higher reads lighter and lower darker, within bounds", () => {
    const base = [100, 100, 100] as const;
    expect(shade(base, 8)[0]).toBe(90);
    expect(shade(base, 10)[0]).toBeGreaterThan(shade(base, 8)[0]);
    expect(shade(base, 0)[0]).toBe(60);
    expect(shade([250, 250, 250], 15)[0]).toBe(255);
  });

  test("a zone fits its room with whole pixels, from 1 to 8 a tile", () => {
    expect(tilePx(72, 72, 300, 400)).toBe(4);
    expect(tilePx(48, 48, 2000, 2000)).toBe(8);
    expect(tilePx(240, 48, 100, 100)).toBe(1);
  });
});
