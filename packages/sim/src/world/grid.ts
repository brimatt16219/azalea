import { ZONE_LAYERS, type BlockDef } from "@azalea/content";

/** Columns along each side of a chunk. */
export const CHUNK_SIZE = 16;
/** Cells in one chunk: 16 x 16 columns x 16 layers. */
export const CHUNK_CELLS = CHUNK_SIZE * CHUNK_SIZE * ZONE_LAYERS;
export { ZONE_LAYERS };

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
  /** 0 when the id is unknown. */
  numberOf(id: string): number;
  idOf(number: number): string | undefined;
  defOf(number: number): BlockDef | undefined;
  /** Numbers in use, not counting 0. */
  readonly size: number;
}

export function createBlockTable(blocks: readonly BlockDef[]): BlockTable {
  const numbers = new Map(blocks.map((block, index) => [block.id, index + 1]));
  return {
    numberOf: (id) => numbers.get(id) ?? 0,
    idOf: (number) => blocks[number - 1]?.id,
    defOf: (number) => blocks[number - 1],
    size: blocks.length,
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

/** The block number in a cell. 0 for empty cells and for anything outside the layers. */
export function blockAt(grid: Grid, x: number, y: number, z: number): number {
  if (!inLayers(z)) return 0;
  const chunk = grid.chunks.get(chunkKey(chunkCoord(x), chunkCoord(y)));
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
  for (const change of changes) {
    if (!inLayers(change.z)) continue;
    const cx = chunkCoord(change.x);
    const cy = chunkCoord(change.y);
    const key = chunkKey(cx, cy);
    let cells = copies.get(key);
    if (!cells) {
      const existing = grid.chunks.get(key);
      cells = existing ? existing.cells.slice() : new Uint16Array(CHUNK_CELLS);
      copies.set(key, cells);
    }
    cells[cellIndex(localCoord(change.x), localCoord(change.y), change.z)] = change.block;
  }
  if (copies.size === 0) return grid;

  const chunks = new Map(grid.chunks);
  for (const [key, cells] of copies) {
    if (cells.every((cell) => cell === 0)) {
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
    for (let index = 0; index < CHUNK_CELLS; index++) {
      const block = chunk.cells[index];
      if (!block) continue;
      const localX = index % CHUNK_SIZE;
      const localY = Math.floor(index / CHUNK_SIZE) % CHUNK_SIZE;
      const z = Math.floor(index / (CHUNK_SIZE * CHUNK_SIZE));
      visit(chunk.cx * CHUNK_SIZE + localX, chunk.cy * CHUNK_SIZE + localY, z, block);
    }
  }
}
