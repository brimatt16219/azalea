import { edgeSprites, edgesOf, type BlockDef, type Facing } from "@azalea/content";
import { CHUNK_SIZE, ZONE_LAYERS, blockAt, type BlockTable, type Grid } from "@azalea/sim";
import {
  QUARTERS,
  frontCuts,
  pieceFrame,
  quarterCuts,
  stairLevels,
  topPieces,
  topSource,
  type Cut,
  type Quarter,
  type QuarterLevels,
} from "./edges";
import { frameAt, frameCount } from "./looks";

/** Pixels in one tile: the width of a block, and the depth of its top face. */
export const TILE = 16;

/**
 * Pixels one layer rises on screen: the height of a block's front (D-066).
 * Shorter than a top, as in Core Keeper, so a placed block reads as one block
 * and a wall running across looks as thick as one running up the screen.
 */
export const LAYER = 12;

/** One visible side of a block, placed in world pixels. */
export interface Face {
  /**
   * A shade is the shadow a taller neighbor throws on a top. It is drawn,
   * never picked.
   */
  kind: "top" | "front" | "shade";
  /** The cell the face belongs to. */
  x: number;
  y: number;
  z: number;
  /** Atlas frame name. */
  frame: string;
  /**
   * The sprite the frame belongs to, when it has more than one frame (water).
   * For a piece (`<frame>@x,y,w,h`) the same rectangle is cut from each frame.
   */
  anim?: string;
  /** Moves a little in the wind (D-068). */
  sway?: true;
  /** Top left corner in world pixels. */
  px: number;
  py: number;
  width: number;
  height: number;
  /** How solid it is drawn: a shade's darkness, or a see-through block's (D-068). Left out for 1. */
  alpha?: number;
  /** Its block has room to stand under it, so it is drawn over what stands in its row (issue #188). */
  over?: true;
}

/**
 * How far water lies below the ground around it, in pixels (D-068). Its top
 * is drawn this much lower, and the bank behind it shows above the water.
 */
export const WATER_DROP = 3;

/** How dark a thrown shadow is. */
export const SHADE_ALPHA = 0.3;

/**
 * Where a point of the world lands on the flat picture
 * (docs/20-milestone-v0.1-spec.md, 11.2). `x` and `y` are in tiles, `h` is a
 * height in half layers. One layer up is `LAYER` pixels up the screen.
 */
export function worldToPixel(x: number, y: number, h: number): { px: number; py: number } {
  return { px: x * TILE, py: y * TILE - (h / 2) * LAYER };
}

/** The upper edge of the top face of a full block in cell `z` of row `y`, in world pixels. */
export function topPy(y: number, z: number): number {
  return y * TILE - (z + 1) * LAYER;
}

/** The floor of cell `z` of row `y`: the lower edge of its front, where a thing standing in it plants its feet. */
export function floorPy(y: number, z: number): number {
  return (y + 1) * TILE - z * LAYER;
}

/** A steady pick per cell, so a look never flickers when its strip is rebuilt. */
function cellHash(x: number, y: number, z: number): number {
  return ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
}

/**
 * The visible faces of the block in one cell, in drawing order: the front,
 * then the top (D-043). A top face shows where the cell above is empty. A
 * front face shows unless a full block stands right in front of it, one row
 * to the south.
 */
