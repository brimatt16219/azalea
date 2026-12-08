import { balance } from "@azalea/content";
import {
  SAVE_VERSION,
  type CharacterState,
  type ChatLine,
  type SaveDelta,
  type SavedCharacter,
  type WorldSave,
  type WorldState,
} from "@azalea/host";
import type { TileEntity } from "@azalea/sim";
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
 * of quietly becoming a broken world. Every object keeps the fields it does
 * not name (`looseObject`): a field the host saves that is not listed here
 * must come back, never be dropped on the way.
 */

const int = z.number().int();
const stack = ItemStackSchema.nullable();

const TileEntityRow = z.looseObject({
  def: z.string().min(1),
  x: int,
  y: int,
  z: int,
  state: z.looseObject({
    container: z.looseObject({ slots: z.array(stack) }).optional(),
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
    tank: z.looseObject({ fluid: z.string().nullable(), mb: int.min(0) }).optional(),
    generator: z.looseObject({ nextAtTick: int.nullable() }).optional(),
    door: z.looseObject({ open: z.boolean() }).optional(),
    /** A link's far end (v0.4, D-110), or null for one that only arrives. */
    link: z
      .looseObject({
        to: z
          .looseObject({ zoneId: z.string().min(1), x: z.number(), y: z.number(), h: z.number() })
          .nullable(),
      })
      .optional(),
    /** A dungeon piece (v0.4, 6.9). */
    fixture: z
      .looseObject({
        look: z.string().nullable(),
        lock: z.enum(["key", "keeper", "clear", "puzzle", "item"]).nullable().optional(),
        pair: z.string().optional(),
        shortcut: z.enum(["out", "in"]).optional(),
        block: z.string().min(1).optional(),
        until: int.min(0).optional(),
        wave: int.min(0).optional(),
      })
      .optional(),
  }),
});

const spot = z.looseObject({ x: z.number(), y: z.number(), h: z.number() });

