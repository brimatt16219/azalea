import { content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { createRng } from "../rng";
import { lookups } from "../testing/zones";
import { CHUNK_FORMAT_VERSION, decodeChunk, encodeChunk } from "./chunkCodec";
import {
  CHUNK_CELLS,
  EMPTY_GRID,
  blockAt,
  cellIndex,
  chunkCoord,
  forEachBlock,
  localCoord,
  setBlock,
  setBlocks,
} from "./grid";
import { tileEntityAt } from "./tileEntities";
import { generateZone, inBounds, viewZone } from "./zone";

const table = lookups.blockTable;
const GRASS = table.numberOf("block.grass");
const DIRT = table.numberOf("block.dirt");
const LOG = table.numberOf("block.heartwood_log");
const LEAVES = table.numberOf("block.heartwood_leaves");
const ROOT = table.numberOf("block.bedrock_root");

describe("grid", () => {
  test("negative cells land in negative chunks", () => {
    expect([
      chunkCoord(0),
      chunkCoord(15),
      chunkCoord(16),
      chunkCoord(-1),
      chunkCoord(-17),
    ]).toEqual([0, 0, 1, -1, -2]);
    expect([localCoord(0), localCoord(17), localCoord(-1), localCoord(-16)]).toEqual([0, 1, 15, 0]);
  });

  test("cells are ordered by layer, then row, then column", () => {
    expect(cellIndex(1, 0, 0)).toBe(1);
    expect(cellIndex(0, 1, 0)).toBe(16);
    expect(cellIndex(0, 0, 1)).toBe(256);
    expect(cellIndex(15, 15, 15)).toBe(CHUNK_CELLS - 1);
  });

  test("setting a block makes a new grid and leaves the old one alone", () => {
    const one = setBlock(EMPTY_GRID, -1, 20, 8, GRASS);
    const two = setBlock(one, -1, 20, 9, LOG);
    expect(blockAt(one, -1, 20, 8)).toBe(GRASS);
    expect(blockAt(one, -1, 20, 9)).toBe(0);
    expect(blockAt(two, -1, 20, 9)).toBe(LOG);
    expect(EMPTY_GRID.chunks.size).toBe(0);
  });

  test("untouched chunks are shared between the old and new grid", () => {
    const base = setBlocks(EMPTY_GRID, [
      { x: 0, y: 0, z: 0, block: GRASS },
      { x: 40, y: 0, z: 0, block: GRASS },
    ]);
    const next = setBlock(base, 0, 0, 1, DIRT);
    expect(next.chunks.get("2,0")).toBe(base.chunks.get("2,0"));
    expect(next.chunks.get("0,0")).not.toBe(base.chunks.get("0,0"));
  });

  test("a chunk with nothing left in it is dropped", () => {
    const grid = setBlock(setBlock(EMPTY_GRID, 3, 3, 3, GRASS), 3, 3, 3, 0);
    expect(grid.chunks.size).toBe(0);
  });

  test("cells outside the 16 layers are always empty and cannot be set", () => {
    const grid = setBlocks(EMPTY_GRID, [
      { x: 0, y: 0, z: 16, block: GRASS },
      { x: 0, y: 0, z: -1, block: GRASS },
    ]);
    expect(grid).toBe(EMPTY_GRID);
    expect(blockAt(grid, 0, 0, 16)).toBe(0);
  });

  test("blocks are visited in one fixed order: chunks by row then column, cells by index", () => {
    const grid = setBlocks(EMPTY_GRID, [
      { x: 20, y: 0, z: 0, block: GRASS },
      { x: 0, y: 20, z: 0, block: GRASS },
      { x: 1, y: 0, z: 1, block: GRASS },
      { x: 0, y: 0, z: 0, block: GRASS },
      { x: -5, y: 0, z: 0, block: GRASS },
    ]);
    const seen: string[] = [];
    forEachBlock(grid, (x, y, z) => seen.push(`${x},${y},${z}`));
    expect(seen).toEqual(["-5,0,0", "0,0,0", "1,0,1", "20,0,0", "0,20,0"]);
  });
});

describe("chunk codec (acceptance test 33)", () => {
  const randomChunk = (seed: number, fill: number) => {
    const rng = createRng(seed);
    const cells = new Uint16Array(CHUNK_CELLS);
    for (let i = 0; i < CHUNK_CELLS; i++) {
      if (rng.chance(fill)) cells[i] = rng.int(1, table.size);
    }
    return cells;
  };

  test("round-trips random chunks, sparse and dense", () => {
    for (const [seed, fill] of [
      [1, 0.01],
      [2, 0.3],
      [3, 0.9],
      [4, 1],
    ] as const) {
      const cells = randomChunk(seed, fill);
      const decoded = decodeChunk(encodeChunk(cells, table), table);
      expect(decoded).toEqual({ ok: true, cells });
    }
  });

  test("an empty chunk is zero bytes, both ways", () => {
    expect(encodeChunk(new Uint16Array(CHUNK_CELLS), table)).toHaveLength(0);
    expect(decodeChunk(new Uint8Array(0), table)).toEqual({
      ok: true,
      cells: new Uint16Array(CHUNK_CELLS),
    });
  });

  test("the starter island packs small", () => {
    const island = generateZone(content.zoneTemplates[0], lookups);
    const chunk = island.grid.chunks.get("0,0");
    if (!chunk) throw new Error("the starter island has no chunk at 0,0");
    const bytes = encodeChunk(chunk.cells, table);
    expect(bytes.length).toBeLessThan(400);
    expect(decodeChunk(bytes, table)).toEqual({ ok: true, cells: chunk.cells });
  });

  test("the same chunk always gives the same bytes", () => {
    const cells = randomChunk(7, 0.4);
    expect(encodeChunk(cells, table)).toEqual(encodeChunk(cells.slice(), table));
  });

  test("a run longer than 65,535 cells is split", () => {
    const cells = new Uint16Array(CHUNK_CELLS).fill(GRASS);
    expect(decodeChunk(encodeChunk(cells, table), table)).toEqual({ ok: true, cells });
  });

  const good = () => encodeChunk(randomChunk(11, 0.2), table);
  const errorOf = (bytes: Uint8Array) => {
    const result = decodeChunk(bytes, table);
    return result.ok ? null : result.error;
  };

  test("rejects bytes cut short anywhere", () => {
    const bytes = good();
    for (const length of [1, 2, 5, 20, bytes.length - 4, bytes.length - 1]) {
      expect(errorOf(bytes.subarray(0, length)), `cut to ${length}`).not.toBeNull();
    }
  });

  test("rejects extra bytes on the end", () => {
    const bytes = good();
    const longer = new Uint8Array(bytes.length + 4);
    longer.set(bytes);
    expect(errorOf(longer)).toBe("extra bytes after the runs");
  });

  test("rejects an unknown format version", () => {
    const bytes = good();
    bytes[0] = CHUNK_FORMAT_VERSION + 1;
    expect(errorOf(bytes)).toMatch(/format version/);
  });

  /** One grass run of `length` cells, with `index` as its palette index. */
  const handMade = (runs: [length: number, index: number][], id = "block.grass") => {
    const bytes = new Uint8Array(1 + 2 + 1 + id.length + 2 + runs.length * 4);
    const view = new DataView(bytes.buffer);
    view.setUint8(0, CHUNK_FORMAT_VERSION);
    view.setUint16(1, 2, true);
    view.setUint8(3, id.length);
    for (let i = 0; i < id.length; i++) bytes[4 + i] = id.charCodeAt(i);
    let at = 4 + id.length;
    view.setUint16(at, runs.length, true);
    at += 2;
    for (const [length, index] of runs) {
      view.setUint16(at, length, true);
      view.setUint16(at + 2, index, true);
      at += 4;
    }
    return bytes;
  };

  test("accepts a hand-made chunk that adds up", () => {
    const result = decodeChunk(handMade([[CHUNK_CELLS, 1]]), table);
    expect(result.ok && result.cells.every((cell) => cell === GRASS)).toBe(true);
  });

  test("rejects runs that add up to less or more than one chunk", () => {
    expect(errorOf(handMade([[CHUNK_CELLS - 1, 1]]))).toMatch(/less than one chunk/);
    expect(
      errorOf(
        handMade([
          [CHUNK_CELLS, 1],
          [1, 0],
        ]),
      ),
    ).toMatch(/more than one chunk/);
    expect(
      errorOf(
        handMade([
          [0, 1],
          [CHUNK_CELLS, 1],
        ]),
      ),
    ).toMatch(/no length/);
  });

  test("rejects a palette index that is not in the palette", () => {
    expect(errorOf(handMade([[CHUNK_CELLS, 2]]))).toMatch(/palette index 2/);
  });

  test("rejects a block id the game does not have", () => {
    expect(errorOf(handMade([[CHUNK_CELLS, 1]], "block.moon_cheese"))).toMatch(/unknown block/);
  });

  test("refuses to encode a block number that is not in the table", () => {
    const cells = new Uint16Array(CHUNK_CELLS);
    cells[0] = table.size + 5;
    expect(() => encodeChunk(cells, table)).toThrow(/not in the table/);
  });
});

describe("the starter island (spec 3.5)", () => {
  const home = content.zoneTemplates[0];
  const island = generateZone(home, lookups);
  const count = (block: number) => {
    let total = 0;
    forEachBlock(island.grid, (_x, _y, _z, found) => {
      if (found === block) total++;
    });
    return total;
  };

  test("is 25 grass tiles on dirt, tapering to the bedrock root", () => {
    expect(count(GRASS)).toBe(25);
    expect(count(DIRT)).toBe(25 + 9);
    expect(count(ROOT)).toBe(1);
    expect(blockAt(island.grid, 0, 0, 8)).toBe(GRASS);
    expect(blockAt(island.grid, 4, 4, 8)).toBe(GRASS);
    expect(blockAt(island.grid, 5, 4, 8)).toBe(0);
    expect(blockAt(island.grid, 0, 0, 6)).toBe(0);
    expect(blockAt(island.grid, 1, 1, 6)).toBe(DIRT);
    expect(blockAt(island.grid, 2, 2, 5)).toBe(ROOT);
  });

  test("has the Heartwood Tree at (2, 1): 3 logs and 13 leaves", () => {
    expect(count(LOG)).toBe(3);
    expect(count(LEAVES)).toBe(13);
    expect([9, 10, 11].map((z) => blockAt(island.grid, 2, 1, z))).toEqual([LOG, LOG, LOG]);
    expect(blockAt(island.grid, 1, 0, 11)).toBe(LEAVES);
    expect(blockAt(island.grid, 2, 1, 12)).toBe(LEAVES);
    // The top layer is a plus shape: its corners are open.
    expect(blockAt(island.grid, 1, 0, 12)).toBe(0);
  });

  test("has the Azalea bud at (2, 3) and nothing else standing on it", () => {
    expect(tileEntityAt(island.tileEntities, 2, 3, 9)).toEqual({
      def: "te.azalea",
      x: 2,
      y: 3,
      z: 9,
      // The lost and found basket (D-058).
      state: { container: { slots: Array(27).fill(null) } },
    });
    expect(island.tileEntities.size).toBe(1);
  });

  test("fits in one chunk, and is the same every time", () => {
    expect([...island.grid.chunks.keys()]).toEqual(["0,0"]);
    const again = generateZone(home, lookups);
    expect(again.grid.chunks.get("0,0")?.cells).toEqual(island.grid.chunks.get("0,0")?.cells);
  });

  test("the spawn point is standable ground with room above", () => {
    const view = viewZone(island, lookups);
    const { x, y, h } = island.spawn;
    expect(view.walkableTop(Math.floor(x), Math.floor(y), 8)).toBe(h);
    expect(view.solidity(Math.floor(x), Math.floor(y), 9)).toBe("empty");
    expect(view.solidity(Math.floor(x), Math.floor(y), 10)).toBe("empty");
  });

  test("is 48x48 columns", () => {
    expect(inBounds(island.bounds, -22, -22, 0)).toBe(true);
    expect(inBounds(island.bounds, 25, 25, 15)).toBe(true);
    expect(inBounds(island.bounds, 26, 0, 8)).toBe(false);
    expect(inBounds(island.bounds, 0, -23, 8)).toBe(false);
    expect(inBounds(island.bounds, 0, 0, 16)).toBe(false);
    expect(inBounds(island.bounds, 0, 0, -1)).toBe(false);
  });
});

describe("zone view", () => {
  const island = generateZone(content.zoneTemplates[0], lookups);
  const view = viewZone(island, lookups);

  test("reads tops in half layers: a cube at layer z tops out at 2z + 2", () => {
    expect(view.walkableTop(0, 0, 8)).toBe(18);
    expect(view.walkableTop(0, 0, 9)).toBeNull();
    expect(view.solidity(0, 0, 8)).toBe("cube");
    expect(view.solidity(9, 9, 8)).toBe("empty");
  });

  test("the bud is walked through, as empty cells are (issue #187)", () => {
    expect(view.blockedByEntity(2, 3, 9)).toBe(false);
    expect(view.blockedByEntity(2, 4, 9)).toBe(false);
  });
});