export function cellFaces(grid: Grid, table: BlockTable, x: number, y: number, z: number): Face[] {
  const block = blockAt(grid, x, y, z);
  const def = table.defOf(block);
  if (!def) return [];
  const facing = table.facingOf(block) ?? "s";
  const at = { x, y, z, px: x * TILE, width: TILE };

  if (def.shape === "ladder") {
    // Flat against the wall it hangs on: the far side of its cell, the near
    // side, or standing along the east or west edge.
    const rise = facing === "n" ? 1 : facing === "s" ? 0 : 0.5;
    const py = floorPy(y - rise, z) - LAYER;
    return [{ ...at, kind: "front", frame: `${def.sprite}.${facing}`, py, height: LAYER }];
  }
  if (def.shape === "fence") {
    // A post, and an arm toward each neighbor it joins. Far arm first, near arm last.
    const joins = (dx: number, dy: number) =>
      fenceJoins(table.defOf(blockAt(grid, x + dx, y + dy, z)));
    const parts = [
      joins(0, -1) ? "arm.n" : null,
      joins(-1, 0) ? "arm.w" : null,
      joins(1, 0) ? "arm.e" : null,
      "post",
      joins(0, 1) ? "arm.s" : null,
    ];
    return parts.flatMap((part) =>
      part
        ? [
            {
              ...at,
              kind: "front" as const,
              frame: `${def.sprite}.${part}`,
              py: floorPy(y, z) - TILE,
              height: TILE,
            },
          ]
        : [],
    );
  }

  if (def.shape === "liquid") return liquidFaces(grid, table, def, x, y, z);
  return groundFaces(grid, table, def, facing, x, y, z);
}

/** Water is see-through, and leaves sway (D-068). Leaves have holes of their own. */
function lookOf(def: BlockDef): Pick<Face, "alpha" | "sway"> {
  return {
    ...(def.seeThrough === undefined ? {} : { alpha: def.seeThrough }),
    ...(def.sways ? { sway: true as const } : {}),
  };
}

/** The frame and the moving sprite of a top, with its look picked per cell. */
function topFrameOf(def: BlockDef, x: number, y: number, z: number) {
  const name = def.faces?.top ?? `${def.sprite}.top`;
  const variant = def.topVariants ? cellHash(x, y, z) % def.topVariants : 0;
  const sprite = variant === 0 ? name : `${name}.${variant + 1}`;
  const frame = frameAt(sprite, 0);
  return { frame, anim: frame === sprite ? undefined : sprite };
}

/** An edge set that has been drawn, or null. */
function drawnSheet(sheet: string | null): string | null {
  return sheet !== null && frameCount(sheet) > 0 ? sheet : null;
}

/**
 * Water: lower than the ground around it, with a shorter front, and foam where
 * it meets anything but water (D-068).
 */
function liquidFaces(
  grid: Grid,
  table: BlockTable,
  def: BlockDef,
  x: number,
  y: number,
  z: number,
): Face[] {
  const faces: Face[] = [];
  const at = { x, y, z, px: x * TILE, width: TILE };
  const top = topPy(y, z) + WATER_DROP;
  const look = lookOf(def);
  const joins = (dx: number, dy: number) =>
    joinsWater(table.defOf(blockAt(grid, x + dx, y + dy, z)));

  if (!coversFront(table.defOf(blockAt(grid, x, y + 1, z)), def)) {
    const front = def.faces?.front ?? `${def.sprite}.front`;
    const height = LAYER - WATER_DROP;
    faces.push({
      ...at,
      ...look,
      kind: "front",
      frame: pieceFrame(front, 0, 0, TILE, height),
      py: top + TILE,
      height,
    });
  }

  if (!coversTop(table.defOf(blockAt(grid, x, y, z + 1)), def)) {
    const { frame, anim } = topFrameOf(def, x, y, z);
    const plain: Face = {
      ...at,
      ...look,
      kind: "top",
      frame,
      ...(anim ? { anim } : {}),
      py: top,
      height: TILE,
    };
    const sheet = drawnSheet(edgeSprites(def).top);
    const pieces = sheet ? topPieces(joins) : null;
    if (!pieces || !sheet || QUARTERS.every(({ quarter }) => pieces[quarter] === "center")) {
      faces.push(plain);
    } else {
      // Quarter by quarter, the foam's frames in step with the water's own.
      const frames = frameCount(sheet);
      for (const { quarter, dx, dy } of QUARTERS) {
        const piece = pieces[quarter];
        const source = topSource(quarter, piece);
        const center = piece === "center" || !source;
        const moves = center ? plain.anim : frames > 1 ? sheet : undefined;
        faces.push({
          ...at,
          ...look,
          kind: "top",
          ...(moves ? { anim: moves } : {}),
          frame: center
            ? pieceFrame(frame, dx, dy, TILE / 2, TILE / 2)
            : pieceFrame(frames <= 1 ? sheet : frameAt(sheet, 0), source[0], source[1], 8, 8),
          px: plain.px + dx,
          py: top + dy,
          width: TILE / 2,
          height: TILE / 2,
        });
      }
    }
  }
  return faces;
}

