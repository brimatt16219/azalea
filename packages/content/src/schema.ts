import { z } from "zod";

/**
 * Zod schemas for content definitions. Shapes follow docs/03-data-model.md.
 *
 * Ids are plain strings here. Whether an id points at something that exists is
 * checked by validateContent, not by these schemas. Fields that belong to
 * systems from later milestones (fluids, energy, food, aspects) are added to
 * these schemas when their engine arrives.
 */

const SEGMENT = "[a-z0-9_]+";
const DOTTED = new RegExp(`^${SEGMENT}(\\.${SEGMENT})*$`);

function idSchema(prefix: string) {
  return z
    .string()
    .regex(new RegExp(`^${prefix}(\\.${SEGMENT})+$`), `must be a lowercase id like ${prefix}.name`);
}

export const BlockIdSchema = idSchema("block");
export const ItemIdSchema = idSchema("item");
export const RecipeIdSchema = idSchema("recipe");
export const StationIdSchema = idSchema("station");
export const TileEntityIdSchema = idSchema("te");
export const SpeciesIdSchema = idSchema("species");
export const StructureIdSchema = idSchema("structure");
export const ZoneTemplateIdSchema = idSchema("zone");

export const TagSchema = z.string().regex(DOTTED, "must be a lowercase dotted tag");
export const StringKeySchema = z.string().min(1);
export const SpriteRefSchema = z.string().regex(DOTTED, "must be a lowercase dotted sprite id");

export const ItemRefSchema = z.union([
  z.strictObject({ item: ItemIdSchema }),
  z.strictObject({ tag: TagSchema }),
]);
export type ItemRef = z.infer<typeof ItemRefSchema>;

const count = z.number().int().positive();
const otherId = z.string().regex(DOTTED, "must be a lowercase dotted id");

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { flag: string }
  | { skill: string; level: number }
  | { hasItem: ItemRef; count: number }
  | { crafted: string; count: number }
  | { placed: string; count: number }
  | { season: string }
  | { weather: string }
  | { time: "day" | "night" }
  | { villager: string; hearts: number }
  | { islandRating: number }
  | { codex: string; percent: number }
  | { defeated: string; count: number };

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(ConditionSchema).min(1) }),
    z.strictObject({ any: z.array(ConditionSchema).min(1) }),
    z.strictObject({ not: ConditionSchema }),
    z.strictObject({ flag: otherId }),
    z.strictObject({ skill: otherId, level: count }),
    z.strictObject({ hasItem: ItemRefSchema, count }),
    z.strictObject({ crafted: ItemIdSchema, count }),
    z.strictObject({ placed: z.union([BlockIdSchema, TileEntityIdSchema]), count }),
    z.strictObject({ season: otherId }),
    z.strictObject({ weather: otherId }),
    z.strictObject({ time: z.enum(["day", "night"]) }),
    z.strictObject({ villager: otherId, hearts: z.number().int().min(0).max(10) }),
    z.strictObject({ islandRating: z.number().min(0) }),
    z.strictObject({ codex: otherId, percent: z.number().min(0).max(100) }),
    z.strictObject({ defeated: otherId, count }),
  ]),
);

export const LootTableSchema = z.strictObject({
  rolls: z.array(
    z
      .strictObject({
        item: ItemIdSchema,
        min: z.number().int().min(0),
        max: z.number().int().min(1),
        chance: z.number().gt(0).max(1),
        /** After this many misses in a row (counted per world) the next roll is sure to hit. */
        pity: z.number().int().min(1).optional(),
        requires: ConditionSchema.optional(),
      })
      .refine((roll) => roll.min <= roll.max, { message: "min must not be greater than max" }),
  ),
});
export type LootTable = z.infer<typeof LootTableSchema>;

export const ToolKindSchema = z.enum(["axe", "pickaxe", "shovel", "hoe"]);
export type ToolKind = z.infer<typeof ToolKindSchema>;

/** Layers per zone. Cell z runs from 0 to this minus 1 (docs/04-world.md). */
export const ZONE_LAYERS = 16;

/** Columns along each side of a chunk, the unit the world is saved and sent in. */
export const CHUNK_SIZE = 16;

/** What a tool-like item does when used with the secondary action. */
export const ItemUseSchema = z.discriminatedUnion("kind", [
  /** Turns the block into its `becomes.hoe` block. */
  z.strictObject({ kind: z.literal("till") }),
  /** Aimed at open sky, turns into another item after a moment (an empty bucket fills). */
  z.strictObject({ kind: z.literal("fill"), becomes: ItemIdSchema }),
  /** Turns the block into its `becomes.water` block and spends one charge. */
  z.strictObject({ kind: z.literal("water") }),
]);
export type ItemUse = z.infer<typeof ItemUseSchema>;

