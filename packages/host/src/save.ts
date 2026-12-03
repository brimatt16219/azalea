import { HOME_TEMPLATE, HOME_ZONE, type balance } from "@azalea/content";
import type { Appearance, ChatLine } from "@azalea/protocol";
import {
  CHUNK_SIZE,
  chunkCoord,
  chunkKey,
  createZoneState,
  decodeChunk,
  encodeChunk,
  gameLookups,
  type Activity,
  type Drop,
  type GameContent,
  type GameState,
  type Grid,
  type ItemStack,
  type ScheduledEvent,
  type TileEntity,
  type ZoneBounds,
  type ZoneState,
} from "@azalea/sim";

/**
 * The saved shape of a world (docs/20-milestone-v0.1-spec.md, 3.4). Bumped
 * when the shape changes: migrations live in `./migrations`.
 */
export const SAVE_VERSION = 2;

/** What M0 saved: a seed and a clock, nothing else. */
export interface WorldStateV1 {
  readonly saveVersion: 1;
  readonly seed: number;
  readonly rngState: number;
  readonly time: { readonly tick: number };
}

/** Everything about a zone that is not a block or a tile entity. */
export interface ZoneMeta {
  readonly template: string;
  readonly bounds: ZoneBounds;
  readonly spawn: { readonly x: number; readonly y: number; readonly h: number };
  readonly events: readonly ScheduledEvent[];
  readonly drops: readonly Drop[];
  readonly nextDropId: number;
}

export interface WorldState {
  readonly saveVersion: typeof SAVE_VERSION;
  readonly seed: number;
  /** State of the seeded generator, so randomness resumes exactly after a save. */
  readonly rngState: number;
  /** Advances only while at least one player is connected. */
  readonly time: { readonly tick: number };
  readonly zones: Readonly<Record<string, ZoneMeta>>;
  /** Misses in a row for loot rolls with a pity count, by "source>item". */
  readonly pity: Readonly<Record<string, number>>;
}

export type SavedWorldState = WorldStateV1 | WorldState;

/** One character: a profile's body and belongings in one world. */
export interface CharacterState {
  readonly profileId: string;
  readonly name: string;
  readonly appearance: Appearance;
  readonly zoneId: string;
  readonly pos: { readonly x: number; readonly y: number; readonly h: number };
  readonly inventory: readonly (ItemStack | null)[];
  readonly selected: number;
  readonly activity: Activity | null;
}

export interface SavedChunk {
  readonly zoneId: string;
  readonly cx: number;
  readonly cy: number;
  /** The chunk in the sim's chunk format. */
  readonly bytes: Uint8Array;
}

export interface SavedTileEntity extends TileEntity {
  readonly zoneId: string;
}

/** A whole world as storage hands it back. `state` may be from an older version. */
export interface WorldSave {
  readonly state: SavedWorldState;
  readonly chunks: readonly SavedChunk[];
  readonly tileEntities: readonly SavedTileEntity[];
}

/** What changed since the last save. Written as one transaction or not at all (D-046). */
export interface SaveDelta {
  readonly state: WorldState;
  readonly chunks: readonly SavedChunk[];
  /** Chunks that no longer hold any block. */
  readonly removedChunks: readonly { zoneId: string; cx: number; cy: number }[];
  /** For each listed chunk, every tile entity now in it. The list replaces what was saved. */
  readonly tileEntityChunks: readonly {
    zoneId: string;
    cx: number;
    cy: number;
    entities: readonly TileEntity[];
  }[];
  readonly characters: readonly CharacterState[];
}

export type { ChatLine };

type Values = { content: GameContent; balance: typeof balance };

/** A brand new world: the starter island and nothing else. */
export function newGame(values: Values): GameState {
  return { tick: 0, zones: { [HOME_ZONE]: starterZone(values, 0) }, players: new Map(), pity: {} };
}

