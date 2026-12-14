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
export const SkillIdSchema = idSchema("skill");
export const QuestIdSchema = idSchema("quest");
export const ModifierIdSchema = idSchema("modifier");
export const FluidIdSchema = idSchema("fluid");
export const WeatherIdSchema = idSchema("weather");
export const SeasonIdSchema = idSchema("season");
export const PlotFeatureIdSchema = idSchema("plot");
export const PodOutcomeIdSchema = idSchema("pod");
export const VillagerIdSchema = idSchema("villager");
export const BloomIdSchema = idSchema("bloom");
export const MaterialIdSchema = idSchema("material");
export const PatternIdSchema = idSchema("pattern");
export const ToolModifierIdSchema = idSchema("toolmod");
export const MutationIdSchema = idSchema("mutation");
export const CookRecipeIdSchema = idSchema("cook");
export const FishIdSchema = idSchema("fish");
export const ChainStepIdSchema = idSchema("chain");
export const SceneIdSchema = idSchema("scene");
export const WeaponIdSchema = idSchema("weapon");
export const StatusIdSchema = idSchema("status");
export const CreatureIdSchema = idSchema("creature");
export const DungeonIdSchema = idSchema("dungeon");
export const RoomIdSchema = idSchema("room");
export const MuralIdSchema = idSchema("mural");
export const MilestoneIdSchema = idSchema("milestone");
export const LicenseIdSchema = idSchema("license");
export const ProjectIdSchema = idSchema("project");
export const ServiceIdSchema = idSchema("service");
export const AnimalIdSchema = idSchema("animal");
export const PetIdSchema = idSchema("pet");
export const FestivalIdSchema = idSchema("festival");
export const CaravanIdSchema = idSchema("caravan");
export const SkyRegionIdSchema = idSchema("region");
export const DriftKindIdSchema = idSchema("drift");
export const IslandIdSchema = idSchema("island");
export const EddyIdSchema = idSchema("eddy");
export const CallingIdSchema = idSchema("calling");
export const AspectIdSchema = idSchema("aspect");
export const ResearchIdSchema = idSchema("research");
export const EnchantIdSchema = idSchema("enchant");
export const QuirkIdSchema = idSchema("quirk");

export const TagSchema = z.string().regex(DOTTED, "must be a lowercase dotted tag");
export const StringKeySchema = z.string().min(1);
/**
 * A sprite id, or a variant of one: `<id>@<variant>` names the recolor that
 * art:build makes from the sprite's `variants` (a ramp swap). Parts of every
 * material share one drawing this way (D-076).
 */
export const SpriteRefSchema = z
  .string()
  .regex(
    new RegExp(`^${SEGMENT}(\\.${SEGMENT})*(@${SEGMENT})?$`),
    "must be a lowercase dotted sprite id, with an optional @variant",
  );

export const ItemRefSchema = z.union([
  z.strictObject({ item: ItemIdSchema }),
  z.strictObject({ tag: TagSchema }),
]);
export type ItemRef = z.infer<typeof ItemRefSchema>;

const count = z.number().int().positive();
const otherId = z.string().regex(DOTTED, "must be a lowercase dotted id");

/** Skill experience given by doing something (docs/23-milestone-v0.2-spec.md, 5.8). */
export const XpSchema = z.strictObject({ skill: SkillIdSchema, amount: z.number().positive() });
export type Xp = z.infer<typeof XpSchema>;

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
  | { defeated: string; count: number }
  /** While this festival is on: its day, its hours (5.14). */
  | { festival: string }
  /** While the home island lies in this sky region (5.11, D-190). */
  | { region: string }
  /** A character with this calling at this rank or more, active or not (v0.7, D-232). */
  | { calling: string; rank: number }
  /** A character who knows this research entry of the Field Journal (v0.7, 5.6). */
  | { research: string }
  /** A character who has traced this constellation (v0.9, 5.3). */
  | { traced: string };

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(ConditionSchema).min(1) }),
    z.strictObject({ any: z.array(ConditionSchema).min(1) }),
    z.strictObject({ not: ConditionSchema }),
    z.strictObject({ flag: otherId }),
    z.strictObject({ skill: SkillIdSchema, level: count }),
    z.strictObject({ hasItem: ItemRefSchema, count }),
    z.strictObject({ crafted: ItemIdSchema, count }),
    z.strictObject({ placed: z.union([BlockIdSchema, TileEntityIdSchema]), count }),
    z.strictObject({ season: SeasonIdSchema }),
    z.strictObject({ weather: WeatherIdSchema }),
    z.strictObject({ time: z.enum(["day", "night"]) }),
    z.strictObject({ villager: otherId, hearts: z.number().int().min(0).max(10) }),
    z.strictObject({ islandRating: z.number().min(0) }),
    z.strictObject({ codex: otherId, percent: z.number().min(0).max(100) }),
    z.strictObject({ defeated: otherId, count }),
    z.strictObject({ festival: FestivalIdSchema }),
    z.strictObject({ region: SkyRegionIdSchema }),
    z.strictObject({ calling: z.string().startsWith("calling."), rank: count }),
    z.strictObject({ research: z.string().startsWith("research.") }),
    z.strictObject({ traced: z.string().startsWith("constellation.") }),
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

/**
 * A table that is picked from, not rolled: each pick takes one entry, by
 * weight (a reward satchel).
 */
export const WeightedTableSchema = z.strictObject({
  entries: z
    .array(
      z
        .strictObject({
          item: ItemIdSchema,
          min: count,
          max: count,
          weight: z.number().positive(),
        })
        .refine((entry) => entry.min <= entry.max, {
          message: "min must not be greater than max",
        }),
    )
    .min(1),
});
export type WeightedTable = z.infer<typeof WeightedTableSchema>;

/** Kinds of tool. The sickle, the watering can and the fishing rod arrive in v0.3 (spec 6.3, 6.8). */
export const ToolKindSchema = z.enum([
  "axe",
  "pickaxe",
  "shovel",
  "hoe",
  "hammer",
  "sickle",
  "can",
  "rod",
]);
export type ToolKind = z.infer<typeof ToolKindSchema>;

/** Layers per zone. Cell z runs from 0 to this minus 1 (docs/04-world.md). */
export const ZONE_LAYERS = 16;

/** Columns along each side of a chunk, the unit the world is saved and sent in. */
export const CHUNK_SIZE = 16;

/** The four ways a block that `rotates` can face. North is up the screen. */
export const FACINGS = ["n", "e", "s", "w"] as const;
/** What moves a contraption (v0.5, 5.3). */
export const CONTRAPTION_BASES = ["bearing", "piston", "pulley"] as const;
export type ContraptionBase = (typeof CONTRAPTION_BASES)[number];
/** The shapes of track (5.4). */
export const TRACK_SHAPES = [
  "straight",
  "curve",
  "slope",
  "junction",
  "booster",
  "brake",
  "buffer",
  "trestle",
  /** A train with a schedule stops here (v0.6, 5.7). */
  "station",
] as const;
export type TrackShape = (typeof TRACK_SHAPES)[number];
/** The four carts (5.4). */
export const CART_KINDS = ["hand", "engine", "rider", "cargo"] as const;
export type CartKind = (typeof CART_KINDS)[number];
export type Facing = (typeof FACINGS)[number];

/** What a tool-like item does when used with the secondary action. */
export const ItemUseSchema = z.discriminatedUnion("kind", [
  /**
   * A brew of the cauldron (v0.7, 5.4, D-252), used up when drunk or thrown.
   * A potion holds `modifier` for `balance.brewing.potionSec`, an elixir for
   * good (each kind once a character), a splash tonic acts within
   * `balance.brewing.splashTiles` (heals, grows crops a stage, clears
   * statuses), a cloudy brew heals, and the Eclipse Tonic grows home a day.
   */
  z.strictObject({
    kind: z.literal("brew"),
    brew: z.enum(["potion", "elixir", "splash", "cloudy", "eclipse"]),
    modifier: ModifierIdSchema.optional(),
    heal: count.optional(),
    grow: z.literal(true).optional(),
    clears: z.array(StatusIdSchema).optional(),
  }),
  /** Turns the block into its `becomes.hoe` block. */
  z.strictObject({ kind: z.literal("till") }),
  /** Aimed at open sky, turns into another item after a moment (an empty bucket fills). */
  z.strictObject({ kind: z.literal("fill"), becomes: ItemIdSchema }),
  /** Turns the block into its `becomes.water` block and spends one charge. A can refills from water. */
  z.strictObject({ kind: z.literal("water") }),
  /** Cuts tall grass, grown flowers and ripe crops in a 3x3 in front (a sickle, spec 6.3). */
  z.strictObject({ kind: z.literal("cut") }),
  /** Used up when opened, and gives this many picks from the table (a satchel). */
  z.strictObject({
    kind: z.literal("open"),
    picks: count,
    table: WeightedTableSchema,
    /**
     * One more entry: this many seeds of a crop or flower the world has not
     * harvested yet. It is left out while there is no such seed.
     */
    unseenSeeds: z.strictObject({ weight: z.number().positive(), count }).optional(),
  }),
  /** Aimed at a tank, pours what the item `holds` into it, a charge at a time. */
  z.strictObject({ kind: z.literal("pour") }),
  /** Used up on a growing thing: a crop grows a stage, a flower blooms (bone meal). */
  z.strictObject({ kind: z.literal("fertilize") }),
  /** Used up on a crop: a child it parents takes the higher parent's stats (v0.8, 5.1). */
  z.strictObject({ kind: z.literal("charm") }),
  /** Used up when opened: one pod outcome happens, picked by weight (a mystery pod). */
  z.strictObject({ kind: z.literal("pod") }),
  /** Opens the plot picker, and is used up when a land plot is raised (a Land Seed). */
  z.strictObject({ kind: z.literal("plot") }),
  /**
   * Used up on a block of that kind, which becomes the tile entity in its
   * cell (a spore on a log makes a mushroom log).
   */
  z.strictObject({ kind: z.literal("convert"), block: BlockIdSchema, into: TileEntityIdSchema }),
  /**
   * Used up on farmland or a crop's tile (docs/24-milestone-v0.3-spec.md,
   * 6.4): `speed` makes the crop on it grow faster until its harvest, `loam`
   * sets the tile's quality odds to rich loam until the season changes.
   */
  z.strictObject({ kind: z.literal("enrich"), effect: z.enum(["speed", "loam"]) }),
  /**
   * Used up on a tile entity of the kind `from`, which becomes `into` in
   * place, every stack keeping its slot (an upgrade kit on a chest, 6.11).
   */
  z.strictObject({
    kind: z.literal("upgrade"),
    from: TileEntityIdSchema,
    into: TileEntityIdSchema,
  }),
  /**
   * Used up from the bag: the character wears it for good and gains
   * `balance.storage.backpackSlots` bag slots. A second one is refused (6.11).
   */
  z.strictObject({ kind: z.literal("backpack") }),
  /**
   * A sling (the Seed Sling, 5.12): fires a seed from the bag up to `range`
   * tiles the way the character faces. In a dungeon it rings bells, grows pads
   * in sockets, pops puff pods and plugs vents; at home it plants on farmland
   * in range and knocks ripe fruit from a tree. It does no damage.
   */
  z.strictObject({
    kind: z.literal("sling"),
    range: z.number().positive(),
    /** The block a seed grows in a socket's gap: a leaf pad that stays (row 7b). */
    pad: BlockIdSchema,
    /** The sprite of what it throws, drawing only; the round seed when left out (issue #245). */
    shot: z.string().optional(),
    /**
     * The Charge Glove (v0.6, 6.11): its throw also powers a socket, cuts a
     * pylon, stuns a creature tagged `machine` and, at home, powers a machine.
     */
    charge: z.literal(true).optional(),
    /**
     * The Phial Sling (v0.7, 5.10): loaded with an aspect at a well (or at home
     * from a jar or a phial in the bag), it shoots that aspect. In a dungeon a
     * loaded aspect never runs out; at home each shot spends a phial.
     */
    phial: z.literal(true).optional(),
    /**
     * The Bellows (v0.8, 5.15, D-312): loaded with a species' pollen at a
     * pollen bloom, or with smoke at a smoker, it puffs that load. A cross
     * lock opens to its species' pollen, or to both its parents' within the
     * Phial Sling's 4 s; smoke quiets a comb ward. In a dungeon a load never
     * runs out. At home it is a Seed Sling.
     */
    bellows: z.literal(true).optional(),
    /**
     * The Starbeam Lens (v0.9, 5.8, D-368): its short beam turns the first
     * mirror it meets to face the way its holder faces, or charges a star
     * socket for a while. At home it grows a crystal in a lightwell a size,
     * once a night.
     */
    lens: z.literal(true).optional(),
  }),
  /**
   * Used up when placed: its structure goes up at once, into empty cells only,
   * with the origin on the ground cell aimed at (a house kit, 5.6 and 6.6).
   */
  z.strictObject({ kind: z.literal("kit"), structure: StructureIdSchema }),
  /**
   * Used up inside a barn: the animal in the basket moves in (5.9). Needs the
   * ranch permit and a barn with room.
   */
  z.strictObject({ kind: z.literal("animal"), animal: AnimalIdSchema }),
  /** Used up once: the character picks one of these pets to keep for good (call 24). */
  z.strictObject({ kind: z.literal("pet"), pets: z.array(PetIdSchema).min(1) }),
  /**
   * A lantern that carries a flame (the Ember Lantern, 5.12): used toward a
   * piece up to `range` tiles away, it lights a brazier, burns a bramble wall
   * and wakes glowing moss. At home it lights a campfire, a lamp or a furnace
   * that far off. Held, it gives its item `light`. It does no damage.
   */
  z.strictObject({ kind: z.literal("lantern"), range: z.number().positive() }),
  /**
   * The glue tool (v0.5, 5.3): reusable. Aimed at a cell it marks or unmarks
   * it for the nearest contraption base within `range` tiles.
   */
  z.strictObject({ kind: z.literal("glue"), range: z.number().positive() }),
  /**
   * A cart (5.4): set down on a track piece, it becomes a cart there. Its
   * numbers are `balance.carts[cart]`; it is drawn going east and west, and
   * going north and south.
   */
  z.strictObject({
    kind: z.literal("cart"),
    cart: z.enum(CART_KINDS),
    /** A Spark engine: runs a schedule on its battery with nobody aboard (v0.6, 5.7). */
    spark: z.literal(true).optional(),
    sprites: z.strictObject({ ew: SpriteRefSchema, ns: SpriteRefSchema }),
  }),
  /**
   * A rope bridge kit (5.8): used up at an edge aimed across a gap, it lays
   * `block` over empty sky, up to `span` cells, to the first solid block.
   */
  z.strictObject({ kind: z.literal("bridge"), block: BlockIdSchema, span: count }),
  /**
   * A sky-boat (v0.5, 5.5): used on a sky-boat dock, it is set there, and
   * the dock carries up to its `riders`.
   */
  z.strictObject({ kind: z.literal("boat") }),
  /**
   * The grappling hook (5.8): used toward a solid block up to `range` tiles
   * away with a clear line, it pulls the player onto the standable cell
   * nearest it. Never used up.
   */
  z.strictObject({ kind: z.literal("grapple"), range: z.number().positive() }),
  /**
   * A wire spool (v0.6, 6.2): used on a connector of its tier, then on
   * another within the tier's span, it strings a wire between them.
   */
  z.strictObject({ kind: z.literal("spool"), tier: z.number().int().min(1).max(3) }),
  /** The probe (v0.6, 5.5): shows every value on the signal network it is used on. */
  z.strictObject({ kind: z.literal("probe") }),
  /**
   * A chart of a sky region (5.5): read, it sets the world's flag
   * `charted.<region>`, so the islands of that region not yet found show as
   * shapes in the clouds.
   */
  z.strictObject({ kind: z.literal("chart"), region: SkyRegionIdSchema }),
  /** Read on its island, marks where that island's chest is buried (5.6, D-186). */
  z.strictObject({ kind: z.literal("treasure_map"), island: IslandIdSchema }),
  /**
   * A calling's signature tool (v0.7, 5.1, D-245): the wrench turns a piece,
   * the bell gathers a barn's products, the knife works the kitchen it stands
   * in, the trowel lays a line or a fill of blocks, the compass, carried,
   * points to what is left to find on an island (D-247).
   */
  /**
   * The Tending Wand (v0.7, 5.3): used on a spreader, then on a pool, a
   * spreader or a flower that uses Nectar within the spreader's span in a
   * clear line, it binds the spreader to it. Never used up.
   */
  z.strictObject({ kind: z.literal("wand") }),
  /** A charm pouch (v0.9, 5.2): used, it gives its character 4 charm slots for good. */
  z.strictObject({ kind: z.literal("pouch") }),
  /**
   * A lens (v0.7, 5.6): with it in hand `scan` reads the aspects of a block,
   * a piece, a creature or a drop within `reach` tiles.
   */
  z.strictObject({ kind: z.literal("lens"), reach: z.number().int().min(1).max(16) }),
  /** A Shared Note (v0.7, 5.6): read, it teaches the entry on its stack. Never used up. */
  z.strictObject({ kind: z.literal("note") }),
  z.strictObject({
    kind: z.literal("calling_tool"),
    tool: z.enum(["wrench", "bell", "knife", "trowel", "compass", "brush"]),
  }),
]);
export type ItemUse = z.infer<typeof ItemUseSchema>;

/** Something that glows: how far in tiles, and in which of the two light colors (D-049). */
const lightShape = {
  value: z.number().int().min(1).max(15),
  /** Magic may also light with the petal, sky and water ramps (v0.7, D-242). */
  color: z.enum(["warm", "glow", "petal", "sky", "water"]),
};
export const LightSchema = z.strictObject(lightShape);
export type Light = z.infer<typeof LightSchema>;

/** A liquid that lives in tanks and buckets, counted in millibuckets (D-054). */
export const FluidDefSchema = z.strictObject({
  id: FluidIdSchema,
  name: StringKeySchema,
  /** Its icon in a tank gauge and in the recipe lookup. */
  sprite: SpriteRefSchema,
  /**
   * An alloy (engine 3, 6.2): whenever a Foundry's tank holds every one of
   * these, they become this fluid at once, in these parts, as far as all last.
   */
  alloy: z
    .array(z.strictObject({ fluid: FluidIdSchema, parts: count }))
    .min(2)
    .optional(),
  /** A molten metal glows: the drawing of its pour and its tank gauge (D-063). */
  molten: z.literal(true).optional(),
  /** Its band in a tank gauge: a step of a palette ramp, such as `warm-3`. */
  gauge: z
    .string()
    .regex(/^[a-z]+-[1-6]$/)
    .optional(),
});
export type FluidDef = z.infer<typeof FluidDefSchema>;

