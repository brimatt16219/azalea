import {
  CHUNK_CELLS,
  CHUNK_SIZE,
  ZONE_LAYERS,
  cellIndex,
  facedBlockId,
  type BlockTable,
  type Chunk,
  type Grid,
  type ZoneBounds,
  type ZoneView,
} from "@azalea/sim";

/**
 * The view turned a quarter at a time (issue #233). The world never turns:
 * its cells, saves and messages stay as they are, and only the client looks
 * at it from another side. Everything the scene draws is "view space", the
 * world turned `turn` quarters clockwise on the screen, so the renderer, the
 * aim and the cutaway work as they always have and know nothing of turning.
 * At 0 view space is the world itself.
 */
export type Turn = 0 | 1 | 2 | 3;

export function turnBy(turn: Turn, way: 1 | -1): Turn {
  return ((((turn + way) % 4) + 4) % 4) as Turn;
}

const back = (turn: Turn): Turn => ((4 - turn) % 4) as Turn;

/**
 * A point or a direction turned a quarter `turn` times clockwise: world
 * north (0, -1) is east (1, 0) on the screen at a turn of 1. The same turn
 * as a structure's rotation (`turned` in the sim).
 */
export function turnPoint(x: number, y: number, turn: Turn): [number, number] {
  switch (turn) {
    case 1:
      return [-y, x];
    case 2:
      return [-x, -y];
    case 3:
      return [y, -x];
    default:
      return [x, y];
  }
}

/** A cell turned: its middle turns, so a cell lands on a cell. Chunk coordinates turn the same way. */
export function turnCell(x: number, y: number, turn: Turn): [number, number] {
  if (turn === 0) return [x, y];
  const [vx, vy] = turnPoint(x + 0.5, y + 0.5, turn);
  return [Math.floor(vx), Math.floor(vy)];
}

export const pointToView = turnPoint;
export function pointToWorld(x: number, y: number, turn: Turn): [number, number] {
  return turnPoint(x, y, back(turn));
}
export const cellToView = turnCell;
export function cellToWorld(x: number, y: number, turn: Turn): [number, number] {
  return turnCell(x, y, back(turn));
}

const COMPASS = ["n", "e", "s", "w"] as const;
export type Compass = (typeof COMPASS)[number];

/** A compass way turned: north is east at a turn of 1. */
export function turnCompass<T extends string>(way: T, turn: Turn): T {
  const index = COMPASS.indexOf(way as Compass);
  if (index < 0) return way;
  return COMPASS[(index + turn) % 4] as T;
}

/** The facing codes of characters and creatures (`FACINGS` in the protocol), as compass ways. */
const FACING_CODES: readonly Compass[] = ["s", "n", "w", "e"];

/** A character's facing code turned. */
export function turnFacingCode(code: number, turn: Turn): number {
  const way = FACING_CODES[code];
  if (way === undefined) return code;
  return FACING_CODES.indexOf(turnCompass(way, turn));
}

/** A list of four things by side, north, east, south and west, turned. */
function turnSides<T>(sides: readonly T[], turn: Turn): T[] {
  return sides.map((_, i) => sides[(((i - turn) % 4) + 4) % 4] as T);
}

/** A sky drift edge (0 north to 3 west) turned. */
function turnEdge(edge: number, turn: Turn): number {
  return edge >= 0 && edge < 4 ? (edge + turn) % 4 : edge;
}

const isNumber = (value: unknown): value is number => typeof value === "number";

/** The fields `turnValue` reads by name; any other field is carried over as it is. */
interface Fields {
  [field: string]: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
  tx?: unknown;
  ty?: unknown;
  petX?: unknown;
  petY?: unknown;
  dx?: unknown;
  dy?: unknown;
  cx?: unknown;
  cy?: unknown;
  facing?: unknown;
  from?: unknown;
  rotation?: unknown;
  sides?: unknown;
  current?: unknown;
  day?: unknown;
}

/**
 * Anything from the world turned into view space, or back with `back(turn)`.
 * One rule for every message, snapshot and piece, read from the names of its
 * fields: `x`, `y` with a `z` is a cell (a cell lands on a cell), `x`, `y`
 * without one is a point; `tx`, `ty` and `petX`, `petY` are points, `dx`,
 * `dy` a direction; `cx`, `cy` a cell or a chunk; `facing`, `from` and
 * `rotation` a way; `sides` four things by side. A plain value is kept.
 */
export function turnValue<T>(value: T, turn: Turn): T {
  if (turn === 0) return value;
  return turnAny(value, turn) as T;
}

function turnAny(value: unknown, turn: Turn): unknown {
  if (Array.isArray(value)) return value.map((one) => turnAny(one, turn));
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Map || ArrayBuffer.isView(value)) return value;
  const source = value as Fields;
  const out: Fields = {};
  for (const [key, field] of Object.entries(source)) out[key] = turnAny(field, turn);
  if (isNumber(source.x) && isNumber(source.y)) {
    const [x, y] = isNumber(source.z)
      ? turnCell(source.x, source.y, turn)
      : turnPoint(source.x, source.y, turn);
    out.x = x;
    out.y = y;
  }
  if (isNumber(source.tx) && isNumber(source.ty)) {
    [out.tx, out.ty] = turnPoint(source.tx, source.ty, turn);
  }
  if (isNumber(source.petX) && isNumber(source.petY)) {
    [out.petX, out.petY] = turnPoint(source.petX, source.petY, turn);
  }
  if (isNumber(source.dx) && isNumber(source.dy)) {
    const [dx, dy] = turnPoint(source.dx, source.dy, turn);
    // A step is -1, 0 or 1: never a -0.
    out.dx = dx + 0;
    out.dy = dy + 0;
  }
  if (isNumber(source.cx) && isNumber(source.cy)) {
    [out.cx, out.cy] = turnCell(source.cx, source.cy, turn);
  }
  if (typeof source.facing === "string") out.facing = turnCompass(source.facing, turn);
  else if (isNumber(source.facing)) out.facing = turnFacingCode(source.facing, turn);
  if (typeof source.from === "string") out.from = turnCompass(source.from, turn);
  if (isNumber(source.rotation)) out.rotation = (source.rotation + turn) % 4;
  if (Array.isArray(source.sides) && source.sides.length === 4) {
    out.sides = turnSides(source.sides, turn);
  }
  if (isNumber(source.current) && isNumber(source.day))
    out.current = turnEdge(source.current, turn);
  return out;
}

