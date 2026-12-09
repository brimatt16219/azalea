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
 * How high the top of each quarter of a block stands above the floor of its
 * cell, in half layers (issue #244): 2 for a full block, 1 for a slab. Stairs
 * have a low tread (1) on one half and a high back (2) on the half they climb
 * toward.
 */
export type QuarterLevels = Record<Quarter, number>;

export function stairLevels(facing: "n" | "e" | "s" | "w"): QuarterLevels {
  switch (facing) {
    case "n":
      return { nw: 2, ne: 2, sw: 1, se: 1 };
    case "s":
      return { nw: 1, ne: 1, sw: 2, se: 2 };
    case "e":
      return { nw: 1, ne: 2, sw: 1, se: 2 };
    case "w":
      return { nw: 2, ne: 1, sw: 2, se: 1 };
  }
}

/** One rectangle of a face: where it is cut from, and where it goes. */
export interface Cut {
  /** Where it is cut from in the edge set, in pixels. A plain cut comes from the block's own face. */
  sx: number;
  sy: number;
  /** Where it goes, from the top left of the quarter or the half it is part of. */
  dx: number;
  dy: number;
  width: number;
  height: number;
  /** Plain ground: the block's own face, with no edge. */
  plain: boolean;
}

const CORNER_OFFSET: Record<Quarter, readonly [number, number]> = {
  nw: [0, 0],
  ne: [4, 0],
  sw: [0, 4],
  se: [4, 4],
};

/**
 * The piece at one corner of a quarter. `joins(dx, dy)` says whether the
 * quarter that way (in quarter steps) carries the ground on at this height.
 * The south side never has an edge, since a front hangs there: a corner
 * toward the south is an inner corner only when ground goes on to the south.
 */
export function cornerPiece(joins: (dx: number, dy: number) => boolean, corner: Quarter): TopPiece {
  const cx = corner === "nw" || corner === "sw" ? -1 : 1;
  if (corner === "nw" || corner === "ne") {
    return topPiece({ vertical: joins(0, -1), horizontal: joins(cx, 0), across: joins(cx, -1) });
  }
  return topPiece({
    vertical: true,
    horizontal: joins(cx, 0),
    across: !joins(0, 1) || joins(cx, 1),
  });
}

const QUARTER_OF: Record<"n" | "s", Record<"w" | "e", Quarter>> = {
  n: { w: "nw", e: "ne" },
  s: { w: "sw", e: "se" },
};

/**
 * How one quarter of a top is drawn (issue #244). `joins` is as for
 * `cornerPiece`. One piece of 8 by 8 when its corners are those of a block
 * among neighbors all of a kind, as before; otherwise four pieces of 4 by 4,
 * one per corner. These let a quarter have an edge on a side inside its own
 * cell (a stair's high back over its tread) or on both of its sides at once.
 */
export function quarterCuts(quarter: Quarter, joins: (dx: number, dy: number) => boolean): Cut[] {
  const corners: Record<Quarter, TopPiece> = {
    nw: cornerPiece(joins, "nw"),
    ne: cornerPiece(joins, "ne"),
    sw: cornerPiece(joins, "sw"),
    se: cornerPiece(joins, "se"),
  };
  const ns = quarter === "nw" || quarter === "ne" ? "n" : "s";
  const we = quarter === "nw" || quarter === "sw" ? "w" : "e";
  const otherNs = ns === "n" ? "s" : "n";
  const otherWe = we === "w" ? "e" : "w";
  const outer = corners[quarter];
  const verticalJoined = outer !== "outer" && outer !== "north";
  const horizontalJoined = outer !== "outer" && outer !== "side";
  // What a whole piece draws at its other three corners: the outer edges run
  // on along their sides, and the inside is plain.
  const whole =
    corners[QUARTER_OF[ns][otherWe]] === (ns === "n" && !verticalJoined ? "north" : "center") &&
    corners[QUARTER_OF[otherNs][we]] === (horizontalJoined ? "center" : "side") &&
    corners[QUARTER_OF[otherNs][otherWe]] === "center";
  if (whole) {
    const source = topSource(quarter, outer);
    if (outer === "center" || !source)
      return [{ sx: 0, sy: 0, dx: 0, dy: 0, width: 8, height: 8, plain: true }];
    return [{ sx: source[0], sy: source[1], dx: 0, dy: 0, width: 8, height: 8, plain: false }];
  }
  return QUARTERS.map(({ quarter: corner }) => {
    const [ox, oy] = CORNER_OFFSET[corner];
    const piece = corners[corner];
    const source = topSource(corner, piece);
    if (piece === "center" || !source)
      return { sx: 0, sy: 0, dx: ox, dy: oy, width: 4, height: 4, plain: true };
    const [sx, sy] = source;
    return { sx: sx + ox, sy: sy + oy, dx: ox, dy: oy, width: 4, height: 4, plain: false };
  });
}

/**
 * How one half of a front is drawn (issue #244), `height` pixels tall: 12 for
 * a full block, 6 for a slab, a stair's tread or its riser. A half has an end
 * on each side where what stands beside it does not carry the same front on
 * (`ends`). One piece of 8 when it has at most the end its own side of the
 * template has, as before; otherwise two of 4, so a half can end on its inner
 * side (where a stair's high back meets its tread) or on both sides. A piece
 * takes the bottom rows of the template, with the underside, as a slab's
 * front does. The cuts are placed from the half's top left.
 */
export function frontCuts(
  side: "left" | "right",
  height: number,
  overNothing: boolean,
  ends: { left: boolean; right: boolean },
): Cut[] {
  const sy = (overNothing ? 0 : 12) + 12 - height;
  const middle = side === "left" ? 16 : 24;
  const { left, right } = ends;
  const columns: (readonly [number, number, number])[] =
    !left && !right
      ? [[middle, 0, 8]]
      : left && !right && side === "left"
        ? [[0, 0, 8]]
        : !left && right && side === "right"
          ? [[40, 0, 8]]
          : [
              [left ? 0 : middle, 0, 4],
              [right ? 44 : middle + 4, 4, 4],
            ];
  const plain = !left && !right && !overNothing;
  return columns.map(([sx, dx, width]) => ({ sx, sy, dx, dy: 0, width, height, plain }));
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
