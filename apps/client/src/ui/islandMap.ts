import { blockSprites, type BlockDef } from "@azalea/content";
import { ZONE_LAYERS, blockAt, type Grid } from "@azalea/sim";
import type { FrameRect } from "../atlas";

/** Red, green and blue, 0 to 255. */
export type Rgb = readonly [number, number, number];

/** The highest block standing in a column, or null over open sky (issue #171). */
export function topOf(
  grid: Grid,
  defOf: (block: number) => BlockDef | undefined,
  x: number,
  y: number,
): { def: BlockDef; z: number } | null {
  for (let z = ZONE_LAYERS - 1; z >= 0; z--) {
    const block = blockAt(grid, x, y, z);
    if (block === 0) continue;
    const def = defOf(block);
    if (def) return { def, z };
  }
  return null;
}

/** The sprite whose colors stand for a block on the map: its top, or a fence's post. */
export const mapSprite = (def: BlockDef): string | undefined => blockSprites(def)[0];

/** The mean color of a frame's opaque pixels, from an atlas page's pixels. */
export function averageColor(
  data: Uint8ClampedArray,
  pageWidth: number,
  rect: FrameRect,
): Rgb | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const at = (y * pageWidth + x) * 4;
      if ((data[at + 3] ?? 0) < 128) continue;
      r += data[at] ?? 0;
      g += data[at + 1] ?? 0;
      b += data[at + 2] ?? 0;
      n++;
    }
  }
  return n === 0 ? null : [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

/** The ground layer of a home island: blocks above it read lighter, below darker. */
const GROUND = 8;

/** A color lit by its height, so steps and walls read on a flat map (as D-063 does in the world). */
export function shade(color: Rgb, z: number): Rgb {
  const factor = Math.min(1.2, Math.max(0.6, 0.9 + 0.06 * (z - GROUND)));
  const lit = (value: number) => Math.min(255, Math.round(value * factor));
  return [lit(color[0]), lit(color[1]), lit(color[2])];
}

/** Whole screen pixels per tile that fit a zone in the room given, between 1 and 8. */
export function tilePx(tilesW: number, tilesH: number, roomW: number, roomH: number): number {
  const fit = Math.floor(Math.min(roomW / Math.max(1, tilesW), roomH / Math.max(1, tilesH)));
  return Math.min(8, Math.max(1, fit));
}