/** From view space back to the world, for what the scene sends and tells the screens. */
export function valueToWorld<T>(value: T, turn: Turn): T {
  return turnValue(value, back(turn));
}

/** Zone bounds as view space sees them. */
export function boundsToView(bounds: ZoneBounds, turn: Turn): ZoneBounds {
  if (turn === 0) return bounds;
  const [ax, ay] = turnCell(bounds.minX, bounds.minY, turn);
  const [bx, by] = turnCell(bounds.maxX, bounds.maxY, turn);
  return {
    minX: Math.min(ax, bx),
    minY: Math.min(ay, by),
    maxX: Math.max(ax, bx),
    maxY: Math.max(ay, by),
  };
}

// Blocks

/** For each block table, each turn: a block number to the number of the same block turned. */
const turnedNumbers = new WeakMap<BlockTable, Uint16Array[]>();

function numbersFor(table: BlockTable, turn: Turn): Uint16Array {
  let all = turnedNumbers.get(table);
  if (!all) {
    all = [0, 1, 2, 3].map((t) => {
      const map = new Uint16Array(table.size + 1);
      for (let number = 1; number <= table.size; number++) {
        const facing = table.facingOf(number);
        const id = table.idOf(number);
        if (!facing || !id) {
          map[number] = number;
          continue;
        }
        const bare = id.split("@")[0] ?? id;
        const turned = table.numberOf(facedBlockId(bare, turnCompass(facing, t as Turn)));
        map[number] = turned === 0 ? number : turned;
      }
      return map;
    });
    turnedNumbers.set(table, all);
  }
  return all[turn] as Uint16Array;
}

const turnedChunks = new WeakMap<Chunk, Chunk[]>();
const turnedGrids = new WeakMap<Grid, Grid[]>();

function turnChunk(chunk: Chunk, table: BlockTable, turn: Turn): Chunk {
  let byTurn = turnedChunks.get(chunk);
  if (!byTurn) {
    byTurn = [];
    turnedChunks.set(chunk, byTurn);
  }
  const known = byTurn[turn];
  if (known) return known;
  const numbers = numbersFor(table, turn);
  const cells = new Uint16Array(CHUNK_CELLS);
  for (let z = 0; z < ZONE_LAYERS; z++) {
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const block = chunk.cells[cellIndex(lx, ly, z)] ?? 0;
        if (block === 0) continue;
        // Inside a chunk a cell turns about the chunk's middle.
        const [vx, vy] = turnCell(lx, ly, turn);
        const localX = ((vx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const localY = ((vy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        cells[cellIndex(localX, localY, z)] = numbers[block] ?? block;
      }
    }
  }
  const [cx, cy] = turnCell(chunk.cx, chunk.cy, turn);
  const turned: Chunk = { cx, cy, cells };
  byTurn[turn] = turned;
  return turned;
}

/**
 * The grid as view space sees it. A chunk turns into a chunk, so this is a
 * grid like any other, and an unchanged chunk turns into the same object
 * each time, so the scene still sees what changed by comparing chunks.
 */
export function gridToView(grid: Grid, table: BlockTable, turn: Turn): Grid {
  if (turn === 0) return grid;
  let byTurn = turnedGrids.get(grid);
  if (!byTurn) {
    byTurn = [];
    turnedGrids.set(grid, byTurn);
  }
  const known = byTurn[turn];
  if (known) return known;
  const chunks = new Map<string, Chunk>();
  for (const chunk of grid.chunks.values()) {
    const turned = turnChunk(chunk, table, turn);
    chunks.set(`${turned.cx},${turned.cy}`, turned);
  }
  const turned: Grid = { chunks };
  byTurn[turn] = turned;
  return turned;
}

/** Movement's questions about the zone, asked in view space and answered from the world. */
export function zoneViewToView(view: ZoneView, turn: Turn): ZoneView {
  if (turn === 0) return view;
  const at = (x: number, y: number): [number, number] => cellToWorld(x, y, turn);
  const [sx, sy] = pointToView(view.spawn.x, view.spawn.y, turn);
  return {
    solidity: (x, y, z) => view.solidity(...at(x, y), z),
    walkableTop: (x, y, z) => view.walkableTop(...at(x, y), z),
    blockedByEntity: (x, y, z) => view.blockedByEntity(...at(x, y), z),
    ladder: (x, y, z) => view.ladder(...at(x, y), z),
    belt: (x, y, z) => {
      const way = view.belt(...at(x, y), z);
      if (!way) return way;
      const [dx, dy] = pointToView(way.dx, way.dy, turn);
      return { dx, dy };
    },
    ...(view.slippery
      ? { slippery: (x: number, y: number, z: number) => view.slippery?.(...at(x, y), z) ?? false }
      : {}),
    spawn: { ...view.spawn, x: sx, y: sy },
  };
}