const fluidAmount = z.strictObject({ fluid: FluidIdSchema, mb: count });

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
  /** What it drops instead when broken with that kind of tool (a hammer crushes stone to gravel). */
  dropsWith: z.partialRecord(ToolKindSchema, LootTableSchema).optional(),
  /** What it comes off as, whole, under a tool with the Silken modifier (spec 6.3). */
  silken: ItemIdSchema.optional(),
  /** Given to whoever breaks it. */
  xp: XpSchema.optional(),
  /** Nothing can break it (the bedrock root). */
  unbreakable: z.boolean().optional(),
  /**
   * Ice underfoot (Frost Spire, D-187): a body that moves on it slides the
   * way it set off until something stops it or it steps off the ice.
   */
  slippery: z.literal(true).optional(),
  /**
   * A placed block faces the way its player faces, and is stored as `<id>@n`,
   * `@e`, `@s` or `@w` (stairs, ladders).
   */
  rotates: z.boolean().optional(),
  /**
   * Base sprite id. The faces are `<sprite>.top` and `<sprite>.front` unless
   * `faces` says otherwise. `blockSprites` lists what each shape needs.
   */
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
  /**
   * Whether a block shows an edge where it ends (D-067, D-068). A cube or a
   * liquid does unless it says `none`. Its edge set is made by art:build from
   * its own faces: `<top>.edge.top` beside its top sprite, a blob template,
   * and `<front>.edge.front` beside its front, the ends of a front. How the
   * edge looks (straight, rough or foam) is art, in `sprites.meta.json`. The
   * renderer picks each piece from the neighbors.
   */
  edges: z.enum(["auto", "none"]).optional(),
  /**
   * Drawn see-through, this solid (D-068): water. A see-through block does
   * not hide the faces behind it or under it, except those of another
   * see-through block, so a pond is not drawn twice over. Drawing only: it
   * changes nothing in the rules.
   */
  seeThrough: z.number().min(0.5).lt(1).optional(),
  /**
   * Its faces have holes in them (D-068): leaves. Drawn solid, but it hides
   * nothing behind it or under it, not even another such block, so a trunk
   * and the leaves deeper in a canopy show through the holes. Drawing only.
   */
  cutout: z.boolean().optional(),
  /** Moves a little in the wind (D-068). Drawing only. */
  sways: z.boolean().optional(),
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
      /** By itself, after a time between the two (the leaves of a resource tree). */
      ripe: z
        .strictObject({
          block: BlockIdSchema,
          minSec: z.number().positive(),
          maxSec: z.number().positive(),
          /** Ripens only in these seasons, and waits out the rest (fruit). Always when absent. */
          seasons: z.array(SeasonIdSchema).min(1).optional(),
        })
        .refine((ripe) => ripe.minSec <= ripe.maxSec, {
          message: "minSec must not be greater than maxSec",
        })
        .optional(),
    })
    .optional(),
  /**
   * Picked with the secondary action: gives the loot and turns into another
   * block, with nothing broken (ripe leaves).
   */
  harvest: z
    .strictObject({ loot: LootTableSchema, becomes: BlockIdSchema, xp: XpSchema.optional() })
    .optional(),
  /** A tile entity that may grow on top by itself over time (tall grass on grass). */
  sprouts: TileEntityIdSchema.optional(),
  /** It glows (glow moss, a geode of Wisteria Reach, v0.7 10.1): drawing only, as any light. */
  light: LightSchema.optional(),
  /** Light passes through it, though it is a full block (glass). Drawing only. */
  clear: z.boolean().optional(),
  supportsCrop: z.boolean().optional(),
  replaceable: z.boolean().optional(),
});
export type BlockDef = z.infer<typeof BlockDefSchema>;

/** The sprite of a top's look `look` (1 is the top itself). */
export function topVariant(top: string, look: number): string {
  if (look <= 1) return top;
  // A top that is a ramp swap takes the look of the drawing it swaps: `a.top.2@b` (D-269).
  const at = top.indexOf("@");
  return at < 0 ? `${top}.${look}` : `${top.slice(0, at)}.${look}${top.slice(at)}`;
}

/**
 * Every sprite a block is drawn with, by shape:
 * - a ladder is a flat thing on a side of its cell: `<sprite>.n`, `.e`, `.s`, `.w`
 * - a fence is a post and an arm toward each neighbor it joins: `<sprite>.post`, `<sprite>.arm.n` ...
 * - everything else has a top (with its variants) and a front, and a block
 *   that rotates has a front for each facing: `<sprite>.front.n` ..., unless
 *   it names one front for every facing (stairs, issue #244)
 */
export function blockSprites(block: BlockDef): string[] {
  if (block.shape === "ladder") return FACINGS.map((facing) => `${block.sprite}.${facing}`);
  if (block.shape === "fence") {
    return [`${block.sprite}.post`, ...FACINGS.map((facing) => `${block.sprite}.arm.${facing}`)];
  }
  const top = block.faces?.top ?? `${block.sprite}.top`;
  const sprites = [top];
  for (let look = 2; look <= (block.topVariants ?? 1); look++) sprites.push(topVariant(top, look));
  if (block.rotates && !block.faces?.front) {
    sprites.push(...FACINGS.map((facing) => `${block.sprite}.front.${facing}`));
  } else {
    sprites.push(block.faces?.front ?? `${block.sprite}.front`);
  }
  // Edge sets are not listed: art:build makes one from every top and front (D-068).
  return sprites;
}

/** Whether a block shows edges: what it says, else yes for a cube, a slab, stairs or a liquid (issues 167 and 244). */
export function edgesOf(block: Pick<BlockDef, "edges" | "shape">): "auto" | "none" {
  const shaped = ["cube", "slab", "stairs", "liquid"].includes(block.shape);
  return block.edges ?? (shaped ? "auto" : "none");
}

/**
 * The edge sets a block is drawn with (D-068), made by art:build beside its
 * faces. A liquid's front and a front that turns with its facing have none:
 * they are drawn plain. Stairs name one front for every facing, and are
 * edged with its set (issue #244).
 */
export function edgeSprites(
  block: Pick<BlockDef, "edges" | "shape" | "sprite" | "faces" | "rotates">,
): { top: string | null; front: string | null } {
  if (edgesOf(block) === "none") return { top: null, front: null };
  // A face may be a look of another block's (`block.x.top@moss`): its edge set has the same look.
  const edgeOf = (face: string, side: "top" | "front") => {
    const [base = face, look] = face.split("@");
    const edge = base.endsWith(`.${side}`) ? `${base.slice(0, -side.length)}edge.${side}` : base;
    return look ? `${edge}@${look}` : edge;
  };
  const top = edgeOf(block.faces?.top ?? `${block.sprite}.top`, "top");
  const plainFront = block.shape !== "liquid" && (!block.rotates || !!block.faces?.front);
  const front = edgeOf(block.faces?.front ?? `${block.sprite}.front`, "front");
  return { top, front: plainFront ? front : null };
}

/** Where a tool part goes on a modular tool (D-076). */
export const PartSlotSchema = z.enum(["head", "handle", "binding"]);
export type PartSlot = z.infer<typeof PartSlotSchema>;

/** Food groups and flavors (docs/24-milestone-v0.3-spec.md, 5.7). */
export const FoodGroupSchema = z.enum([
  "veg",
  "fruit",
  "grain",
  "fish",
  "fungus",
  "flower",
  "sweet",
  "water",
  // v0.4 stage D (docs/25-milestone-v0.4-spec.md, 5.8): eggs, and milk and butter.
  "protein",
  "dairy",
]);
export type FoodGroup = z.infer<typeof FoodGroupSchema>;
export const FlavorSchema = z.enum(["sweet", "savory", "spicy", "fresh", "earthy"]);
export type Flavor = z.infer<typeof FlavorSchema>;

/**
 * What an item is as food (engine 5): its group and flavors for cooking, and
 * the health it heals when eaten raw (D-087). A drink's buff sits beside a meal's.
 */
export const FoodSchema = z.strictObject({
  group: FoodGroupSchema,
  flavors: z.partialRecord(FlavorSchema, z.union([z.literal(1), z.literal(2), z.literal(3)])),
  heal: z.number().min(0),
  drink: z.literal(true).optional(),
});
export type Food = z.infer<typeof FoodSchema>;

/** The numbers that modifiers change (engine 8). More arrive with their systems. */
export const StatIdSchema = z.enum([
  "moveSpeed",
  "breakSpeed",
  "breakSpeed.axe",
  "breakSpeed.pickaxe",
  "breakSpeed.shovel",
  "cropYield",
  "toolWear",
  /** Tiles further a character reaches (a glass lens). */
  "reach",
  // Vitals (D-087): hearts, and how fast work goes.
  "maxHealth",
  "workSpeed",
  // How fast trees and crops grow. A season changes them for the whole world.
  "treeGrowth",
  "cropGrowth",
  /** Percent points added to every mutation chance above 0 (5.4). */
  "luck",
  // Fishing (5.7): the wait for a bite, and the size a catch rolls.
  "fishingBite",
  "fishingSize",
  /** How much a character's dishes heal (the Cooking passive, 6.7). */
  "dishHeal",
  // Combat (v0.4, 5.11): every weapon's power, cooldown and reach, and how hard a hit lands.
  "attackPower",
  "attackCooldown",
  "attackRange",
  "critChance",
  "defense",
  // The same for one weapon class only (call 42): "+15 percent dagger speed".
  "attackPower.sword",
  "attackPower.dagger",
  "attackPower.bow",
  "attackPower.staff",
  "attackCooldown.sword",
  "attackCooldown.dagger",
  "attackCooldown.bow",
  "attackCooldown.staff",
  "attackRange.sword",
  "attackRange.dagger",
  "attackRange.bow",
  "attackRange.staff",
  // The accessories of the Rootcellar (5.11): the dodge's cooldown (a multiplier),
  // health back each second away from a fight, how far a character's own light
  // reaches in tiles, and immunity to a status while above 0.
  "dodgeCooldown",
  "regen",
  "light",
  "resist.singed",
  // v0.5 (5.9): the spore mask keeps poison off, the frost amulet slowing and chill.
  "resist.poisoned",
  "resist.slowed",
  "resist.chilled",
  /** v0.6 (5.8): the insulated gloves keep a shock off. */
  "resist.shocked",
  // v0.5 combat (5.9): one more creature a chain jumps to (the storm feather).
  "chainCount",
  /** v0.6 Spark weapons (5.9): throws of the Charge Glove before its wait (the battery belt). */
  "gloveThrows",
  /** The chance a hit leaves a creature shocked (the copper coil ring, 5.9). */
  "shockOnHit",
  /** How long a character's shields hold (the ruin seal, a multiplier, D-184). */
  "shieldTime",
  /** Tiles a character glides over a gap past an edge (the Gust Cloak, D-195). */
  "glide",
  /** Tiles a glide reaches for each layer it drops (the glider held, D-197). */
  "glideDrop",
  /** Half layers more a body steps up without a leap (cloud boots' double hop, D-197). */
  "stepUp",
  // The skills of v0.5 (6.10): a crank turned harder (Engineering), a quicker
  // sky-boat (Exploration), animals that warm up faster (Husbandry), and
  // friendship that grows faster (Friendship).
  "crankPower",
  "voyageSpeed",
  "affection",
  "friendship",
  // Calling perks (v0.7, 5.1). A perk is read by the rule it changes; the ones
  // whose system arrives later are read from that row on (spec 5.1).
  /** Arcana's passive: an infusion's instability, a multiplier (call 23). */
  "instability",
  /** Tiles more a glide reaches, only for a body that already glides (the Wayfarer). */
  "glideReach",
  /** Tiles more a character reaches while placing (the Mason). */
  "buildReach",
  /** A chance of one more of a flower's harvest (the Florist). */
  "flowerYield",
  /** Friendship a gift gives, a multiplier (the Heartwright). */
  "giftFriendship",
  /** Affection points added to a pat (the Rancher). */
  "petAffection",
  /** How long a job a character loads takes, a multiplier (the Engineer). */
  "machineLoad",
  /** How fast a driven cart speeds up, a multiplier (the Engineer). */
  "cartAccel",
  /** Nectar a magic flower a character places makes, added (the Florist). */
  "flowerNectar",
  /** Essences more the press gives for a character's flowers (the Florist). */
  "pressYield",
  /** Research points an entry costs, a multiplier (the Arcanist). */
  "researchCost",
  /** A chance of one more phial from the Alembic (the Arcanist). */
  "alembicBonus",
  /** Offers more at the Enchanting Lectern (the Arcanist). */
  "lecternOffers",
  /** Nectar a character's rituals cost, a multiplier (the Heartwright). */
  "ritualNectar",
  /** Health a companion heals each second out of a fight (the Heartwright). */
  "companionRegen",
  /** A chance a product picked up gains a star (the Rancher). */
  "productStar",
  /** More a pet finds (the Rancher). */
  "petFinds",
  /** A chance a dish cooked gains a star (the Chef). */
  "dishStar",
  /** How long a character's dishes' buffs last, a multiplier (the Chef). */
  "buffTime",
  /** Cafe tips when serving, a multiplier (the Chef). */
  "cafeTips",
  /** How fast blocks a character placed break, a multiplier (the Mason). */
  "breakPlaced",
  /** Comfort a house kit set down adds to its room (the Mason). */
  "kitComfort",
  /** Creatures this close to its holder attack slower by this share (a Calm potion, v0.7, 5.4). */
  "calm",
  // Enchants (v0.7, 5.7): a chance of one more drop from a block broken (Plenty), and
  // a chance a shot or a throw at home spends nothing (Thrifty).
  "extraDrop",
  "thrifty",
  /** Crops near the wearer grow faster by this share, read when a stage is scheduled (the ring of the garden, v0.7, 5.11). */
  "gardenGrowth",
  // Heartcraft's charms (v0.9, 5.2): a farther magnet, phantom planks, a ward that
  // takes hits, thorns that prick back and a share off every charm's drain.
  "magnetTiles",
  "bridge",
  "ward",
  "thorns",
  "charmDrain",
  /** What lasting rites and Vitality rituals cost, a factor (the Heartwright, 5.1). */
  "riteCost",
  /** At home the Phial Sling draws its phials from jars this close, in tiles (the phial belt, v0.7, D-268). */
  "phialDraw",
  /** How skittish bugs are, a world stat (v0.8, 5.10): a museum bug set. */
  "bugSkittish",
  // v0.9 Stargazing keystones (5.3): a crop planted a stage in, a forged star, the first hit
  // of a fight ignored, and build strokes laid from afar half again as long.
  "plantStage",
  "forgeStar",
  "firstGuard",
  "strokeCells",
  // v0.9 mantles (5.3, D-357): crops near never thirsty, ore sight, chests on the compass,
  // charges that stop a hit, a soothed creature's drop rolled twice a day, perks counting more.
  "wetRadius",
  "oreSight",
  "compassChests",
  "wardCharges",
  "echoDrop",
  "perkBoost",
  // Familiars (v0.9, 5.5, D-364): buried treasure and the dungeon map shown, a grip on
  // ice, shocks that last, Aether that comes back quicker, bees that work faster.
  "treasureSight",
  "mapSight",
  "iceGrip",
  "shockTime",
  "aetherRegen",
  "beeSpeed",
  // v0.9 Starwatch (5.9): more Aether, hearts given grow back sooner, more star XP, golems
  // you built work faster, and light and luck that only count at night.
  "aether",
  "heartRegrow",
  "starXp",
  "golemSpeed",
  "nightLight",
  "nightLuck",
  // v0.9's calling hooks (5.12, D-369): each read by the rule it touches.
  "glyphCost",
  "totemYield",
  "starHyacinth",
  "dynamoLoss",
  "dishAether",
  "golemBuild",
]);
export type StatId = z.infer<typeof StatIdSchema>;

export const ItemDefSchema = z.strictObject({
  id: ItemIdSchema,
  name: StringKeySchema,
  description: StringKeySchema,
  maxStack: z.number().int().min(1).max(999),
  sprite: SpriteRefSchema,
  tags: z.array(TagSchema),
  places: z.union([BlockIdSchema, TileEntityIdSchema]).optional(),
  /**
   * A modular tool (D-076). Its power, speed, durability and traits come from
   * the materials of its parts (spec 6.3). `parts` are what a fresh one from a
   * recipe is made of. One built at the Tool Bench carries its own parts on
   * its stack, and its item is the one whose head material and kind match.
   */
  tool: z
    .strictObject({
      kind: ToolKindSchema,
      parts: z.strictObject({
        head: MaterialIdSchema,
        handle: MaterialIdSchema,
        binding: MaterialIdSchema,
      }),
    })
    .optional(),
  /** Uses before the item turns into `emptyItem` (a filled bucket). Stored on the stack. */
  charges: z.strictObject({ max: count, emptyItem: ItemIdSchema }).optional(),
  use: ItemUseSchema.optional(),
  /** An upgrade card (v0.6, call 20 and 45): what it does, and what it goes in. */
  card: z
    .strictObject({
      kind: z.enum([
        "speed",
        "efficiency",
        "capacity",
        "magnet",
        "restock",
        "feeding",
        "compacting",
        "sorting",
        "filter",
      ]),
      fits: z.array(z.enum(["machine", "chest", "backpack"])).min(1),
    })
    .optional(),
  /**
   * The fluid a filled bucket carries. Each charge pours `balance.fluids.chargeMb`
   * into a tank that accepts it, and the last one leaves `charges.emptyItem`.
   */
  holds: FluidIdSchema.optional(),
  /** What it becomes in a Foundry (6.2): a molten metal, so many millibuckets of it. */
  melts: fluidAmount.optional(),
  /** What an empty bucket turns into when it is filled from a tank, by fluid. */
  fills: z.record(FluidIdSchema, ItemIdSchema).optional(),
  /** Light it gives while it is the held item (a torch). */
  light: LightSchema.optional(),
  /**
   * A tiny helper (D-026): put into a `helperSlot`, it works there. `speed`
   * divides the time of what its home makes. `fillMb` adds that much to its
   * home's tank every morning.
   */
  helper: z
    .union([
      z.strictObject({ speed: z.number().gt(1) }),
      z.strictObject({ fillMb: count, at: z.literal("morning") }),
    ])
    .optional(),
  /** Transmutation value. */
  worth: z.number().min(0).optional(),
  /**
   * What the shipping crate pays for one at 0 stars, in Pels (6.9). Set from
   * the rules in `defs/prices.ts`. Nothing without one can be sold.
   */
  sellPrice: z.number().int().min(1).optional(),
  /**
   * A tool part (D-076, docs/24-milestone-v0.3-spec.md section 4). A head
   * names the kind of tool it makes. Handles and bindings fit every kind.
   */
  part: z
    .strictObject({
      slot: PartSlotSchema,
      kind: ToolKindSchema.optional(),
      material: MaterialIdSchema,
    })
    .refine((part) => (part.slot === "head") === (part.kind !== undefined), {
      message: "a head names its tool kind, a handle or binding does not",
    })
    .optional(),
  /** Eaten with "use" (6.1). A cooked dish's own numbers are on its stack. */
  food: FoodSchema.optional(),
  /** A weapon (v0.4, D-098): what it does is in its weapon definition. Goes in a weapon slot. */
  weapon: WeaponIdSchema.optional(),
  /** An accessory (5.11): worn in an accessory slot, its effects held while worn. */
  accessory: z
    .strictObject({
      effects: z
        .array(
          z.strictObject({ stat: StatIdSchema, op: z.enum(["add", "mul"]), value: z.number() }),
        )
        .min(1),
    })
    .optional(),
  /**
   * A piece of armor (v0.7, 5.8, D-240): worn in its slot, its defense and
   * effects held while worn. Never drawn on the character.
   */
  armor: z
    .strictObject({
      slot: z.enum(["hat", "top", "boots"]),
      defense: z.number().int().min(0),
      effects: z
        .array(
          z.strictObject({ stat: StatIdSchema, op: z.enum(["add", "mul"]), value: z.number() }),
        )
        .optional(),
    })
    .optional(),
  /** A gem (v0.7, 5.11): its effects while set in a socket of gear worn or held. */
  gem: z
    .strictObject({
      effects: z
        .array(
          z.strictObject({ stat: StatIdSchema, op: z.enum(["add", "mul"]), value: z.number() }),
        )
        .min(1),
    })
    .optional(),
  /**
   * A charm (v0.9, 5.2): kept in the pouch. One with a `modifier` toggles and
   * drains `drain` VT a second while `when` holds (a bridge a plank); one with
   * a `use` drains `drain` a use.
   */
  charm: z
    .strictObject({
      kind: z.enum(["utility", "movement", "growth", "combat"]),
      drain: z.number().positive(),
      when: z.enum(["always", "gliding", "fight", "healing", "plank"]).optional(),
      modifier: otherId.optional(),
      use: z.enum(["water", "ember", "home"]).optional(),
    })
    .optional(),
  /** Effects held while it is the held item (the glider, D-197). */
  held: z
    .strictObject({
      effects: z
        .array(
          z.strictObject({ stat: StatIdSchema, op: z.enum(["add", "mul"]), value: z.number() }),
        )
        .min(1),
    })
    .optional(),
  /** A cooked dish (6.7): its healing, stars and buffs are on the stack. A drink's buff sits beside a meal's. */
  dish: z
    .strictObject({ drink: z.literal(true).optional(), dessert: z.literal(true).optional() })
    .optional(),
  /** A dye (5.10): the look of the "dye" look set it gives a dye-able piece. */
  dye: z
    .string()
    .regex(/^[a-z0-9_]+$/)
    .optional(),
  /** 0..3 stars stored on the stack. */
  hasQuality: z.boolean().optional(),
  /**
   * Its aspects (v0.7, 5.6, D-236), when its tags and its recipe would not
   * give the right ones. Without it they are worked out (`aspects.ts`).
   */
  aspects: z
    .array(z.strictObject({ aspect: AspectIdSchema, amount: count }))
    .min(1)
    .optional(),
  /**
   * What the stack's `inst` carries: a modular tool, quality stars (and a
   * mutation) on produce, fish and flowers, or a cooked dish's numbers.
   */
  instanceSchema: z
    .enum(["tool", "quality", "dish", "genome", "spell", "echo", "weapon", "note", "page", "none"])
    .optional(),
});
export type ItemDef = z.infer<typeof ItemDefSchema>;