/** Pixels in a half layer: the front of a slab, a stair's tread above its floor. */
const HALF = LAYER / 2;

/**
 * How high each quarter of a block's top stands above the floor of its cell,
 * in half layers (issue #244), or null for a block that carries no ground.
 * Water counts as full: the ground goes on into a pond level with it.
 */
function quarterLevels(def: BlockDef | undefined, facing: Facing): QuarterLevels | null {
  switch (def?.shape) {
    case "cube":
    case "liquid":
      return { nw: 2, ne: 2, sw: 2, se: 2 };
    case "slab":
      return { nw: 1, ne: 1, sw: 1, se: 1 };
    case "stairs":
      return stairLevels(facing);
    default:
      return null;
  }
}

/**
 * A full block, a slab or stairs (issue #244). Each quarter of the top stands
 * at its own level, so stairs show their low tread and their high back. An
 * edge is drawn where the quarter beside it is not ground at the same level
 * (D-067, D-174), so each step of a stair is edged on its sides, and toward
 * the north where what stands there is lower (D-305). The front
 * on the cell's south side is cut in halves, each as high as the quarter
 * above it, and where a stair's high back stands over its tread the back
 * shows a riser, a front of half a layer.
 */
function groundFaces(
  grid: Grid,
  table: BlockTable,
  def: BlockDef,
  facing: Facing,
  x: number,
  y: number,
  z: number,
): Face[] {
  const faces: Face[] = [];
  const at = { x, y, z };
  const look = lookOf(def);
  const own = quarterLevels(def, facing) ?? { nw: 2, ne: 2, sw: 2, se: 2 };
  // The levels of the quarters around this cell, by quarter, from the 3 by 3 cells around it.
  const near = new Map<number, QuarterLevels | null>();
  const levelAt = (qx: number, qy: number): number => {
    const cx = Math.floor(qx / 2);
    const cy = Math.floor(qy / 2);
    const key = (cx - x + 1) * 3 + (cy - y + 1);
    let levels = near.get(key);
    if (levels === undefined) {
      const block = blockAt(grid, cx, cy, z);
      levels = quarterLevels(table.defOf(block), table.facingOf(block) ?? "s");
      near.set(key, levels);
    }
    if (!levels) return 0;
    const west = qx - cx * 2 === 0;
    return qy - cy * 2 === 0 ? levels[west ? "nw" : "ne"] : levels[west ? "sw" : "se"];
  };

  const edges = edgesOf(def);
  const sheets = edgeSprites(def);
  const topSheet = edges === "none" ? null : drawnSheet(sheets.top);
  const frontSheet = edges === "none" ? null : drawnSheet(sheets.front);
  const front =
    def.faces?.front ?? (def.rotates ? `${def.sprite}.front.${facing}` : `${def.sprite}.front`);
  // How tall the front sprite is: a slab's own front is half a layer, every other a whole one.
  const frontRows = def.shape === "slab" ? HALF : LAYER;
  const below = table.defOf(blockAt(grid, x, y, z - 1));
  const overNothing = !(below?.shape === "cube" || below?.shape === "liquid");
  const halves = [
    { side: "left" as const, qx: x * 2, dx: 0, north: own.nw, south: own.sw },
    { side: "right" as const, qx: x * 2 + 1, dx: TILE / 2, north: own.ne, south: own.se },
  ];
  /** The faces of a front's cuts: from the edge set, or plain from the front sprite. */
  const frontFaces = (
    half: (typeof halves)[number],
    cuts: readonly Cut[],
    py: number,
    height: number,
  ): Face[] =>
    cuts.map((cut) => ({
      ...at,
      ...look,
      kind: "front",
      frame: frontSheet
        ? pieceFrame(frontSheet, cut.sx, cut.sy, cut.width, cut.height)
        : pieceFrame(front, half.dx + cut.dx, frontRows - height + cut.dy, cut.width, cut.height),
      px: x * TILE + half.dx + cut.dx,
      py: py + cut.dy,
      width: cut.width,
      height: cut.height,
    }));
  // A half of a front ends on a side where the quarter beside it is not as high (D-174).
  const endsBeside = (qx: number, qy: number, level: number) => ({
    left: levelAt(qx - 1, qy) !== level,
    right: levelAt(qx + 1, qy) !== level,
  });

  if (!coversFront(table.defOf(blockAt(grid, x, y + 1, z)), def)) {
    const cuts = halves.map((half) =>
      frontCuts(
        half.side,
        half.south * HALF,
        overNothing,
        endsBeside(half.qx, y * 2 + 1, half.south),
      ),
    );
    const level = halves[0]?.south ?? 2;
    const even = halves.every((half) => half.south === level);
    if (even && (!frontSheet || cuts.every((half) => half.every((cut) => cut.plain)))) {
      // One whole front, as tall as the block stands.
      const height = level * HALF;
      faces.push({
        ...at,
        ...look,
        kind: "front",
        frame:
          height === frontRows ? front : pieceFrame(front, 0, frontRows - height, TILE, height),
        px: x * TILE,
        py: floorPy(y, z) - height,
        width: TILE,
        height,
      });
    } else {
      halves.forEach((half, i) => {
        const height = half.south * HALF;
        const halfCuts = frontSheet
          ? (cuts[i] ?? [])
          : [{ sx: 0, sy: 0, dx: 0, dy: 0, width: TILE / 2, height, plain: true }];
        faces.push(...frontFaces(half, halfCuts, floorPy(y, z) - height, height));
      });
    }
  }

  if (!coversTop(table.defOf(blockAt(grid, x, y, z + 1)), def)) {
    // A stair's riser: the front of its high back, standing on its tread.
    for (const half of halves) {
      if (half.north <= half.south) continue;
      const height = (half.north - half.south) * HALF;
      const cuts = frontSheet
        ? frontCuts(half.side, height, false, endsBeside(half.qx, y * 2, half.north))
        : [{ sx: 0, sy: 0, dx: 0, dy: 0, width: TILE / 2, height, plain: true }];
      faces.push(
        ...frontFaces(half, cuts, topPy(y, z) + (2 - half.north) * HALF + TILE / 2, height),
      );
    }

    const { frame, anim } = topFrameOf(def, x, y, z);
    const level = own.nw;
    const even = QUARTERS.every(({ quarter }) => own[quarter] === level);
    const quarterCut = QUARTERS.map(({ quarter, dx, dy }) =>
      topSheet
        ? quarterCuts(quarter, (jx, jy) => {
            const qx = x * 2 + dx / 8 + jx;
            const qy = y * 2 + dy / 8 + jy;
            // Toward the north, anything as high or higher joins: its front hangs
            // down over the line, as a stair's riser does over its tread, and a
            // corner cut there would show the sky through the step.
            const level = levelAt(qx, qy);
            return jy < 0 ? level >= own[quarter] : level === own[quarter];
          })
        : [{ sx: 0, sy: 0, dx: 0, dy: 0, width: TILE / 2, height: TILE / 2, plain: true }],
    );
    const top = (quarter: Quarter) => topPy(y, z) + (2 - own[quarter]) * HALF;
    if (even && quarterCut.every((cuts) => cuts.length === 1 && cuts[0]?.plain)) {
      faces.push({
        ...at,
        ...look,
        kind: "top",
        frame,
        ...(anim ? { anim } : {}),
        px: x * TILE,
        py: top("nw"),
        width: TILE,
        height: TILE,
      });
    } else {
      // Quarter by quarter: the block's own top where the ground goes on, and
      // a piece of its edge set where it ends, each edge piece one of the
      // set's looks so a long edge does not repeat.
      const frames = topSheet ? frameCount(topSheet) : 0;
      QUARTERS.forEach(({ quarter, dx, dy }, i) => {
        const edgeFrame =
          !topSheet || frames <= 1
            ? topSheet
            : `${topSheet}#${cellHash(x * 2 + dx / 8, y * 2 + dy / 8, z) % frames}`;
        for (const cut of quarterCut[i] ?? []) {
          faces.push({
            ...at,
            ...look,
            kind: "top",
            ...(cut.plain && anim ? { anim } : {}),
            frame:
              cut.plain || !edgeFrame
                ? pieceFrame(frame, dx + cut.dx, dy + cut.dy, cut.width, cut.height)
                : pieceFrame(edgeFrame, cut.sx, cut.sy, cut.width, cut.height),
            px: x * TILE + dx + cut.dx,
            py: top(quarter) + dy + cut.dy,
            width: cut.width,
            height: cut.height,
          });
        }
      });
    }
    // The light comes from the top left: a block one layer up to the north or
    // the west throws a shadow on this top, so a step up reads as a step up.
    const tall = (dx: number, dy: number) =>
      table.defOf(blockAt(grid, x + dx, y + dy, z + 1))?.shape === "cube";
    if (def.shape === "cube") {
      const north = tall(0, -1);
      const west = tall(-1, 0);
      const shade =
        north && west ? "nw" : north ? "n" : west ? "w" : tall(-1, -1) ? "corner" : null;
      if (shade) {
        faces.push({
          ...at,
          kind: "shade",
          frame: `ui.shade.${shade}`,
          px: x * TILE,
          py: top("nw"),
          width: TILE,
          height: TILE,
          alpha: SHADE_ALPHA,
        });
      }
    }
  }
  return faces;
}

