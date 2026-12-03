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
        requires: ConditionSchema.optional(),
      })
      .refine((roll) => roll.min <= roll.max, { message: "min must not be greater than max" }),
  ),
});
export type LootTable = z.infer<typeof LootTableSchema>;

export const ToolKindSchema = z.enum(["axe", "pickaxe", "shovel", "hoe"]);
export type ToolKind = z.infer<typeof ToolKindSchema>;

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
  sprite: SpriteRefSchema,
  tags: z.array(TagSchema),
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
    })
    .optional(),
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
  z.strictObject({ kind: z.literal("growable"), species: otherId }),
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
  components: z.array(ComponentDefSchema),
  sprite: SpriteRefSchema,
  tags: z.array(TagSchema),
});
export type TileEntityDef = z.infer<typeof TileEntityDefSchema>;