/** The craft minigames (docs/24-milestone-v0.3-spec.md, 6.10). */
export const MINIGAMES = ["hammer", "wheel", "loom"] as const;
export type Minigame = (typeof MINIGAMES)[number];

export const RecipeDefSchema = z
  .strictObject({
    id: RecipeIdSchema,
    station: z.union([StationIdSchema, z.literal("hand")]),
    inputs: z
      .array(
        z.strictObject({
          ref: ItemRefSchema,
          count,
          /** False for something that is needed but stays (a mesh). */
          consumed: z.boolean().optional(),
          /** The item is emptied, not used up: its `charges.emptyItem` comes back (a bucket). */
          emptied: z.boolean().optional(),
        }),
      )
      // Empty only for a machine that works from its tank alone (a casting basin).
      .min(0),
    /** May be empty when the recipe has `loot`. */
    outputs: z.array(
      z.strictObject({ item: ItemIdSchema, count, chance: z.number().gt(0).max(1).optional() }),
    ),
    /** Rolled each time, as well as `outputs` (a sieve's table). */
    loot: LootTableSchema.optional(),
    /** Taken from the station's tank. */
    fluidIn: fluidAmount.optional(),
    /** Added to the station's tank. */
    fluidOut: fluidAmount.optional(),
    timeSec: z.number().min(0),
    requires: ConditionSchema.optional(),
    xp: XpSchema.optional(),
    /** How many times the world may make it each day (a villager's trade), counted in `daily`. */
    dailyLimit: count.optional(),
    /** Pels taken from the maker's wallet, as well as the inputs (a villager's price, 6.9). */
    pels: count.optional(),
    /**
     * Made through a craft minigame (6.10, D-079). Skipping it, or making it
     * where no minigame can be played, gives base quality.
     */
    minigame: z.enum(MINIGAMES).optional(),
    /** Its outputs carry the stars the minigame earned, `max(1, good)`. */
    quality: z.literal(true).optional(),
    /**
     * A villager's trade offered only from this many hearts with them, per
     * character (docs/25-milestone-v0.4-spec.md, 5.2 and 6.4a).
     */
    hearts: z.number().int().min(1).max(10).optional(),
    /**
     * Nectar taken as well as the inputs (v0.7, 5.3): from the pool itself
     * for a pool recipe, from a pool bound to the station otherwise (the
     * Runic Table).
     */
    nectar: count.optional(),
    /**
     * Vitality taken from the Font it is made at, which must stand at this
     * tier or higher (v0.9, 5.2). Runes change the time and the cost.
     */
    font: z.strictObject({ vt: count, tier: z.number().int().min(1).max(5) }).optional(),
    /** Starlight taken from the starlight altar it is made at (v0.9, 5.3). */
    starlight: count.optional(),
    /**
     * A cauldron brew (v0.7, 5.4, D-252): its first input is the base, the
     * rest the reagents in their slots' order, stirred this many times. A
     * bottled brew takes `balance.brewing.bottles` empty bottles; a
     * transmutation (`bottled: false`) takes none.
     */
    brew: z
      .strictObject({ stirs: z.number().int().min(1).max(5), bottled: z.boolean().optional() })
      .optional(),
    /** This many more of its first output when an input carries a mutation (the Essence Press). */
    mutated: count.optional(),
    /** Its outputs keep the stars of the first stack it takes that has some (v0.8, 5.5). */
    keepStars: z.boolean().optional(),
    /**
     * An aging cask (v0.8, 5.5, D-294): a star every `everyDays` game days up
     * to `upTo`. The job runs until the top, its time worked out from the
     * stars of what went in, and a good already at the top does not go in.
     */
    ages: z.strictObject({ everyDays: count, upTo: z.number().int().min(1).max(3) }).optional(),
    /**
     * A ritual (v0.7, 5.5, D-253): its first input is the catalyst on the
     * altar, the rest stand on the pedestals in any order, and `nectar` comes
     * from the pool nearest the altar. It runs `timeSec` and leaves its
     * outputs on the altar, or does its `effect`. `livingstone` asks for a
     * 3 by 3 of livingstone under the altar and `livingPool` for the pool to
     * be a living pool (the Verdant Conclave).
     */
    ritual: z
      .strictObject({
        effect: z
          .enum(["blossoming", "gentle_rain", "seasons", "mending", "rebind", "familiar"])
          .optional(),
        /** The familiar a binding ritual binds to whoever began it (v0.9, 5.5). */
        familiar: z.string().startsWith("familiar.").optional(),
        /** VT from the starter's Wellspring as it begins (v0.9, 5.2). */
        vitality: z.number().int().positive().optional(),
        livingstone: z.literal(true).optional(),
        livingPool: z.literal(true).optional(),
        /** Phials taken from the jars near the altar (v0.7, 5.6): an infusion. */
        phials: z.array(z.strictObject({ aspect: AspectIdSchema, amount: count })).optional(),
        /** An infusion's instability before the circle steadies it, 0 to 10 (5.6, D-237). */
        instability: z.number().int().min(0).max(10).optional(),
      })
      .optional(),
    /** Times the Alembic's distilling: what it makes is the item's aspects as phials (D-256). */
    distill: z.literal(true).optional(),
  })
  .refine(
    (recipe) =>
      recipe.outputs.length > 0 ||
      (recipe.loot?.rolls.length ?? 0) > 0 ||
      recipe.fluidOut !== undefined ||
      recipe.ritual?.effect !== undefined ||
      recipe.distill === true,
    { message: "a recipe must give something: outputs, loot, a fluid or a ritual's effect" },
  )
  .refine((recipe) => !recipe.quality || recipe.minigame !== undefined, {
    message: "only a minigame gives quality",
  });
export type RecipeDef = z.infer<typeof RecipeDefSchema>;

/**
 * What a dungeon piece does (D-106, 5.12): a door with a lock, the Keeper's
 * door, a gate a fight or a puzzle holds shut, a plate, a bellflower rung from
 * afar, a socket a leaf pad grows in, a wind vent, a treasure chest, a rest
 * bench, the end of a link between two places (stairs, a drop, a chute, a
 * lift, the gangplank), the board at the entrance, a mural stone, a puff pod
 * that blocks a tunnel, a bramble wall, a challenge totem, a brazier and a
 * patch of glowing moss (the Rootcellar, which the Ember Lantern wakes).
 */
export const FIXTURE_ROLES = [
  "door",
  "keeperDoor",
  "gate",
  "plate",
  "bell",
  "socket",
  "vent",
  "chest",
  "rest",
  "link",
  "board",
  "mural",
  "pod",
  "bramble",
  "totem",
  "brazier",
  "moss",
  /** An island's waystone (5.6): touched once, it wakes for the world. */
  "waystone",
  /** A bounce cap (5.6): used, it throws the player a few tiles the way they face. */
  "bounce",
  /** A cap a boss hides in (the Mycelial Mother, 5.6): the Ember Lantern burns its spores. */
  "spore_cap",
  /** Shifting sand (5.6): the ground under it sinks and rises on its room's timer. */
  "shifting",
  /** A cracked mound a diving boss comes up under (the Dune Warden, 5.6): she bumps her head. */
  "mound",
  /**
   * The Ancient Ruins' beam puzzle (5.6, D-184): a sun window throws a beam
   * south, a turning statue sends it on the way it faces, and a crystal the
   * beam reaches is lit.
   */
  "beam",
  "statue",
  "crystal",
  /** Frost Spire (D-187): a pillar of snow stops a slide and a charge that runs into it. */
  "snow_pillar",
  /** A pillar of old ice: a flame, or a warm light held beside it a while, melts it. */
  "ice_pillar",
  /**
   * A lava vent of Ember Crag (5.6): a water bucket cools it to stone for a
   * while, and Old Smolder is only hurt while he stands on a cooled one.
   */
  "cool_vent",
  /**
   * The Gale Roost (5.12, D-195): a fan blows the room's wind in a line, a
   * weather vane turns that wind a quarter, and a gust door the wind reaches
   * stands open.
   */
  "gust_fan",
  "vane",
  "gust_door",
  /**
   * The Silent Foundry (v0.6, 6.11, D-224): a power socket works while a
   * Spark network with some share touches it or for a while after a Charge
   * Glove hit; a logic door is a signal door that opens on its input; a pylon
   * powers the Overseer's shield until a glove hit cuts it.
   */
  "socket_power",
  "logic_door",
  "pylon",
  /**
   * Wisteria Reach (v0.7, 5.10): an aspect lock opens to a phial of its
   * aspect, an aspect well hands one out (or loads the Phial Sling), a
   * reagent shelf gives one of its reagent at a time and never runs out, and
   * a brew room's cauldron is solved by the room's recipe brewed in it.
   */
  "aspect_lock",
  "jar_source",
  "reagent",
  "brew",
  /**
   * The Overgrown Ark (v0.8, 5.15, D-312): a cross lock opens to the Bellows
   * puffing its species' pollen (or its two parents' within 4 s); a pollen
   * bloom loads the Bellows with its species; a honey door opens to honey in
   * hand and takes nothing; a honey tap gives one honey a character; a comb
   * ward shields the Hive Mother until the Bellows' smoke quiets it; a smoker
   * loads the Bellows with smoke; crop sticks grow a cross room's cross.
   */
  "cross_lock",
  "pollen_source",
  "honey_door",
  "honey_tap",
  "comb_ward",
  "smoker",
  "cross",
  /**
   * Starwatch (v0.9, 5.8, D-368): a stalled golem walks its old path when
   * wound and sets its block on a plate; a sap valve is turned open or shut
   * by hand; a root bridge grows over its gap while every feeding valve of
   * its room is open and every other shut; a sap spring fills an empty
   * bucket with sap; a trace plate opens to its constellation traced at it;
   * a clock gear turns a quarter by hand; a star socket is charged a while
   * by the Starbeam Lens.
   */
  "wind_golem",
  "sap_valve",
  "root_bridge",
  "sap_spring",
  "trace_plate",
  "gear",
  "star_socket",
] as const;
export type FixtureRole = (typeof FIXTURE_ROLES)[number];

export const ComponentDefSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("container"),
    slots: count,
    filter: z.array(TagSchema).optional(),
    /**
     * The lost and found basket (D-058): a drop that would fade is put in
     * here instead. Players only take from it.
     */
    lostAndFound: z.boolean().optional(),
    /**
     * The shipping crate (6.9): at 6:00 everything in it is sold, each stack
     * paid to whoever put it in.
     */
    sells: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal("processor"),
    station: StationIdSchema,
    parallel: count.optional(),
    /**
     * A machine (D-056): it has its own slots, starts by itself when exactly
     * one recipe of its station fits, and finishes on the event queue.
     * A machine whose recipes only make a fluid has no output slot.
     */
    auto: z
      .strictObject({ inSlots: z.number().int().min(0), outSlots: z.number().int().min(0) })
      .optional(),
    /** Works only while a `heat` of at least this much is beside it. */
    needsHeat: count.optional(),
    /** Works only with a water block on one of its four sides (a fan, D-154). */
    needsWater: z.literal(true).optional(),
    /** Works this many times as fast as its recipes say (the electric sieve, v0.6). */
    speed: z.number().positive().optional(),
    /**
     * Each of its four sides is set to take, give, both or neither for a funnel
     * or duct (v0.6, call 21), from the way it was placed.
     */
    sides: z.literal(true).optional(),
    /**
     * Distills one item at a time into phials of its aspects, one phial an
     * aspect point (the Alembic, v0.7, 5.6, D-256). Its recipe only times it.
     */
    distills: z.literal(true).optional(),
  }),
  /** Holds one fluid at a time, in millibuckets. */
  z.strictObject({
    kind: z.literal("tank"),
    capacityMb: count,
    accepts: z.array(FluidIdSchema).min(1),
    /** Fills by itself with this fluid while it rains and the sky above is open. */
    rain: z.strictObject({ fluid: FluidIdSchema, mbPerMin: count }).optional(),
  }),
  /** Warms the processors within `balance.machines.heatRange` cells. */
  z.strictObject({ kind: z.literal("heat"), value: count }),
  /**
   * A Vitality Font (v0.9, 5.2, D-350): its station's recipes cost the
   * Vitality in its own tank, its tier is read from the rings of runes round
   * it, and an orb in its slot pours into its binder's Wellspring.
   */
  z.strictObject({ kind: z.literal("font") }),
  /** A sap tap (5.2): sap into its own tank each game hour, set beside the Heartwood Tree. */
  z.strictObject({ kind: z.literal("sapTap") }),
  /** A Hearth Totem (5.2): Vitality into the Font beside it each game hour, by animals and pets near. */
  z.strictObject({ kind: z.literal("totem") }),
  /** A Master Stone (5.2): the middle of a lasting rite's pattern of ritual stones. */
  z.strictObject({ kind: z.literal("masterStone") }),
  /**
   * Rolls its loot into the `container` of the same tile entity every
   * `everySec`, and stops while that is full (a stone spring).
   */
  z
    .strictObject({
      kind: z.literal("generator"),
      /** Rolled each time. */
      loot: LootTableSchema.optional(),
      /** Or picked from each time, one entry by weight (what drifts into a net). */
      table: WeightedTableSchema.optional(),
      everySec: z.number().positive(),
      /** Rests once it holds this many, though its slot has room for more. */
      max: count.optional(),
      /** Makes things only while a block stands within this many layers above it (shade). */
      covered: count.optional(),
      /** Given to whoever collects, for each thing collected. */
      xp: XpSchema.optional(),
      /**
       * What makes it faster. Each one that holds divides the time by its
       * factor: the weather of the day, an open side that faces the current,
       * or something with a tag close by.
       */
      boosts: z
        .array(
          z
            .strictObject({
              weather: WeatherIdSchema.optional(),
              facingCurrent: z.literal(true).optional(),
              near: TagSchema.optional(),
              factor: z.number().gt(1),
            })
            .refine(
              (boost) =>
                [boost.weather, boost.facingCurrent, boost.near].filter((v) => v !== undefined)
                  .length === 1,
              { message: "a boost has exactly one cause" },
            ),
        )
        .optional(),
    })
    .refine((generator) => (generator.loot === undefined) !== (generator.table === undefined), {
      message: "a generator has either loot or a table",
    }),
  /**
   * Waters farmland at 6:00 (docs/24-milestone-v0.3-spec.md, 6.4): the 4
   * tiles beside it, or the 3x3 around it.
   */
  z.strictObject({ kind: z.literal("sprinkler"), area: z.enum(["sides", "square"]) }),
  /** Holds one tiny helper, which works for this tile entity while it is in. */
  z.strictObject({ kind: z.literal("helperSlot"), accepts: z.array(ItemIdSchema).min(1) }),
  /**
   * Needs feeding: each item with the tag keeps it going for `secPerItem`,
   * and it holds at most `maxSec`. With nothing left it naps and makes nothing.
   */
  z.strictObject({
    kind: z.literal("upkeep"),
    food: TagSchema,
    secPerItem: z.number().positive(),
    maxSec: z.number().positive(),
  }),
  /**
   * Grows a sapling or a seed by itself, again and again: the species' whole
   * time times `timeFactor`, and its usual harvest times `yieldFactor`.
   */
  z.strictObject({
    kind: z.literal("planter"),
    timeFactor: z.number().positive(),
    yieldFactor: z.number().gt(0).max(1),
  }),
  z.strictObject({
    kind: z.literal("light"),
    ...lightShape,
    /**
     * Lit only while its processor works (a kiln), or while its signal is on
     * (a lamp, v0.6 5.5). Always lit when absent.
     */
    when: z.enum(["working", "signal"]).optional(),
  }),
  z.strictObject({
    kind: z.literal("networkNode"),
    network: otherId,
    role: z.enum(["producer", "consumer", "storage", "conduit"]),
    rate: z.number().min(0).optional(),
    capacity: z.number().min(0).optional(),
    /**
     * What drives a producer (v0.5, 6.1): a player turning it, the sails
     * joined to it (rate per sail, times wind and height), or water beside it.
     * Always on when absent.
     */
    drive: z
      .enum([
        "crank",
        "sails",
        "water",
        "torque",
        "fuel",
        "sun",
        "steam",
        "storm",
        // Magic flowers on Nectar (v0.7, 5.3): by day, by night, in rain, by
        // the day's wind, eating a dish, and at each hour of rain.
        "day",
        "night",
        "rain",
        "wind",
        "dish",
        "thunder",
      ])
      .optional(),
    /**
     * A Spark cable's or wire connector's tier (v0.6, call 13): the network's
     * throughput is capped by the lowest tier in it.
     */
    tier: z.number().int().min(1).max(3).optional(),
    /** A wire connector: how far a wire from it may reach, in tiles (call 14). */
    span: z.number().int().positive().optional(),
    /** A transformer: the two tiers it joins, passing up to the lower cap (call 14). */
    joins: z.tuple([z.number().int().min(1).max(3), z.number().int().min(1).max(3)]).optional(),
  }),
  /**
   * A belt (6.2): items ride it the way it faces, up to `slots` on a tile.
   * A funnel puts what reaches it into the container it faces, or takes from
   * the one behind it. A splitter sends things left and right in turn.
   */
  z.strictObject({ kind: z.literal("belt"), slots: count }),
  z.strictObject({ kind: z.enum(["funnel", "splitter"]) }),
  /**
   * An item duct (v0.6, 5.4, call 22): joins the ducts on its four sides and
   * carries what an extractor sends. A `filter` duct takes an allow or deny
   * list for the container it touches. Every duct takes a priority.
   */
  z.strictObject({ kind: z.literal("duct"), filter: z.literal(true).optional() }),
  /**
   * An extractor (5.4): faces the container it pulls from, and sends what it
   * pulls along the ducts beside it, every `logistics.extractSec`.
   */
  z.strictObject({ kind: z.literal("extractor") }),
  /**
   * A fluid pipe (5.4): joins the pipes on its four sides and shares the
   * fluid of every tank beside them. A `valve` passes only while it is open.
   */
  z.strictObject({ kind: z.literal("pipe"), valve: z.literal(true).optional() }),
  /**
   * A Torque arm (v0.6, 5.3): a deployer uses what is in its slot on the cell
   * it faces, a harvester arm harvests the ripe crops in a line of `reach`
   * cells it faces into the chest behind it, a mechanical crafter crafts its
   * set workbench recipe from the chests beside it.
   */
  z.strictObject({
    kind: z.literal("arm"),
    does: z.enum(["deploy", "harvest", "craft"]),
    reach: z.number().int().positive().optional(),
  }),
  /**
   * A signal piece (v0.6, 5.5, 6.5): signal wire carries the highest value it
   * touches; a sensor `reads` the world into 0 to 15; a gate (faced) takes
   * its inputs from behind and beside it and gives its output in front; an
   * actuator `acts` on what it touches, or on itself, by its input.
   */
  z.strictObject({
    kind: z.literal("signal"),
    role: z.enum(["wire", "sensor", "gate", "actuator"]),
    reads: z
      .enum([
        "lever",
        "button",
        "container",
        "items",
        "clock",
        "weather",
        "player",
        "network",
        "crop",
        "cart",
      ])
      .optional(),
    gate: z.enum(["and", "or", "not", "compare", "latch", "timer", "counter", "pulse"]).optional(),
    acts: z
      .enum([
        "machine",
        "reverse",
        "door",
        "lamp",
        "note",
        "handle",
        "switch",
        "valve",
        "station",
        "spell",
      ])
      .optional(),
  }),
  /** A pump (5.4): beside water, puts `mbPerSec` of it into its pipes while it has Spark. */
  z.strictObject({ kind: z.literal("pump"), mbPerSec: count }),
  /**
   * A contraption base (v0.5, 5.3): the glued cells beside it move as one. A
   * bearing turns them a quarter, a piston slides them the way it faces (one
   * cell per pole behind it), a pulley lifts and lowers them.
   */
  z.strictObject({ kind: z.literal("contraption"), base: z.enum(CONTRAPTION_BASES) }),
  /** A piston's pole (5.3): each one in a line behind a piston lets it reach one cell further. */
  z.strictObject({ kind: z.literal("pistonPole") }),
  /** Pulled, runs the move of the contraption base beside it, then its reverse on the next pull. */
  z.strictObject({ kind: z.literal("handle") }),
  /**
   * A piece of track (5.4), facing the way it was placed: carts run along it.
   * A trestle may stand over open sky; a junction has a switch.
   */
  z.strictObject({ kind: z.literal("track"), shape: z.enum(TRACK_SHAPES) }),
  /** A rail signal beside track: it splits the track into blocks (v0.6, 5.7). */
  z.strictObject({ kind: z.literal("railSignal") }),
  /** Winds the spring of an engine cart stopped beside it, at its Torque share (5.4). */
  z.strictObject({ kind: z.literal("winder") }),
  /** A zipline post (5.8): `ride` at the higher of two joined posts carries a player to the lower. */
  z.strictObject({ kind: z.literal("zipline") }),
  /** Tells the weather ahead (5.2): standing anywhere, it rolls the forecast. */
  z.strictObject({ kind: z.literal("weatherVane") }),
  /**
   * Upgrade card slots (v0.6, call 20 and 45): cards of a kind that fits
   * `fits` go in through the piece's screen, up to `slots` of every kind together.
   */
  z.strictObject({
    kind: z.literal("cardSlots"),
    slots: z.number().int().min(1).max(4),
    fits: z.enum(["machine", "chest"]),
  }),
  /** Sets the home island's heading on the chart (5.11). */
  z.strictObject({ kind: z.literal("helm") }),
  /** A Calling Stone (v0.7, 5.1): a calling is chosen at it. */
  z.strictObject({ kind: z.literal("callingStone") }),
  /**
   * A magic flower (v0.7, 5.3, D-234): a tile entity on the Nectar network.
   * A crowded generating flower shares its output with every flower of its
   * kind within `nectar.crowdTiles`. A functional flower does its `effect`
   * on the cells within `radius`, by job (paying `cost` Nectar a job, every
   * `nectar.flowerSec` at a full share) or by the second (its consumer rate).
   */
  z.strictObject({
    kind: z.literal("magicFlower"),
    crowded: z.literal(true).optional(),
    effect: z.enum(["till", "water", "grow", "harvest", "magnet", "feed", "light"]).optional(),
    radius: z.number().int().positive().optional(),
    /** Nectar a job takes (a crop harvested, a drop pulled, a tile tilled, an animal fed). */
    cost: z.number().positive().optional(),
    /** How the effect is paid: by the job, or by the second while its share is above 0. */
    per: z.enum(["job", "second"]).optional(),
  }),
  /**
   * The Purifying Daisy (v0.7, 5.3): every `everySec` it turns the first
   * block beside it on its layer that one of `turns` names, north, east,
   * south, then west, never one a player stands on. It needs no Nectar.
   */
  z.strictObject({
    kind: z.literal("purifier"),
    everySec: z.number().positive(),
    turns: z.array(z.strictObject({ from: BlockIdSchema, into: BlockIdSchema })).min(1),
  }),
  /** A mast: the sails joined to it count toward the home island's sail area (5.11). */
  z.strictObject({ kind: z.literal("mast") }),
  /**
   * A cauldron (v0.7, 5.4): its `container` holds a base, four reagents in
   * order, the empty bottles and what it made. Stirred over heat, it brews
   * the recipes of its station, or `cloudy` when none matches.
   */
  z.strictObject({ kind: z.literal("cauldron"), station: StationIdSchema, cloudy: ItemIdSchema }),
  /**
   * A ritual altar (v0.7, 5.5, D-253): one slot for the catalyst and what a
   * ritual makes, and the rituals of its station, worked with the pedestals
   * within `ritual.pedestalTiles` on its layer.
   */
  z.strictObject({ kind: z.literal("altar"), station: StationIdSchema }),
  /** A pedestal of a ritual circle: one slot, read by the altars near it. */
  z.strictObject({ kind: z.literal("pedestal") }),
  /** A jar of phials (v0.7, 5.6): up to `capacity` of one aspect, set by the first put in. */
  z.strictObject({ kind: z.literal("jar"), capacity: count }),
  /** A candle that steadies an infusion within `ritual.candleTiles` of its altar (v0.7, 5.6). */
  z.strictObject({ kind: z.literal("candle") }),
  /**
   * The Enchanting Lectern (v0.7, 5.7, D-238): its one slot holds the item
   * to enchant, and the shelves within `lectern.shelfTiles` shape its offers.
   */
  z.strictObject({ kind: z.literal("lectern") }),
  /**
   * A shelf a lectern counts: a bookshelf, or an essence shelf whose one slot
   * holds an essence that leans the lectern toward its family (5.7).
   */
  z.strictObject({ kind: z.literal("shelf"), essence: z.literal(true).optional() }),
  /**
   * A sky-boat dock (5.5), set at an island's edge facing open sky: a boat
   * used on it waits there, and up to `riders` board it for a voyage.
   */
  z.strictObject({ kind: z.literal("dock"), riders: count }),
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
    kind: z.enum(["bed", "door", "seat", "comfort"]),
    value: z.number().optional(),
    /** A seat that gives its sitter a modifier for a while (the warm bath gives "refreshed"). */
    gives: z.strictObject({ modifier: ModifierIdSchema, minutes: count }).optional(),
  }),
  /**
   * The notice board (5.4 and 5.6): where projects are proposed and orders are
   * posted. A locker opens the character's own locker (3.1), wherever it stands.
   */
  z.strictObject({ kind: z.enum(["noticeBoard", "locker"]) }),
  /**
   * A piece of furniture (docs/25-milestone-v0.4-spec.md, 5.10): what it adds
   * to a room's comfort, the set it belongs to, and whether a dye recolors it
   * (a look for every dye, D-083). Sitting is its own `seat` component.
   */
  z.strictObject({
    kind: z.literal("furniture"),
    comfort: z.number().int().min(0).max(3),
    set: z.enum(["rustic", "garden", "cafe", "cloud", "ark"]).optional(),
    dye: z.literal(true).optional(),
  }),
  /**
   * Home pieces whose screens come with their rules (row 15 and the tavern):
   * a sign's words, the mirror's wardrobe, the game table's Petal Draughts.
   */
  z.strictObject({ kind: z.enum(["sign", "mirror", "gameTable"]) }),
  /** Gives each character `perDay` of an item once a day, from 6:00 (the Bakery's bread basket). */
  z.strictObject({ kind: z.literal("basket"), item: ItemIdSchema, perDay: count }),
  z.strictObject({ kind: z.literal("multiblockController"), pattern: otherId }),
  /**
   * A Foundry (6.2): melts what its processor holds into a tank of several
   * molten metals, heated by magma, and only while its pattern is formed.
   */
  z.strictObject({ kind: z.literal("foundry"), tankMb: count, magmaMb: count }),
  /** A cell of a Foundry that takes and gives fluids by the bucket. */
  z.strictObject({ kind: z.literal("drain") }),
  /** A cell of a Foundry that pours, while open, onto a casting machine beside it. */
  z.strictObject({ kind: z.literal("faucet") }),
  z.strictObject({ kind: z.literal("portal"), target: otherId }),
  /**
   * Holds up to `stacks` full stacks of one item kind, set by the first one
   * put in and forgotten when it is empty (6.11). Its front shows the item.
   */
  /**
   * Holds many of one thing (6.11). Small decor (v0.8, 5.13) holds at most
   * `most` of it, and only things with the tag `accepts` (a bug cage, a terrarium).
   */
  z.strictObject({
    kind: z.literal("drawer"),
    stacks: count,
    most: count.optional(),
    accepts: z.string().max(32).optional(),
  }),
  /**
   * A piece of a dungeon (D-106): what the rules do with it is its role. A
   * dungeon map places it; nothing else does, and it is never broken.
   */
  z.strictObject({ kind: z.literal("fixture"), role: z.enum(FIXTURE_ROLES) }),
  /**
   * A cooking station (6.7): ingredients in its slots become a dish when a
   * player asks, after `sec`. It tries the named recipes of its station and
   * makes its `plain` dish when none fits. With `needsHeat`, only over a lit
   * fire or in a kitchen with one.
   */
  z.strictObject({
    kind: z.literal("cooking"),
    station: StationIdSchema,
    slots: count,
    sec: z.number().min(0),
    plain: ItemIdSchema,
    needsHeat: z.literal(true).optional(),
  }),
]);
export type ComponentDef = z.infer<typeof ComponentDefSchema>;