/** Water joins only water: where it meets anything else it has foam (D-068). */
function joinsWater(neighbor: BlockDef | undefined): boolean {
  return neighbor?.shape === "liquid";
}

/**
 * Whether a see-through neighbor lets a face show (D-068): leaves and water
 * hide nothing behind them but more leaves and water.
 */
function seenThrough(neighbor: BlockDef, self: BlockDef): boolean {
  if (neighbor.cutout) return true;
  return neighbor.seeThrough !== undefined && self.seeThrough === undefined;
}

/** A full block right in front hides a front face. Anything lower, thinner or see-through does not. */
function coversFront(south: BlockDef | undefined, self: BlockDef): boolean {
  if (south?.shape !== "cube" && south?.shape !== "liquid") return false;
  return !seenThrough(south, self);
}

/** Whatever fills the cell above hides a top face. A ladder, a fence or something see-through there does not. */
function coversTop(above: BlockDef | undefined, self: BlockDef): boolean {
  if (above === undefined || above.shape === "ladder" || above.shape === "fence") return false;
  return !seenThrough(above, self);
}

/** A fence reaches out to another fence and to a full block. */
function fenceJoins(neighbor: BlockDef | undefined): boolean {
  return neighbor?.shape === "fence" || (neighbor?.shape === "cube" && neighbor.solid);
}

