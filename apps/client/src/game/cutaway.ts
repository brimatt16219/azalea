import { ZONE_LAYERS, blockAt, type Grid } from "@azalea/sim";

/**
 * What is cut away around the player so they can see and reach what they
 * stand by (issue 164): the blocks just south of them, drawn over their
 * cell and the cells beside it, are thinned, and a roof over their head is
 * hidden with everything joined to it.
 */
export interface Cutaway {
  x: number;
  y: number;
  /** The layer of the ground underfoot. */
  ground: number;
  /** The cells of the roof over the player and everything joined to it above it, as "x,y,z". */
  roof: ReadonlySet<string>;
}

/** Columns either side of the player whose southern blocks are thinned. */
export const CUT_COLUMNS = 1;
/** Rows south of the player whose blocks are thinned. */
export const CUT_ROWS = 2;
/** How far from the player a roof is hidden, in tiles. */
export const ROOF_RADIUS = 12;
/** The most roof cells hidden at once. */
const ROOF_CELLS = 4096;

const NEIGHBORS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
] as const;

const keyOf = (x: number, y: number, z: number) => `${x},${y},${z}`;

/**
 * The cutaway for a player standing at `x, y` on the ground of layer
 * `ground`. A roof is the first block over the head (two layers above the
 * ground underfoot hold the body); it is hidden with every block joined to
 * it at its layer and above, within `ROOF_RADIUS`, so a canopy or a house's
 * roof goes but the next house stays.
 */
export function cutawayAt(grid: Grid, x: number, y: number, ground: number): Cutaway {
  const roof = new Set<string>();
  let roofZ = -1;
  for (let z = ground + 3; z < ZONE_LAYERS; z++) {
    if (blockAt(grid, x, y, z) !== 0) {
      roofZ = z;
      break;
    }
  }
  if (roofZ >= 0) {
    const queue: [number, number, number][] = [[x, y, roofZ]];
    roof.add(keyOf(x, y, roofZ));
    while (queue.length > 0 && roof.size < ROOF_CELLS) {
      const next = queue.shift();
      if (!next) break;
      const [cx, cy, cz] = next;
      for (const [dx, dy, dz] of NEIGHBORS) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nz = cz + dz;
        if (nz >= ZONE_LAYERS || Math.abs(nx - x) > ROOF_RADIUS || Math.abs(ny - y) > ROOF_RADIUS)
          continue;
        const key = keyOf(nx, ny, nz);
        if (roof.has(key) || blockAt(grid, nx, ny, nz) === 0) continue;
        roof.add(key);
        queue.push([nx, ny, nz]);
      }
    }
  }
  return { x, y, ground, roof };
}

/**
 * How a cell is drawn and picked under the cutaway: `hide` is gone (a roof)
 * and never picked, `thin` is see-through and picked only when nothing to
 * use stands behind it, null is as always.
 */
export function cutOf(cut: Cutaway, x: number, y: number, z: number): "hide" | "thin" | null {
  if (cut.roof.has(keyOf(x, y, z))) return "hide";
  if (z > cut.ground && y > cut.y && y <= cut.y + CUT_ROWS && Math.abs(x - cut.x) <= CUT_COLUMNS)
    return "thin";
  return null;
}