export const TileEntityDefSchema = z.strictObject({
  id: TileEntityIdSchema,
  name: StringKeySchema,
  footprint: z.tuple([count, count]),
  /** True for things you walk around (chest), false for things you walk through (crops). */
  blocksMovement: z.boolean(),
  /**
   * Solid for everything but walking: nothing is placed in it or under it,
   * yet a body walks through (the Azalea, issue #187, D-169).
   */
  walkThrough: z.literal(true).optional(),
  /** Tags the block below must carry (any one of them). Any cube when absent. */
  placeOn: z.array(TagSchema).min(1).optional(),
  /** One of the four columns beside it must be empty from top to bottom (a sky net). */
  needsOpenSide: z.boolean().optional(),
  /**
   * Placed from an item that carries instance data (a craft's stars), which it
   * keeps and gives back on the item when broken (v0.4, 5.10, D-132).
   */
  keepsItem: z.literal(true).optional(),
  /**
   * Takes the way its player faces when placed (a belt, D-154), kept on the
   * placed entity. Its looks `n`, `e`, `s` and `w` show each way.
   */
  faces: z.literal(true).optional(),
  /** How it is broken and what it gives back. Cannot be broken when absent. */
  breakable: z
    .strictObject({
      hardness: z.number().min(0),
      tool: z.union([ToolKindSchema, z.literal("any")]),
      minTier: z.number().int().min(0),
      drops: LootTableSchema,
      xp: XpSchema.optional(),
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
  /**
   * Tile entities that come with it (a kit's door, a project's function
   * piece), placed like its blocks, into empty cells only (6.6).
   */
  pieces: z
    .array(
      z.strictObject({
        dx: cell,
        dy: cell,
        dz: z
          .number()
          .int()
          .min(0)
          .max(ZONE_LAYERS - 1),
        te: TileEntityIdSchema,
      }),
    )
    .optional(),
  /** Can be turned a quarter at a time when placed (a project site, a house kit). */
  rotates: z.literal(true).optional(),
});
export type StructureDef = z.infer<typeof StructureDefSchema>;

/** Something that grows (engine 6). Trees become a structure, crops go through stages. */
/** The twelve flower types of chapter 07. Essences by type come later. */
export const FLOWER_TYPES = [
  "blaze",
  "tide",
  "grove",
  "frost",
  "storm",
  "lunar",
  "solar",
  "fairy",
  "shadow",
  "arcane",
  "stellar",
  "zephyr",
] as const;
export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary", "prismatic"] as const;

/**
 * The traits a crop's genome may carry, two at most (v0.8, 5.1, call 26).
 * Frost-hardy grows outdoors in winter, twin harvest gives a second harvest
 * now and then, luminous glows, gilded leans toward golden, deep roots never
 * thirst, quick regrow ripens again sooner, sweet lends a star, sturdy counts
 * its hardiness twice.
 */
export const TRAITS = [
  "frost_hardy",
  "twin_harvest",
  "luminous",
  "gilded",
  "deep_roots",
  "quick_regrow",
  "sweet",
  "sturdy",
] as const;
export const TraitSchema = z.enum(TRAITS);
export type Trait = z.infer<typeof TraitSchema>;

/**
 * A cross (v0.8, 5.1, D-276): crop sticks between ripe `a` and `b` may sprout
 * the species that names it, at `chance`, while `condition` holds.
 */
export const CrossSchema = z.strictObject({
  a: SpeciesIdSchema,
  b: SpeciesIdSchema,
  chance: z.number().gt(0).max(1),
  condition: ConditionSchema.optional(),
});
export type Cross = z.infer<typeof CrossSchema>;

/** The seasons something grows in. Out of them it rests: no growth, never death (D-078). */
const seasonList = z.array(SeasonIdSchema).min(1);

export const SpeciesDefSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    id: SpeciesIdSchema,
    kind: z.literal("tree"),
    growSec: z.number().positive(),
    /** A sapling grows only in these seasons outdoors. Always when absent. */
    seasons: seasonList.optional(),
    /** How long to wait before trying again when there is no room. */
    retrySec: z.number().positive(),
    structure: StructureIdSchema,
    /** Given to whoever planted it, when it grows. */
    xp: XpSchema.optional(),
    tags: z.array(TagSchema).optional(),
    /** Its leaves ripen `factor` times faster with a block or tile entity of that tag this close. */
    likes: z.strictObject({ near: TagSchema, within: count, factor: z.number().gt(1) }).optional(),
  }),
  z.strictObject({
    id: SpeciesIdSchema,
    kind: z.literal("crop"),
    stages: z.number().int().min(2),
    stageSec: z.number().positive(),
    needsWater: z.boolean(),
    /** Outdoors it grows only in these. A greenhouse ignores seasons (6.4). */
    seasons: seasonList,
    /**
     * After a ripe harvest the plant stays, back at the stage before ripe,
     * and ripens again in this long. Without it the plant is used up.
     */
    regrowSec: z.number().positive().optional(),
    /** Points of quality odds moved out of 0 stars, as Farming levels do (a pumpkin, 5.4). */
    qualityBonus: z.number().min(0).max(50).optional(),
    /** Given when harvested ripe. */
    harvest: LootTableSchema,
    /** Given when broken before it is ripe. */
    unripeDrops: LootTableSchema,
    /** Given for a ripe harvest. */
    xp: XpSchema.optional(),
    /** An island's crop grows `sky.regionGrowth` faster in this region (v0.5, 5.11). */
    region: SkyRegionIdSchema.optional(),
    /** Pairs that sprout it on crop sticks (v0.8, 5.1). */
    crosses: z.array(CrossSchema).min(1).optional(),
  }),
  /**
   * A flower grows in one step and never needs water. Picking it in bloom
   * leaves the plant as a sprout, which blooms again. Its tile entity has the
   * look `bloom`.
   */
  z.strictObject({
    id: SpeciesIdSchema,
    kind: z.literal("flower"),
    growSec: z.number().positive(),
    type: z.enum(FLOWER_TYPES),
    rarity: z.enum(RARITIES),
    /** Given when picked in bloom. */
    harvest: LootTableSchema,
    xp: XpSchema.optional(),
    /** An island's flower blooms `sky.regionGrowth` faster in this region (v0.5, 5.11). */
    region: SkyRegionIdSchema.optional(),
    /** Pairs that sprout it on crop sticks (v0.8, 5.1). */
    crosses: z.array(CrossSchema).min(1).optional(),
  }),
]);
export type SpeciesDef = z.infer<typeof SpeciesDefSchema>;

const point = z.tuple([cell, cell, layer]);

const plotCell = z.number().int().min(0).max(11);
const plotPoint = z.tuple([plotCell, plotCell, layer]);
const bloomCount = z.number().int().min(0).max(5);

/**
 * What a land plot can rise with (D-059), besides its patch of grass. Columns
 * are counted inside the plot, 0 to 11. Layers are the world's own: the grass
 * of a plot is layer 8, like the starter island's. Everything is written into
 * empty cells only.
 */
export const PlotFeatureDefSchema = z.strictObject({
  id: PlotFeatureIdSchema,
  name: StringKeySchema,
  /** One line for its card in the plot picker. */
  text: StringKeySchema,
  icon: SpriteRefSchema,
  /** How often it is offered, next to the others. */
  weight: z.number().positive(),
  /** Offered once the world has opened this many petals. */
  minBloom: bloomCount,
  fills: z.array(z.strictObject({ block: BlockIdSchema, from: plotPoint, to: plotPoint })),
  structures: z.array(z.strictObject({ structure: StructureIdSchema, at: plotPoint })),
  tileEntities: z.array(z.strictObject({ def: TileEntityIdSchema, at: plotPoint })),
  /** Columns the grass patch leaves open to the sky below (a cove). */
  open: z
    .array(
      z.strictObject({
        from: z.tuple([plotCell, plotCell]),
        to: z.tuple([plotCell, plotCell]),
      }),
    )
    .optional(),
});
export type PlotFeatureDef = z.infer<typeof PlotFeatureDefSchema>;

/** One thing a mystery pod can do. None of them changes a block or a tile entity. */
export const PodOutcomeDefSchema = z.strictObject({
  id: PodOutcomeIdSchema,
  name: StringKeySchema,
  weight: z.number().positive(),
  minBloom: bloomCount,
  effect: z.discriminatedUnion("kind", [
    /** Rolled, and dropped around whoever opened the pod. */
    z.strictObject({ kind: z.literal("items"), loot: LootTableSchema }),
    /** Something to look at for a while, drawn by the client. */
    z.strictObject({ kind: z.literal("show"), fx: SpriteRefSchema, sec: z.number().positive() }),
    /** A modifier for everyone in the world, for a while. */
    z.strictObject({
      kind: z.literal("buff"),
      modifier: ModifierIdSchema,
      sec: z.number().positive(),
    }),
    /** Every crop and flower this close grows one stage, as with bone meal. */
    z.strictObject({ kind: z.literal("grow"), radius: z.number().positive() }),
    /** Loose drops this close slide a few tiles. Nothing leaves the island. */
    z.strictObject({
      kind: z.literal("gust"),
      radius: z.number().positive(),
      slide: z.number().positive(),
    }),
  ]),
});
export type PodOutcomeDef = z.infer<typeof PodOutcomeDefSchema>;

/** Columns that can ever hold anything, inclusive. */
const zoneBounds = z
  .strictObject({ minX: cell, minY: cell, maxX: cell, maxY: cell })
  .refine((b) => b.minX <= b.maxX && b.minY <= b.maxY, { message: "bounds are inside out" });

