import { CHUNK_SIZE, ZONE_LAYERS, blockAt, type BlockTable, type Grid } from "@azalea/sim";

/** Pixels in one tile. */
export const TILE = 16;

/** One visible side of a block, placed in world pixels. */
export interface Face {
  kind: "top" | "front";
  /** The cell the face belongs to. */
  x: number;
  y: number;
  z: number;
  /** Atlas frame name. */
  frame: string;
  /** Top left corner in world pixels. */
  px: number;
  py: number;
  width: number;
  height: number;
}

/**
 * Where a point of the world lands on the flat picture
 * (docs/20-milestone-v0.1-spec.md, 11.2). `x` and `y` are in tiles, `h` is a
 * height in half layers. One layer up is one tile up the screen.
 */
export function worldToPixel(x: number, y: number, h: number): { px: number; py: number } {
  return { px: x * TILE, py: (y - h / 2) * TILE };
}

/** A steady pick per cell, so a look never flickers when its strip is rebuilt. */
function cellHash(x: number, y: number, z: number): number {
  return ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
}

/**
 * The faces of one chunk's blocks in one world row `y`, in drawing order
 * (D-043). A top face shows where the cell above is empty. A front face shows
 * unless a full block stands right in front of it, one row to the south.
 */
export function buildStrip(grid: Grid, table: BlockTable, cx: number, y: number): Face[] {
  const faces: Face[] = [];
  const firstX = cx * CHUNK_SIZE;
  for (let z = 0; z < ZONE_LAYERS; z++) {
    for (let x = firstX; x < firstX + CHUNK_SIZE; x++) {
      const def = table.defOf(blockAt(grid, x, y, z));
      if (!def) continue;
      const slab = def.shape === "slab";
      // A slab's top sits half a tile lower, and its front is half as tall.
      const topPy = (y - z - 1) * TILE + (slab ? TILE / 2 : 0);
      const frontHeight = slab ? TILE / 2 : TILE;

      const south = table.defOf(blockAt(grid, x, y + 1, z));
      if (!south || south.shape === "slab") {
        faces.push({
          kind: "front",
          x,
          y,
          z,
          frame: def.faces?.front ?? `${def.sprite}.front`,
          px: x * TILE,
          py: topPy + TILE,
          width: TILE,
          height: frontHeight,
        });
      }

      if (blockAt(grid, x, y, z + 1) === 0) {
        const top = def.faces?.top ?? `${def.sprite}.top`;
        const look = def.topVariants ? cellHash(x, y, z) % def.topVariants : 0;
        faces.push({
          kind: "top",
          x,
          y,
          z,
          frame: look === 0 ? top : `${top}.${look + 1}`,
          px: x * TILE,
          py: topPy,
          width: TILE,
          height: TILE,
        });
      }
    }
  }
  return faces;
}

/**
 * The strips to rebuild after a block changed: its own row and the row north
 * of it (whose front faces it may now cover or uncover), in its own chunk
 * column. Returned as "cx,y" keys.
 */
export function stripsTouchedBy(cells: readonly { x: number; y: number }[]): Set<string> {
  const keys = new Set<string>();
  for (const { x, y } of cells) {
    const cx = Math.floor(x / CHUNK_SIZE);
    keys.add(stripKey(cx, y));
    keys.add(stripKey(cx, y - 1));
  }
  return keys;
}

export function stripKey(cx: number, y: number): string {
  return `${cx},${y}`;
}

/**
 * Drawing order (D-043). A strip is drawn at its row. Anything with its feet
 * in row `y` comes after strip `y` and before strip `y + 1`, and within a row
 * what stands further south, then higher, is drawn later.
 */
export function stripDepth(y: number): number {
  return y;
}

export function entityDepth(y: number, h: number): number {
  const row = Math.floor(y);
  return row + 0.1 + (y - row) * 0.8 + h * 0.001;
}

/** The whole-number zoom for a window: 2 on a small phone, 6 at 1080p (11.2). */
export function zoomFor(width: number, height: number): number {
  return Math.min(6, Math.max(2, Math.floor(Math.min(width, height) / 176)));
}