function starterZone(values: Values, tick: number): ZoneState {
  const template = gameLookups(values.content).zoneTemplate(HOME_TEMPLATE);
  if (!template) throw new Error(`content has no ${HOME_TEMPLATE}`);
  return createZoneState(template, values, tick);
}

/**
 * Rebuilds the live game from a save. A world with no chunks for its home
 * zone gets the starter island, which is how an M0 world becomes a v0.1 one.
 */
export function gameFromSave(save: WorldSave & { state: WorldState }, values: Values): GameState {
  const table = gameLookups(values.content).blockTable;
  const tick = save.state.time.tick;
  const zones: Record<string, ZoneState> = {};

  for (const [zoneId, meta] of Object.entries(save.state.zones)) {
    const chunks = new Map<string, { cx: number; cy: number; cells: Uint16Array }>();
    for (const chunk of save.chunks) {
      if (chunk.zoneId !== zoneId) continue;
      const decoded = decodeChunk(chunk.bytes, table);
      if (!decoded.ok) {
        throw new Error(`chunk ${zoneId} ${chunk.cx},${chunk.cy} cannot be read: ${decoded.error}`);
      }
      chunks.set(chunkKey(chunk.cx, chunk.cy), {
        cx: chunk.cx,
        cy: chunk.cy,
        cells: decoded.cells,
      });
    }
    const tileEntities = new Map<string, TileEntity>();
    for (const { zoneId: owner, ...entity } of save.tileEntities) {
      if (owner === zoneId) tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
    }
    zones[zoneId] = { ...meta, grid: { chunks }, tileEntities, breaking: new Map() };
  }

  const home = zones[HOME_ZONE];
  if (!home || home.grid.chunks.size === 0) {
    const fresh = starterZone(values, tick);
    // Anything already waiting in the zone (drops, timers) is kept.
    zones[HOME_ZONE] = home
      ? { ...fresh, events: home.events, drops: home.drops, nextDropId: home.nextDropId }
      : fresh;
  }
  return { tick, zones, players: new Map(), pity: save.state.pity };
}

/** The part of the live game that is saved as world state. */
export function worldStateOf(game: GameState, seed: number, rngState: number): WorldState {
  const zones: Record<string, ZoneMeta> = {};
  for (const [zoneId, zone] of Object.entries(game.zones)) {
    zones[zoneId] = {
      template: zone.template,
      bounds: zone.bounds,
      spawn: zone.spawn,
      events: zone.events,
      drops: zone.drops,
      nextDropId: zone.nextDropId,
    };
  }
  return {
    saveVersion: SAVE_VERSION,
    seed,
    rngState,
    time: { tick: game.tick },
    zones,
    pity: game.pity,
  };
}

/** One chunk's blocks as bytes, or null when the chunk holds nothing. */
export function chunkBytes(
  grid: Grid,
  cx: number,
  cy: number,
  content: GameContent,
): Uint8Array<ArrayBuffer> | null {
  const chunk = grid.chunks.get(chunkKey(cx, cy));
  return chunk ? new Uint8Array(encodeChunk(chunk.cells, gameLookups(content).blockTable)) : null;
}

/** Every tile entity whose cell is in a chunk, in a fixed order. */
export function entitiesInChunk(zone: ZoneState, cx: number, cy: number): TileEntity[] {
  const found: TileEntity[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (chunkCoord(entity.x) === cx && chunkCoord(entity.y) === cy) found.push(entity);
  }
  return found.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
}

/** Every chunk a zone could ever hold, from its bounds. */
export function chunksOf(bounds: ZoneBounds): { cx: number; cy: number }[] {
  const list: { cx: number; cy: number }[] = [];
  for (
    let cy = Math.floor(bounds.minY / CHUNK_SIZE);
    cy <= Math.floor(bounds.maxY / CHUNK_SIZE);
    cy++
  ) {
    for (
      let cx = Math.floor(bounds.minX / CHUNK_SIZE);
      cx <= Math.floor(bounds.maxX / CHUNK_SIZE);
      cx++
    ) {
      list.push({ cx, cy });
    }
  }
  return list;
}
