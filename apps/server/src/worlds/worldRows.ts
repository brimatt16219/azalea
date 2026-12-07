import { balance } from "@azalea/content";
import type { ChatLine, SaveDelta, SavedCharacter, WorldSave } from "@azalea/host";
import {
  ActivitySchema,
  AppearanceSchema,
  CellSchema,
  HeldModifierSchema,
  INVENTORY_SLOTS,
  MAX_INVENTORY_SLOTS,
  ItemStackSchema,
  SkillStateSchema,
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
    growable: z
      .object({
        stage: int.min(1),
        thirsty: z.boolean(),
        rest: int.min(0).optional(),
        fed: z.boolean().optional(),
        loam: z.string().optional(),
        parched: z.boolean().optional(),
      })
      .optional(),
    processor: z
      .object({
        in: z.array(stack),
        out: z.array(stack),
        recipe: z.string().nullable(),
        doneAtTick: int.nullable(),
      })
      .optional(),
    tank: z.object({ fluid: z.string().nullable(), mb: int.min(0) }).optional(),
    generator: z.object({ nextAtTick: int.nullable() }).optional(),
    door: z.object({ open: z.boolean() }).optional(),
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
/** What v0.3 saves of a world beside its version (docs/24-milestone-v0.3-spec.md, 3.1). */
const v03 = {
  seed: z.number(),
  rngState: z.number(),
  time: z.object({ tick: int.min(0), day: int.min(1), tickOfDay: int.min(0) }),
  lastActiveAt: z.number().nullable(),
  weather: z.object({ today: z.string().min(1), current: int.min(0).max(3) }),
  blooms: int.min(0).max(5),
  zones: z.record(z.string(), ZoneMetaRow),
  pity: z.record(z.string(), int.min(0)),
  flags: z.record(z.string(), z.literal(true)),
  counters: z.record(z.string(), z.number().min(0)),
  seen: z.record(z.string(), z.array(z.string())),
  quests: z.record(z.string(), z.object({ doneOnDay: int.min(1) })),
  plots: z.record(
    z.string(),
    z.object({
      raised: z.boolean(),
      feature: z.string().optional(),
      offer: z.array(z.string()).optional(),
    }),
  ),
  villagers: z.record(
    z.string(),
    z.object({
      arrivedOnDay: int.nullable(),
      home: CellSchema.nullable(),
      pos: z.object({ x: z.number(), y: z.number(), h: z.number() }),
      goal: z.enum(["home", "plaza", "bed"]),
    }),
  ),
  helpers: int.min(0),
  daily: z.record(z.string(), int.min(0)),
  sold: z.record(z.string(), int.min(0)),
};

/** What the crates owe characters who were away (v0.3, 6.9). */
const unpaid = z.record(
  z.string(),
  z.object({
    pels: int.min(0),
    lines: z.array(z.object({ item: z.string().min(1), count: int.min(1), pels: int.min(0) })),
  }),
);

const StateRow = z.discriminatedUnion("saveVersion", [
  z.object({ saveVersion: z.literal(1), ...base }),
  z.object({
    saveVersion: z.literal(2),
    ...base,
    zones: z.record(z.string(), ZoneMetaRow),
    pity: z.record(z.string(), int.min(0)),
  }),
  // v0.2 (docs/23-milestone-v0.2-spec.md, 3.1)
  z.object({
    saveVersion: z.literal(3),
    seed: z.number(),
    rngState: z.number(),
    time: z.object({ tick: int.min(0), day: int.min(1), tickOfDay: int.min(0) }),
    lastActiveAt: z.number().nullable(),
    weather: z.object({ today: z.string().min(1), current: int.min(0).max(3) }),
    blooms: int.min(0).max(5),
    zones: z.record(z.string(), ZoneMetaRow),
    pity: z.record(z.string(), int.min(0)),
    flags: z.record(z.string(), z.literal(true)),
    counters: z.record(z.string(), z.number().min(0)),
    seen: z.record(z.string(), z.array(z.string())),
    quests: z.record(z.string(), z.object({ doneOnDay: int.min(1) })),
    plots: z.record(
      z.string(),
      z.object({
        raised: z.boolean(),
        feature: z.string().optional(),
        offer: z.array(z.string()).optional(),
      }),
    ),
    villagers: z.record(
      z.string(),
      z.object({
        arrivedOnDay: int.nullable(),
        home: CellSchema.nullable(),
        pos: z.object({ x: z.number(), y: z.number(), h: z.number() }),
        goal: z.enum(["home", "plaza", "bed"]),
      }),
    ),
    helpers: int.min(0),
    daily: z.record(z.string(), int.min(0)),
  }),
  // v0.3 stage C: v0.2 and what was sold today.
  z.object({ saveVersion: z.literal(4), ...v03 }),
  // v0.3 stage D: what the crates paid characters who were away (6.9).
  z.object({ saveVersion: z.literal(5), ...v03, unpaid }),
  // v0.4 stage A: villagers' moods and schedules, and the day's requests (5.4).
  z.object({
    saveVersion: z.literal(6),
    ...v03,
    unpaid,
    villagers: z.record(
      z.string(),
      z.object({
        arrivedOnDay: int.nullable(),
        home: CellSchema.nullable(),
        pos: z.object({ x: z.number(), y: z.number(), h: z.number() }),
        goal: z.enum(["home", "plaza", "work", "cafe", "tavern", "friend", "bed"]),
        happiness: z.number().min(0).max(100).optional(),
        fedDay: int.min(0).optional(),
        giftedWeek: int.min(-1).optional(),
      }),
    ),
    requests: z.object({
      day: int.min(0),
      list: z.array(
        z.object({
          villager: z.string().min(1),
          kind: z.enum(["bring", "cook", "catch", "craft"]),
          ref: z.union([
            z.object({ item: z.string().min(1) }),
            z.object({ tag: z.string().min(1) }),
          ]),
          count: int.min(1),
          doneBy: z.string().nullable(),
        }),
      ),
    }),
    /** Assist mode (v0.4, 6.8). Missing in saves from before it: off. */
    assist: z.boolean().optional(),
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
  inventory: z.array(stack).min(INVENTORY_SLOTS).max(MAX_INVENTORY_SLOTS),
  selected: int.min(0).max(balance.inventory.hotbarSlots - 1),
  activity: ActivitySchema.nullable(),
  // From v0.2. A character saved before it has none of these, and the host fills them in.
  skills: z.record(z.string(), SkillStateSchema).optional(),
  bed: CellSchema.nullable().optional(),
  hasSlept: z.boolean().optional(),
  modifiers: z.array(HeldModifierSchema).optional(),
  claimed: z.array(z.string()).optional(),
  pins: z.array(z.string()).optional(),
  // From v0.3.
  health: z.number().min(0).optional(),
  maxHearts: int.min(1).optional(),
  // Only on a character saved before D-087: the host scales its health.
  energy: z.number().min(0).optional(),
  maxEnergy: int.min(1).optional(),
  pels: int.min(0).optional(),
  journal: z.array(z.string()).optional(),
  cookbook: z.array(z.string()).optional(),
  backpack: z.boolean().optional(),
  catches: z.record(z.string(), int.min(0)).optional(),
  casts: z.object({ day: int.min(0), count: int.min(0) }).optional(),
  // From v0.3 P3: remapped controls. Checked again on load, so an old entry never blocks it.
  bindings: z.record(z.string(), z.string()).optional(),
  // From v0.4: friendship with each villager met, and the steps of each story claimed.
  friendship: z
    .record(
      z.string(),
      z.object({
        points: int.min(0),
        talkedDay: int.min(0),
        giftWeek: int.min(-1),
        gifts: int.min(0),
        scenes: z.array(z.string()),
      }),
    )
    .optional(),
  chains: z.record(z.string(), int.min(0)).optional(),
  // From v0.4 stage B: the weapon and accessory slots.
  weapons: z.array(stack).max(3).optional(),
  accessories: z.array(stack).max(4).optional(),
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

export function characterFromRow(data: unknown): SavedCharacter {
  return CharacterRow.parse(data) as unknown as SavedCharacter;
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