/** The faces of one chunk's blocks in one world row `y`, in drawing order (D-043). */
export function buildStrip(grid: Grid, table: BlockTable, cx: number, y: number): Face[] {
  const faces: Face[] = [];
  const firstX = cx * CHUNK_SIZE;
  for (let z = 0; z < ZONE_LAYERS; z++) {
    for (let x = firstX; x < firstX + CHUNK_SIZE; x++) {
      const cell = cellFaces(grid, table, x, y, z);
      if (cell.length > 0 && overhead(grid, x, y, z)) for (const face of cell) face.over = true;
      faces.push(...cell);
    }
  }
  return faces;
}

/**
 * True for a block with room to stand under it: the stack it sits in has two
 * empty layers below it and a floor somewhere under those, as a roof, a
 * canopy or a ceiling has (issue #188). Its faces are drawn after whatever
 * stands in its row, so a roof covers the head of someone under it. A wall or
 * a trunk standing on the ground is not, and nor is ground that floats over
 * open sky (a small island, a pier): nobody stands under it, and drawn late
 * it would cover what stands on it.
 */
export function overhead(grid: Grid, x: number, y: number, z: number): boolean {
  let bottom = z;
  while (bottom > 0 && blockAt(grid, x, y, bottom - 1) !== 0) bottom--;
  if (bottom < 2 || blockAt(grid, x, y, bottom - 1) !== 0 || blockAt(grid, x, y, bottom - 2) !== 0)
    return false;
  for (let below = bottom - 3; below >= 0; below--) {
    if (blockAt(grid, x, y, below) !== 0) return true;
  }
  return false;
}

