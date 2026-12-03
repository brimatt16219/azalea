import { CHUNK_CELLS, type BlockTable } from "./grid";

/**
 * Chunk bytes, used for both the wire and the database
 * (docs/20-milestone-v0.1-spec.md, 3.2). Little-endian.
 *
 *   u8   format version (1)
 *   u16  palette length P            (entry 0 is always "empty" and is not written)
 *   P-1 x { u8 length, text bytes }  block ids for palette entries 1..P-1
 *   u16  run count R
 *   R x  { u16 run length, u16 palette index }
 *
 * Cells run in array order (layer, then row, then column) and the runs must
 * add up to exactly one chunk. An entirely empty chunk is zero bytes.
 */
export const CHUNK_FORMAT_VERSION = 1;

/**
 * Block ids are plain lowercase text (letters, digits, dots, underscores), so
 * one byte per character is exact. Done by hand because sim has no platform
 * text APIs to lean on.
 */
function idToBytes(id: string): Uint8Array {
  const bytes = new Uint8Array(id.length);
  for (let i = 0; i < id.length; i++) {
    const code = id.charCodeAt(i);
    if (code < 0x21 || code > 0x7e) throw new RangeError(`block id "${id}" is not plain text`);
    bytes[i] = code;
  }
  return bytes;
}

function bytesToId(bytes: Uint8Array): string | null {
  let id = "";
  for (const code of bytes) {
    if (code < 0x21 || code > 0x7e) return null;
    id += String.fromCharCode(code);
  }
  return id;
}

export function encodeChunk(cells: Uint16Array, table: BlockTable): Uint8Array {
  if (cells.length !== CHUNK_CELLS) {
    throw new RangeError(`a chunk has ${CHUNK_CELLS} cells, got ${cells.length}`);
  }

  // Palette in order of first appearance, so the same chunk always encodes the same way.
  const paletteIndex = new Map<number, number>([[0, 0]]);
  const paletteIds: Uint8Array[] = [];
  const runs: number[] = [];
  let runValue = -1;
  let runLength = 0;
  let anyBlock = false;

  for (const block of cells) {
    let index = paletteIndex.get(block);
    if (index === undefined) {
      const id = table.idOf(block);
      if (id === undefined) throw new RangeError(`block number ${block} is not in the table`);
      const bytes = idToBytes(id);
      if (bytes.length > 255) throw new RangeError(`block id "${id}" is too long to encode`);
      index = paletteIds.push(bytes);
      paletteIndex.set(block, index);
    }
    if (index !== 0) anyBlock = true;
    if (index === runValue && runLength < 0xffff) {
      runLength++;
    } else {
      if (runLength > 0) runs.push(runLength, runValue);
      runValue = index;
      runLength = 1;
    }
  }
  if (!anyBlock) return new Uint8Array(0);
  runs.push(runLength, runValue);

  const paletteBytes = paletteIds.reduce((sum, bytes) => sum + 1 + bytes.length, 0);
  const out = new Uint8Array(1 + 2 + paletteBytes + 2 + runs.length * 2);
  const view = new DataView(out.buffer);
  let at = 0;
  view.setUint8(at, CHUNK_FORMAT_VERSION);
  at += 1;
  view.setUint16(at, paletteIds.length + 1, true);
  at += 2;
  for (const bytes of paletteIds) {
    view.setUint8(at, bytes.length);
    at += 1;
    out.set(bytes, at);
    at += bytes.length;
  }
  view.setUint16(at, runs.length / 2, true);
  at += 2;
  for (const value of runs) {
    view.setUint16(at, value, true);
    at += 2;
  }
  return out;
}

export type DecodeResult = { ok: true; cells: Uint16Array } | { ok: false; error: string };

/**
 * Reads chunk bytes. Never trusts them: bytes come from clients' caches,
 * the network and old saves. Anything that does not add up is refused.
 */
export function decodeChunk(bytes: Uint8Array, table: BlockTable): DecodeResult {
  const cells = new Uint16Array(CHUNK_CELLS);
  if (bytes.length === 0) return { ok: true, cells };

  const fail = (error: string): DecodeResult => ({ ok: false, error });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const has = (count: number) => at + count <= bytes.length;

  if (!has(3)) return fail("too short for a header");
  const version = view.getUint8(at);
  at += 1;
  if (version !== CHUNK_FORMAT_VERSION) return fail(`unknown format version ${version}`);
  const paletteLength = view.getUint16(at, true);
  at += 2;
  if (paletteLength < 1) return fail("palette is empty");

  const palette: number[] = [0];
  for (let entry = 1; entry < paletteLength; entry++) {
    if (!has(1)) return fail("palette is cut short");
    const length = view.getUint8(at);
    at += 1;
    if (!has(length)) return fail("palette is cut short");
    const id = bytesToId(bytes.subarray(at, at + length));
    if (id === null) return fail("palette entry is not valid text");
    at += length;
    const block = table.numberOf(id);
    if (block === 0) return fail(`unknown block "${id}"`);
    palette.push(block);
  }

  if (!has(2)) return fail("run count is missing");
  const runCount = view.getUint16(at, true);
  at += 2;
  if (!has(runCount * 4)) return fail("runs are cut short");
  if (at + runCount * 4 !== bytes.length) return fail("extra bytes after the runs");

  let cell = 0;
  for (let run = 0; run < runCount; run++) {
    const length = view.getUint16(at, true);
    const index = view.getUint16(at + 2, true);
    at += 4;
    if (length === 0) return fail("a run has no length");
    const block = palette[index];
    if (block === undefined) return fail(`palette index ${index} is out of range`);
    if (cell + length > CHUNK_CELLS) return fail("runs add up to more than one chunk");
    if (block !== 0) cells.fill(block, cell, cell + length);
    cell += length;
  }
  if (cell !== CHUNK_CELLS) return fail("runs add up to less than one chunk");

  return { ok: true, cells };
}
