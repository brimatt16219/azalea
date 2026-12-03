import { balance } from "@azalea/content";
import type { CharacterState, ChatLine, SaveDelta, WorldSave } from "@azalea/host";
import {
  ActivitySchema,
  AppearanceSchema,
  INVENTORY_SLOTS,
  ItemStackSchema,
  ZoneBoundsSchema,
} from "@azalea/protocol";
import { z } from "zod";

/**
 * How a world travels between the host and the database functions
 * (supabase/migrations/20261203020000_v01_world_data.sql). Everything read
 * back is checked, so a row the server cannot understand fails loudly instead
 * of quietly becoming a broken world.
 */

const int = z.number().int();
const stack = ItemStackSchema.nullable();

const TileEntityRow = z.object({
  def: z.string().min(1),
  x: int,
  y: int,
  z: int,
  state: z.object({
    container: z.object({ slots: z.array(stack) }).optional(),
    accumulator: z
      .object({ units: int.min(0), readyAtTick: int.nullable(), output: stack })
      .optional(),
    growable: z.object({ stage: int.min(1), thirsty: z.boolean() }).optional(),
  }),
});

const ZoneMetaRow = z.object({
  template: z.string().min(1),
  bounds: ZoneBoundsSchema,
  spawn: z.object({ x: z.number(), y: z.number(), h: int }),
  events: z.array(
    z.object({
      atTick: int.min(0),
      key: z.string().min(1),
      kind: z.string().min(1),
      x: int.optional(),
      y: int.optional(),
      z: int.optional(),
      profileId: z.string().optional(),
    }),
  ),
  drops: z.array(
    z.object({
      id: int,
      stack: ItemStackSchema,
      x: z.number(),
      y: z.number(),
      h: z.number(),
      despawnAtTick: int,
      heldFrom: z.object({ profileId: z.string(), untilTick: int }).optional(),
    }),
  ),
  nextDropId: int.min(1),
});

const base = {
  seed: z.number(),
  rngState: z.number(),
  time: z.object({ tick: int.min(0) }),
};
const StateRow = z.discriminatedUnion("saveVersion", [
  z.object({ saveVersion: z.literal(1), ...base }),
  z.object({
    saveVersion: z.literal(2),
    ...base,
    zones: z.record(z.string(), ZoneMetaRow),
    pity: z.record(z.string(), int.min(0)),
  }),
]);

const chunkRef = { zone_id: z.string().min(1), cx: int, cy: int };
const WorldRow = z.object({
  state: StateRow.nullable(),
  save_version: int,
  chunks: z.array(z.object({ ...chunkRef, data: z.string() })),
  tile_entities: z.array(z.object({ ...chunkRef, entities: z.array(TileEntityRow) })),
});

const CharacterRow = z.object({
  profileId: z.string().min(1),
  name: z.string().min(1),
  appearance: AppearanceSchema,
  zoneId: z.string().min(1),
  pos: z.object({ x: z.number(), y: z.number(), h: z.number() }),
  inventory: z.array(stack).length(INVENTORY_SLOTS),
  selected: int.min(0).max(balance.inventory.hotbarSlots - 1),
  activity: ActivitySchema.nullable(),
});

const ChatRow = z.object({
  ts: z.string(),
  profile_id: z.string(),
  name: z.string(),
  body: z.string(),
});

/** The arguments of `save_world` for one delta. */
export function saveWorldArgs(worldId: string, delta: SaveDelta) {
  return {
    p_world_id: worldId,
    p_state: delta.state,
    p_save_version: delta.state.saveVersion,
    p_chunks: delta.chunks.map(({ zoneId, cx, cy, bytes }) => ({
      zone_id: zoneId,
      cx,
      cy,
      data: Buffer.from(bytes).toString("base64"),
    })),
    p_removed_chunks: delta.removedChunks.map(({ zoneId, cx, cy }) => ({
      zone_id: zoneId,
      cx,
      cy,
    })),
    p_tile_entities: delta.tileEntityChunks.map(({ zoneId, cx, cy, entities }) => ({
      zone_id: zoneId,
      cx,
      cy,
      entities,
    })),
    p_characters: delta.characters.map((character) => ({
      profile_id: character.profileId,
      data: character,
    })),
  };
}

/** What `load_world` returned, as the host wants it. Null for a world that was never saved. */
export function worldSaveFromRow(data: unknown): WorldSave | null {
  if (data === null || data === undefined) return null;
  const row = WorldRow.parse(data);
  if (row.state === null) return null;
  const save = {
    state: row.state,
    chunks: row.chunks.map((chunk) => ({
      zoneId: chunk.zone_id,
      cx: chunk.cx,
      cy: chunk.cy,
      bytes: new Uint8Array(Buffer.from(chunk.data, "base64")),
    })),
    tileEntities: row.tile_entities.flatMap((chunk) =>
      chunk.entities.map((entity) => ({ ...entity, zoneId: chunk.zone_id })),
    ),
  };
  // The shapes were just checked. Only the spelling of optional fields differs.
  return save as unknown as WorldSave;
}

export function characterFromRow(data: unknown): CharacterState {
  return CharacterRow.parse(data) as unknown as CharacterState;
}

/** Rows of `chat_log`, newest first, as chat lines, oldest first. */
export function chatLinesFromRows(data: unknown): ChatLine[] {
  return z
    .array(ChatRow)
    .parse(data)
    .map((row) => ({
      from: { profileId: row.profile_id, name: row.name },
      text: row.body,
      ts: Math.max(0, Date.parse(row.ts)),
    }))
    .reverse();
}