export const BlockDefSchema = z.strictObject({
  id: BlockIdSchema,
  name: StringKeySchema,
  /** Seconds to break with tool power 1. */
  hardness: z.number().min(0),
  tool: z.union([ToolKindSchema, z.literal("any")]),
  /** 0 hand, 1 wood, 2 stone, 3 copper, ... */
  minTier: z.number().int().min(0),
  solid: z.boolean(),
  walkableTop: z.boolean(),
  shape: z.enum(["cube", "slab", "stairs", "ladder", "fence", "liquid"]),
  drops: LootTableSchema,
  /** Nothing can break it (the bedrock root). */
  unbreakable: z.boolean().optional(),
  /** Base sprite id. The faces are `<sprite>.top` and `<sprite>.front` unless `faces` says otherwise. */
  sprite: SpriteRefSchema,
  /** Full sprite ids for faces that reuse another block's art. */
  faces: z
    .strictObject({ top: SpriteRefSchema.optional(), front: SpriteRefSchema.optional() })
    .optional(),
  /**
   * How many looks the top face has, to break up repetition. Look 1 is the top
   * sprite itself, the others are `<top>.2`, `<top>.3` and so on. The renderer
   * picks one per cell from the cell's position.
   */
  topVariants: z.number().int().min(2).max(4).optional(),
  tags: z.array(TagSchema),
  /** What this block turns into, and when. */
  becomes: z
    .strictObject({
      /** When tilled with a hoe. */
      hoe: BlockIdSchema.optional(),
      /** When watered. */
      water: BlockIdSchema.optional(),
      /** When the crop on it drinks. */
      dry: BlockIdSchema.optional(),
      /** After this long with nothing standing on it. */
      idle: z.strictObject({ block: BlockIdSchema, sec: z.number().positive() }).optional(),
      /** Over time, when this block is beside one of that kind (dirt beside grass). */
      spread: BlockIdSchema.optional(),
    })
    .optional(),
  /** A tile entity that may grow on top by itself over time (tall grass on grass). */
  sprouts: TileEntityIdSchema.optional(),
  light: z.number().int().min(0).max(15).optional(),
  supportsCrop: z.boolean().optional(),
  replaceable: z.boolean().optional(),
});
export type BlockDef = z.infer<typeof BlockDefSchema>;

export const ItemDefSchema = z.strictObject({
  id: ItemIdSchema,
  name: StringKeySchema,
  description: StringKeySchema,
  maxStack: z.number().int().min(1).max(999),
  sprite: SpriteRefSchema,
  tags: z.array(TagSchema),
  places: z.union([BlockIdSchema, TileEntityIdSchema]).optional(),
  tool: z
    .strictObject({
      kind: ToolKindSchema,
      tier: z.number().int().min(1),
      power: z.number().positive(),
      durability: z.number().int().positive(),
      /** What a station takes to bring a worn tool back to full. */
      repair: z.strictObject({ item: ItemIdSchema, count }).optional(),
    })
    .optional(),
  /** Uses before the item turns into `emptyItem` (a filled bucket). Stored on the stack. */
  charges: z.strictObject({ max: count, emptyItem: ItemIdSchema }).optional(),
  use: ItemUseSchema.optional(),
  /** Transmutation value. */
  worth: z.number().min(0).optional(),
  /** 0..3 stars stored on the stack. */
  hasQuality: z.boolean().optional(),
  instanceSchema: z.enum(["tool", "genome", "spell", "echo", "none"]).optional(),
});
export type ItemDef = z.infer<typeof ItemDefSchema>;

export const RecipeDefSchema = z.strictObject({
  id: RecipeIdSchema,
  station: z.union([StationIdSchema, z.literal("hand")]),
  inputs: z
    .array(z.strictObject({ ref: ItemRefSchema, count, consumed: z.boolean().optional() }))
    .min(1),
  outputs: z
    .array(
      z.strictObject({ item: ItemIdSchema, count, chance: z.number().gt(0).max(1).optional() }),
    )
    .min(1),
  timeSec: z.number().min(0),
  requires: ConditionSchema.optional(),
  xp: z.strictObject({ skill: otherId, amount: z.number().positive() }).optional(),
});
export type RecipeDef = z.infer<typeof RecipeDefSchema>;

export const ComponentDefSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("container"),
    slots: count,
    filter: z.array(TagSchema).optional(),
  }),
  z.strictObject({
    kind: z.literal("processor"),
    station: StationIdSchema,
    parallel: count.optional(),
  }),
  z.strictObject({
    kind: z.literal("networkNode"),
    network: otherId,
    role: z.enum(["producer", "consumer", "storage", "conduit"]),
    rate: z.number().min(0).optional(),
    capacity: z.number().min(0).optional(),
  }),
  z.strictObject({ kind: z.literal("growable"), species: SpeciesIdSchema }),
  /**
   * Takes items by value until a threshold is reached, then turns them into
   * one output after a while (compost barrel, later rain barrel and troughs).
   */
  z.strictObject({
    kind: z.literal("accumulator"),
    /** Item id to how many units one of it is worth. */
    values: z.record(ItemIdSchema, count),
    threshold: count,
    timeSec: z.number().min(0),
    output: z.strictObject({ item: ItemIdSchema, count }),
  }),
  z.strictObject({
    kind: z.enum(["bed", "light", "door", "seat", "comfort"]),
    value: z.number().optional(),
  }),
  z.strictObject({ kind: z.literal("multiblockController"), pattern: otherId }),
  z.strictObject({ kind: z.literal("portal"), target: otherId }),
]);
export type ComponentDef = z.infer<typeof ComponentDefSchema>;

