/**
 * Automatic edges where the ground ends (D-067). Drawing only.
 *
 * A top face is cut into four quarters, and each quarter is a piece of its
 * block's edge set: a blob template of 7 by 3 tiles (`<sprite>.edge.top`),
 * drawn in Dotquill. Which piece depends on the two neighbors beside the
 * quarter and the one across its corner. The south side of a top never has
 * an edge: that is where the front face hangs down from it.
 *
 * A front is cut into a left and a right half, each an end or a middle piece
 * of `<sprite>.edge.front` (3 tiles across, 2 rows): the first row for a
 * front over nothing, with a rounded underside, the second for one that
 * stands on something.
 */

export type Quarter = "nw" | "ne" | "sw" | "se";
export type TopPiece = "outer" | "north" | "side" | "inner" | "center";

/** The quarters of a top, in the order they are drawn, with their offset in the tile. */
export const QUARTERS: readonly { quarter: Quarter; dx: number; dy: number }[] = [
  { quarter: "nw", dx: 0, dy: 0 },
  { quarter: "ne", dx: 8, dy: 0 },
  { quarter: "sw", dx: 0, dy: 8 },
  { quarter: "se", dx: 8, dy: 8 },
];

/**
 * Where each piece is in the blob template, in pixels (the layout of the
 * Dotquill guide, topic tiles): columns 0 to 2 are an island, columns 3 to 5
 * solid ground around a hole at tile (4, 1).
 */
const TOP_SOURCE: Record<Quarter, Partial<Record<TopPiece, readonly [number, number]>>> = {
  nw: { outer: [0, 0], north: [16, 0], side: [0, 16], inner: [80, 32], center: [16, 16] },
  ne: { outer: [40, 0], north: [24, 0], side: [40, 16], inner: [56, 32], center: [24, 16] },
  sw: { side: [0, 24], inner: [80, 8], center: [16, 24] },
  se: { side: [40, 24], inner: [56, 8], center: [24, 24] },
};

/** Which of a quarter's neighbors join it: the one north or south, the one west or east, and the one across. */
export interface QuarterNeighbors {
  vertical: boolean;
  horizontal: boolean;
  across: boolean;
}

/** The piece a quarter takes from what is beside it. */
export function topPiece({ vertical, horizontal, across }: QuarterNeighbors): TopPiece {
  if (!vertical && !horizontal) return "outer";
  if (!vertical) return "north";
  if (!horizontal) return "side";
  return across ? "center" : "inner";
}

/** Where a piece of a quarter is in the template, or undefined for one that cannot happen there. */
export function topSource(
  quarter: Quarter,
  piece: TopPiece,
): readonly [number, number] | undefined {
  return TOP_SOURCE[quarter][piece];
}

/**
 * The pieces of all four quarters of a top. `joins(dx, dy)` says whether the
 * neighbor that way is ground at the same height. South counts as joined,
 * and so do the corners across it while nothing is south.
 */
export function topPieces(joins: (dx: number, dy: number) => boolean): Record<Quarter, TopPiece> {
  const north = joins(0, -1);
  const west = joins(-1, 0);
  const east = joins(1, 0);
  const south = joins(0, 1);
  return {
    nw: topPiece({ vertical: north, horizontal: west, across: joins(-1, -1) }),
    ne: topPiece({ vertical: north, horizontal: east, across: joins(1, -1) }),
    sw: topPiece({ vertical: true, horizontal: west, across: !south || joins(-1, 1) }),
    se: topPiece({ vertical: true, horizontal: east, across: !south || joins(1, 1) }),
  };
}

/** One half of a front: where it is in the template, in pixels. Each half is 8 by 12. */
export function frontSource(
  side: "left" | "right",
  end: boolean,
  overNothing: boolean,
): readonly [number, number] {
  const row = overNothing ? 0 : 12;
  if (side === "left") return [end ? 0 : 16, row];
  return [end ? 40 : 24, row];
}

/**
 * The name of a piece of an atlas frame: the frame, then the piece's
 * rectangle. The scene adds such frames to the atlas the first time one is
 * drawn (`subFrame`).
 */
export function pieceFrame(
  frame: string,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  return `${frame}@${x},${y},${width},${height}`;
}

/** Reads a piece frame's name back: the frame it is cut from and the rectangle. Null for a whole frame. */
export function subFrame(
  name: string,
): { frame: string; x: number; y: number; width: number; height: number } | null {
  const at = name.lastIndexOf("@");
  if (at < 0) return null;
  const [x, y, width, height] = name
    .slice(at + 1)
    .split(",")
    .map(Number);
  if (x === undefined || y === undefined || width === undefined || height === undefined)
    return null;
  if (![x, y, width, height].every(Number.isInteger)) return null;
  return { frame: name.slice(0, at), x, y, width, height };
}
