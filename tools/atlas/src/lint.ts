import { rampOf } from "./palette";
import { categoryOf, type ResolvedSprite } from "./sprite";

/** Categories that must have a full 1 pixel outline (azalea-pixel-art skill, rule 4). */
const OUTLINED = new Set(["item", "char", "creature"]);
/** A few lone pixels are fine (a glint, an eye). More than this reads as noise. */
export const MAX_LONE_PIXELS = 3;
/** Tiles may carry a few single pixels on purpose (a blade tip, a crumb). More reads as noise. */
export const MAX_LONE_PIXELS_TILE = 16;
/** A character layer carries small named marks at 16 pixels wide: a boot shine, a cheek, a buckle. */
export const MAX_LONE_PIXELS_CHAR = 6;

/**
 * Effects baked from pixelfx (D-049) are sparks and motes: lone pixels are what
 * they are made of, and a glow steps through a whole ramp. They are held to the
 * palette like everything else, and to nothing more.
 */
const isEffect = (id: string) => categoryOf(id) === "fx";

type Grid = (string | null)[][];

/** Layers on top of the body have no full outline of their own. The stacked character is checked instead. */
export function isCharacterLayer(id: string): boolean {
  return id.startsWith("char.outfit.") || id.startsWith("char.hair.");
}

/**
 * An edge set (D-067) is a template the client reads in pieces, not a tile
 * that repeats: its borders are transparent where the ground ends, and a
 * blob template holds 21 tiles of texture. Its lone pixels are counted per
 * 16 pixel tile, as a tile's would be. It is made from the block's own faces
 * (D-068), and its outline is a step of the block's ramp that the tone count
 * would take for one more shade, so tones are not counted on it.
 */
export const isEdgeSheet = (id: string) => /\.edge\.(top|front)$/.test(id.split("@")[0] ?? "");
const isTileable = (id: string) => categoryOf(id) === "block" && !isEdgeSheet(id);
const tilesVertically = (id: string) => isTileable(id) && id.split("@")[0]?.endsWith(".top");

function at(grid: Grid, x: number, y: number, wrapX: boolean, wrapY: boolean) {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  if (wrapX) x = (x + width) % width;
  if (wrapY) y = (y + height) % height;
  if (x < 0 || y < 0 || x >= width || y >= height) return undefined;
  return grid[y]?.[x];
}

/** Pixels with no neighbor (8 directions) of the same color. */
export function countLonePixels(grid: Grid, wrapX: boolean, wrapY: boolean): number {
  let lone = 0;
  grid.forEach((row, y) =>
    row.forEach((color, x) => {
      if (color === null) return;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx !== 0 || dy !== 0) && at(grid, x + dx, y + dy, wrapX, wrapY) === color) return;
        }
      }
      lone += 1;
    }),
  );
  return lone;
}

/** Edge pixels (touching transparency or the sprite border) that are not an outline tone. */
export function findOutlineGaps(grid: Grid): { x: number; y: number; color: string }[] {
  const darkest = new Map<string, number>();
  for (const color of grid.flat()) {
    if (color === null) continue;
    const { ramp, index } = rampOf(color);
    darkest.set(ramp, Math.min(darkest.get(ramp) ?? Infinity, index));
  }
  const gaps: { x: number; y: number; color: string }[] = [];
  grid.forEach((row, y) =>
    row.forEach((color, x) => {
      if (color === null) return;
      const onEdge = [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
      ].some(([dx, dy]) => !at(grid, x + (dx ?? 0), y + (dy ?? 0), false, false));
      if (!onEdge) return;
      const { ramp, index } = rampOf(color);
      if (ramp !== "ink" && index !== darkest.get(ramp)) gaps.push({ x, y, color });
    }),
  );
  return gaps;
}

/**
 * Seam check for tiles: the edge where a tile meets its own copy should not
 * be busier than the busiest pair of neighboring lines inside the tile.
 */
export function findSeams(grid: Grid, vertical: boolean): string[] {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const diffRows = (a: number, b: number) =>
    grid[a]?.filter((color, x) => color !== grid[b]?.[x]).length ?? 0;
  const diffCols = (a: number, b: number) => grid.filter((row) => row[a] !== row[b]).length;
  const problems: string[] = [];

  const interiorCols = Math.max(...Array.from({ length: width - 1 }, (_, x) => diffCols(x, x + 1)));
  if (diffCols(width - 1, 0) > interiorCols + 2) {
    problems.push("left and right edges do not tile (visible vertical seam)");
  }
  if (vertical) {
    const interiorRows = Math.max(
      ...Array.from({ length: height - 1 }, (_, y) => diffRows(y, y + 1)),
    );
    if (diffRows(height - 1, 0) > interiorRows + 2) {
      problems.push("top and bottom edges do not tile (visible horizontal seam)");
    }
  }
  return problems;
}

/** Style rules for one sprite. Shape and palette errors are caught earlier by validateSprite. */
export function lintSprite(sprite: ResolvedSprite, options: { holes?: boolean } = {}): string[] {
  const problems: string[] = [];
  const category = categoryOf(sprite.id);
  const tile = isTileable(sprite.id);
  const wrapY = Boolean(tilesVertically(sprite.id));
  if (isEffect(sprite.id)) return problems;

  sprite.frames.forEach((grid, f) => {
    const where = sprite.frames.length > 1 ? `frame ${f}: ` : "";

    const lone = countLonePixels(grid, tile, wrapY);
    const tiles = Math.ceil((grid[0]?.length ?? 0) / 16) * Math.ceil(grid.length / 16);
    const allowed = isEdgeSheet(sprite.id)
      ? MAX_LONE_PIXELS_TILE * tiles
      : tile
        ? MAX_LONE_PIXELS_TILE
        : category === "char"
          ? MAX_LONE_PIXELS_CHAR
          : MAX_LONE_PIXELS;
    if (lone > allowed) {
      problems.push(
        `${where}${lone} lone pixels (at most ${allowed}). Shade with clusters of 3 or more.`,
      );
    }

    if (tile) {
      if (!options.holes && grid.flat().includes(null))
        problems.push(`${where}tiles cannot have transparent pixels`);
      problems.push(...findSeams(grid, wrapY).map((p) => where + p));
    }

    if (OUTLINED.has(category) && !isCharacterLayer(sprite.id)) {
      const gaps = findOutlineGaps(grid);
      const first = gaps[0];
      if (first) {
        problems.push(
          `${where}${gaps.length} edge pixels are not outlined, first at ${first.x},${first.y} ` +
            `(${first.color}). Outline with the darkest tone of the object's own ramp.`,
        );
      }
    }

    if (isEdgeSheet(sprite.id)) return;
    const tones = new Map<string, Set<number>>();
    for (const color of grid.flat()) {
      if (color === null) continue;
      const { ramp, index } = rampOf(color);
      // The darkest tone is the outline, not a shade of the material.
      if (index > 1) tones.set(ramp, (tones.get(ramp) ?? new Set()).add(index));
    }
    for (const [ramp, indexes] of tones) {
      if (indexes.size > 4) {
        problems.push(
          `${where}uses ${indexes.size} tones of ${ramp} besides the outline tone (3 to 4 per material)`,
        );
      }
    }
  });
  return problems;
}