export const TileEntityDefSchema = z.strictObject({
  id: TileEntityIdSchema,
  name: StringKeySchema,
  footprint: z.tuple([count, count]),
  /** True for things you walk around (chest), false for things you walk through (crops). */
  blocksMovement: z.boolean(),
  /** Tags the block below must carry (any one of them). Any cube when absent. */
  placeOn: z.array(TagSchema).min(1).optional(),
  /** How it is broken and what it gives back. Cannot be broken when absent. */
  breakable: z
    .strictObject({
      hardness: z.number().min(0),
      tool: z.union([ToolKindSchema, z.literal("any")]),
      minTier: z.number().int().min(0),
      drops: LootTableSchema,
      /** Refuse to break while it holds anything (cozy: nothing spills or is lost). */
      requiresEmpty: z.boolean().optional(),
    })
    .optional(),
  components: z.array(ComponentDefSchema),
  /** How it looks at rest. */
  sprite: SpriteRefSchema,
  /**
   * Other looks, by name, picked by the renderer from the public state:
   * `open` (a container someone has open), `filling`, `working` and `ready`
   * (an accumulator), `stage2` and up (a crop past its first stage), and
   * `thirsty` (a small mark drawn above a crop that waits for water).
   */
  looks: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), SpriteRefSchema).optional(),
  tags: z.array(TagSchema),
});
export type TileEntityDef = z.infer<typeof TileEntityDefSchema>;

const cell = z.number().int();
const layer = z
  .number()
  .int()
  .min(0)
  .max(ZONE_LAYERS - 1);

/** A shape made of blocks, placed relative to an origin cell (a grown tree). */
export const StructureDefSchema = z.strictObject({
  id: StructureIdSchema,
  cells: z
    .array(
      z.strictObject({
        dx: cell,
        dy: cell,
        dz: z
          .number()
          .int()
          .min(0)
          .max(ZONE_LAYERS - 1),
        block: BlockIdSchema,
      }),
    )
    .min(1),
});
export type StructureDef = z.infer<typeof StructureDefSchema>;

/** Something that grows (engine 6). Trees become a structure, crops go through stages. */
export const SpeciesDefSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    id: SpeciesIdSchema,
    kind: z.literal("tree"),
    growSec: z.number().positive(),
    /** How long to wait before trying again when there is no room. */
    retrySec: z.number().positive(),
    structure: StructureIdSchema,
  }),
  z.strictObject({
    id: SpeciesIdSchema,
    kind: z.literal("crop"),
    stages: z.number().int().min(2),
    stageSec: z.number().positive(),
    needsWater: z.boolean(),
    /** Given when harvested ripe. */
    harvest: LootTableSchema,
    /** Given when broken before it is ripe. */
    unripeDrops: LootTableSchema,
  }),
]);
export type SpeciesDef = z.infer<typeof SpeciesDefSchema>;

const point = z.tuple([cell, cell, layer]);

/** The fixed starting layout of a zone, and its limits. */
export const ZoneTemplateDefSchema = z.strictObject({
  id: ZoneTemplateIdSchema,
  /** Columns that can ever hold anything, inclusive. */
  bounds: z
    .strictObject({ minX: cell, minY: cell, maxX: cell, maxY: cell })
    .refine((b) => b.minX <= b.maxX && b.minY <= b.maxY, { message: "bounds are inside out" }),
  /** Where new players stand. `h` is in half layers (docs/20-milestone-v0.1-spec.md, 3.1). */
  spawn: z.strictObject({ x: z.number(), y: z.number(), h: z.number().int().min(0) }),
  /** Solid boxes of one block, corner to corner inclusive, applied in order. */
  fills: z.array(z.strictObject({ block: BlockIdSchema, from: point, to: point })),
  structures: z.array(z.strictObject({ structure: StructureIdSchema, at: point })),
  tileEntities: z.array(z.strictObject({ def: TileEntityIdSchema, at: point })),
  /**
   * Safety nets (D-045). Each gift appears beside the tile entity `giftsBeside`
   * when the zone has none of the listed things left in any form.
   */
  giftsBeside: TileEntityIdSchema.optional(),
  gifts: z.array(
    z.strictObject({
      item: ItemIdSchema,
      whenNone: z.strictObject({
        blocks: z.array(BlockIdSchema).optional(),
        blockTags: z.array(TagSchema).optional(),
        tileEntities: z.array(TileEntityIdSchema).optional(),
        items: z.array(ItemIdSchema).min(1),
      }),
    }),
  ),
});
export type ZoneTemplateDef = z.infer<typeof ZoneTemplateDefSchema>;