/** The fixed starting layout of a zone, and its limits. */
export const ZoneTemplateDefSchema = z.strictObject({
  id: ZoneTemplateIdSchema,
  /**
   * A dungeon zone is where combat is on (6.8), and on a biome island too.
   * A voyage is a strip of sky for one sky-boat trip, a drift a drifting
   * island (v0.5, 3.2). Home when absent.
   */
  kind: z.enum(["home", "dungeon", "island", "voyage", "drift", "islet", "eddy"]).optional(),
  bounds: zoneBounds,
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

/** One change to a stat. */
export const EffectSchema = z.strictObject({
  stat: StatIdSchema,
  /** `add` adds the value, `mul` multiplies by it. */
  op: z.enum(["add", "mul"]),
  value: z.number(),
});

/** A named change to one or more stats, stacked with others by whoever holds it. */
export const ModifierDefSchema = z.strictObject({
  id: ModifierIdSchema,
  name: StringKeySchema,
  effects: z.array(EffectSchema).min(1),
});
export type ModifierDef = z.infer<typeof ModifierDefSchema>;

/** A kind of day (docs/23-milestone-v0.2-spec.md, 5.8). */
export const WeatherDefSchema = z.strictObject({
  id: WeatherIdSchema,
  name: StringKeySchema,
  /** Shown beside the clock. */
  icon: SpriteRefSchema,
  /** Held by the world and everyone in it while the weather lasts. */
  modifiers: z.array(ModifierIdSchema),
  /** Rain: wets farmland under open sky, keeps crops from thirst and fills tanks that take rain. */
  wetsFarmland: z.boolean().optional(),
});
export type WeatherDef = z.infer<typeof WeatherDefSchema>;

/** A season. They follow each other in the order they are defined. */
export const SeasonDefSchema = z.strictObject({
  id: SeasonIdSchema,
  name: StringKeySchema,
  /** Shown beside the clock. */
  icon: SpriteRefSchema,
  /** How likely each kind of day is, as weights. */
  weather: z.array(z.strictObject({ id: WeatherIdSchema, weight: z.number().positive() })).min(1),
  /** Held by the world and everyone in it for the whole season. */
  modifiers: z.array(ModifierIdSchema),
});
export type SeasonDef = z.infer<typeof SeasonDefSchema>;

/** A use-based skill. Each level adds `perLevel` to its stat. */
export const SkillDefSchema = z.strictObject({
  id: SkillIdSchema,
  name: StringKeySchema,
  /** What the passive does, in words. */
  description: StringKeySchema,
  icon: SpriteRefSchema,
  passive: z.strictObject({ stat: StatIdSchema, perLevel: z.number() }),
});
export type SkillDef = z.infer<typeof SkillDefSchema>;

/** What the world counts as it is played. A quest reads them as `kind` or `kind:id`. */
export const COUNTER_KINDS = [
  /** A codex section a quarter found by any member, by section (v0.8, 5.10). */
  "codex25",
  "bugs_caught",
  // v0.8's chapters (5.17): what the Life work has done.
  "district",
  "mastery_stars",
  "signatures",
  "perfect_animals",
  "rare_coats",
  "cafe_staff",
  "critics",
  "animals_bred",
  "coats",
  "job_level",
  "ledgers",
  "banners",
  "workshop_made",
  "prepped",
  "charmed",
  "attuned",
  "relics_restored",
  /** Codex sets found whole, by any member (5.10). */
  "codex_sets",
  /** Things shown in the museum, and by wing (5.10, D-313: apart from project donations). */
  "exhibited",
  /** Museum sets shown whole, and by set (5.10). */
  "museum_sets",
  /** A Canopy bud opened at the Azalea (v0.7, 6.10). */
  "buds",
  /** A Calling Stone woken by its first choice (v0.7, 5.1). */
  "stones_woken",
  /** A character chose a calling for the first time, by calling. */
  "callings_chosen",
  /** A character has tried this many callings (`callings_tried:3`). */
  "callings_tried",
  /** A calling reached a rank (`calling_rank:3`). */
  "calling_rank",
  /** A calling's capstone used, by calling. */
  "capstones",
  /** A job a machine on Torque finished, by tile entity (v0.5, 6.1). */
  "torque_runs",
  /** A Spark generator that started running, by tile entity (v0.6, 5.1). */
  "spark_runs",
  /** Nectar made by magic flowers, in all (v0.7, 5.3). */
  "nectar_made",
  /** A spreader bound with the Tending Wand, by what it was bound to (v0.7, 6.2). */
  "nectar_bound",
  /** A block the Purifying Daisy turned, by what it became (v0.7, 6.3). */
  "purified",
  "daisy_harvests",
  /** A child crop sticks sprouted, by species; one that crossed into a new species (v0.8, 6.1). */
  "bred",
  "crossed",
  "bred_stat",
  "bred_trait",
  /** A seed stack read at the Analyzer, by item (v0.8, 5.1). */
  "analyzed",
  /** A wild hive scooped, by bee species (v0.8, 5.3). */
  "hives_scooped",
  "artisan_goods",
  "aged",
  /** A queen made in an apiary, by species. */
  "queens",
  /** A cycle a queen worked, by species. */
  "bee_cycles",
  /** A bee born in an apiary, by species, and a bee of a species the island had not bred. */
  "bees_bred",
  "bee_mutations",
  /** A cauldron brew that matched, by recipe; a cloudy one; one that followed a hint (v0.7, 6.4). */
  "brewed",
  "rituals",
  "cloudy",
  "hint_brewed",
  /** An elixir drunk, by item; a splash tonic thrown; the Eclipse Tonic drunk (v0.7, 5.4). */
  "elixirs",
  "splashed",
  "eclipse",
  /** Essences pressed, by item (v0.7, 5.4). */
  "pressed",
  /** Items an item duct delivered, by item (v0.6, 6.4). */
  "ducted",
  /** Notes note blocks played (v0.6, 5.5). */
  "notes",
  /** Crops a harvester arm took, by arm (v0.6, 5.3). */
  "arm_harvests",
  /** Water pumps put into their pipes, by fluid (6.4). */
  "pumped",
  /** A wire strung between two connectors (v0.6, 6.2). */
  "wires",
  /** Spark-seconds stored into capacitors, the most at once (v0.6, 5.1). */
  "spark_stored",
  /** Vitality given as hearts at a Font (v0.9, 5.2). */
  "vitality_given",
  "rites",
  /** Stargazing (v0.9, 5.3): constellations traced and attuned, perks taken, crystals worked, night rituals. */
  "traced",
  "glyphs",
  /** The most points any worn living piece holds of one trait (v0.9, 5.11). */
  "living_trait",
  /** A program card written (v0.9, 5.5). */
  "programs",
  /** A spell of the longest kind inscribed, by holder (v0.9, 5.11). */
  "long_spells",
  /** A familiar bound, by familiar (v0.9, 5.5). */
  "familiars",
  /** What a Nectar Dynamo made, by `nectar` or `spark` (v0.9, 5.6). */
  "dynamo",
  "spells_cast",
  "golems",
  "golem_jobs",
  "perks",
  "crystal",
  "beams",
  "starmetal",
  "night_rituals",
  /** The highest tier a Font has stood at (5.2). */
  "font_tier",
  "crafted",
  "harvested",
  "grown",
  "caught",
  "picked",
  "potted",
  "slept",
  /** A multiblock came together, by pattern (the Foundry). */
  "formed",
  /** Fluid poured into a Foundry, by fluid (magma in). */
  "poured",
  /** A ripe harvest, by the season it was in (`harvested_in:season.spring`). */
  "harvested_in",
  /** A harvest of this many stars (`stars:3`). */
  "stars",
  /** A harvest that came with a mutation, by mutation. */
  "mutation",
  /** A crop that grew a stage in a greenhouse. */
  "greenhouse",
  /** A dish cooked, by dish. */
  "cooked",
  /** A dish eaten, by dish. */
  "eaten",
  /** A named recipe cooked for the first time by anyone in the world (the union of cookbooks). */
  "discovered",
  /** The most pieces a kitchen has had (6.7). */
  "kitchen",
  /** A fish caught, by fish item. */
  "fished",
  /** A kind of fish caught for the first time in the world, by fish item. */
  "fish_found",
  /** A fish caught, by where: `fished_at:pond`, `fished_at:cloud`. */
  "fished_at",
  /** Pels the shipping crate paid out, to anyone. */
  "earned",
  /** A villager talked to for the first time by anyone in the world, by villager (v0.4). */
  "met",
  /** A gift a villager loved, by villager. */
  "loved_gift",
  /** A daily request done. */
  "requests",
  /** A step of a villager's chain claimed, by villager. */
  "chain_steps",
  /** A heart scene watched to its end, by villager. */
  "scenes",
  /** A creature soothed, by creature (a mini-boss, a Keeper). */
  "soothed",
  /** The boss of a biome island soothed for the first time (v0.5, 5.6). */
  "biome_bosses",
  /** Relics Fennick appraised (5.1), by relic. */
  "appraised",
  /** Windows Tansy framed (D-189), by the glass framed. */
  "framed",
  /** Glass keepsakes Tansy blew (D-189), by flower. */
  "keepsakes",
  /** A buried chest dug up (D-186), by island, or "home" for Fennick's. */
  "buried",
  // The Eddy (v0.5, 5.10): runs set off, waves done and runs that beat wave 10.
  "eddy_runs",
  "eddy_waves",
  "eddy_cleared",
  /** A dungeon room someone walked into, by room. */
  "entered",
  // v0.4 stage C (docs/25-milestone-v0.4-spec.md, 5.5): what the milestones count.
  /** A block placed, by block. */
  "placed",
  /** A block broken, by block. */
  "broken",
  /** A stack put in a shipping crate. */
  "shipped",
  /** A first talk of the day with a villager, by villager. */
  "talked",
  /** A gift given, by villager. */
  "gifted",
  /** Things given to a community project, by project. */
  "donated",
  /** Things handed in to an order on the notice board. */
  "orders",
  /** A house kit put up, by kit item. */
  "kits",
  // v0.4 stage D (docs/25-milestone-v0.4-spec.md, 5.7 and 5.13): what the Hospitality quests count.
  /** A feast someone sat down to. */
  "feasts",
  /** The most villagers seated at one feast. */
  "feast_guests",
  /** Dishes served at the cafe. */
  "served",
  /** The best rating the cafe has had, 1 to 5. */
  "cafe_rating",
  /** The most dishes in any character's food journal. */
  "journal",
  /** A dish of three stars given to a villager as their favorite. */
  "favorite_dish",
  // v0.4 stage F (5.13): the Adventure chapter's roll.
  /** A dodge roll anyone took. */
  "dodged",
  // v0.4 stage F (5.13, the Life tab): the ranch, the tavern, the wardrobe and the fair.
  /** An animal set down in a barn. */
  "animals",
  /** A product picked up from an animal, by hand or by a job. */
  "animal_products",
  /** An animal petted. */
  "petted",
  /** A game of Petal Draughts played to its end. */
  "draughts",
  /** A game of Petal Draughts won against a villager. */
  "draughts_won",
  /** A new look at a mirror. */
  "wardrobe",
  /** A piece or an outfit dyed. */
  "dyed",
  /** A festival someone took part in, by festival. */
  "festival",
  /** Seed pods found in a seed hunt. */
  "seed_pods",
  /** Cloud rings flown through on the kite course (D-198). */
  "kite_rings",
  /** A festival game won, by festival. */
  "festival_won",
  // v0.5 stage B (5.13, the Works chapter): contraptions and carts.
  /** A contraption move finished, by the base's tile entity. */
  "contraption_moves",
  /** A tile a cart travelled with a player aboard, by the cart's item. */
  "cart_tiles",
  /** A villager boarding a train on their way, by villager (v0.6, 6.9). */
  "rides",
  /** A blueprint saved, and a ghost filled for the first time (v0.6, 6.7). */
  "blueprints_saved",
  "blueprints_filled",
  /** A tile an engine travelled with three carts or more coupled behind it. */
  "train_tiles",
  /** A cart that ran over a booster. */
  "boosts",
  // v0.5 stage C (5.13, the Skyward chapter): the sky-boat, islands and outposts.
  /** A sky-boat voyage that landed, by where it landed: `voyages:island.dune_atoll`, `voyages:home`. */
  "voyages",
  /** The home island sailed into a region, by region (5.11). */
  "sailed",
  /** A biome island found for the first time, by island. */
  "islands_found",
  /** A waystone woken, by island. */
  "waystones",
  /** A drifting island someone set foot on, by its kind. */
  "drift_visits",
  /** A block placed on an island's outpost, by island. */
  "outpost_placed",
  // v0.5 stage D (5.6, Atlas's survey): what an island's completion counts, as the Almanac reads it.
  /** A landmark found for the first time, by island. */
  "landmark",
  /** A relic of an island's set held there for the first time, by island. */
  "relic",
  /** A camp soothed clear, by room. */
  "camp",
  /** A dungeon's map found by the group, by dungeon (D-171). */
  "mapFound",
  /** A trapped villager freed, by villager (D-152). */
  "freed",
  // v0.5 stage F (5.13, D-195): what an auto-sieve made with nobody within 16 tiles, by machine.
  "unattended_sieved",
  // v0.6 (5.11, the Logistics chapter): a Spark engine stopping at a station on its schedule,
  // and chunks laddered by the washer or the bath, run by logic with nobody near, by machine.
  "train_stops",
  "laddered",
  // v0.7 stage D (5.6): a thing a character scanned for the first time, by its def;
  // an entry researched, a Shared Note read and one copied (D-272), by entry.
  "scanned",
  "researched",
  "notes_read",
  "notes_copied",
  // Row 7b (D-256): phials put in jars, by aspect; infusions finished, by
  // ritual; and an infusion's wobbles, by kind.
  "jarred",
  "infusions",
  "wobbles",
  // Row 9a (D-259): an enchant taken at a lectern, by enchant.
  "enchants",
] as const;
export type CounterKind = (typeof COUNTER_KINDS)[number];

/** A kind alone, a kind with an id, or a kind with a tag ("grown:resource_tree"). */
const counterKey = z
  .string()
  .regex(
    new RegExp(`^(${COUNTER_KINDS.join("|")})(:${SEGMENT}(\\.${SEGMENT})*)?$`),
    "must be a counter like crafted:item.name",
  );

/** Hearts with a villager, 1 to 10 (docs/25-milestone-v0.4-spec.md, 5.2). */
const hearts = z.number().int().min(1).max(10);

/** One thing a quest asks for (docs/23-milestone-v0.2-spec.md, section 4). */
export type Objective =
  | { any: Objective[] }
  /** One online member holds this many. */
  | { have: ItemRef; count: number }
  /** A world counter has reached this. */
  | { count: string; atLeast: number }
  /** This many different things have been harvested ripe, of this tag if given. */
  | { distinct: "harvested"; tag?: string | undefined; atLeast: number }
  /** This many of a block, a tile entity, or anything with a tag stand in the world now. */
  | { standing: string; atLeast: number; perPlayer?: boolean | undefined }
  /** Columns of the home island that can be stood on. */
  | { tiles: number }
  | { plots: number }
  /** Tiny helpers at work in the world: in a slot, or standing and fed. */
  | { helpers: number }
  /** Valid homes whose bed belongs to no villager. */
  | { freeHomes: number }
  /** Villagers who have moved in. */
  | { villagers: number }
  /** Hearts with this villager (the character's own, or any member's for a world quest). */
  | { friendship: string; hearts: number }
  /** This many villagers at this many hearts or more. */
  | { befriended: number; hearts: number }
  /** Merit earned in all (the character's own, or any member's for a world quest). */
  | { merit: number }
  /** Licenses held (the character's own, or any member's for a world quest). */
  | { licensed: number }
  /** A community project finished. */
  | { project: string }
  /** This many community projects finished. */
  | { projects: number }
  | { flag: string };

export const ObjectiveSchema: z.ZodType<Objective> = z.lazy(() =>
  z.union([
    z.strictObject({ any: z.array(ObjectiveSchema).min(2) }),
    z.strictObject({ have: ItemRefSchema, count }),
    z.strictObject({ count: counterKey, atLeast: count }),
    z.strictObject({ distinct: z.literal("harvested"), tag: TagSchema.optional(), atLeast: count }),
    z.strictObject({ standing: otherId, atLeast: count, perPlayer: z.boolean().optional() }),
    z.strictObject({ tiles: count }),
    z.strictObject({ plots: count }),
    z.strictObject({ helpers: count }),
    z.strictObject({ freeHomes: count }),
    z.strictObject({ villagers: count }),
    z.strictObject({ friendship: VillagerIdSchema, hearts: hearts }),
    z.strictObject({ befriended: count, hearts: hearts }),
    z.strictObject({ merit: count }),
    z.strictObject({ licensed: count }),
    z.strictObject({ project: ProjectIdSchema }),
    z.strictObject({ projects: count }),
    z.strictObject({ flag: otherId }),
  ]),
);

const word = z.string().regex(new RegExp(`^${SEGMENT}$`), "must be one lowercase word");

/** A node of the Almanac (engine 7). World quests are shared, rewards are per member. */
export const QuestDefSchema = z.strictObject({
  id: QuestIdSchema,
  /** The Almanac tab, named by the string `almanac.tab.<tab>`. */
  tab: word,
  /** A group inside the tab, named by `almanac.chapter.<tab>.<chapter>`. */
  chapter: word,
  name: StringKeySchema,
  text: StringKeySchema,
  /** Quests that must be done before this one opens. */
  needs: z.array(QuestIdSchema),
  /**
   * A world flag that must be set before this quest opens, as well as its
   * needs. A later tab opens this way with the Blooming before it
   * (docs/24-milestone-v0.3-spec.md, 5.9), since needs stay inside a tab.
   */
  opensWith: otherId.optional(),
  objectives: z.array(ObjectiveSchema).min(1),
  rewards: z.strictObject({
    /** Given to each member, once, when they claim. */
    items: z.array(z.strictObject({ item: ItemIdSchema, count })).optional(),
    /** Set for the world when the quest completes. */
    flags: z.array(otherId).optional(),
  }),
  /**
   * Where the node sits on its tab's graph, in grid steps. A tab is laid out
   * by hand when every quest of it has one, and by itself when none has (D-307).
   */
  pos: z.strictObject({ x: z.number().int().min(0), y: z.number().int().min(0) }).optional(),
  icon: SpriteRefSchema,
  /** Items and recipes the quest's guide page shows. */
  guide: z.array(z.union([ItemIdSchema, RecipeIdSchema])).optional(),
  /**
   * The quest that closes its chapter (chapter 05). The Canopy tab's are
   * counted for its buds (v0.7, 6.10, D-270): one opens at the 6:00 after
   * `balance.buds.chapters` of them are done.
   */
  capstone: z.literal(true).optional(),
});
export type QuestDef = z.infer<typeof QuestDefSchema>;

/** The times a villager has something to say, besides talk about a home that needs fixing. */
export const VILLAGER_MOODS = ["morning", "day", "evening", "rain", "home_broken"] as const;
export type VillagerMood = (typeof VILLAGER_MOODS)[number];

/** Named places a villager's schedule points at (6.2). A missing one falls back to the plaza, then home. */
export const SPOTS = ["home", "plaza", "work", "cafe", "tavern", "friend", "bed"] as const;
const spot = z.enum(SPOTS);
/** Hours of the game day, 6:00 to 4:00 the next morning as 28 (v0.9, 6.1). */
const scheduleHour = z.number().int().min(6).max(28);

/**
 * The jobs a villager can be given on the job board (6.7). Animals and the
 * cafe open with their systems; until then assigning one is refused.
 */
export const JOB_KINDS = ["field", "machine", "fish", "animals", "cafe", "workshop"] as const;
export const JobKindSchema = z.enum(JOB_KINDS);
export type JobKind = z.infer<typeof JobKindSchema>;

/** The kinds of favor a villager asks (5.4). */
export const REQUEST_KINDS = ["bring", "cook", "catch", "craft"] as const;

const sceneLines = z.array(StringKeySchema).min(1);

/** A short heart scene (5.3, call 13): lines and walks, for the one player who started it. */
export const SceneDefSchema = z.strictObject({
  id: SceneIdSchema,
  hearts: hearts,
  steps: z
    .array(
      z.union([
        z.strictObject({ say: StringKeySchema }),
        z.strictObject({ walk: spot }),
        z.strictObject({ wait: z.number().positive() }),
      ]),
    )
    .min(1),
});
export type SceneDef = z.infer<typeof SceneDefSchema>;

const lines = sceneLines;

/**
 * Someone who moves into a valid home (engine 10, docs/23-milestone-v0.2-spec.md
 * 5.10 and 6.11). Their trades are recipes at their own station.
 */
export const VillagerDefSchema = z.strictObject({
  id: VillagerIdSchema,
  name: StringKeySchema,
  role: StringKeySchema,
  /** Checked each morning like a quest's objectives: all of them must hold. */
  arrival: z.array(ObjectiveSchema).min(1),
  /** Rescued from a dungeon (D-152): counted outside the villager cap (D-319). */
  rescued: z.literal(true).optional(),
  /** A hair style and an outfit of the character guide, by name. */
  look: z.strictObject({ hair: word, outfit: word }),
  lines: z.strictObject({
    morning: lines,
    day: lines,
    evening: lines,
    rain: lines,
    home_broken: lines,
  }),
  /** The station of their trades. Nothing else provides it. */
  station: StationIdSchema,
  /**
   * What they buy at its sell price (5.10): stars and a mutation count, the
   * day's dip does not. At most `perDay` things a day from the whole world.
   */
  buys: z.strictObject({ refs: z.array(ItemRefSchema).min(1), perDay: count }).optional(),
  /** v0.4 (docs/25-milestone-v0.4-spec.md, 4 and 5.1). */
  birthday: z.strictObject({ season: SeasonIdSchema, day: count }),
  /** Gifts by how much they are liked. An item or a tag; anything else is neutral. */
  likes: z.strictObject({
    loved: z.array(ItemRefSchema).min(1),
    liked: z.array(ItemRefSchema).min(1),
    disliked: z.array(ItemRefSchema),
  }),
  /** Dishes that count as loved and lift happiness for a few days (5.2). */
  favoriteDishes: z.array(ItemIdSchema).min(1),
  /** Neighbors they like to live near and sit beside at a feast. */
  friends: z.array(VillagerIdSchema),
  /** Where they spend each part of the day (6.2). Blocks follow each other from 6 to 26. */
  schedule: z
    .array(
      z.strictObject({
        from: scheduleHour,
        to: scheduleHour,
        at: spot,
        rain: spot.optional(),
        festival: spot.optional(),
      }),
    )
    .min(1),
  /** Jobs they like doing (6.2): one of these lifts their happiness. */
  jobs: z.array(JobKindSchema).optional(),
  /** What they ask for as a daily request (5.4). */
  requests: z
    .array(
      z.strictObject({
        kind: z.enum(REQUEST_KINDS),
        refs: z.array(ItemRefSchema).min(1),
        count: z.tuple([count, count]),
      }),
    )
    .min(1),
  /** Heart scenes, played for one player (6.3). */
  scenes: z.array(SceneDefSchema),
  /** Their signature weapon (call 40, D-099): used by them alone, as a companion. */
  weapon: WeaponIdSchema,
  /** What they say about friendship, gifts, their birthday and the town's news. */
  talk: z.strictObject({
    /** One list for each band of hearts: 0 to 2, 3 to 5, 6 to 8, 9 to 10. */
    hearts: z.tuple([lines, lines, lines, lines]),
    birthday: lines,
    gift: z.strictObject({ loved: lines, liked: lines, neutral: lines, disliked: lines }),
    react: z.strictObject({ blooming: lines, project: lines, feast: lines }),
  }),
});
export type VillagerDef = z.infer<typeof VillagerDefSchema>;

/**
 * One step of a villager's quest chain (docs/25-milestone-v0.4-spec.md, 5.3).
 * Steps are kept per character: objectives count that character's own doing,
 * except those about what stands in the world. Step 1 opens when the villager
 * arrives, later ones need the step before and the hearts.
 */
export const ChainStepDefSchema = z.strictObject({
  id: ChainStepIdSchema,
  villager: VillagerIdSchema,
  /** 1, 2, 3... in order. */
  step: count,
  /** Hearts with the villager before the step opens (0 for the first). */
  hearts: z.number().int().min(0).max(10),
  name: StringKeySchema,
  text: StringKeySchema,
  objectives: z.array(ObjectiveSchema).min(1),
  rewards: z.strictObject({
    items: z.array(z.strictObject({ item: ItemIdSchema, count })).optional(),
  }),
});
export type ChainStepDef = z.infer<typeof ChainStepDefSchema>;

/**
 * One of the five Blooms (D-022). When its capstone quest is done the
 * Azalea is ready, and the ritual sets its flags. What a Bloom raises (the
 * plot, helper and villager caps) is in `balance.ts`, by the number of
 * Blooms a world has.
 */
export const BloomDefSchema = z.strictObject({
  id: BloomIdSchema,
  /** 1 to 5, the petal it opens. */
  index: z.number().int().min(1).max(5),
  name: StringKeySchema,
  capstone: QuestIdSchema,
  flags: z.array(otherId).min(1),
  /**
   * The home zone grows to these bounds (the second Blooming: 72 by 72,
   * call 35). They hold the old bounds, with the same margin on each side, so
   * the grid of plots grows round the one it had.
   */
  home: zoneBounds.optional(),
  /**
   * Pieces the Blooming stands at home (the Calling Stones of the third), each
   * on the free ground nearest its cell. Nothing is ever replaced.
   */
  stands: z
    .array(
      z.strictObject({
        te: TileEntityIdSchema,
        at: z.tuple([z.number().int(), z.number().int()]),
      }),
    )
    .optional(),
});
export type BloomDef = z.infer<typeof BloomDefSchema>;

/** One stat change, as a modifier holds it. */
const effectShape = z.strictObject({
  stat: StatIdSchema,
  op: z.enum(["add", "mul"]),
  value: z.number(),
});

/**
 * What a tool's parts are made of (engine 5, D-076). `tier` is the
 * `minTier` of the blocks a head of it can break (1 wood, 2 stone, 3 copper,
 * 4 iron), `speed` takes the place of a fixed tool's `power`. Every distinct
 * material in a tool adds its trait once.
 */
export const MaterialDefSchema = z.strictObject({
  id: MaterialIdSchema,
  name: StringKeySchema,
  tier: z.number().int().min(1),
  head: z.strictObject({ speed: z.number().positive(), durability: count }),
  handle: z.strictObject({ durabilityMul: z.number().positive() }),
  binding: z.strictObject({ durability: z.number().int().min(0) }),
  trait: z.strictObject({
    name: StringKeySchema,
    effects: z.array(effectShape).min(1),
    /** Only while this holds. Always when absent. */
    when: z.enum(["day", "night", "rain", "healthy"]).optional(),
  }),
  /** What the anvil takes to mend a tool with a head of this material. */
  repair: ItemIdSchema,
  /** The variant of a part sprite this material is drawn with. None for the base drawing. */
  variant: z
    .string()
    .regex(new RegExp(`^${SEGMENT}$`))
    .optional(),
});
export type MaterialDef = z.infer<typeof MaterialDefSchema>;

/**
 * Something the Tool Bench adds to a tool, one level for each modifier slot
 * it takes (spec 6.3). Each level adds `speed` to the tool's speed factor and
 * applies `effects` while the tool is held. `silken` tools take blocks off
 * whole.
 */
export const ToolModifierDefSchema = z.strictObject({
  id: ToolModifierIdSchema,
  name: StringKeySchema,
  item: ItemIdSchema,
  maxLevel: z.number().int().min(1),
  speed: z.number().positive().optional(),
  effects: z.array(effectShape).optional(),
  silken: z.literal(true).optional(),
});
export type ToolModifierDef = z.infer<typeof ToolModifierDefSchema>;

/**
 * A multiblock (engine 1, D-077): the cells around its controller, which
 * sits at 0, 0, 0. A cell asks for a block, a tile entity, anything with a
 * tag, or nothing at all (the open middle of a Foundry). A pattern that
 * `rotates` is checked in all four turns.
 */
export const PatternDefSchema = z.strictObject({
  id: PatternIdSchema,
  controller: TileEntityIdSchema,
  rotates: z.boolean(),
  cells: z
    .array(
      z
        .strictObject({
          dx: cell,
          dy: cell,
          dz: z.number().int(),
          block: BlockIdSchema.optional(),
          tileEntity: TileEntityIdSchema.optional(),
          tag: TagSchema.optional(),
          empty: z.literal(true).optional(),
        })
        .refine(
          (c) =>
            [c.block, c.tileEntity, c.tag, c.empty].filter((v) => v !== undefined).length === 1,
          { message: "a cell asks for exactly one of block, tileEntity, tag or empty" },
        ),
    )
    .min(1),
  /** Tile entities the cells must hold at least so many of (a Foundry needs a drain). */
  atLeast: z.array(z.strictObject({ tileEntity: TileEntityIdSchema, count })).optional(),
});
export type PatternDef = z.infer<typeof PatternDefSchema>;

/**
 * A mutation rolled at harvest (docs/24-milestone-v0.3-spec.md, 5.4 and
 * 6.5). Its chance holds only while every condition given holds. Luck adds
 * to any chance above 0. It is stack data, drawn as a ramp swap of the
 * thing's own sprite (`variant`), never a drawing of its own.
 */
export const MutationDefSchema = z.strictObject({
  id: MutationIdSchema,
  name: StringKeySchema,
  /** 0 to 1. */
  chance: z.number().gt(0).max(1),
  weather: WeatherIdSchema.optional(),
  seasons: z.array(SeasonIdSchema).min(1).optional(),
  /** Harvested from the first hour to the second (it may pass midnight: 20 to 2). */
  hours: z.tuple([z.number().int().min(0).max(23), z.number().int().min(0).max(24)]).optional(),
  /** Within this many tiles of a lit furnace, kiln or campfire. */
  nearHeat: count.optional(),
  /** Its chance times `factor` with speed feed on the tile, or on a 3-star harvest. */
  boosts: z
    .array(z.strictObject({ when: z.enum(["speedFeed", "stars3"]), factor: z.number().gt(1) }))
    .optional(),
  /** The harvest's count times this (Giant doubles it). */
  countMul: z.number().int().min(2).optional(),
  priceMul: z.number().gt(1),
  /** The ramp swap of a sprite that draws it: `<sprite>@<variant>`. */
  variant: z.string().regex(new RegExp(`^${SEGMENT}$`)),
});
export type MutationDef = z.infer<typeof MutationDefSchema>;

/**
 * The sprite that draws a mutated item: `<sprite>@<variant>`, or
 * `<sprite>_<variant>` when the item's sprite is already a variant
 * (`item.button_cap@chanterelle_wet`). art:build makes them from look sets.
 */
export const mutationLook = (sprite: string, variant: string): string =>
  sprite.includes("@") ? `${sprite}_${variant}` : `${sprite}@${variant}`;

/** One thing a cooking recipe needs: an item, any food of a group, or anything with a tag. */
/** How an ingredient was made ready at the cutting board (v0.8, call 33). */
export const PrepSchema = z.enum(["sliced", "minced"]);
export type Prep = z.infer<typeof PrepSchema>;

export const CookNeedSchema = z.union([
  z.strictObject({ item: ItemIdSchema, prep: PrepSchema.optional() }),
  z.strictObject({ group: FoodGroupSchema, prep: PrepSchema.optional() }),
  z.strictObject({ tag: TagSchema, prep: PrepSchema.optional() }),
]);
export type CookNeed = z.infer<typeof CookNeedSchema>;

/**
 * A named recipe (engine 3, docs/24-milestone-v0.3-spec.md, 5.6). It matches
 * when each need is filled by a different ingredient in the station's slots,
 * and is tried before the station's plain dish. Its dish heals what filled
 * the needs would heal raw, times `healMul`, and gives its buffs for `sec` at 0 stars.
 */
export const CookRecipeDefSchema = z.strictObject({
  id: CookRecipeIdSchema,
  station: StationIdSchema,
  needs: z.array(CookNeedSchema).min(1).max(5),
  dish: ItemIdSchema,
  buffs: z.array(z.strictObject({ modifier: ModifierIdSchema, sec: z.number().positive() })).min(1),
  healMul: z.number().positive(),
});
export type CookRecipeDef = z.infer<typeof CookRecipeDefSchema>;

export const FISH_PLACES = ["pond", "cloud", "void"] as const;
export const FishPlaceSchema = z.enum(FISH_PLACES);
export type FishPlace = z.infer<typeof FishPlaceSchema>;

/**
 * A fish (engine 6 data, docs/24-milestone-v0.3-spec.md, 5.7): where it
 * bites, in which seasons, weather and hours, how rare it is and how hard to
 * reel. Its item is food in the `fish` group.
 */
export const FishDefSchema = z.strictObject({
  id: FishIdSchema,
  item: ItemIdSchema,
  where: z.array(FishPlaceSchema).min(1),
  seasons: z.array(SeasonIdSchema).min(1),
  /** Only in this weather. */
  weather: WeatherIdSchema.optional(),
  /** From the first hour to the second (it may pass midnight: 20 to 2). */
  hours: z.tuple([z.number().int().min(0).max(23), z.number().int().min(0).max(24)]).optional(),
  rarity: z.enum(["common", "uncommon", "rare", "legendary"]),
  difficulty: z.number().int().min(1).max(5),
  /** It bites only off this island (v0.5, 5.6); a fish with none bites anywhere. */
  island: IslandIdSchema.optional(),
  /** It bites only where the place fished lies in this sky region (5.11, D-190). */
  region: SkyRegionIdSchema.optional(),
});
export type FishDef = z.infer<typeof FishDefSchema>;

/** The four weapon classes (call 42, D-098). A class sets a weapon's base numbers. */
export const WEAPON_CLASSES = ["sword", "dagger", "bow", "staff"] as const;
export const WeaponClassSchema = z.enum(WEAPON_CLASSES);
export type WeaponClass = z.infer<typeof WeaponClassSchema>;

/** The shared attack patterns (5.11). A new weapon is a pick of these and its numbers. */
export const ATTACK_PATTERNS = [
  "slash",
  "thrust",
  "shot",
  "volley",
  "line",
  "orbit",
  "aura",
  "zone",
  "lob",
  "boomerang",
  "bounce",
  "strike",
  "summon",
  "heal",
  "shield",
  // v0.5 (5.9): lightning that jumps, a path left behind, a wind that pushes.
  "chain",
  "trail",
  "gust",
] as const;
export const AttackPatternSchema = z.enum(ATTACK_PATTERNS);
export type AttackPattern = z.infer<typeof AttackPatternSchema>;

/** Patterns that leave something behind for a while: they say for how long. */
export const LASTING_PATTERNS: readonly AttackPattern[] = [
  "orbit",
  "zone",
  "summon",
  "shield",
  "trail",
];
/** Patterns that are several things at once: they say how many. */
export const COUNTED_PATTERNS: readonly AttackPattern[] = ["volley", "orbit", "bounce", "chain"];
/** Patterns that work around a spot or the player: they say how far. */
export const AREA_PATTERNS: readonly AttackPattern[] = ["aura", "zone", "heal", "lob", "trail"];

/** What a pattern aims at when it picks a creature by itself. */
export const ATTACK_TARGETS = ["nearest", "random", "farthest", "facing"] as const;

/**
 * One attack of a weapon (5.11). It fires by itself whenever a creature is in
 * its range (D-071). `power` is times its class's power (a heal: times the
 * class's power, in health). Numbers it leaves out are its class's.
 */
export const AttackDefSchema = z.strictObject({
  pattern: AttackPatternSchema,
  power: z.number().min(0),
  cooldownSec: z.number().positive().optional(),
  range: z.number().positive().optional(),
  /**
   * Shots of a volley, things of an orbit, creatures a bounce or a chain
   * reaches, knives in a row, patches of a trail on the ground at once.
   */
  count: z.number().int().min(1).optional(),
  /** Only on every nth attack of the weapon's first pattern (a wind wave every third swing). */
  every: z.number().int().min(2).optional(),
  target: z.enum(ATTACK_TARGETS).optional(),
  /** Goes through every creature in its way. */
  pierce: z.literal(true).optional(),
  /** How long a zone, an orbit, a summon or a shield lasts. */
  sec: z.number().positive().optional(),
  /**
   * How far around an aura, a zone, a heal, a landing or a patch of trail
   * reaches, in tiles; for a chain, how far it can jump.
   */
  radius: z.number().positive().optional(),
  /** A status it leaves on what it hits, or a shove. */
  effect: z.union([StatusIdSchema, z.enum(["knockback", "pull"])]).optional(),
  /** What a summon shoots, drawing only: a sprite that flies to each hit (issue #242). */
  shot: z.string().optional(),
});
export type AttackDef = z.infer<typeof AttackDefSchema>;

/**
 * A weapon (v0.4, D-098): a class and its attacks, unique to it. Players hold
 * one as an item that names it. A weapon with `villager` is that villager's
 * signature weapon (D-099): only they use it, and no item names it.
 */
export const WeaponDefSchema = z.strictObject({
  id: WeaponIdSchema,
  name: StringKeySchema,
  description: StringKeySchema,
  class: WeaponClassSchema,
  attacks: z.array(AttackDefSchema).min(1),
  villager: VillagerIdSchema.optional(),
});
export type WeaponDef = z.infer<typeof WeaponDefSchema>;

/**
 * A status (engine 8, 5.11): a modifier with a duration and a look, put on a
 * creature or a player by a hit. `perSec` is health lost each second while it
 * lasts (poisoned, singed); 0 for none.
 */
export const StatusDefSchema = z.strictObject({
  id: StatusIdSchema,
  name: StringKeySchema,
  icon: SpriteRefSchema,
  sec: z.number().positive(),
  effects: z.array(
    z.strictObject({ stat: StatIdSchema, op: z.enum(["add", "mul"]), value: z.number() }),
  ),
  perSec: z.number().min(0),
});
export type StatusDef = z.infer<typeof StatusDefSchema>;

/**
 * How a creature moves and picks its moment (spec 4): a small fixed set of
 * behaviors with their numbers in content. A Keeper or a mini-boss runs its
 * phases instead.
 */
export const BEHAVIORS = [
  "wander",
  "guard",
  "skittish",
  "charger",
  "rooted",
  "drifter",
  "boss",
] as const;

/** What a creature's attack is. Every one is shown before it lands (6.8). */
export const CREATURE_ATTACKS = [
  "bump",
  "lunge",
  "shot",
  "fan",
  "slam",
  "bounce",
  "ring",
  "leap",
  "roll",
  "burst",
  "summon",
  "yawn",
  /** A beam swept along a line of spots toward its foe (the Ruin Sentinel, D-184). */
  "sweep",
  /**
   * A run in a straight line toward its foe, out to its range or until
   * something stops it (the Rime Stag King, D-187).
   */
  "charge",
  /**
   * Wings beaten around the creature (the Squall Matron, D-195): every foe in
   * its radius with nothing solid between them is hit and pushed away.
   */
  "wingbeat",
] as const;

/**
 * One attack of a creature. `windupSec` is how long it is shown before it
 * lands, at least `balance.combat.telegraphMinSec`. A `yawn` is an opening:
 * hit by `weakTo` during it, the creature is dizzy for `dizzySec` and takes
 * `dizzyDamageMul` times damage (the Great Puffbun, 5.12).
 */
export const CreatureAttackDefSchema = z.strictObject({
  kind: z.enum(CREATURE_ATTACKS),
  windupSec: z.number().positive(),
  cooldownSec: z.number().positive(),
  /** How far away it starts, in tiles. */
  range: z.number().min(0),
  /** Health it takes from a player; 0 for none (a shove, a yawn). */
  damage: z.number().int().min(0),
  /** How far around a ring, a slam or a burst reaches. */
  radius: z.number().positive().optional(),
  /** Thistles in a fan, kits in a summon, walls in a roll. */
  count: z.number().int().min(1).optional(),
  /** Only on every nth attack of this creature (a high leap every fourth hop). */
  every: z.number().int().min(2).optional(),
  effect: z.union([StatusIdSchema, z.enum(["knockback", "pull", "push"])]).optional(),
  /** What a summon calls. */
  summons: CreatureIdSchema.optional(),
  weakTo: ItemIdSchema.optional(),
  dizzySec: z.number().positive().optional(),
  dizzyDamageMul: z.number().gt(1).optional(),
  /** After it, the creature sits dizzy this long (a roll that ends in a wall). */
  thenDizzySec: z.number().positive().optional(),
  /** Where it lands, awake glowing moss goes back to sleep (Old Mossback's slam, 5.12). */
  tramples: z.literal(true).optional(),
  /**
   * A charge stopped by a piece of this role leaves it stuck: dizzy for
   * `dizzySec`, taking `dizzyDamageMul` times damage (a snow pillar, D-187).
   */
  stuckOn: z.enum(FIXTURE_ROLES).optional(),
  /** Tiles a `push` or a `knockback` moves a player, `combat.shoveTiles` by default. */
  pushTiles: z.number().positive().optional(),
});
export type CreatureAttackDef = z.infer<typeof CreatureAttackDefSchema>;

/**
 * A creature (engine 9, 5.11). Health is for one player; a boss scales by
 * players in the zone (6.8). `phases` belong to a boss: each starts when its
 * health falls to `below` (a fraction), the first at 1. Soothed at 0 health
 * (D-107), a creature poofs and drops `drops`, rolled per player; a boss also
 * gives `soothed` once to the world and, with `stays`, stays calm where it is.
 */
export const CreatureDefSchema = z.strictObject({
  id: CreatureIdSchema,
  name: StringKeySchema,
  health: z.number().int().min(1),
  defense: z.number().min(0),
  /** Tiles a second. */
  speed: z.number().min(0),
  /** Its footprint in tiles. */
  size: z.tuple([z.number().positive(), z.number().positive()]),
  behavior: z.enum(BEHAVIORS),
  attacks: z.array(CreatureAttackDefSchema),
  /** Damage from in front is times this (a shellbug: go around). */
  frontArmor: z.number().min(0).lt(1).optional(),
  /**
   * Damage is times `mul` unless it stands on a piece of this role that is
   * awake (Old Mossback's moss armor: lead him onto moss the Lantern woke),
   * or unless whoever hits holds the status `unlessFoe` (the Squall Matron,
   * hit fully by a player the wind just lifted, D-195).
   */
  armor: z
    .strictObject({
      mul: z.number().gt(0).lt(1),
      unlessOn: z.enum(FIXTURE_ROLES).optional(),
      unlessFoe: StatusIdSchema.optional(),
      /** Or while it sits dizzy (a rust beetle the Charge Glove stunned, D-224). */
      unlessDizzy: z.literal(true).optional(),
    })
    .refine(
      (armor) =>
        [armor.unlessOn, armor.unlessFoe, armor.unlessDizzy].filter((one) => one !== undefined)
          .length === 1,
      { message: "armor falls away on a piece, for a foe's status or while dizzy, one of them" },
    )
    .optional(),
  /**
   * A shield (the Overseer, 6.11): no hit lands while fewer than `down` of the
   * pieces of `role` in its room are cut (show the look `off`).
   */
  shield: z.strictObject({ role: z.enum(FIXTURE_ROLES), down: z.number().int().min(1) }).optional(),
  /**
   * It stands still and holds its attacks while a signal above 0 reaches the
   * cell it stands on (an assembly arm's pause input, 6.11).
   */
  pausedBySignal: z.literal(true).optional(),
  /** It glows this many tiles around it (a glowmoth lights a dark room). */
  light: z.number().int().min(1).max(15).optional(),
  /**
   * Not a foe but a thing in the way (a bramble wall, D-115): every hit takes
   * exactly 1 health, and cutting it gives no XP, drops or count.
   */
  brittle: z.literal(true).optional(),
  /**
   * Strands of escaped aspects (the Unraveled, 5.10): `count` strands, each an
   * aspect drawn with the world's dice from the wells of its room and their
   * compounds. A Phial Sling shot of a strand's aspect, or of its two parents
   * within `balance.phialSling.partsSec`, unravels it; with every strand unravelled it sits dizzy
   * for `dizzySec` (hits times `dizzyMul`), then weaves new ones. With `soothes`
   * (a thread wisp) the last strand unravelled soothes it at once instead.
   */
  strands: z
    .strictObject({
      count: z.number().int().min(1).max(4),
      dizzySec: z.number().positive().optional(),
      dizzyMul: z.number().gt(1).optional(),
      soothes: z.literal(true).optional(),
    })
    .refine(
      (one) => one.soothes === true || (one.dizzySec !== undefined && one.dizzyMul !== undefined),
      {
        message: "strands that do not soothe leave it dizzy: give dizzySec and dizzyMul",
      },
    )
    .optional(),
  /** A Phial Sling shot of any aspect leaves it dizzy this long (a crystal mite's armor falls away). */
  shotDizzySec: z.number().positive().optional(),
  /** Given one of these, it calms and stops fighting for the run (a puffbun and a turnip). */
  calmedBy: z.array(ItemRefSchema).optional(),
  phases: z
    .array(
      z.strictObject({
        below: z.number().gt(0).max(1),
        attacks: z.array(CreatureAttackDefSchema).min(1),
      }),
    )
    .optional(),
  /**
   * A boss that hides (the Mycelial Mother, 5.6, D-182): every `everySec` it
   * goes into one of its room's pieces of role `in`, picked by the world's
   * dice, and cannot be hit there. The others `puff` meanwhile, one after
   * another. The Ember Lantern's flame on its piece brings it out dizzy for
   * `dizzySec` (hits times `dizzyMul`), and on another burns that one's spores
   * so it stops puffing. After `forSec` it comes out on its own.
   */
  hides: z
    .strictObject({
      in: z.enum(FIXTURE_ROLES),
      everySec: z.number().positive(),
      forSec: z.number().positive(),
      puff: CreatureAttackDefSchema,
      dizzySec: z.number().positive(),
      dizzyMul: z.number().gt(1),
    })
    .optional(),
  /**
   * A boss that dives under the ground (the Dune Warden, 5.6, D-183). Every
   * `everySec` once it has a foe it goes under for `underSec` and comes up
   * where that foe stood when it dived, with `surface` telegraphed there from
   * the dive. Coming up within a tile and a half of a piece of role `under`
   * (a cracked mound), it bumps its head: dizzy for `dizzySec`, hits counting
   * `dizzyMul` times.
   */
  dives: z
    .strictObject({
      everySec: z.number().positive(),
      underSec: z.number().positive(),
      surface: CreatureAttackDefSchema,
      under: z.enum(FIXTURE_ROLES),
      dizzySec: z.number().positive(),
      dizzyMul: z.number().gt(1),
    })
    .optional(),
  /**
   * A boss that shifts between constellations (the Fallen Star, v0.9, 5.8,
   * D-370). Every `everySec` once it has a foe it takes the next set of
   * attacks, in turn, and opens that set's constellation in the sky for
   * `openSec`: traced at it then, it sits dizzy for `dizzySec` with hits
   * counting `dizzyMul` times. A set that `reflects` sends a shot back at
   * its shooter while it is not dizzy, at `reflectMul` of the hit.
   */
  shifts: z
    .strictObject({
      everySec: z.number().positive(),
      openSec: z.number().positive(),
      dizzySec: z.number().positive(),
      dizzyMul: z.number().gt(1),
      reflectMul: z.number().min(0).max(1),
      sets: z
        .array(
          z.strictObject({
            constellation: z.string().startsWith("constellation."),
            attacks: z.array(CreatureAttackDefSchema).min(1),
            reflects: z.literal(true).optional(),
          }),
        )
        .min(2),
    })
    .optional(),
  drops: LootTableSchema,
  soothed: z
    .strictObject({
      gives: z.array(z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) })),
      /** Stays calm where it was soothed, to be visited (a Keeper). */
      stays: z.boolean(),
    })
    .optional(),
  /**
   * A champion (v0.5, 5.6): the named leader of a camp, whose rare drop comes
   * the first time each character soothes it. Its camp fills again each
   * morning, without the rare drop.
   */
  champion: z
    .strictObject({
      gives: z.array(z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) })).min(1),
    })
    .optional(),
  xp: XpSchema,
  sprite: SpriteRefSchema,
  tags: z.array(TagSchema),
});
export type CreatureDef = z.infer<typeof CreatureDefSchema>;

