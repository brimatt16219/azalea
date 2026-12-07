import { CHUNK_SIZE, FACINGS, ZONE_LAYERS, type BlockDef, type Facing } from "@azalea/content";

/** Cells in one chunk: 16 x 16 columns x 16 layers. */
export const CHUNK_CELLS = CHUNK_SIZE * CHUNK_SIZE * ZONE_LAYERS;
export { CHUNK_SIZE, ZONE_LAYERS };

/** The chunk coordinate that holds a cell coordinate. Works for negative cells. */
export function chunkCoord(cell: number): number {
  return Math.floor(cell / CHUNK_SIZE);
}

/** A cell coordinate measured from its chunk's own corner, 0 to 15. */
export function localCoord(cell: number): number {
  return ((cell % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
}

/** Position of a cell inside its chunk's array: layer, then row, then column. */
export function cellIndex(localX: number, localY: number, z: number): number {
  return (z * CHUNK_SIZE + localY) * CHUNK_SIZE + localX;
}

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

/**
 * Turns block ids into small numbers for chunk arrays, and back. Number 0 is
 * always "empty". The numbers are only used in memory: saved chunks carry the
 * ids themselves (see chunkCodec), so adding a block never breaks a save.
 */
export interface BlockTable {
  /**
   * 0 when the id is unknown. A block that rotates has a number for each way
   * it can face, written `<id>@n`, `@e`, `@s` and `@w`. Its bare id means the
   * one facing south.
   */
  numberOf(id: string): number;
  /** The id as it is saved and sent, with its facing when the block rotates. */
  idOf(number: number): string | undefined;
  defOf(number: number): BlockDef | undefined;
  /** The way a rotating block faces. Undefined for every other block. */
  facingOf(number: number): Facing | undefined;
  /** Numbers in use, not counting 0. */
  readonly size: number;
}

/** The facing a rotating block has when nothing says otherwise. */
export const DEFAULT_FACING: Facing = "s";

/** A rotating block's id with the way it faces, as chunks and messages carry it. */
export function facedBlockId(id: string, facing: Facing): string {
  return `${id}@${facing}`;
}

export function createBlockTable(blocks: readonly BlockDef[]): BlockTable {
  const entries: { id: string; def: BlockDef; facing?: Facing }[] = [];
  const numbers = new Map<string, number>();
  for (const def of blocks) {
    if (!def.rotates) {
      numbers.set(def.id, entries.push({ id: def.id, def }));
      continue;
    }
    for (const facing of FACINGS) {
      const id = facedBlockId(def.id, facing);
      const number = entries.push({ id, def, facing });
      numbers.set(id, number);
      if (facing === DEFAULT_FACING) numbers.set(def.id, number);
    }
  }
  return {
    numberOf: (id) => numbers.get(id) ?? 0,
    idOf: (number) => entries[number - 1]?.id,
    defOf: (number) => entries[number - 1]?.def,
    facingOf: (number) => entries[number - 1]?.facing,
    size: entries.length,
  };
}

/** One chunk of block numbers. Treat `cells` as frozen: changes make a new chunk. */
export interface Chunk {
  readonly cx: number;
  readonly cy: number;
  readonly cells: Uint16Array;
}

/**
 * The blocks of one zone. Immutable: every change returns a new grid that
 * shares all untouched chunks with the old one, which keeps the simulation
 * pure (rule 2) and makes "what changed" a cheap comparison.
 */
export interface Grid {
  readonly chunks: ReadonlyMap<string, Chunk>;
}

export const EMPTY_GRID: Grid = { chunks: new Map() };

export function inLayers(z: number): boolean {
  return Number.isInteger(z) && z >= 0 && z < ZONE_LAYERS;
}

/**
 * The chunk last read, kept because reads come in runs within one chunk (a
 * column, a path, a scan). A grid never changes once made, so the grid itself
 * says whether it still holds: this saves a key and a map lookup, and never
 * changes an answer.
 */
let last: { grid: Grid; cx: number; cy: number; chunk: Chunk | undefined } | null = null;

function chunkAt(grid: Grid, cx: number, cy: number): Chunk | undefined {
  if (last && last.grid === grid && last.cx === cx && last.cy === cy) return last.chunk;
  const chunk = grid.chunks.get(chunkKey(cx, cy));
  last = { grid, cx, cy, chunk };
  return chunk;
}

/** The block number in a cell. 0 for empty cells and for anything outside the layers. */
export function blockAt(grid: Grid, x: number, y: number, z: number): number {
  if (!inLayers(z)) return 0;
  const chunk = chunkAt(grid, chunkCoord(x), chunkCoord(y));
  return chunk?.cells[cellIndex(localCoord(x), localCoord(y), z)] ?? 0;
}

export interface BlockChange {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Block number, 0 to clear the cell. */
  readonly block: number;
}

/**
 * Applies changes in order and returns the new grid. Each touched chunk is
 * copied once. A chunk left with no blocks is dropped. Changes outside the
 * layers are ignored.
 */
export function setBlocks(grid: Grid, changes: readonly BlockChange[]): Grid {
  const copies = new Map<string, Uint16Array>();
  // Changes come in runs within one chunk (a room, a row), so the last chunk is kept at hand.
  let lastCx = Number.NaN;
  let lastCy = Number.NaN;
  let last: Uint16Array | undefined;
  let lastKey = "";
  /** Chunks a change cleared a cell of: only these can have become empty. */
  const cleared = new Set<string>();
  for (const change of changes) {
    if (!inLayers(change.z)) continue;
    const cx = chunkCoord(change.x);
    const cy = chunkCoord(change.y);
    let cells = cx === lastCx && cy === lastCy ? last : undefined;
    if (!cells) {
      const key = chunkKey(cx, cy);
      cells = copies.get(key);
      if (!cells) {
        const existing = grid.chunks.get(key);
        cells = existing ? existing.cells.slice() : new Uint16Array(CHUNK_CELLS);
        copies.set(key, cells);
      }
      lastCx = cx;
      lastCy = cy;
      last = cells;
      lastKey = key;
    }
    cells[cellIndex(localCoord(change.x), localCoord(change.y), change.z)] = change.block;
    if (change.block === 0) cleared.add(lastKey);
  }
  if (copies.size === 0) return grid;

  const chunks = new Map(grid.chunks);
  for (const [key, cells] of copies) {
    if (cleared.has(key) && cells.every((cell) => cell === 0)) {
      chunks.delete(key);
      continue;
    }
    const [cx = 0, cy = 0] = key.split(",").map(Number);
    chunks.set(key, { cx, cy, cells });
  }
  return { chunks };
}

export function setBlock(grid: Grid, x: number, y: number, z: number, block: number): Grid {
  return setBlocks(grid, [{ x, y, z, block }]);
}

/** Chunks in the one fixed order every rule uses: by row, then by column. */
export function sortedChunks(grid: Grid): Chunk[] {
  return [...grid.chunks.values()].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
}

/** Calls `visit` for every block, in the fixed order (chunks sorted, cells by index). */
export function forEachBlock(
  grid: Grid,
  visit: (x: number, y: number, z: number, block: number) => void,
): void {
  for (const chunk of sortedChunks(grid)) {
    const { cells } = chunk;
    const x0 = chunk.cx * CHUNK_SIZE;
    const y0 = chunk.cy * CHUNK_SIZE;
    // Layer, then row, then column: the order of the cells in the array.
    let index = 0;
    for (let z = 0; z < ZONE_LAYERS; z++) {
      for (let localY = 0; localY < CHUNK_SIZE; localY++) {
        for (let localX = 0; localX < CHUNK_SIZE; localX++, index++) {
          const block = cells[index];
          if (block) visit(x0 + localX, y0 + localY, z, block);
        }
      }
    }
  }
}