const ZoneMetaRow = z.looseObject({
  template: z.string().min(1),
  bounds: ZoneBoundsSchema,
  spawn: z.looseObject({ x: z.number(), y: z.number(), h: int }),
  events: z.array(
    z.looseObject({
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
    z.looseObject({
      id: int,
      stack: ItemStackSchema,
      x: z.number(),
      y: z.number(),
      h: z.number(),
      despawnAtTick: int,
      heldFrom: z.looseObject({ profileId: z.string(), untilTick: int }).optional(),
    }),
  ),
  nextDropId: int.min(1),
  /** The tick a zone with nobody in it froze at (D-110). */
  pausedAt: int.min(0).optional(),
  /** What the group has done in a dungeon (v0.4, 6.9). */
  dungeon: z
    .looseObject({
      id: z.string().min(1),
      cleared: z.array(z.string()),
      solved: z.array(z.string()),
      given: z.array(z.string()),
      soothed: z.array(z.string()),
      thanked: z.record(z.string(), z.array(z.string())),
      restockDay: int.min(0),
      keys: z.record(z.string(), int.min(0)),
      keeperKey: z.boolean(),
      shortcuts: z.array(z.string()),
      murals: z.array(int.min(1).max(5)),
      rests: z.record(z.string(), spot),
      entries: z.record(z.string(), z.looseObject({ room: z.string().min(1), ...spot.shape })),
    })
    .optional(),
  /** Carts on track (v0.5, 5.4). */
  carts: z
    .array(
      z.looseObject({
        id: int.min(0),
        item: z.string().min(1),
        x: int,
        y: int,
        z: int,
        from: z.enum(["n", "e", "s", "w"]),
        t: z.number(),
        speed: z.number(),
        wind: z.number(),
        behind: int.nullable(),
        slots: z.array(ItemStackSchema.nullable()),
      }),
    )
    .optional(),
  nextCartId: int.min(0).optional(),
});

const base = {
  seed: z.number(),
  rngState: z.number(),
  time: z.looseObject({ tick: int.min(0) }),
};
/** What v0.3 saves of a world beside its version (docs/24-milestone-v0.3-spec.md, 3.1). */
const v03 = {
  seed: z.number(),
  rngState: z.number(),
  time: z.looseObject({ tick: int.min(0), day: int.min(1), tickOfDay: int.min(0) }),
  lastActiveAt: z.number().nullable(),
  weather: z.looseObject({ today: z.string().min(1), current: int.min(0).max(3) }),
  blooms: int.min(0).max(5),
  zones: z.record(z.string(), ZoneMetaRow),
  pity: z.record(z.string(), int.min(0)),
  flags: z.record(z.string(), z.literal(true)),
  counters: z.record(z.string(), z.number().min(0)),
  seen: z.record(z.string(), z.array(z.string())),
  quests: z.record(z.string(), z.looseObject({ doneOnDay: int.min(1) })),
  plots: z.record(
    z.string(),
    z.looseObject({
      raised: z.boolean(),
      feature: z.string().optional(),
      offer: z.array(z.string()).optional(),
    }),
  ),
  villagers: z.record(
    z.string(),
    z.looseObject({
      arrivedOnDay: int.nullable(),
      home: CellSchema.nullable(),
      pos: z.looseObject({ x: z.number(), y: z.number(), h: z.number() }),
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
  z.looseObject({
    pels: int.min(0),
    lines: z.array(z.looseObject({ item: z.string().min(1), count: int.min(1), pels: int.min(0) })),
  }),
);

const StateRow = z.discriminatedUnion("saveVersion", [
  z.looseObject({ saveVersion: z.literal(1), ...base }),
  z.looseObject({
    saveVersion: z.literal(2),
    ...base,
    zones: z.record(z.string(), ZoneMetaRow),
    pity: z.record(z.string(), int.min(0)),
  }),
  // v0.2 (docs/23-milestone-v0.2-spec.md, 3.1)
  z.looseObject({
    saveVersion: z.literal(3),
    seed: z.number(),
    rngState: z.number(),
    time: z.looseObject({ tick: int.min(0), day: int.min(1), tickOfDay: int.min(0) }),
    lastActiveAt: z.number().nullable(),
    weather: z.looseObject({ today: z.string().min(1), current: int.min(0).max(3) }),
    blooms: int.min(0).max(5),
    zones: z.record(z.string(), ZoneMetaRow),
    pity: z.record(z.string(), int.min(0)),
    flags: z.record(z.string(), z.literal(true)),
    counters: z.record(z.string(), z.number().min(0)),
    seen: z.record(z.string(), z.array(z.string())),
    quests: z.record(z.string(), z.looseObject({ doneOnDay: int.min(1) })),
    plots: z.record(
      z.string(),
      z.looseObject({
        raised: z.boolean(),
        feature: z.string().optional(),
        offer: z.array(z.string()).optional(),
      }),
    ),
    villagers: z.record(
      z.string(),
      z.looseObject({
        arrivedOnDay: int.nullable(),
        home: CellSchema.nullable(),
        pos: z.looseObject({ x: z.number(), y: z.number(), h: z.number() }),
        goal: z.enum(["home", "plaza", "bed"]),
      }),
    ),
    helpers: int.min(0),
    daily: z.record(z.string(), int.min(0)),
  }),
  // v0.3 stage C: v0.2 and what was sold today.
  z.looseObject({ saveVersion: z.literal(4), ...v03 }),
  // v0.3 stage D: what the crates paid characters who were away (6.9).
  z.looseObject({ saveVersion: z.literal(5), ...v03, unpaid }),
  // v0.4 stage A: villagers' moods and schedules, and the day's requests (5.4).
  z.looseObject({
    saveVersion: z.literal(6),
    ...v03,
    unpaid,
    villagers: z.record(
      z.string(),
      z.looseObject({
        arrivedOnDay: int.nullable(),
        home: CellSchema.nullable(),
        pos: z.looseObject({ x: z.number(), y: z.number(), h: z.number() }),
        goal: z.enum(["home", "plaza", "work", "cafe", "tavern", "friend", "bed"]),
        happiness: z.number().min(0).max(100).optional(),
        fedDay: int.min(0).optional(),
        giftedWeek: int.min(-1).optional(),
        purse: z.record(z.string().min(1), z.number().min(0)).optional(),
      }),
    ),
    requests: z.looseObject({
      day: int.min(0),
      list: z.array(
        z.looseObject({
          villager: z.string().min(1),
          kind: z.enum(["bring", "cook", "catch", "craft"]),
          ref: z.union([
            z.looseObject({ item: z.string().min(1) }),
            z.looseObject({ tag: z.string().min(1) }),
          ]),
          count: int.min(1),
          doneBy: z.string().nullable(),
        }),
      ),
    }),
    /** Assist mode (v0.4, 6.8). Missing in saves from before it: off. */
    assist: z.boolean().optional(),
    /** Community projects (5.6). Missing in saves from before them: none. */
    projects: z
      .record(
        z.string().min(1),
        z.looseObject({
          at: CellSchema,
          rotation: int.min(0).max(3),
          mul: z.number().min(1),
          given: z.record(z.string().min(1), int.min(0)),
          full: z.boolean(),
          done: z.boolean(),
        }),
      )
      .optional(),
    /** Orders on the notice board (5.4). Missing in saves from before them: none. */
    orders: z
      .array(
        z.looseObject({
          id: int.min(1),
          item: z.string().min(1),
          count: int.min(1),
          lastDay: int.min(1),
          given: z.record(z.string().min(1), int.min(0)),
        }),
      )
      .optional(),
    nextOrder: int.min(1).optional(),
  }),
]);

const chunkRef = { zone_id: z.string().min(1), cx: int, cy: int };
const WorldRow = z.looseObject({
  state: StateRow.nullable(),
  save_version: int,
  chunks: z.array(z.looseObject({ ...chunkRef, data: z.string() })),
  tile_entities: z.array(z.looseObject({ ...chunkRef, entities: z.array(TileEntityRow) })),
});

const CharacterRow = z.looseObject({
  profileId: z.string().min(1),
  name: z.string().min(1),
  appearance: AppearanceSchema,
  zoneId: z.string().min(1),
  pos: z.looseObject({ x: z.number(), y: z.number(), h: z.number() }),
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
  // From v0.6: the character's own marks on the map (call 44).
  mapPins: z
    .array(
      z.looseObject({
        id: z.string(),
        zone: z.string(),
        x: int,
        y: int,
        icon: int.min(0),
        label: z.string(),
        by: z.string(),
      }),
    )
    .optional(),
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
  casts: z.looseObject({ day: int.min(0), count: int.min(0) }).optional(),
  // From v0.3 P3: remapped controls. Checked again on load, so an old entry never blocks it.
  bindings: z.record(z.string(), z.string()).optional(),
  // From v0.5: auto-attack or aim by hand (D-151).
  combatMode: z.enum(["auto", "manual"]).optional(),
  // From v0.4: friendship with each villager met, and the steps of each story claimed.
  friendship: z
    .record(
      z.string(),
      z.looseObject({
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
  // From v0.4 stage C: Merit, the day's milestones, lifetime milestones, licenses and the locker.
  merit: int.min(0).optional(),
  meritEarned: int.min(0).optional(),
  milestones: z
    .looseObject({
      day: int.min(0),
      ids: z.array(z.string()).max(8),
      base: z.array(int.min(0)).max(8),
      done: z.array(z.string()).max(8),
    })
    .optional(),
  lifetime: z.array(z.string()).max(256).optional(),
  licenses: z.array(z.string()).max(64).optional(),
  locker: z.array(stack).max(64).optional(),
});

const ChatRow = z.looseObject({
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

/**
 * An uploaded offline world as one save of a new world (v0.6, call 46):
 * checked by the schemas a load uses, refused when it is newer than this
 * server, and flagged `uploaded`. Null when it cannot be read.
 */
export function uploadDelta(
  world: unknown,
  character: unknown,
  at: string,
): { delta: SaveDelta; seed: number; blooms: number; day: number } | null {
  const row = WorldRow.safeParse(world);
  const char = CharacterRow.safeParse(character);
  if (!row.success || !char.success || row.data.state === null) return null;
  const state = row.data.state as unknown as WorldState;
  if (!(state.saveVersion <= SAVE_VERSION) || row.data.save_version !== state.saveVersion)
    return null;
  const delta: SaveDelta = {
    state: { ...state, uploaded: { at } },
    chunks: row.data.chunks.map((chunk) => ({
      zoneId: chunk.zone_id,
      cx: chunk.cx,
      cy: chunk.cy,
      bytes: new Uint8Array(Buffer.from(chunk.data, "base64")),
    })),
    removedChunks: [],
    tileEntityChunks: row.data.tile_entities.map((chunk) => ({
      zoneId: chunk.zone_id,
      cx: chunk.cx,
      cy: chunk.cy,
      entities: chunk.entities as unknown as TileEntity[],
    })),
    characters: [char.data as unknown as CharacterState],
  };
  return { delta, seed: state.seed, blooms: state.blooms, day: state.time.day };
}