/**
 * A mural (D-106): five fragments on the walls of one dungeon, found by
 * touching their stones (the fifth comes from the Keeper). The world keeps
 * which it has found. Its lines are the piece of the Tender's story it tells.
 */
export const MuralDefSchema = z.strictObject({
  id: MuralIdSchema,
  name: StringKeySchema,
  /** One line for each fragment, in order. */
  lines: z.array(StringKeySchema).length(5),
  sprite: SpriteRefSchema,
});
export type MuralDef = z.infer<typeof MuralDefSchema>;

/** A room is screens of this many cells (5.12). */
export const SCREEN = { w: 15, h: 11 } as const;
export const SIDES = ["n", "e", "s", "w"] as const;
export type Side = (typeof SIDES)[number];

/**
 * What holds a door shut (5.12): a small key of its floor, the Keeper's key,
 * creatures still up in the room (the door opens when they poof), the room's
 * puzzle, or the dungeon item.
 */
export const DOOR_LOCKS = ["key", "keeper", "clear", "puzzle", "item"] as const;
export type DoorLock = (typeof DOOR_LOCKS)[number];

export const ROOM_ROLES = [
  "dock",
  "field",
  "entrance",
  "fight",
  "puzzle",
  "maze",
  "lore",
  "secret",
  "rest",
  "drop",
  "shortcut",
  "challenge",
  "treasure",
  "gate",
  "miniBoss",
  "keeper",
] as const;
export type RoomRole = (typeof ROOM_ROLES)[number];