/**
 * The face drawn on top at a point of the flat picture, in world pixels
 * (11.3). Later rows cover earlier ones, higher layers cover lower ones, and
 * a top covers its own front, so this looks in the reverse of drawing order.
 */
export function faceAt(
  grid: Grid,
  table: BlockTable,
  px: number,
  py: number,
): (Face & { kind: "top" | "front" }) | null {
  for (const face of facesAt(grid, table, px, py)) return face;
  return null;
}

/** Every face at a point of the flat picture, the one drawn on top first. */
export function* facesAt(
  grid: Grid,
  table: BlockTable,
  px: number,
  py: number,
): Generator<Face & { kind: "top" | "front" }> {
  const x = Math.floor(px / TILE);
  const lowest = Math.floor(py / TILE) - 1;
  const highest = Math.floor((py + ZONE_LAYERS * LAYER) / TILE) + 1;
  for (let y = highest; y >= lowest; y--) {
    // Only cells whose faces can reach this spot: from the top of a full block to the foot of its front.
    const zTop = Math.min(ZONE_LAYERS - 1, Math.ceil((floorPy(y, 0) - py) / LAYER) - 1);
    const zLow = Math.max(0, Math.ceil((topPy(y, 0) - py) / LAYER));
    for (let z = zTop; z >= zLow; z--) {
      const faces = cellFaces(grid, table, x, y, z);
      for (let i = faces.length - 1; i >= 0; i--) {
        const face = faces[i];
        if (!face || face.kind === "shade") continue;
        const inside = px >= face.px && px < face.px + face.width;
        if (inside && py >= face.py && py < face.py + face.height)
          yield { ...face, kind: face.kind };
      }
    }
  }
}

/**
 * The strips to rebuild after a block changed: its own row, the row north of
 * it (whose front faces it may now cover or uncover) and the row south of it
 * (a fence there may reach for it), in its own chunk column and in the next
 * one when it sits on the edge. Returned as "cx,y" keys.
 */
export function stripsTouchedBy(cells: readonly { x: number; y: number }[]): Set<string> {
  const keys = new Set<string>();
  for (const { x, y } of cells) {
    // A fence beside it, in the next chunk over or the next row down, may gain or lose an arm,
    // and a top to the south or the east may gain or lose a shadow.
    for (const cx of new Set([x - 1, x, x + 1].map((near) => Math.floor(near / CHUNK_SIZE)))) {
      for (const row of [y - 1, y, y + 1]) keys.add(stripKey(cx, row));
    }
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

/** Where the overhead faces of row `y` are drawn: after all that stands in the row, before the next. */
export function overDepth(y: number): number {
  return y + 0.95;
}

export function entityDepth(y: number, h: number): number {
  const row = Math.floor(y);
  return row + 0.1 + (y - row) * 0.8 + h * 0.001;
}

/** An effect at a spot: just over whatever stands there, under a roof over it (issue #186). */
export function effectDepth(y: number, h: number): number {
  return entityDepth(y, h) + 0.0005;
}

/** The whole-number zoom for a window: 2 on a small phone, 6 at 1080p (11.2). */
export function zoomFor(width: number, height: number): number {
  return Math.min(6, Math.max(2, Math.floor(Math.min(width, height) / 176)));
}