export const PUZZLE_KINDS = [
  "plates",
  "braziers",
  "bridge",
  "vine",
  "bells",
  "sockets",
  "vents",
  "cracked",
  "trial",
  // Glowing moss the Ember Lantern wakes, every patch at once (the Rootcellar, 5.12).
  "moss",
  // Every crystal lit by a beam the turning statues aim (the Ancient Ruins, D-184).
  "beam",
  // Every ice pillar melted, by a flame or a warm light held close (Frost Spire, D-187).
  "thaw",
  // Every lava vent cooled at once, with a water bucket (Ember Crag, 5.6).
  "cool",
  // Every gust door blown open at once, by turning the room's weather vane (the Roost, D-195).
  "gust",
  // Every power socket powered at once, by a cable from a generator or the glove (D-224).
  "power",
  // Every logic door opened once, by the gates a player wires to its levers (D-224).
  "logic",
  // Every aspect lock open at once, by phials of their aspects (Wisteria Reach, 5.10).
  "aspect",
  // The room's recipe brewed in its cauldron, from the reagents on its shelves (5.10).
  "brew",
  // Every cross lock open at once, by the Bellows' pollen (the Overgrown Ark, 5.15).
  "pollen",
  // Every honey door open at once, by honey from the room's tap (5.15).
  "honey",
  // The room's cross sprouted in its crop sticks, from the parents on its shelves (5.15).
  "cross",
  // Starwatch (v0.9, 5.8): a root bridge grown by the room's sap valves set right.
  "sap",
  // Every trace plate traced with its constellation.
  "trace",
  // Every clock gear turned to the hour painted on the clock face.
  "clock",
  // Every star socket charged at once, by the Starbeam Lens.
  "stars",
] as const;
export type PuzzleKind = (typeof PUZZLE_KINDS)[number];
/** Puzzles only the dungeon item solves. */
export const ITEM_PUZZLES: readonly PuzzleKind[] = [
  "bells",
  "sockets",
  "vents",
  "moss",
  "pollen",
  "stars",
];

/** The air that drifts in a room (v0.7, 10.2): engine particles, drawing only. */
export const ROOM_AIRS = ["petals", "fireflies", "glints", "pages", "threads"] as const;
export type RoomAir = (typeof ROOM_AIRS)[number];

const roomCell = z.tuple([z.number().int().min(0), z.number().int().min(0)]);
const given = z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) });

/**
 * One column of a room, named by a character of its rows. `blocks` stack up
 * from the floor's ground layer (an empty list is a chasm); absent, it is the
 * floor's ground. A tile entity stands on top.
 *
 * Three characters mean the same in every room and are not in a legend:
 * `.` the floor's ground, `#` its wall (ground and two wall blocks) and `_`
 * a chasm.
 */
export const RoomColumnSchema = z.strictObject({
  blocks: z.array(BlockIdSchema).max(4).optional(),
  te: TileEntityIdSchema.optional(),
  /** The way a piece that faces stands: a belt, a gate (v0.6, D-224). */
  facing: z.enum(["n", "e", "s", "w"]).optional(),
  /** The aspect of an aspect lock or an aspect well (v0.7, 5.10). */
  aspect: AspectIdSchema.optional(),
  /** What a reagent shelf gives, one at a time (v0.7, 5.10). */
  gives: ItemIdSchema.optional(),
  /** The species of a cross lock or a pollen bloom (v0.8, 5.15). */
  species: SpeciesIdSchema.optional(),
  /** Whether a sap valve's channel feeds its room's root bridge (v0.9, 5.8); else it leaks. */
  feeds: z.boolean().optional(),
  /** The constellation painted over a trace plate (v0.9, 5.8). */
  constellation: z.string().startsWith("constellation.").optional(),
  /** The hour a clock gear must show, the way its hand points (north is where it starts). */
  time: z.enum(["n", "e", "s", "w"]).optional(),
});
export type RoomColumn = z.infer<typeof RoomColumnSchema>;

/**
 * A room of a dungeon map (D-106, 5.12), made by hand. `rows` are its cells,
 * `SCREEN.h` rows a screen high and `SCREEN.w` characters a screen wide.
 *
 * - A door is an opening at `at` cells along a side, counted from the top or
 *   the left. The room across must have a door at the same place, with the
 *   same lock. `open` sides have no wall at all (the surface).
 * - A link is one end of a way between two places that are not side by side
 *   (stairs, a drop, a chute, a lift): two ends share a `pair`. `out` can be
 *   taken from here, `in` only arrives here. A `shortcut` opens from its far
 *   side and is never needed.
 * - A chest holds things, a key or the Keeper's key. With `afterPuzzle` it
 *   opens once the room's puzzle is solved.
 */
export const RoomDefSchema = z.strictObject({
  id: RoomIdSchema,
  name: StringKeySchema,
  role: z.enum(ROOM_ROLES),
  screens: z.tuple([z.number().int().min(1).max(3), z.number().int().min(1).max(3)]),
  legend: z.record(z.string().regex(/^[^._#\s]$/), RoomColumnSchema),
  rows: z.array(z.string()).min(1),
  doors: z.array(
    z.strictObject({
      side: z.enum(SIDES),
      at: z.number().int().min(0),
      lock: z.enum(DOOR_LOCKS).optional(),
    }),
  ),
  open: z.array(z.enum(SIDES)).optional(),
  links: z
    .array(
      z.strictObject({
        at: roomCell,
        kind: z.enum(["stairs", "drop", "chute", "lift", "gangplank"]),
        pair: z.string().regex(/^[a-z][a-z0-9_]*$/),
        way: z.enum(["both", "out", "in"]),
        shortcut: z.literal(true).optional(),
      }),
    )
    .optional(),
  spawns: z.array(z.strictObject({ creature: CreatureIdSchema, at: roomCell })).optional(),
  /**
   * A challenge room's waves (a `trial` puzzle, D-115): the totem brings out
   * the first, and each comes when the one before is soothed.
   */
  waves: z
    .array(z.array(z.strictObject({ creature: CreatureIdSchema, at: roomCell })).min(1))
    .optional(),
  chests: z
    .array(
      z.strictObject({
        at: roomCell,
        items: z.array(given).optional(),
        loot: LootTableSchema.optional(),
        key: z.enum(["small", "keeper"]).optional(),
        afterPuzzle: z.literal(true).optional(),
      }),
    )
    .optional(),
  puzzle: z
    .strictObject({
      kind: z.enum(PUZZLE_KINDS),
      /** What the room hands out for it (blocks for plates or a bridge, a vine seed). */
      gives: z.array(given).optional(),
      /** A plate holds the doors open this long; a block on it holds them for good. */
      holdSec: z.number().positive().optional(),
      /** A brew room's recipe, brewed in its cauldron (v0.7, 5.10). */
      recipe: RecipeIdSchema.optional(),
      /** A cross room's cross, grown in its crop sticks (v0.8, 5.15). */
      species: SpeciesIdSchema.optional(),
    })
    .optional(),
  /**
   * Cells where a player may set down what they carry, as on an outpost: a
   * cable to a socket, the gates of a logic room (v0.6, D-224).
   */
  build: z.array(roomCell).optional(),
  /** Which fragment of the dungeon's mural its mural stone shows, 1 to 4. */
  mural: z.number().int().min(1).max(4).optional(),
  /**
   * A dark room (the Cellar Halls, 5.12): no light of the day reaches it, only
   * what lights it from inside (a brazier lit, a glowmoth, a lantern held).
   */
  dark: z.literal(true).optional(),
  /**
   * The room's own ground, in place of its floor's, under every `.` and wall
   * (Wisteria Reach's rings, v0.7, 10.2). A shifting piece's ground comes back as it.
   */
  ground: BlockIdSchema.optional(),
  /**
   * How the room looks, drawing only (v0.7, 10.2 and 10.5, D-269): how much
   * darker the light is by day (0 to 0.7), the air that drifts in it, and
   * small sprites scattered over its open ground by a hash of the cell, never
   * where a piece stands or a player needs to see (they never block anything).
   */
  look: z
    .strictObject({
      dim: z.number().min(0).max(0.7).optional(),
      air: z.enum(ROOM_AIRS).optional(),
      decor: z
        .strictObject({
          sprites: z.array(SpriteRefSchema).min(1).max(6),
          /** The share of open ground cells that show one. */
          density: z.number().positive().max(0.3),
        })
        .optional(),
    })
    .optional(),
  /** A hidden room an island counts as a secret when someone first walks in (v0.5, 5.6). */
  secret: z.literal(true).optional(),
  /** A creature camp an island counts once its creatures are soothed (5.6). */
  camp: z.literal(true).optional(),
  /**
   * A trapped villager (D-152): the room's puzzle frees them, which sets the
   * world's flag `freed.<villager>`. Their arrival asks for that flag.
   */
  captive: z
    .strictObject({
      villager: VillagerIdSchema,
      /** Where they doze until freed, in room cells (the room's middle if left out). */
      at: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).optional(),
      /** They doze under a glass bell jar, drawn over them (Wick, v0.7, 5.9). Drawing only. */
      jar: z.literal(true).optional(),
      /** They doze in a sealed seed pod, drawn over them (Hollis, v0.8, 5.15). Drawing only. */
      pod: z.literal(true).optional(),
    })
    .optional(),
});
export type RoomDef = z.infer<typeof RoomDefSchema>;

/**
 * A capstone dungeon (D-106, 5.12): the island's surface and the floors
 * below it, one hand-made map, the same in every world. The first floor is
 * the surface. It docks once `docksAfter` are done (6.9).
 */
export const DungeonDefSchema = z.strictObject({
  id: DungeonIdSchema,
  name: StringKeySchema,
  /** What it means (D-107): one line for the island's sign. */
  theme: StringKeySchema,
  template: ZoneTemplateIdSchema,
  docksAfter: z.array(QuestIdSchema),
  /**
   * The home cell where its gangplank stands once it docks, out in the void
   * past the plots; a pier of `pier` blocks runs from it toward home's spawn
   * until it meets ground (6.9, D-115). A biome island's map has none: a
   * sky-boat goes there (v0.5, 5.6).
   */
  dock: z
    .strictObject({
      at: z.tuple([z.number().int(), z.number().int()]),
      pier: BlockIdSchema,
    })
    .optional(),
  floors: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z][a-z0-9_]*$/),
        name: StringKeySchema,
        kind: z.enum(["surface", "below"]),
        ground: BlockIdSchema,
        wall: BlockIdSchema,
        rooms: z.array(z.strictObject({ room: RoomIdSchema, at: roomCell })).min(1),
      }),
    )
    .min(2),
  keeper: CreatureIdSchema,
  miniBoss: CreatureIdSchema,
  /** The dungeon item (5.12): the mini-boss gives it when soothed. */
  item: ItemIdSchema,
  keystone: ItemIdSchema,
  mural: MuralIdSchema,
});
export type DungeonDef = z.infer<typeof DungeonDefSchema>;

/**
 * A milestone (docs/25-milestone-v0.4-spec.md, 5.5): something a character
 * does that gives Merit. Three daily ones are drawn each morning for each
 * character and count only that day; lifetime ones count for good.
 */
export const MilestoneDefSchema = z.strictObject({
  id: MilestoneIdSchema,
  kind: z.enum(["daily", "lifetime"]),
  name: StringKeySchema,
  objective: ObjectiveSchema,
  merit: count,
});
export type MilestoneDef = z.infer<typeof MilestoneDefSchema>;

/**
 * A license (5.5): bought at Pip's station with Merit, it sets its flags for
 * that character for good. What a flag does is the rule that reads it.
 */
export const LicenseDefSchema = z.strictObject({
  id: LicenseIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  merit: count,
  /** All of them must hold for the character before it is offered. */
  requires: z.array(ObjectiveSchema),
  grants: z.array(otherId).min(1),
  icon: SpriteRefSchema,
});
export type LicenseDef = z.infer<typeof LicenseDefSchema>;

/**
 * A community project (5.6, engines 1 and 7): proposed at the notice board,
 * placed as a site, given to by anyone, and opened the morning after it is
 * full. Amounts are for one player, times `mul` (6.6). Its `piece` is one of
 * the structure's pieces, standing as scaffolding until the opening.
 */
export const ProjectDefSchema = z.strictObject({
  id: ProjectIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  structure: StructureIdSchema,
  needs: z.array(z.strictObject({ item: ItemIdSchema, count })).min(1),
  /** Fluids poured in from buckets, in millibuckets. */
  fluids: z.array(z.strictObject({ fluid: FluidIdSchema, mb: count })).optional(),
  /** All of them must hold for the world before it is proposed. */
  requires: z.array(ObjectiveSchema),
  piece: TileEntityIdSchema,
  /** A world flag set at the opening; the rules that read it are the perk. */
  perk: otherId,
  icon: SpriteRefSchema,
});
export type ProjectDef = z.infer<typeof ProjectDefSchema>;

/** What a villager's service does (5.17), each a rule of its own. */
export const SERVICE_KINDS = [
  "soil_reading",
  "seed_swap",
  "raise_plot",
  "fetch",
  "graft",
  "temper",
  "spar",
  "rework",
  "recipe_of_day",
  "fish_of_day",
  "dye",
  "move_site",
  "thanks",
  "appraise",
  "dig",
  "frame_window",
  "keepsake",
  "read_wind",
  "sailing_song",
  /** Juniper tells one reagent of a brew of a base nobody has made (v0.7, 5.2). */
  "read_brew",
  /** Juniper presses flowers into essences, no press needed (v0.7, 5.2). */
  "press",
  /** Quill places one right hex of an entry's puzzle (v0.7, 5.2). */
  "research_hint",
  /** Quill trades two research points of one aspect for one of another (v0.7, 5.2). */
  "trade_points",
  /** Odette takes the gems out of a piece of gear and gives them back (v0.7, 5.11). */
  "unset",
  /** Wick binds a Shared Note of an entry the character knows (v0.7, 5.1, D-267). */
  "copy_note",
  /** Wick lifts an enchant off a piece onto an enchanted page (v0.7, 5.1, D-267). */
  "lift_enchant",
  /** Sorrel reads a planted crop's genome (v0.8, 5.14). */
  "read_crop",
  /** Sorrel names one cross the island has not made yet (v0.8, 5.14). */
  "cross_hint",
  "read_bee",
  "calm_hive",
  "taste",
  /** Brie sets the line a workshop works first (v0.8, 5.7). */
  "set_ledger",
  /** The Archivist names what a museum set still lacks (v0.8, 5.14). */
  "appraise_set",
  /** The Archivist turns three relic fragments into a relic (v0.8, 5.12). */
  "restore_relic",
  /** Hollis reads the seeds in hand, and they stay known (v0.8, 5.14). */
  "read_stack",
  /** Hollis keeps a planted crop's line with an Heirloom Charm from the bag (v0.8, 5.14). */
  "keep_seed",
  /** Rowan reads a Font: its tier and how many cells the next tier still lacks (v0.9, 5.7). */
  "read_font",
  "reset_living",
  /** Astra names what is up tonight and when the next shower falls (v0.9, 5.7). */
  "tonights_sky",
  "read_spell",
  "reinscribe",
  /** Astra copies a constellation the character traced onto a star chart (v0.9, 5.7). */
  "copy_constellation",
  /** Otis winds a golem: it works twice as fast for a game hour (v0.9, 5.7). */
  "wind_golem",
  /** Otis moves a golem's core into another body from the bag (v0.9, 5.7). */
  "tune_core",
] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

/**
 * A service (5.17, D-097): something a villager does at their station for a
 * character with enough hearts, on what they bring or on them. It gives no
 * item of its own, so it is not a recipe (D-119).
 */
export const ServiceDefSchema = z.strictObject({
  id: ServiceIdSchema,
  villager: VillagerIdSchema,
  kind: z.enum(SERVICE_KINDS),
  name: StringKeySchema,
  text: StringKeySchema,
  /** Hearts with the villager before it is offered (0 for Tally's thanks). */
  hearts: z.number().int().min(0).max(10),
  pels: z.number().int().min(0),
  /** How many times each character may use it a day. */
  perDay: count,
  /** What a chest it buries gives when dug up (Fennick's dig, D-186). */
  loot: LootTableSchema.optional(),
  /**
   * A tempering's own levels (Greta's skysilver, D-194): what each level asks,
   * for a weapon with the tag `only`, never one with the tag `skip`. Without
   * it a temper asks `balance.temper.ingots`.
   */
  temper: z
    .strictObject({
      only: z.string().optional(),
      skip: z.string().optional(),
      levels: z
        .array(z.array(z.strictObject({ item: ItemIdSchema, count })).min(1))
        .min(1)
        .max(5),
    })
    .optional(),
  /**
   * What it takes from a stack in the bag and makes of it (Tansy's glass, D-189):
   * up to `most` of the stack, each making `each` of the item (one by default).
   */
  makes: z
    .strictObject({
      takes: ItemRefSchema,
      item: ItemIdSchema,
      most: count.optional(),
      each: count.optional(),
    })
    .optional(),
});
export type ServiceDef = z.infer<typeof ServiceDefSchema>;

/**
 * A barn animal (5.9, 6.11): an entity of the zone that lives in a barn. Fed
 * yesterday, it has its product ready at 6:00, with stars that follow its
 * affection. It is bought in a basket (an item whose use is `animal`).
 */
export const AnimalDefSchema = z.strictObject({
  id: AnimalIdSchema,
  name: StringKeySchema,
  product: ItemIdSchema,
  /** Game days between products. */
  everyDays: count,
  /** What it eats from a feeder, any one of them. */
  feed: z.array(ItemRefSchema).min(1),
  /** In Pels, what its basket costs. */
  price: count,
  sprite: SpriteRefSchema,
  /** Drawn while it sleeps at night. */
  sleep: SpriteRefSchema,
  /** Fed this, it is loved today: two loved of a kind in a barn have a baby (v0.8, 5.4). */
  love: ItemRefSchema,
  /** Its coats, each with its sleeping look; the first is plain and the last two rare (v0.8, 5.4). */
  coats: z.array(z.strictObject({ sprite: SpriteRefSchema, sleep: SpriteRefSchema })).min(3),
});
export type AnimalDef = z.infer<typeof AnimalDefSchema>;

/**
 * A pet (5.9, call 24): follows its character and has one small perk.
 * `carry` opens `slots` like a chest, `find` brings one thing a day from
 * `finds`, `light` glows `light` tiles in a dungeon.
 */
export const PetDefSchema = z
  .strictObject({
    id: PetIdSchema,
    name: StringKeySchema,
    description: StringKeySchema,
    perk: z.enum(["carry", "find", "light"]),
    slots: count.optional(),
    finds: WeightedTableSchema.optional(),
    light: z.number().int().min(1).max(15).optional(),
    /** Comes along into a dungeon; the others wait at the gangplank. */
    intoDungeon: z.boolean(),
    sprite: SpriteRefSchema,
    sleep: SpriteRefSchema,
  })
  .refine(
    (pet) =>
      (pet.perk === "carry") === (pet.slots !== undefined) &&
      (pet.perk === "find") === (pet.finds !== undefined) &&
      (pet.perk === "light") === (pet.light !== undefined),
    { message: "a pet has exactly the field its perk needs" },
  );
export type PetDef = z.infer<typeof PetDefSchema>;

/** What a calling's capstone does (v0.7, 5.1). Each is a rule of its own kind in the sim. */
export const CAPSTONE_KINDS = [
  "overdrive",
  "bloom_shower",
  "steady_hands",
  "shared_heart",
  "golden_morning",
  "island_feast",
  "homeward",
  "raise",
] as const;
export type CapstoneKind = (typeof CAPSTONE_KINDS)[number];

const callingRank = z.number().int().min(1).max(10);

/**
 * A calling (v0.7, 5.1, engine 8): chosen at a Calling Stone, switched for
 * free. While active it earns the XP of its skills (only that `source` of a
 * skill when one is named, and blocks placed at home for the Mason), and its
 * perks count from their ranks. Its signature tool comes with the first
 * choice, its capstone works once a day from `capstoneRank`, and its weapons
 * are made at their ranks (D-231, D-232).
 */
export const CallingDefSchema = z
  .strictObject({
    id: CallingIdSchema,
    name: StringKeySchema,
    description: StringKeySchema,
    icon: SpriteRefSchema,
    xp: z.array(z.strictObject({ skill: SkillIdSchema, source: word.optional() })),
    /** Calling XP for blocks placed at home, `callings.mason` (the Mason). */
    placedAtHome: z.literal(true).optional(),
    tool: ItemIdSchema,
    perks: z
      .array(
        z.strictObject({
          rank: callingRank,
          name: StringKeySchema,
          effects: z.array(EffectSchema).min(1),
        }),
      )
      .min(3)
      .max(4),
    capstone: z.strictObject({
      kind: z.enum(CAPSTONE_KINDS),
      name: StringKeySchema,
      text: StringKeySchema,
    }),
    /** Weapon items made from these ranks. Those of a station not built yet come in row 9 (spec 5.1). */
    weapons: z.array(z.strictObject({ item: ItemIdSchema, rank: callingRank })).max(2),
    /** Shown under the name tag at rank 10. */
    title: StringKeySchema,
  })
  .refine((calling) => calling.xp.length > 0 || calling.placedAtHome === true, {
    message: "a calling earns XP from something",
  });
export type CallingDef = z.infer<typeof CallingDefSchema>;

/** The kinds of gear an enchant goes on (v0.7, 5.7): a tool, a weapon, armor, an accessory, or one kind of them. */
export const GEAR_KINDS = [
  "tool",
  "weapon",
  "armor",
  "accessory",
  "hat",
  "top",
  "boots",
  "rod",
  "hoe",
  "sickle",
] as const;

/**
 * An enchant (v0.7, 5.7, D-238): what it goes on, the essence families that
 * lean the lectern toward it (the first is what it costs), the rune its third
 * level asks for, and what each level does while its item is worn or held.
 */
export const EnchantDefSchema = z.strictObject({
  id: EnchantIdSchema,
  name: StringKeySchema,
  description: StringKeySchema,
  families: z.array(z.enum(FLOWER_TYPES)).min(1),
  fits: z.array(z.enum(GEAR_KINDS)).min(1),
  rune: ItemIdSchema,
  levels: z.array(z.array(EffectSchema).min(1)).min(1).max(3),
});
export type EnchantDef = z.infer<typeof EnchantDefSchema>;

/** The rarities of found gear (v0.7, 5.11, D-239), lowest first. */
export const GEAR_RARITIES = ["common", "fine", "rare", "wondrous"] as const;
export type GearRarity = (typeof GEAR_RARITIES)[number];

/**
 * A quirk of found gear (v0.7, 5.11, D-239): flavor, never power. Effects
 * (none of attack, cooldown, crit or defense), counted only at home with
 * `home`, a magnet of drops, or a look the client draws.
 */
export const QuirkDefSchema = z.strictObject({
  id: QuirkIdSchema,
  name: StringKeySchema,
  description: StringKeySchema,
  fits: z.array(z.enum(["weapon", "accessory"])).min(1),
  effects: z.array(EffectSchema).optional(),
  home: z.literal(true).optional(),
  magnet: z.number().positive().optional(),
  look: z.enum(["petal_trail", "chime"]).optional(),
});
export type QuirkDef = z.infer<typeof QuirkDefSchema>;

/** The palette ramps an aspect may be drawn in (10.1). */
export const ASPECT_RAMPS = [
  "stone",
  "water",
  "warm",
  "sky",
  "glow",
  "ink",
  "leaf",
  "grass",
  "metal",
  "soil",
  "wood",
  "petal",
] as const;

/**
 * An aspect (v0.7, 5.6, D-236, engine 5): six primal, and six compounds of
 * two parents each. Two aspects are linked when one is a parent of the other.
 */
export const AspectDefSchema = z.strictObject({
  id: AspectIdSchema,
  name: StringKeySchema,
  /** None for a primal, two for a compound. */
  parents: z.union([z.tuple([]), z.tuple([AspectIdSchema, AspectIdSchema])]),
  ramp: z.enum(ASPECT_RAMPS),
});
export type AspectDef = z.infer<typeof AspectDefSchema>;

export const AspectAmountSchema = z.strictObject({ aspect: AspectIdSchema, amount: count });
export type AspectAmount = z.infer<typeof AspectAmountSchema>;

/**
 * An entry of the Field Journal (v0.7, 5.6, D-236): researched at the
 * Research Desk by joining its `ends` in a hex puzzle made for each
 * character (`research.ts`), for its `cost` in research points. What it
 * opens asks for it with the condition `{ research }`.
 */
export const ResearchDefSchema = z.strictObject({
  id: ResearchIdSchema,
  name: StringKeySchema,
  description: StringKeySchema,
  cost: z.array(AspectAmountSchema).min(1),
  /** The aspects on the puzzle's rim, to be joined. */
  ends: z.array(AspectIdSchema).min(2).max(3),
  /** Entries known first. */
  needs: z.array(ResearchIdSchema),
  requires: ConditionSchema.optional(),
});
export type ResearchDef = z.infer<typeof ResearchDefSchema>;

const prize = z.strictObject({
  pels: z.number().int().min(0),
  items: z.array(z.strictObject({ item: ItemIdSchema, count })),
});

/**
 * The games of a festival (5.14). The host runs each at its hour (6.12). The
 * seed hunt and the kite course hide things to be found as drops (`pod`), the
 * derby counts fish caught in its time (v0.5, D-198).
 */
export const FESTIVAL_GAMES = [
  "seed_hunt",
  "grange",
  "cookoff",
  "derby",
  "kite",
  // v0.9 (5.10): Starfall's trace contest and Hollow Eve's maze.
  "trace",
  "maze",
] as const;

/**
 * A festival (5.14): a day of the calendar, from its opening flag on. Its
 * stalls are the trades with a `festival` condition, at the villagers named.
 * Each game hands out prizes to the first three.
 */
export const FestivalDefSchema = z.strictObject({
  id: FestivalIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  season: SeasonIdSchema,
  day: z.number().int().min(1).max(28),
  from: scheduleHour,
  to: scheduleHour,
  opensWith: otherId,
  stalls: z.array(VillagerIdSchema).min(1),
  /** The hour sky lanterns are let go, drawn by the client only (Starfall, v0.9 5.10). */
  lanterns: scheduleHour.optional(),
  /** A treat a villager hands each player in a costume once (Hollow Eve, v0.9 5.10). */
  treat: ItemIdSchema.optional(),
  /** What every character who came is given as the festival closes (Starfall's scroll, v0.9 5.10). */
  keepsake: ItemIdSchema.optional(),
  games: z
    .array(
      z.strictObject({
        kind: z.enum(FESTIVAL_GAMES),
        /** The hour it starts (the seed hunt) or is judged (the grange, the cook-off). */
        at: scheduleHour,
        /** Who judges, for the games that are judged. */
        judge: VillagerIdSchema.optional(),
        /** What the seed hunt hides around the island, or the kite course's rings, found as drops. */
        pod: ItemIdSchema.optional(),
        /** First, second and third place. */
        prizes: z.tuple([prize, prize, prize]),
      }),
    )
    .min(1),
});
export type FestivalDef = z.infer<typeof FestivalDefSchema>;

/**
 * The sky caravan (5.4): it docks at the caravan dock on its days and on a
 * day of its weather, between its hours, with `stock` of the trades at its
 * station. A trade's `islandRating` condition is its tier.
 */
export const CaravanDefSchema = z.strictObject({
  id: CaravanIdSchema,
  name: StringKeySchema,
  station: StationIdSchema,
  dock: TileEntityIdSchema,
  days: z.array(z.number().int().min(1).max(28)).min(1),
  weather: WeatherIdSchema.optional(),
  from: scheduleHour,
  to: scheduleHour,
  stock: count,
});
export type CaravanDef = z.infer<typeof CaravanDefSchema>;

/** The palette ramps a region's sky may be drawn in (D-040). */
export const SKY_RAMPS = ["sky", "water", "warm", "petal", "glow", "stone"] as const;

/** One choice of a weighted pick. */
const weighted = <T extends z.ZodTypeAny>(of: T) =>
  z.array(z.strictObject({ of, weight: z.number().positive() })).min(1);

/**
 * A region of the sky chart (v0.5, 5.5 and 4): home sits in one, and the
 * sky-boat reaches its neighbors. A region leans the season's weather by
 * `weather` (each weather's chance times its number, 1 when left out), brings
 * its kinds of drifting island, fills a voyage's drift pockets from `catch`,
 * and draws its band of sky in one ramp. Islands name their region, so a
 * region does not list them.
 */
export const SkyRegionDefSchema = z.strictObject({
  id: SkyRegionIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  /** Where it sits on the chart, from 0 to 1 across and down. Voyages are as long as the distance. */
  chart: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
  neighbors: z.array(SkyRegionIdSchema).min(1),
  /** Only a sailing island breaks through its storms: a sky-boat never goes there (call 11). */
  storms: z.boolean().optional(),
  weather: z.record(WeatherIdSchema, z.number().min(0)).optional(),
  drift: weighted(DriftKindIdSchema),
  catch: LootTableSchema,
  sky: z.enum(SKY_RAMPS),
});
export type SkyRegionDef = z.infer<typeof SkyRegionDefSchema>;

/**
 * A kind of drifting island (5.7): a small blob made from a seed, `radius`
 * tiles across from its middle, of `ground` over `under`, with `spots` of its
 * weighted blocks set into the ground and `chests` filled from `finds`. It
 * has no boss and is never built on.
 */
export const DriftKindDefSchema = z.strictObject({
  id: DriftKindIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  radius: z.tuple([count, count]),
  ground: BlockIdSchema,
  under: BlockIdSchema,
  spot: weighted(BlockIdSchema),
  spots: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
  finds: LootTableSchema,
  chests: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
});
export type DriftKindDef = z.infer<typeof DriftKindDefSchema>;

const slug = z.string().regex(/^[a-z][a-z0-9_]*$/);

/**
 * A biome island (v0.5, 5.6, D-149): a hand-made map (its `dungeon`, whose
 * first floor is the surface) with cells the world seed picks among. Its
 * map holds a sky-boat dock, where boats land, and a waystone. Players build
 * only inside its outpost. What it counts for its completion (landmarks,
 * chests, secrets, camps, relics, its boss) is the world's.
 */
export const IslandDefSchema = z.strictObject({
  id: IslandIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  region: SkyRegionIdSchema,
  /** Where it sits on the chart, 0 to 1 across and down. */
  chart: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
  dungeon: DungeonIdSchema,
  /** A villager who must live on the island before a boat can find it (the Silent Foundry, D-224). */
  opens: VillagerIdSchema.optional(),
  /** The ramp of its own sky, over its region's (Wisteria Reach's dusk, v0.7, 10.2). Drawing only. */
  sky: z.enum(SKY_RAMPS).optional(),
  /** The columns anyone may build on, corner to corner inclusive (call 27). */
  outpost: z.strictObject({ from: z.tuple([cell, cell]), to: z.tuple([cell, cell]) }),
  /**
   * Seeded spots (D-149): `count` of `cells` get one of `set`, standing on the
   * ground, picked by the world's seed for this island.
   */
  seeded: z.array(
    z.strictObject({
      id: slug,
      cells: z.array(z.tuple([cell, cell])).min(1),
      count: z.number().int().min(1),
      set: weighted(BlockIdSchema),
    }),
  ),
  landmarks: z.array(
    z.strictObject({
      id: slug,
      name: StringKeySchema,
      at: z.tuple([cell, cell]),
      radius: z.number().positive(),
    }),
  ),
  /** Its relic set (5.6): found once anyone holds one on the island. */
  relics: z.array(ItemIdSchema),
  /**
   * Its buried chest (5.6, D-186): at one of `cells`, picked by the island's
   * seed, marked by its treasure map and dug up with a shovel, once a world.
   */
  treasure: z
    .strictObject({ cells: z.array(z.tuple([cell, cell])).min(1), loot: LootTableSchema })
    .optional(),
});
export type IslandDef = z.infer<typeof IslandDefSchema>;

/**
 * The Eddy (v0.5, 5.10, D-072): a small islet that docks like a capstone
 * dungeon once `docksAfter` are done, with its whirl stone and shrine, and
 * the arena a run is fought in. A run's waves bring `waves` creatures (the
 * last entry at or under the depth), times the depth's health; wave ten is
 * the `boss`. Boons are run-only: a modifier, a heal or a borrowed weapon.
 * Tokens buy at the shrine's station (recipes, engine 3).
 */
export const EddyDefSchema = z.strictObject({
  id: EddyIdSchema,
  name: StringKeySchema,
  text: StringKeySchema,
  docksAfter: z.array(QuestIdSchema),
  dock: z.strictObject({
    at: z.tuple([z.number().int(), z.number().int()]),
    pier: BlockIdSchema,
  }),
  islet: ZoneTemplateIdSchema,
  arena: ZoneTemplateIdSchema,
  stone: TileEntityIdSchema,
  token: ItemIdSchema,
  waves: z
    .array(
      z.strictObject({
        depth: z.number().int().min(1).max(5),
        creatures: z.array(CreatureIdSchema).min(1),
      }),
    )
    .min(1),
  boss: CreatureIdSchema,
  boons: z
    .array(
      z.strictObject({
        id: slug,
        name: StringKeySchema,
        text: StringKeySchema,
        icon: SpriteRefSchema,
        modifier: ModifierIdSchema.optional(),
        heal: z.literal(true).optional(),
        weapon: ItemIdSchema.optional(),
      }),
    )
    .min(3),
  /** The chest at wave ten, rolled for each player in the run. */
  chest: LootTableSchema,
});
export type EddyDef = z.infer<typeof EddyDefSchema>;
