import {
  BlockIdSchema,
  CHUNK_SIZE,
  FACINGS,
  ChainStepIdSchema,
  ItemRefSchema,
  REQUEST_KINDS,
  SceneIdSchema,
  CookNeedSchema,
  PrepSchema,
  DISTRICT_KINDS,
  WORKSHOP_KINDS,
  CookRecipeIdSchema,
  FishIdSchema,
  FluidIdSchema,
  ItemIdSchema,
  MutationIdSchema,
  ModifierIdSchema,
  QuestIdSchema,
  RecipeIdSchema,
  SeasonIdSchema,
  SkillIdSchema,
  SpeciesIdSchema,
  TileEntityIdSchema,
  PlotFeatureIdSchema,
  PodOutcomeIdSchema,
  WeatherIdSchema,
  VillagerIdSchema,
  WeaponIdSchema,
  CreatureIdSchema,
  DungeonIdSchema,
  LicenseIdSchema,
  ProjectIdSchema,
  ServiceIdSchema,
  PetIdSchema,
  CallingIdSchema,
  EnchantIdSchema,
  GEAR_RARITIES,
  QuirkIdSchema,
  AspectIdSchema,
  ResearchIdSchema,
  JobKindSchema,
  MilestoneIdSchema,
  RoomIdSchema,
  FestivalIdSchema,
  CaravanIdSchema,
  DriftKindIdSchema,
  IslandIdSchema,
  SkyRegionIdSchema,
  ZONE_LAYERS,
  balance,
  zoneTemplates,
  SpellSchema,
} from "@azalea/content";
import { z } from "zod";
import { InputBindingsSchema } from "./bindings";

/**
 * Every message between a client and a world host
 * (docs/20-milestone-v0.1-spec.md and docs/23-milestone-v0.2-spec.md, section 7). Each payload is a strict Zod
 * object: unknown fields, wrong types and out-of-range numbers are refused
 * before any rule sees them.
 */

/** Reasons the host gives when it refuses a join or a message. Each maps to a friendly string. */
export const RejectReasonSchema = z.enum([
  // Append only: a reason's place in this list is its WebSocket close code.
  "protocol_mismatch",
  "bad_message",
  "rate_limited",
  "world_full",
  "not_allowed",
  "signed_in_elsewhere",
  "too_far",
  "blocked",
  "no_support",
  "out_of_bounds",
  "not_empty",
  "supports_something",
  "missing_items",
  "inventory_full",
  "busy",
  "wrong_target",
  "too_fast",
  "chat_too_long",
  // v0.2 stage A
  "locked",
  "not_done",
  "already_claimed",
  // v0.2 stage B
  "needs_heat",
  "wrong_fluid",
  "tank_full",
  "tank_empty",
  // v0.2 stage C
  "bed_taken",
  // v0.2 stage D
  "helper_cap",
  "needs_open_side",
  "plot_cap",
  "not_adjacent",
  // v0.2 fixes
  "needs_part",
  // v0.2 stage E
  "sold_out",
  "not_ready",
  // v0.3 stage A
  "not_hungry",
  "wrong_part",
  "no_slot",
  "cannot_modify",
  "worn",
  // v0.3 stage A, the Foundry
  "not_formed",
  "confirm_break",
  // v0.3 stage C
  "missing",
  // v0.3 stage D
  "no_rod",
  "no_water",
  "no_session",
  "no_pels",
  "not_yours",
  "cannot_sell",
  // v0.3 stage E
  "kit_tier",
  "drawer_other",
  "drawer_full",
  "backpack_worn",
  // v0.3 platform track
  "nothing_to_undo",
  // v0.4 stage A
  "gift_week",
  "few_hearts",
  // v0.4 stage B, combat
  "downed",
  "wrong_slot",
  // v0.4 stage B, dungeons
  "shut",
  // v0.4 stage C, the Town
  "no_merit",
  "licensed",
  "no_home",
  "project_blocked",
  // v0.4 stage D, Hospitality
  "seat_taken",
  "cafe_incomplete",
  "wrong_dish",
  // v0.4 stage E, Home
  "not_owner",
  // v0.4 stage E, the Ranch
  "no_barn",
  "barn_full",
  // v0.5 stage B, Works
  "no_torque",
  "too_many_cells",
  // v0.5 stage B, carts
  "no_track",
  "cart_full",
  "not_coupled",
  "no_line",
  // v0.5 stage C, Skyward
  "no_dock",
  "not_discovered",
  "outpost",
  // v0.5 stage E, Sailing
  "no_sails",
  // v0.6
  "pin_limit",
  "wrong_tier",
  // v0.6 stage B, Ore and cards
  "card_full",
  "wrong_card",
  // v0.6 rails
  "no_station",
  // v0.6 blueprints
  "blueprint_too_big",
  "blueprint_limit",
  "unknown_code",
  // v0.7 callings
  "same",
  "capstone_used",
  // v0.7 Florabinding
  "no_nectar",
  // v0.7 Brewing
  "already_known",
  // v0.7 Aspectry
  "no_points",
  "wrong",
  // v0.7 Gear
  "enchant_full",
  "no_socket",
  // v0.8 Collections
  "museum_has",
  // v0.9 Heartcraft
  "no_vitality",
  "min_hearts",
  "rite_incomplete",
  // v0.9 Golems
  "golem_cap",
  "wrong_body",
  // v0.9 Stargazing
  "not_night",
  "not_up",
  "wrong_trace",
  "no_starlight",
  // v0.9 Spellweaving
  "too_long",
  "no_aether",
]);
export type RejectReason = z.infer<typeof RejectReasonSchema>;

// Shared pieces

/** What a train waits for at a stop (v0.6, 5.7). */
const WAITS = ["full", "empty", "time", "signal", "seconds"] as const;

const seq = z.number().int().min(0);
/** A land plot's place in the grid of the home zone. */
const plotIndex = z.number().int().min(0).max(15);
const id = z.string().min(1).max(64);
const tick = z.number().int().min(0);
/** A spot on the ground of any zone, in tiles. */
const coord = z.number().min(-4096).max(4096);
/** A creature's number in its zone. */
const creatureKey = z.number().int().min(1);

/** The widest any zone can be: no cell outside this is ever worth a look. */
const LIMITS = zoneTemplates.reduce(
  (limits, zone) => ({
    minX: Math.min(limits.minX, zone.bounds.minX),
    minY: Math.min(limits.minY, zone.bounds.minY),
    maxX: Math.max(limits.maxX, zone.bounds.maxX),
    maxY: Math.max(limits.maxY, zone.bounds.maxY),
  }),
  { minX: 0, minY: 0, maxX: 0, maxY: 0 },
);

const cellX = z.number().int().min(LIMITS.minX).max(LIMITS.maxX);
const cellY = z.number().int().min(LIMITS.minY).max(LIMITS.maxY);
const cellZ = z
  .number()
  .int()
  .min(0)
  .max(ZONE_LAYERS - 1);
const cell = { x: cellX, y: cellY, z: cellZ };
/** The way a block that rotates faces: north, east, south or west. */
const BlockFacingSchema = z.enum(["n", "e", "s", "w"]);
export const CellSchema = z.strictObject(cell);
export type Cell = z.infer<typeof CellSchema>;

const chunkX = z
  .number()
  .int()
  .min(Math.floor(LIMITS.minX / CHUNK_SIZE))
  .max(Math.floor(LIMITS.maxX / CHUNK_SIZE));
const chunkY = z
  .number()
  .int()
  .min(Math.floor(LIMITS.minY / CHUNK_SIZE))
  .max(Math.floor(LIMITS.maxY / CHUNK_SIZE));

/** Slots in a character's inventory: the hotbar, then the bag. */
export const INVENTORY_SLOTS = balance.inventory.hotbarSlots + balance.inventory.bagSlots;
/** With a backpack worn, the bag is bigger for good (6.11). */
export const MAX_INVENTORY_SLOTS =
  INVENTORY_SLOTS + balance.storage.backpackSlots + balance.licenses.backpackSlots;
const slot = z
  .number()
  .int()
  .min(0)
  .max(MAX_INVENTORY_SLOTS - 1);
const hotbarSlot = z
  .number()
  .int()
  .min(0)
  .max(balance.inventory.hotbarSlots - 1);
const count = z.number().int().min(1).max(99);

export const ZoneBoundsSchema = z.strictObject({
  minX: z.number().int(),
  minY: z.number().int(),
  maxX: z.number().int(),
  maxY: z.number().int(),
});

const stars = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

/** What gear carries on a stack (v0.7, 5.7): its enchants, three at most. */
export const GearSchema = z.strictObject({
  enchants: z
    .array(z.strictObject({ id: EnchantIdSchema, level: z.number().int().min(1).max(3) }))
    .max(balance.lectern.most)
    .readonly()
    .optional(),
  /** Found gear's rarity, quirks and sockets (5.11, D-239). */
  rarity: z.enum(GEAR_RARITIES).optional(),
  quirks: z.array(QuirkIdSchema).max(2).readonly().optional(),
  sockets: z.array(ItemIdSchema.nullable()).max(2).readonly().optional(),
});
const gear = GearSchema.optional();

/** A stack inside a machine the wrench picked up: any stack but another machine. */
const innerStack = (inst: z.ZodType) =>
  z.strictObject({
    item: ItemIdSchema,
    count: z.number().int().min(1).max(999),
    inst: inst.optional(),
  });

/** A seed's or a crop's genes (v0.8, 5.1). */
const GenomeSchema = z.strictObject({
  growth: z.number().int().min(1).max(10),
  yield: z.number().int().min(1).max(10),
  hardiness: z.number().int().min(1).max(10),
  traits: z.array(z.string().min(1)).max(2).readonly(),
  known: z.boolean().optional(),
});

/** A bee's two alleles per gene (v0.8, 5.3). */
const allelePair = z.tuple([z.string().min(1).max(32), z.string().min(1).max(32)]).readonly();
const BeeGenesSchema = z.strictObject({
  species: allelePair,
  speed: allelePair,
  lifespan: allelePair,
  flower: allelePair,
  tolerance: allelePair,
  nocturnal: allelePair,
  rainproof: allelePair,
});
const BeeSchema = z.strictObject({
  role: z.enum(["princess", "drone", "queen"]),
  genes: BeeGenesSchema,
  mate: BeeGenesSchema.optional(),
  cycles: z.number().int().min(0).max(999).optional(),
  known: z.boolean().optional(),
});

/** A program card's condition and steps (v0.9, call 37, D-363). */
const ProgramIfSchema = z.union([
  z.strictObject({ kind: z.literal("signal") }),
  z.strictObject({
    kind: z.literal("count"),
    item: z.string().startsWith("item.").max(64),
    below: z.number().int().min(1).max(9999),
  }),
]);

const stepIf = { if: ProgramIfSchema.optional() };
export const ProgramStepSchema = z.union([
  z.strictObject({ op: z.literal("go"), flag: z.number().int().min(0).max(7), ...stepIf }),
  z.strictObject({
    op: z.literal("take"),
    item: z.string().startsWith("item.").max(64),
    count: z.number().int().min(1).max(64),
    ...stepIf,
  }),
  z.strictObject({ op: z.literal("put"), ...stepIf }),
  z.strictObject({ op: z.literal("job"), ...stepIf }),
  z.strictObject({ op: z.literal("wait"), sec: z.number().min(1).max(600), ...stepIf }),
]);

/** The points a living piece has learned toward each trait (v0.9, 5.2). */
const livingPoints = z.number().int().min(0).max(balance.living.budget).optional();
export const LivingSchema = z.strictObject({
  quick: livingPoints,
  green: livingPoints,
  steady: livingPoints,
  deep: livingPoints,
  tough: livingPoints,
  keen: livingPoints,
});

const plainInstances = [
  z.strictObject({ durability: z.number().int().min(0), gear }),
  z.strictObject({ charges: z.number().int().min(0) }),
  // v0.3 (docs/24-milestone-v0.3-spec.md, 3.1)
  z.strictObject({
    tool: z.strictObject({
      kind: z.string().min(1),
      parts: z.strictObject({
        head: z.string().min(1),
        handle: z.string().min(1),
        binding: z.string().min(1),
      }),
      quality: z.number().int().min(0).max(3),
      durability: z.number().int().min(0),
      xp: z.number().int().min(0),
      level: z.number().int().min(1),
      modifiers: z
        .array(z.strictObject({ id: z.string().min(1), level: z.number().int().min(1) }))
        .readonly(),
      water: z.number().int().min(0).optional(),
      attuned: z.string().min(1).optional(),
    }),
    gear,
  }),
  z.strictObject({
    stars,
    mutation: z.string().min(1).optional(),
    /** Sliced or minced at the cutting board (v0.8, call 33). */
    prep: PrepSchema.optional(),
  }),
  // v0.4 (5.11): a weapon's stars from the hammer and Odette's tempering.
  z.strictObject({
    weapon: z.strictObject({
      stars,
      temper: z.number().int().min(0).max(balance.temper.maxLevel),
    }),
    gear,
  }),
  z.strictObject({
    dish: z.strictObject({
      stars,
      /** Health it heals when eaten (D-087). */
      heal: z.number().min(0),
      buffs: z
        .array(z.strictObject({ modifier: z.string().min(1), sec: z.number().positive() }))
        .readonly(),
      /** A plain dish: the items it is named after, strongest first. */
      from: z.array(ItemIdSchema).max(2).readonly().optional(),
      /** The cook's signature name for a mastered recipe (v0.8, 5.6). */
      signature: z.string().min(1).max(balance.cooking.signatureChars).optional(),
    }),
  }),
  // v0.7 (5.6): a Shared Note's entry.
  z.strictObject({ note: ResearchIdSchema }),
  // v0.7 (5.10): the Phial Sling, loaded with an aspect. The Bellows (v0.8, 5.15) holds a
  // species' pollen or smoke.
  z.strictObject({ loaded: z.union([AspectIdSchema, SpeciesIdSchema, z.literal("smoke")]) }),
  // v0.8 (5.1): a seed's genes.
  z.strictObject({ genome: GenomeSchema }),
  z.strictObject({ bee: BeeSchema }),
  // v0.8 (D-313): an animal lifted back into its basket.
  z.strictObject({
    animal: z.strictObject({
      yield: z.number().int().min(1).max(9),
      speed: z.number().int().min(1).max(9),
      temperament: z.number().int().min(1).max(9),
      coat: z.number().int().min(0).max(15),
      affection: z.number().min(0).max(100),
    }),
  }),
  // v0.7 (5.7, D-267): an enchanted page, the enchant Wick lifted off.
  z.strictObject({
    page: z.strictObject({ id: EnchantIdSchema, level: z.number().int().min(1).max(3) }),
  }),
  // v0.7 (5.7, 5.8): armor or an accessory with enchants.
  z.strictObject({ gear: GearSchema }),
  // v0.9 (5.2): a Vitality orb, bound to the character who made it.
  z.strictObject({ orb: id }),
  // v0.9 (5.2, D-353): what a sapsteel piece has learned, and any enchants on it.
  z.strictObject({ living: LivingSchema, gear: GearSchema.optional() }),
  // v0.9 (5.3): a crystal's stats, and the dim constellation it is attuned to.
  z.strictObject({
    crystal: z.strictObject({
      size: z.number().int().min(1).max(12),
      purity: z.number().int().min(1).max(12),
      collectivity: z.number().int().min(1).max(12),
      constellation: z.string().max(48).optional(),
    }),
  }),
  // v0.9 (5.7): a star chart, the constellation Astra copied onto it.
  z.strictObject({ chart: z.string().startsWith("constellation.").max(48) }),
  // v0.9 (5.4): the spell inscribed on a focus, a spellbook or a parchment.
  z.strictObject({ spell: SpellSchema }),
  // v0.9 (5.10): Starfall's scroll of the year, the world's counters as it closed.
  z.strictObject({
    year: z.strictObject({
      day: z.number().int().min(0).max(1_000_000_000),
      harvested: z.number().int().min(0).max(1_000_000_000),
      fished: z.number().int().min(0).max(1_000_000_000),
      met: z.number().int().min(0).max(1_000_000_000),
      festivals: z.number().int().min(0).max(1_000_000_000),
      blooms: z.number().int().min(0).max(5),
      dish: z.string().startsWith("item.").max(64).optional(),
    }),
  }),
  // v0.9 (call 37): a program card's steps.
  z.strictObject({ program: z.array(ProgramStepSchema).min(1).max(6).readonly() }),
] as const;

/** What a machine picked up with the wrench keeps (v0.7, 5.1, D-262). */
const machineSlots = z
  .array(innerStack(z.union(plainInstances)).nullable())
  .max(64)
  .readonly()
  .optional();

export const ItemStackSchema = z.strictObject({
  item: ItemIdSchema,
  count: z.number().int().min(1).max(999),
  inst: z
    .union([
      ...plainInstances,
      z.strictObject({
        machine: z.strictObject({
          in: machineSlots,
          out: machineSlots,
          cards: machineSlots,
          sides: z
            .array(z.enum(["in", "out", "both", "off"]))
            .max(4)
            .readonly()
            .optional(),
          tank: z
            .strictObject({ fluid: z.string().min(1).nullable(), mb: z.number().int().min(0) })
            .optional(),
          facing: z.enum(["n", "e", "s", "w"]).optional(),
        }),
      }),
    ])
    .optional(),
});
export type ItemStack = z.infer<typeof ItemStackSchema>;

const slots = z.array(ItemStackSchema.nullable());

/**
 * A character's Merit (5.5): what they can spend, all they have earned,
 * today's daily milestones with how far each is, the lifetime ones reached
 * and the licenses held.
 */
export const MeritSchema = z.strictObject({
  merit: z.number().int().min(0),
  earned: z.number().int().min(0),
  today: z.array(
    z.strictObject({
      milestone: MilestoneIdSchema,
      value: z.number().int().min(0),
      target: z.number().int().min(0),
      done: z.boolean(),
    }),
  ),
  lifetime: z.array(MilestoneIdSchema),
  licenses: z.array(LicenseIdSchema),
});
export type Merit = z.infer<typeof MeritSchema>;

/**
 * A character's callings (v0.7, 5.1): the one active, and each tried with its
 * rank, the XP toward the next and whether its capstone is ready today.
 */
export const CallingsSchema = z.strictObject({
  active: CallingIdSchema.nullable(),
  ranks: z
    .array(
      z.strictObject({
        calling: CallingIdSchema,
        rank: z.number().int().min(1).max(balance.callings.maxRank),
        xp: z.number().int().min(0),
        /** XP to the next rank, 0 at the top. */
        next: z.number().int().min(0),
        capstoneReady: z.boolean(),
      }),
    )
    .max(16),
});
export type Callings = z.infer<typeof CallingsSchema>;

/** A hex of a research puzzle, in axial coordinates (v0.7, 6.5). */
export const HexSchema = z.strictObject({
  q: z.number().int().min(-6).max(6),
  r: z.number().int().min(-6).max(6),
});
/** An aspect on a hex: a puzzle's end, or one placed. */
export const HexPlacementSchema = HexSchema.extend({ aspect: AspectIdSchema });

/** A character's research (v0.7, 5.6): points by aspect, entries known, things scanned. */
/** A character's cooking mastery (v0.8, 5.6): cooks of each named recipe and the signature names. */
export const MasterySchema = z.strictObject({
  cooks: z.record(CookRecipeIdSchema, z.number().int().min(0)),
  signatures: z.record(CookRecipeIdSchema, z.string().min(1).max(balance.cooking.signatureChars)),
});

export type Mastery = z.infer<typeof MasterySchema>;

/**
 * A character's Vitality (v0.9, 5.2): the Wellspring and its cap (0 with no
 * orb poured yet), and the hearts given that are still growing back.
 */
export const VitalitySchema = z.strictObject({
  stored: z.number().int().min(0),
  cap: z.number().int().min(0),
  heartsGiven: z.number().int().min(0),
});

export type Vitality = z.infer<typeof VitalitySchema>;

/** A character's charm pouch: its charms and which are on (v0.9, 5.2). */
export const CharmsSchema = z.strictObject({
  slots: z.array(ItemStackSchema.nullable()).max(8),
  on: z.array(z.boolean()).max(8),
});

export type Charms = z.infer<typeof CharmsSchema>;

const ConstellationIdSchema = z
  .string()
  .regex(/^constellation\.[a-z_]+$/)
  .max(48);

/** A character's stargazing (v0.9, 5.3): traced, attuned, star XP and perks taken. */
export const StarsSchema = z.strictObject({
  traced: z.array(ConstellationIdSchema).max(32),
  attuned: ConstellationIdSchema.optional(),
  xp: z.number().min(0),
  perks: z.array(z.string().min(1).max(64)).max(16),
});

export type Stars = z.infer<typeof StarsSchema>;

/** A character's Spellweaving (v0.9, 5.4): glyphs learned, spells kept and Aether. */
export const SpellsSchema = z.strictObject({
  aether: z.number().min(0),
  max: z.number().min(0),
  glyphs: z.array(z.string().min(1).max(32)).max(32),
  kept: z.array(SpellSchema).max(balance.spells.kept),
});

export type SpellsView = z.infer<typeof SpellsSchema>;

/** The lasting rites that stand, each round its Master Stone (v0.9, 5.2). */
export const RitesSchema = z.strictObject({
  list: z
    .array(
      z.strictObject({
        zoneId: id,
        ...CellSchema.shape,
        rite: z.string().min(1).max(64),
        by: id,
        paused: z.boolean(),
      }),
    )
    .max(64),
});

export type Rites = z.infer<typeof RitesSchema>;

/** Why a golem rests at its bench (v0.9, 5.5). */
export const GolemWhySchema = z.enum(["no_path", "no_power", "full", "empty", "nothing", "asleep"]);

/** The world's golems (v0.9, 5.5): what each is, where it works and why it rests. */
export const GolemsSchema = z.strictObject({
  list: z
    .array(
      z.strictObject({
        id,
        by: id,
        body: z.string().min(1).max(32),
        job: z.string().min(1).max(32),
        power: z.string().min(1).max(32),
        zoneId: id,
        bench: CellSchema,
        flags: z.array(CellSchema).max(8),
        take: z.array(CellSchema).max(8),
        put: z.array(CellSchema).max(8),
        carry: z.array(ItemStackSchema.nullable()).max(8),
        /** Where it stands, or walks to: a cell and its height in half layers; a guard, where it fights. */
        x: z.number(),
        y: z.number(),
        h: z.number(),
        /** A craft golem's recipe, and the program card it holds (D-363). */
        recipe: id.optional(),
        card: ItemStackSchema.optional(),
        /** A guard fighting beside its builder: its health out of 255; worn out until tomorrow. */
        health: z.number().int().min(0).max(255).optional(),
        worn: z.literal(true).optional(),
        /** Ticks from now until it gets where it walks, when it walks. */
        arrive: z.number().int().min(0).optional(),
        steps: z.number().int().min(0),
        why: GolemWhySchema.optional(),
      }),
    )
    .max(32),
});

export type Golems = z.infer<typeof GolemsSchema>;

export const ResearchSchema = z.strictObject({
  points: z.record(AspectIdSchema, z.number().int().min(0)),
  known: z.array(ResearchIdSchema).max(64),
  /** Def ids scanned, so the lens can say what is new. */
  scanned: z.array(z.string().min(1).max(96)).max(4096),
});
export type Research = z.infer<typeof ResearchSchema>;

/** A community project placed on the island (5.6): its site, how much more it asks, and what was given. */
export const ProjectStateSchema = z.strictObject({
  ...CellSchema.shape,
  rotation: z.number().int().min(0).max(3),
  mul: z.number().min(1),
  /** Given so far, by item or fluid id (fluids in millibuckets). */
  given: z.record(z.string().min(1).max(96), z.number().int().min(0)),
  full: z.boolean(),
  done: z.boolean(),
});
export type ProjectState = z.infer<typeof ProjectStateSchema>;
export const ProjectsSchema = z.record(ProjectIdSchema, ProjectStateSchema);

/** An order on the notice board (5.4): what each character has given toward it. */
/** A mark on the minimap and atlas (v0.6, call 44). */
export const MapPinSchema = z.strictObject({
  id: z.string().min(1).max(16),
  zone: z.string().min(1).max(64),
  x: z.number().int(),
  y: z.number().int(),
  icon: z
    .number()
    .int()
    .min(0)
    .max(balance.pins.icons - 1),
  label: z.string().max(balance.pins.label),
  by: z.string().min(1).max(64),
});
export type MapPin = z.infer<typeof MapPinSchema>;

/** One cell of a blueprint (v0.6, 6.7): a block or a tile entity kind, and its facing. */
export const BlueprintCellSchema = z.strictObject({
  dx: z
    .number()
    .int()
    .min(0)
    .max(balance.blueprints.size[0] - 1),
  dy: z
    .number()
    .int()
    .min(0)
    .max(balance.blueprints.size[1] - 1),
  dz: z
    .number()
    .int()
    .min(0)
    .max(balance.blueprints.size[2] - 1),
  block: z.string().min(1).max(64).optional(),
  te: z.string().min(1).max(64).optional(),
  facing: BlockFacingSchema.optional(),
});

/** A blueprint's box and cells, as kept by the server (call 32). */
export const BlueprintDataSchema = z.strictObject({
  size: z.tuple([
    z.number().int().min(1).max(balance.blueprints.size[0]),
    z.number().int().min(1).max(balance.blueprints.size[1]),
    z.number().int().min(1).max(balance.blueprints.size[2]),
  ]),
  cells: z.array(BlueprintCellSchema).max(balance.blueprints.cells),
});

const BlueprintCodeSchema = z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/);

/** A blueprint in a character's list. */
export const OwnBlueprintSchema = z.strictObject({
  code: BlueprintCodeSchema,
  name: z.string().min(1).max(64),
  /** Its box across, down and up, to show its footprint in hand. */
  size: z
    .tuple([z.number().int().min(1), z.number().int().min(1), z.number().int().min(1)])
    .optional(),
});
export type OwnBlueprint = z.infer<typeof OwnBlueprintSchema>;

/** A ghost as clients see it: its box, and the cells it still needs with what goes in each. */
/** A mark on one reagent of a brew (call 10, D-235). */
export const BrewMarkSchema = z.enum(["right", "moved", "none"]);
/** Whether a brew wanted the stirs it had, more or fewer. */
export const BrewStirsSchema = z.enum(["right", "more", "fewer"]);

/** A cauldron's last try (v0.7, 6.4). */
export const BrewTrySchema = z.strictObject({
  made: RecipeIdSchema.nullable(),
  slots: z.array(ItemIdSchema).max(4),
  marks: z.array(BrewMarkSchema).max(4),
  stirs: BrewStirsSchema,
});

/** The world's brew book (v0.7, 6.4, D-235): the brews known and the best hint toward each other. */
export const BrewBookSchema = z.strictObject({
  known: z.array(RecipeIdSchema).max(64),
  hints: z
    .array(
      z.strictObject({
        recipe: RecipeIdSchema,
        base: ItemIdSchema,
        slots: z.array(z.union([ItemIdSchema, z.literal("")])).max(4),
        marks: z.array(BrewMarkSchema).max(4),
        stirs: BrewStirsSchema,
      }),
    )
    .max(64),
});
export type BrewBookView = z.infer<typeof BrewBookSchema>;

export const GhostViewSchema = z.strictObject({
  id: z.number().int().min(1),
  name: z.string().min(1).max(64),
  code: BlueprintCodeSchema,
  by: z.string().min(1).max(64),
  x: z.number().int(),
  y: z.number().int(),
  z: z.number().int(),
  turn: z.number().int().min(0).max(3),
  /** Across and down as it lies (turned), and up. */
  size: z.tuple([z.number().int().min(1), z.number().int().min(1), z.number().int().min(1)]),
  filled: z.boolean(),
  /** The cells still missing, each with the block or piece that goes there. */
  missing: z
    .array(
      z.strictObject({
        x: z.number().int(),
        y: z.number().int(),
        z: z.number().int(),
        what: z.string().max(64),
      }),
    )
    .max(balance.blueprints.cells),
});
export type GhostView = z.infer<typeof GhostViewSchema>;

/** A world's pins and a character's own. */
export const PinsSchema = z.strictObject({
  shared: z.array(MapPinSchema).max(balance.pins.shared).optional(),
  mine: z.array(MapPinSchema).max(balance.pins.mine).optional(),
});

export const OrderSchema = z.strictObject({
  id: z.number().int().min(1),
  item: ItemIdSchema,
  count: z.number().int().min(1),
  lastDay: z.number().int().min(1),
  given: z.record(z.string().min(1).max(64), z.number().int().min(0)),
});
export type Order = z.infer<typeof OrderSchema>;

/** Today's festival (5.14, 6.12): the games played and, while it runs, the seed hunt's pods found. */
export const FestivalViewSchema = z.strictObject({
  id: FestivalIdSchema,
  done: z.array(z.number().int().min(0)).max(8),
  hunt: z
    .strictObject({
      game: z.number().int().min(0),
      endsAtTick: z.number().int().min(0),
      found: z.record(z.string().min(1).max(64), z.number().int().min(0)),
    })
    .nullable(),
});
export type FestivalView = z.infer<typeof FestivalViewSchema>;
export type FestivalPlace = z.infer<typeof FestivalPlaceSchema>;

/** One place of a festival game: a character or a villager, the score and the prize (-1 for none). */
export const FestivalPlaceSchema = z.strictObject({
  profileId: z.string().min(1).max(64).optional(),
  villager: VillagerIdSchema.optional(),
  score: z.number().int().min(0),
  prize: z.number().int().min(-1).max(2),
});

const ratingPart = z.number().min(0).max(1);
/** The island rating (6.14): each part from 0 to 1 and the stars, in half stars. */
export const IslandRatingSchema = z.strictObject({
  stars: z.number().min(0).max(balance.rating.stars),
  parts: z.strictObject({
    villagers: ratingPart,
    happiness: ratingPart,
    decor: ratingPart,
    greenery: ratingPart,
    tidiness: ratingPart,
    projects: ratingPart,
  }),
});
export type IslandRating = z.infer<typeof IslandRatingSchema>;

/** The sky caravan docked today (5.4): its trades. */
export const CaravanViewSchema = z.strictObject({
  id: CaravanIdSchema,
  trades: z.array(RecipeIdSchema).max(16),
});
export type CaravanView = z.infer<typeof CaravanViewSchema>;

/** Where a sky-boat goes (v0.5, 5.5): home, a biome island, or a drifting island by its id. */
export const DestinationSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("home") }),
  z.strictObject({ kind: z.literal("island"), id: IslandIdSchema }),
  z.strictObject({ kind: z.literal("drift"), id: z.string().regex(/^d[0-9]{1,6}$/) }),
]);
export type Destination = z.infer<typeof DestinationSchema>;

const completionPart = z.tuple([z.number().int().min(0), z.number().int().min(0)]);

/** The sky (5.5 to 5.7): home's region, the islands found and the drifting islands about. */
export const SkyViewSchema = z.strictObject({
  region: SkyRegionIdSchema,
  islands: z
    .array(
      z.strictObject({
        id: IslandIdSchema,
        waystone: z.boolean(),
        bossSoothed: z.boolean(),
        /** Landmarks reached and relics held ("landmark:id", "relic:item"). */
        found: z.array(z.string().min(1).max(80)).max(64),
        /** What is done of what there is (5.6), for the chart: each part as [done, of]. */
        completion: z.strictObject({
          landmarks: completionPart,
          chests: completionPart,
          secrets: completionPart,
          camps: completionPart,
          relics: completionPart,
          boss: completionPart,
        }),
        /** Where its treasure map marked its chest, while it is still buried (D-186). */
        treasure: z.tuple([z.number().int(), z.number().int()]).nullable(),
      }),
    )
    .max(16),
  drifting: z
    .array(
      z.strictObject({
        id: z.string().regex(/^d[0-9]{1,6}$/),
        kind: DriftKindIdSchema,
        region: SkyRegionIdSchema,
        leavesDay: z.number().int().min(0),
      }),
    )
    .max(8),
  /** A voyage of home under way (6.6, D-190): it arrives at 6:00 on `arriveDay`. */
  voyage: z.strictObject({ to: SkyRegionIdSchema, arriveDay: z.number().int().min(0) }).nullable(),
  /** Marlow's sailing song waits for the next heading (5.1). */
  song: z.boolean(),
});
export type SkyView = z.infer<typeof SkyViewSchema>;

/** A sky-boat voyage (6.5): its strip of sky, for those aboard. The boat is where its riders are. */
export const VoyageViewSchema = z.strictObject({
  zoneId: z.string().min(1).max(64),
  to: DestinationSchema,
  length: z.number().int().min(1).max(1000),
  width: z.number().int().min(1).max(64),
  riders: z.array(z.string().min(1).max(64)).max(balance.sky.boatRiders),
  clouds: z
    .array(
      z.strictObject({
        x: z.number(),
        at: z.number(),
        w: z.number().int().min(1),
        len: z.number().int().min(1),
      }),
    )
    .max(64),
  pockets: z.array(z.strictObject({ x: z.number(), at: z.number() })).max(64),
  caught: z.array(z.number().int().min(0)).max(64),
});
export type VoyageView = z.infer<typeof VoyageViewSchema>;

const boonId = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/)
  .max(32);

/**
 * An Eddy run (5.10), to each player in it: the wave (0 while friends gather),
 * the seconds it has left, the tokens paid so far, the boon offers still
 * to pick (the first one first) and the boons held.
 */
export const EddyViewSchema = z.strictObject({
  depth: z.number().int().min(1).max(5),
  wave: z.number().int().min(0).max(balance.eddy.waves),
  waves: z.number().int().min(1),
  sec: z.number().int().min(0),
  tokens: z.number().int().min(0),
  offers: z.array(z.array(boonId).max(8)).max(balance.eddy.waves),
  /** The boons we hold this run (a heal is spent at once and is not one of them). */
  picked: z.array(boonId).max(balance.eddy.waves),
});
export type EddyView = z.infer<typeof EddyViewSchema>;

/** A villager's job from the job board (6.7), and whether it waits on its chest. */
export const VillagerJobSchema = z.strictObject({
  villager: VillagerIdSchema,
  kind: JobKindSchema,
  site: CellSchema,
  chest: CellSchema,
  waiting: z.enum(["full", "empty"]).nullable(),
  /** v0.8 (call 35): the job's level, its steps, and the tool level 4 waits for. */
  level: z.number().int().min(1).max(5),
  steps: z.number().int().min(0),
  asks: ItemIdSchema.nullable(),
  /** A cafe job's role (v0.8, call 38). */
  role: z.enum(["server", "cook"]).optional(),
});

/** A district as it stands (v0.8, 5.8): its banner, kind, points and level (0 while not formed). */
export const DistrictSchema = z.strictObject({
  x: z.number().int(),
  y: z.number().int(),
  z: z.number().int(),
  kind: z.enum(DISTRICT_KINDS),
  points: z.number().int().min(0),
  level: z.number().int().min(0).max(3),
});
export type DistrictView = z.infer<typeof DistrictSchema>;
export type VillagerJob = z.infer<typeof VillagerJobSchema>;

export const ActivitySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("craft"),
    recipe: RecipeIdSchema,
    count,
    endsAtTick: tick,
    /** A magic flower made of petals that all carry one mutation keeps it (v0.7, 5.3). */
    mutation: z.string().max(64).optional(),
  }),
  z.strictObject({ kind: z.literal("fill"), slot, endsAtTick: tick }),
  /** A turn at a station worked by hand (the sieve). */
  z.strictObject({ kind: z.literal("work"), recipe: RecipeIdSchema, endsAtTick: tick, ...cell }),
]);
export type Activity = z.infer<typeof ActivitySchema>;

/**
 * How many looks a player can pick for each part: the first ones of the
 * character guide. The styles after them belong to villagers.
 */
export const PLAYER_LOOKS = 3;
const look = z
  .number()
  .int()
  .min(0)
  .max(PLAYER_LOOKS - 1);
const wardrobeIndex = (count: number) =>
  z
    .number()
    .int()
    .min(0)
    .max(count - 1);
/** A dye's look name, as items name it (5.10). */
const dyeLook = z.string().min(1).max(16);
/**
 * How a character looks. Skin, eyes and a dye arrived with the wardrobe
 * (v0.4, call 27) and are missing on an older look.
 */
export const AppearanceSchema = z.strictObject({
  hair: look,
  outfit: look,
  skin: wardrobeIndex(balance.wardrobe.skins).optional(),
  eyes: wardrobeIndex(balance.wardrobe.eyes).optional(),
  dye: dyeLook.optional(),
});
export type Appearance = z.infer<typeof AppearanceSchema>;

/** A character's pet (v0.4, call 24): its kind, its name (empty for none) and the pup's bag. */
export type Pet = z.infer<typeof PetSchema>;
export const PetSchema = z.strictObject({
  species: PetIdSchema,
  name: z.string().max(balance.animals.petNameChars),
  bag: slots.max(balance.animals.pupSlots),
});

/** One side of an item move. `container` is the one container the player has open. */
const slotSide = z.enum(["inv", "container"]);
export const SlotRefSchema = z.strictObject({ c: slotSide, slot });
/** A bag slot, a weapon slot or an accessory slot (v0.4, 7.1). */
export const EquipSlotSchema = z.strictObject({
  c: z.enum(["inv", "weapon", "accessory", "armor"]),
  slot,
});
/** On the receiving side, slot -1 means "wherever it fits". */
export const SlotTargetSchema = z.strictObject({
  c: slotSide,
  slot: z
    .number()
    .int()
    .min(-1)
    .max(MAX_INVENTORY_SLOTS - 1),
});

export const InteractVerbSchema = z.enum([
  "open",
  "till",
  "fill",
  "water",
  "harvest",
  "deposit",
  "collect",
  // v0.2 stage B
  "work",
  "pour",
  "toggle",
  // v0.2 stage C
  "sleep",
  "wake",
  // v0.2 stage D
  "plant",
  "fertilize",
  "helper",
  "feed",
  // v0.2 stage E
  "talk",
  "bloom",
  // v0.3 stage A: a sickle
  "cut",
  // v0.3 stage B: speed feed and rich loam on a crop, a spore on a log
  "enrich",
  "convert",
  // v0.3 stage D: the stack in hand goes into a shipping crate
  "ship",
  // v0.3 stage E: a kit on a chest, and a drawer's two ways
  "upgrade",
  "store",
  "take",
  // v0.4 stage A: the held thing handed to a villager (D-104)
  "gift",
  // v0.4 stage B: through a gangplank or another link (3.2)
  "travel",
  // v0.4 stage B: a dungeon's door, chest, rest bench or mural stone (6.9)
  "activate",
  // v0.4 stage C: the stack in hand given to a project site or an order (5.4, 5.6)
  "donate",
  "fill_order",
  // v0.4 stage D: a seat, and a feast laid beside it (6.10)
  "sit",
  // v0.4 stage D: the cafe's bell, and a dish to a guest's table (5.7)
  "ring",
  "serve",
  // v0.4 stage E: the dye in hand onto a dye-able piece (5.10)
  "dye",
  // v0.4 stage E: an animal petted, its product picked up (5.9). `feed` also feeds an animal.
  "pet",
  // v0.5 stage B: glue on a cell, and a contraption's handle pulled (5.3)
  "glue",
  "pull",
  // v0.5 stage B: a zipline taken from its high post (5.8)
  "ride",
  // v0.5 stage C: the grappling hook thrown at a block (5.8)
  "grapple",
  // v0.5 stage D: a buried chest dug up with a shovel (D-186)
  "dig",
  /** Clears a cafe table's plates (v0.8, 5.9). */
  "clear",
  /** Swings the bug net at a bug (v0.8, 5.11). */
  "catch",
  // v0.7 stage A: a piece turned with the Engineer's wrench (5.1)
  "turn",
  // v0.7 stage B: a flower brushed with the pollen brush (5.1)
  "brush",
  "charm",
  // v0.7 stage D: a thing scanned with a lens (5.6)
  "scan",
  // v0.7 stage E: a machine picked up whole with the Engineer's wrench (5.1, D-262)
  "lift",
  // v0.9: a spellbook in hand cast at a cell (5.4)
  "cast",
]);

/** One side of a move at a machine: the bag, what it works on, what it made. */
const machineSide = z.enum(["inv", "in", "out", "cards"]);
export const MachineSlotSchema = z.strictObject({ c: machineSide, slot });
export const MachineTargetSchema = z.strictObject({
  c: machineSide,
  slot: z
    .number()
    .int()
    .min(-1)
    .max(MAX_INVENTORY_SLOTS - 1),
});

const mb = z.number().int().min(0);
const cartId = z.number().int().min(0);
const tankState = z.strictObject({ fluid: FluidIdSchema.nullable(), mb });

/**
 * A block as a message names it. One that turns carries the way it faces
 * (`block.plank_stairs@n`). With none it faces south.
 */
export const FACED_BLOCK = /@[nesw]$/;
export const BlockRefSchema = z
  .string()
  .max(96)
  .refine((ref) => BlockIdSchema.safeParse(ref.replace(FACED_BLOCK, "")).success, {
    message: "must be a block id, with @n, @e, @s or @w after one that turns",
  });
export type InteractVerb = z.infer<typeof InteractVerbSchema>;

/** A skill as its owner sees it. */
export const SkillStateSchema = z.strictObject({
  level: z.number().int().min(1).max(balance.skills.cap),
  /** XP gathered toward the next level. */
  xp: z.number().min(0),
});
export type SkillState = z.infer<typeof SkillStateSchema>;

/** A modifier a character holds until a tick. */
export const HeldModifierSchema = z.strictObject({
  id: ModifierIdSchema,
  untilTick: tick,
  /** A buff from food: a new meal replaces the meal's, a drink the drink's, a feast the feast's. */
  from: z
    .enum(["meal", "drink", "dessert", "feast", "eddy", "potion", "elixir", "charm"])
    .optional(),
});
export type HeldModifier = z.infer<typeof HeldModifierSchema>;

/** The calendar: the day, counted from 1, and ticks since 6:00. */
export const ClockSchema = z.strictObject({
  day: z.number().int().min(1),
  tickOfDay: z
    .number()
    .int()
    .min(0)
    .max(balance.time.hoursPerDay * balance.time.ticksPerHour),
});

const WindSchema = z.enum(["calm", "breeze", "windy", "gale"]);

/** Today's weather, and the edge the drift comes from. */
export const WeatherSchema = z.strictObject({
  today: WeatherIdSchema,
  current: z.number().int().min(0).max(3),
  /** Today's wind (v0.5, 5.2). */
  wind: WindSchema.optional(),
  /** A weather vane's days ahead, tomorrow first. */
  forecast: z
    .array(z.strictObject({ weather: WeatherIdSchema, wind: WindSchema }))
    .max(balance.forecast.days)
    .optional(),
});

const tally = z.record(z.string().min(1), z.number().int().min(1));
/** What the island did while nobody was here (banked time, D-007). */
export const AwaySummarySchema = z.strictObject({
  /** Real seconds the world was empty, and how many of them it was given. */
  awaySec: z.number().int().min(0),
  bankedSec: z.number().int().min(0),
  /** Growth stages gained, by species. */
  grown: tally,
  trees: z.number().int().min(0),
  /** Items machines made and generators caught, by item. */
  made: tally,
  caught: tally,
  rainMb: z.number().int().min(0),
});
export type AwaySummary = z.infer<typeof AwaySummarySchema>;

/** How far along open quests are: one number for each objective, in order. */
const questProgress = z.record(QuestIdSchema, z.array(z.number().min(0)).min(1));
const questIds = z.array(QuestIdSchema);
const pins = questIds.max(balance.almanac.pins);

/**
 * What everyone may know about a tile entity. What a container holds is left
 * out: that goes only to the players who have it open.
 */
const draughtsSeat = z
  .union([
    z.strictObject({ profileId: z.string().min(1).max(64) }),
    z.strictObject({ villager: VillagerIdSchema }),
  ])
  .nullable();
const draughtsCells = balance.draughts.size * balance.draughts.size;

/** A game of Petal Draughts at a table (6.13): the board row by row, the seats, whose turn and the result. */
export const DraughtsSchema = z.strictObject({
  board: z.array(z.number().int().min(-2).max(2)).length(draughtsCells),
  seats: z.tuple([draughtsSeat, draughtsSeat]),
  turn: z.union([z.literal(0), z.literal(1)]),
  quiet: z.number().int().min(0),
  result: z.union([z.literal(0), z.literal(1), z.literal("draw")]).nullable(),
  last: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(draughtsCells - 1),
    )
    .max(draughtsCells)
    .nullable(),
});
export type DraughtsView = z.infer<typeof DraughtsSchema>;

export const PublicTileEntitySchema = z.strictObject({
  def: TileEntityIdSchema,
  ...cell,
  state: z.strictObject({
    accumulator: z
      .strictObject({
        units: z.number().int().min(0),
        working: z.boolean(),
        hasOutput: z.boolean(),
      })
      .optional(),
    growable: z
      .strictObject({
        stage: z.number().int().min(1),
        thirsty: z.boolean(),
        rest: z.number().int().min(0).optional(),
        fed: z.boolean().optional(),
        loam: SeasonIdSchema.optional(),
        parched: z.boolean().optional(),
        brushed: z.boolean().optional(),
        genome: GenomeSchema.optional(),
        charmed: z.boolean().optional(),
      })
      .optional(),
    /** An apiary's queen at work (v0.8, 5.3): her species, cycles left and why she waits. */
    hive: z
      .strictObject({
        species: z.string().min(1),
        cycles: z.number().int().min(0),
        working: z.boolean(),
        why: z.string().min(1).optional(),
      })
      .optional(),
    /** A machine: what it holds goes only to whoever has it open. */
    processor: z.strictObject({ working: z.boolean(), hasOutput: z.boolean() }).optional(),
    tank: tankState.optional(),
    /** How many things a generator has waiting. */
    generator: z.strictObject({ count: z.number().int().min(0) }).optional(),
    door: z.strictObject({ open: z.boolean() }).optional(),
    /** A dungeon piece: which of its looks it shows (a chest opened, a stone found), or null (6.9). */
    fixture: z
      .strictObject({
        look: z.string().min(1).max(32).nullable(),
        /** A chest: who has opened it, each for a roll of their own (v0.6, call 43). */
        opened: z.array(z.string().min(1).max(64)).max(64).optional(),
      })
      .optional(),
    /** What grows in a pot, and whether it can be picked. Null for an empty pot. */
    planter: z.strictObject({ species: SpeciesIdSchema, ready: z.boolean() }).nullable().optional(),
    /** The tiny helper living in this thing's slot. Null for an empty slot. */
    helper: z.strictObject({ id: ItemIdSchema }).nullable().optional(),
    /** Something that eats: whether it naps for want of food. */
    upkeep: z.strictObject({ napping: z.boolean() }).optional(),
    /** A Foundry: whether it stands whole, and whether it melts now (6.2). */
    foundry: z.strictObject({ formed: z.boolean(), working: z.boolean() }).optional(),
    /** A Foundry faucet: whether it pours. */
    faucet: z.strictObject({ open: z.boolean() }).optional(),
    /** A cooking station: the tick its dish is done, or null while it rests (6.7). */
    cooking: z.strictObject({ doneAtTick: z.number().int().min(0).nullable() }).optional(),
    /** A drawer: its item and how many, or a null item while it is empty (6.11). */
    drawer: z
      .strictObject({ item: ItemIdSchema.nullable(), count: z.number().int().min(0) })
      .optional(),
    /** A cafe's bell: whether it is open, and each guest's table and order (v0.4, 5.7). */
    cafe: z
      .strictObject({
        open: z.boolean(),
        guests: z
          .array(
            z.strictObject({
              ...cell,
              villager: VillagerIdSchema,
              dish: ItemIdSchema,
              /** The week's critic (v0.8, 5.9). */
              critic: z.literal(true).optional(),
            }),
          )
          .max(16),
        /** Tables holding plates until cleared (v0.8, 5.9). */
        plates: z.array(z.strictObject(cell)).max(16).optional(),
      })
      .optional(),
    /** A sign's lines, as written (v0.4, call 26). */
    sign: z
      .strictObject({
        lines: z.array(z.string().max(balance.home.signChars)).max(balance.home.signLines),
      })
      .optional(),
    /** The dye a piece wears (5.10). */
    dye: dyeLook.optional(),
    /** A district banner's kind (v0.8, 5.8). */
    banner: z.enum(DISTRICT_KINDS).optional(),
    /** A workshop sign: its kind, first line and yesterday's ledger (v0.8, 5.7). */
    workshop: z
      .strictObject({
        kind: z.enum(WORKSHOP_KINDS),
        first: z.string().max(64).optional(),
        ledger: z
          .strictObject({
            day: z.number().int(),
            made: z.record(ItemIdSchema, z.number().int().min(0)),
            used: z.record(ItemIdSchema, z.number().int().min(0)),
          })
          .optional(),
      })
      .optional(),
    /** A game of Petal Draughts at a game table (6.13). */
    draughts: DraughtsSchema.optional(),
    /** The way a belt, a funnel or a splitter faces (v0.5, 6.2). */
    facing: z.enum(FACINGS).optional(),
    /** A junction's switch: true sends carts down its branch (v0.5, 5.4). */
    branch: z.boolean().optional(),
    /** The sky-boats waiting at a dock (5.5). */
    boats: z.number().int().min(1).max(64).optional(),
    /** The share of Torque a piece has, 0 to 1: how fast a machine runs or a belt moves (6.1). */
    torque: z.strictObject({ share: z.number().min(0).max(1) }).optional(),
    /** A flywheel or a capacitor: what it holds, and how fast it fills (above 0) or runs out. */
    store: z
      .strictObject({
        stored: z.number().min(0),
        rate: z.number(),
        /** A Nectar store filling or running out: the tick `stored` was read at (v0.7, row 4). */
        at: z.number().int().min(0).optional(),
      })
      .optional(),
    /** The share of Spark a piece has, 0 to 1 (v0.6, 6.1). */
    spark: z.strictObject({ share: z.number().min(0).max(1) }).optional(),
    /**
     * A Nectar piece (v0.7, 6.2): its share, and what a generating flower
     * gives now after crowding, in Nectar a second.
     */
    nectar: z
      .strictObject({ share: z.number().min(0).max(1), gives: z.number().min(0).optional() })
      .optional(),
    /**
     * A cauldron (v0.7, 6.4): its stirs while it brews, and its last try,
     * what it made (null for cloudy) and the marks of each reagent.
     */
    brew: z
      .strictObject({
        stirs: z.number().int().min(0).max(balance.brewing.maxStirs),
        last: BrewTrySchema.optional(),
      })
      .optional(),
    /** An altar mid-ritual (v0.7, 6.6): the ritual, its seconds left and whether it waits for a pedestal. */
    ritual: z
      .strictObject({
        recipe: RecipeIdSchema,
        left: z.number().int().min(0),
        paused: z.boolean(),
        /** An infusion's instability, 0 to 10 (row 7b, D-256). */
        instability: z.number().min(0).max(10).optional(),
      })
      .optional(),
    /** A museum display's thing (v0.8, 5.10). */
    display: z.strictObject({ item: ItemIdSchema }).optional(),
    /** A Vitality Font (v0.9, 5.2): the Vitality in its tank and its tier. */
    font: z
      .strictObject({
        vt: z.number().int().min(0),
        tier: z.number().int().min(1).max(5),
        /** Its tank, and the cells its next tier still lacks (11.1). */
        cap: z.number().int().min(0).optional(),
        lacks: z.number().int().min(0).optional(),
      })
      .optional(),
    /** A spell turret's timer in seconds, 0 for its signal alone (v0.9, 5.4). */
    turret: z.number().int().min(0).max(60).optional(),
    /** A starlight altar's or a lightwell's Starlight, whole (v0.9, 5.3). */
    starlight: z.number().int().min(0).optional(),
    /** An aspect jar (v0.7, 5.6): its aspect and how many phials. */
    jar: z
      .strictObject({
        aspect: AspectIdSchema,
        count: z.number().int().min(1).max(balance.alembic.jar),
      })
      .optional(),
    /** A spreader's target, set with the Tending Wand. */
    bound: z.strictObject(cell).optional(),
    /** A connector's wires: the connectors they run to (6.2). */
    wires: z.array(z.strictObject(cell)).max(balance.spark.wiresPerConnector).optional(),
    /** A machine's upgrade cards (v0.6, 6.3). */
    cards: z
      .array(z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) }).nullable())
      .max(4)
      .optional(),
    /** A chest's filter card list (call 45). */
    filter: z
      .strictObject({
        items: z.array(ItemIdSchema).max(balance.cards.filterItems),
        allow: z.boolean(),
      })
      .optional(),
    /** A duct end's priority (v0.6, 6.4); left out, 0. */
    priority: z.number().int().min(-3).max(3).optional(),
    /** A signal piece's value from the last pass, its settings and a note block's notes (5.5). */
    signal: z.number().int().min(0).max(balance.signals.max).optional(),
    signalSet: z
      .strictObject({
        mode: z.enum(["greater", "equal", "subtract"]).optional(),
        period: z.number().int().optional(),
        target: z.number().int().optional(),
        item: ItemIdSchema.optional(),
        count: z.number().int().optional(),
        hours: z.tuple([z.number().int(), z.number().int()]).optional(),
        weather: WeatherIdSchema.optional(),
        note: z.number().int().optional(),
      })
      .optional(),
    played: z.number().int().nonnegative().optional(),
    /** A machine a machine switch holds off. */
    switchedOff: z.literal(true).optional(),
    /** A station's name, and a charging station asking for Spark (v0.6, 5.7). */
    stationName: z.string().max(64).optional(),
    charging: z.literal(true).optional(),
    /** A rail signal with a cart in a block it starts (11.1). */
    red: z.literal(true).optional(),
    /** A multiblock's controller while its pattern stands: the turbine, the Storm Engine (5.6). */
    formed: z.literal(true).optional(),
    /** A mechanical crafter's set recipe (5.3). */
    craftRecipe: RecipeIdSchema.optional(),
    /** A valve that is shut, and a pump that is filling (6.4). */
    valveShut: z.literal(true).optional(),
    pumping: z.literal(true).optional(),
    /** How many stacks an extractor is sending along its ducts (6.4). */
    transit: z.number().int().nonnegative().optional(),
    /** A machine's sides as set, north, east, south and west (call 21). */
    sides: z
      .array(z.enum(["in", "out", "both", "off"]))
      .length(4)
      .optional(),
    /**
     * A contraption base (v0.5, 6.3): its glued cells, how far it is out, and a
     * move under way with what it lifted, for the client to draw sliding.
     */
    contraption: z
      .strictObject({
        glued: z.array(z.strictObject(cell)).max(balance.contraptions.maxCells),
        out: z.number().int(),
        moving: z
          .strictObject({
            cells: z
              .array(
                z.strictObject({
                  ...cell,
                  block: BlockRefSchema.nullable(),
                  entity: z
                    .strictObject({ def: TileEntityIdSchema, facing: z.enum(FACINGS).optional() })
                    .nullable(),
                }),
              )
              .max(balance.contraptions.maxCells),
            dx: z.number().int(),
            dy: z.number().int(),
            dz: z.number().int(),
            turn: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
            startTick: tick,
            endTick: tick,
          })
          .optional(),
      })
      .optional(),
    /** What rides a belt, front first (6.2). */
    belt: z
      .strictObject({
        items: z
          .array(z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) }))
          .max(balance.belts.slots),
      })
      .optional(),
  }),
});
export type PublicTileEntity = z.infer<typeof PublicTileEntitySchema>;

export const ChatLineSchema = z
  .strictObject({
    from: z.strictObject({ profileId: id, name: z.string().min(1).max(32) }),
    /** What was said. Empty on a line about someone coming or going. */
    text: z.string().max(balance.chat.maxLength),
    /** When the host received it, in milliseconds since 1970. */
    ts: z.number().int().min(0),
    /** A line the host writes when `from` joins or leaves the world, never saved. */
    about: z.enum(["join", "leave"]).optional(),
  })
  .refine((line) => line.text.length > 0 || line.about !== undefined, {
    message: "a chat line says something, or is about someone coming or going",
  });
export type ChatLine = z.infer<typeof ChatLineSchema>;

/** Options a client passes when joining a world room. */
export const JoinOptionsSchema = z.strictObject({
  worldId: id,
  protocolVersion: z.number().int().min(1),
});
export type JoinOptions = z.infer<typeof JoinOptionsSchema>;

/** One connected player, as shown in the players list. */
export const PlayerPresenceSchema = z.strictObject({
  sessionId: id,
  profileId: id,
  name: z.string().min(1).max(32),
  isGuest: z.boolean(),
});
export type PlayerPresence = z.infer<typeof PlayerPresenceSchema>;

// Client to server (7.1)

const step = z.union([z.literal(-1), z.literal(0), z.literal(1)]);

/** A chat line may arrive longer than allowed so the host can answer with the kind reason. */
const CHAT_HARD_CAP = 2000;
/** Chunks one request may ask for. */
export const MAX_CHUNKS_PER_REQUEST = 16;

export const clientMessages = {
  /** `rttMs`: the round trip the client measured from its last pongs, for the minigame allowance (D-079). */
  ping: z.strictObject({ seq, rttMs: z.number().int().min(0).max(60_000).optional() }),
  input: z.strictObject({
    seq,
    dx: step,
    dy: step,
    leap: z.boolean(),
    /** Starts a dodge roll the way the player moves, when its cooldown is over (v0.4, 6.8). */
    dodge: z.boolean().optional(),
    /** Manual combat (v0.5, D-151): attack is held, toward `aim`. */
    attack: z.boolean().optional(),
    aim: z
      .strictObject({ dx: z.number().min(-1).max(1), dy: z.number().min(-1).max(1) })
      .optional(),
    dtMs: z.number().int().min(1).max(balance.net.maxInputDtMs),
  }),
  requestChunks: z.strictObject({
    zoneId: id,
    coords: z
      .array(z.strictObject({ cx: chunkX, cy: chunkY }))
      .min(1)
      .max(MAX_CHUNKS_PER_REQUEST),
  }),
  selectSlot: z.strictObject({ slot: hotbarSlot }),
  /** `confirm` says yes to breaking a Foundry that holds metal (6.2). */
  breakStart: z.strictObject({ seq, ...cell, confirm: z.boolean().optional() }),
  breakCancel: z.strictObject({}),
  /** `facing`: the way a rotating block (stairs) faces, as build mode turned it. Else the character's. */
  place: z.strictObject({ seq, slot, ...cell, facing: BlockFacingSchema.optional() }),
  /** Swaps the block in a cell for the one in `slot`, with the Mason's trowel (v0.7, 5.1). */
  swap: z.strictObject({ seq, slot, ...cell, facing: BlockFacingSchema.optional() }),
  /**
   * A line, or a rectangle on one layer, of the block in `slot` (6.12). The
   * host checks each cell as a place and reports what it skipped.
   */
  buildLine: z.strictObject({
    seq,
    from: z.strictObject(cell),
    to: z.strictObject(cell),
    shape: z.enum(["line", "rect"]),
    slot,
    facing: BlockFacingSchema.optional(),
  }),
  /** Takes back the player's newest placement while its cell still holds it (6.12). */
  undoPlace: z.strictObject({ seq }),
  /** Aimed at a cell, or `use`: use up the thing in a slot (open a satchel). */
  interact: z.union([
    z.strictObject({ seq, verb: InteractVerbSchema, ...cell }),
    z.strictObject({ seq, verb: z.literal("use"), slot }),
  ]),
  containerClose: z.strictObject({}),
  /** Quick stack: put every bag stack the open container already holds into it (issue 179). */
  stash: z.strictObject({ seq }),
  craft: z
    .strictObject({
      seq,
      recipeId: RecipeIdSchema,
      count,
      x: cellX.optional(),
      y: cellY.optional(),
      z: cellZ.optional(),
      /** A trade: the villager whose station it is, in place of a cell. */
      villager: VillagerIdSchema.optional(),
    })
    .refine((craft) => craft.villager === undefined || craft.x === undefined, {
      message: "a trade names a villager, not a cell",
    })
    .refine(
      (craft) =>
        (craft.x === undefined) === (craft.y === undefined) &&
        (craft.y === undefined) === (craft.z === undefined),
      { message: "a station cell needs x, y and z together" },
    ),
  repair: z.strictObject({ seq, slot, ...cell }),
  /** Builds a tool at the Tool Bench in reach from a head, a handle and a binding in the bag (6.3). */
  toolBuild: z.strictObject({ seq, ...cell, head: slot, handle: slot, binding: slot }),
  /** Adds the modifier item in `item` to the tool in `tool`, at the Tool Bench in reach (6.3). */
  toolModify: z.strictObject({ seq, ...cell, tool: slot, item: slot }),
  moveItem: z.strictObject({ seq, from: SlotRefSchema, to: SlotTargetSchema, count }),
  /** Moves items between the bag and a machine in reach: into its input, or out of either side. */
  machineMove: z.strictObject({
    seq,
    ...cell,
    from: MachineSlotSchema,
    to: MachineTargetSchema,
    count,
  }),
  dropItem: z.strictObject({ seq, slot, count }),
  setAppearance: AppearanceSchema,
  chat: z.strictObject({ seq, text: z.string().min(1).max(CHAT_HARD_CAP) }),
  /** Take the rewards of a quest the world has completed. */
  claimQuest: z.strictObject({ seq, questId: QuestIdSchema }),
  pinQuest: z.strictObject({ questId: QuestIdSchema, pinned: z.boolean() }),
  /** Take every completed quest's rewards that fit in the bag (issue 174). */
  claimAll: z.strictObject({ seq }),
  /** Pin several quests at once, as many as the cap allows (issue 175). */
  pinQuests: z.strictObject({ questIds: z.array(QuestIdSchema).min(1).max(64) }),
  /** Add, rename or take off a pin on the map (v0.6, call 44). */
  pin: z.strictObject({
    seq,
    op: z.discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("add"),
        shared: z.boolean(),
        zone: z.string().min(1).max(64),
        x: z.number().int().min(-100_000).max(100_000),
        y: z.number().int().min(-100_000).max(100_000),
        icon: z
          .number()
          .int()
          .min(0)
          .max(balance.pins.icons - 1),
        label: z.string().max(64),
      }),
      z.strictObject({
        kind: z.literal("edit"),
        id: z.string().min(1).max(16),
        icon: z
          .number()
          .int()
          .min(0)
          .max(balance.pins.icons - 1),
        label: z.string().max(64),
      }),
      z.strictObject({ kind: z.literal("remove"), id: z.string().min(1).max(16) }),
    ]),
  }),
  /** A wire strung between two connectors with the spool in hand, or cut (v0.6, 6.2). */
  wire: z.strictObject({ seq, from: CellSchema, to: CellSchema }),
  /** A spreader bound to a pool, a spreader or a flower with the Tending Wand, or freed (v0.7, 6.2). */
  bind: z.strictObject({ seq, from: CellSchema, to: CellSchema }),
  /**
   * Puts a card from bag slot `slot` into a chest in reach (with a cell) or the
   * worn backpack, or takes the card in card slot `slot` out (v0.6, call 45).
   */
  card: z
    .strictObject({
      seq,
      put: z.boolean(),
      slot: z
        .number()
        .int()
        .min(0)
        .max(MAX_INVENTORY_SLOTS - 1),
      x: z.number().int().optional(),
      y: z.number().int().optional(),
      z: z.number().int().optional(),
    })
    .refine(
      (one) =>
        (one.x === undefined) === (one.y === undefined) &&
        (one.y === undefined) === (one.z === undefined),
      {
        message: "a chest cell needs x, y and z together",
      },
    ),
  /** What a chest's filter card allows, or refuses (v0.6, call 45). */
  filter: z.strictObject({
    seq,
    ...cell,
    items: z.array(ItemIdSchema).max(balance.cards.filterItems),
    allow: z.boolean(),
  }),
  /** Sets a mechanical crafter's recipe, or clears it with null (v0.6, 5.3). */
  crafterSet: z.strictObject({ seq, ...cell, recipeId: RecipeIdSchema.nullable() }),
  /** A sensor's or gate's settings, each only for its own kind (v0.6, 5.5). */
  signalSet: z.strictObject({
    seq,
    ...cell,
    mode: z.enum(["greater", "equal", "subtract"]).optional(),
    period: z.number().int().min(1).max(balance.signals.period[1]).optional(),
    target: z.number().int().min(1).max(balance.signals.targetMax).optional(),
    item: ItemIdSchema.optional(),
    count: z.number().int().min(1).max(balance.signals.countMax).optional(),
    hours: z.tuple([z.number().int().min(0).max(23), z.number().int().min(0).max(23)]).optional(),
    weather: WeatherIdSchema.optional(),
    note: z.number().int().min(0).max(balance.signals.notes).optional(),
  }),
  /** Uses the probe in hand on a signal piece (5.5). */
  probe: z.strictObject({ seq, ...cell }),
  /** Sets a duct end's priority, -3 to 3 (v0.6, 6.4). */
  ductPriority: z.strictObject({
    seq,
    ...cell,
    priority: z
      .number()
      .int()
      .min(balance.logistics.priority[0])
      .max(balance.logistics.priority[1]),
  }),
  /** Sets a machine's four sides, north, east, south and west (v0.6, call 21). */
  sides: z.strictObject({
    seq,
    ...cell,
    sides: z.array(z.enum(["in", "out", "both", "off"])).length(4),
  }),
  /** Look at a land plot that has not risen: the answer is its `plotOffer`. */
  plotLook: z.strictObject({ seq, px: plotIndex, py: plotIndex }),
  /** Raise a plot with one of its offered features, for the Land Seed in `slot`. */
  plotRaise: z.strictObject({
    seq,
    slot,
    px: plotIndex,
    py: plotIndex,
    feature: PlotFeatureIdSchema,
  }),
  /** "Stay up": the answer to the vote on sleeping through the night. */
  sleepVote: z.strictObject({ stayUp: z.literal(true) }),
  /** Cooks what lies in the slots of a cooking station in reach (6.7). */
  cook: z.strictObject({ seq, ...cell }),
  /** Cooks a discovered named recipe at a station from its kitchen's pantries and counters. */
  kitchenCook: z.strictObject({ seq, ...cell, recipeId: CookRecipeIdSchema }),
  /** Casts the rod in hand at a cell of water or of open sky (6.8). */
  cast: z.strictObject({ seq, ...cell }),
  /**
   * A hook or a reel tap. It is judged on the tick it arrives (D-079):
   * `clientTick` is only what the client thought, and changes nothing.
   */
  fishInput: z.strictObject({ kind: z.enum(["hook", "tap"]), clientTick: tick.optional() }),
  reelCancel: z.strictObject({}),
  /**
   * A strike, a press or release of the wheel, or a loom tap (6.10), judged
   * on the tick it arrives (D-079). `session` is the tick the session began.
   */
  minigameInput: z.strictObject({
    session: tick,
    kind: z.enum(["press", "release", "tap"]),
    clientTick: tick.optional(),
  }),
  /** Ends a craft minigame at once, with base quality. */
  minigameSkip: z.strictObject({ session: tick }),
  /** Sells from a bag slot to a villager who buys that kind of thing (5.10). */
  sellTo: z.strictObject({ seq, villager: VillagerIdSchema, slot, count }),
  /** Claims the open step of a villager's story (v0.4, 6.4). */
  claimChain: z.strictObject({ seq, villager: VillagerIdSchema }),
  /** Plays a heart scene again from its start, beside the villager (6.3). */
  playScene: z.strictObject({ seq, villager: VillagerIdSchema, scene: SceneIdSchema }),
  /** The easy minigames setting of this device (D-079), sent on joining and when it changes. */
  setEasy: z.strictObject({ easy: z.boolean() }),
  /** The character's remapped keys and buttons (12), kept with it. The whole set, every time. */
  setBindings: z.strictObject({ bindings: InputBindingsSchema }),
  /** Auto-attack or aim by hand (v0.5, D-151). */
  setCombatMode: z.strictObject({ mode: z.enum(["auto", "manual"]) }),
  /** Manual mode: weapons out or put away. */
  draw: z.strictObject({ on: z.boolean() }),
  /** Moves a weapon or an accessory between the bag and its own slots (v0.4, 7.1). */
  equip: z.strictObject({ seq, from: EquipSlotSchema, to: EquipSlotSchema }),
  /**
   * Asks a villager at 4 hearts along as a companion, standing by a gangplank,
   * or with `villager` null sends them home (v0.4, 6.8, call 40).
   */
  companionInvite: z.strictObject({ seq, villager: VillagerIdSchema.nullable() }),
  /** Turns Assist mode on or off for the world (6.8): bosses hit softer and wind up longer. */
  setAssist: z.strictObject({ seq, on: z.boolean() }),
  /** Buys a license with Merit while Pip lives on the island (v0.4, 5.5). */
  licenseBuy: z.strictObject({ seq, license: LicenseIdSchema }),
  /** Puts up the house kit in `slot` with its origin on the ground cell aimed at, turned (5.6). */
  kitPlace: z.strictObject({ seq, slot, ...cell, rotation: z.number().int().min(0).max(3) }),
  /**
   * Uses a villager's service (5.17), on what it needs: a bag or weapon slot,
   * a cell (a farmland, a chest, a site's new origin), an item wanted, a plot
   * with its feature, or a project.
   */
  /**
   * Begins a ritual at an altar (v0.7, 6.6): in reach, or anywhere in the zone
   * with the Font key. With no ritual named it asks for the altar's `rituals`
   * (D-254), so the Font key can show what a far circle lacks.
   */
  ritual: z.strictObject({ seq, ...cell, ritual: RecipeIdSchema.optional() }),
  service: z.strictObject({
    seq,
    service: ServiceIdSchema,
    slot: slot.optional(),
    weaponSlot: z.number().int().min(0).max(2).optional(),
    /** A worn armor slot: hat, top or boots (Rowan's reset, v0.9, 5.2). */
    armorSlot: z.number().int().min(0).max(2).optional(),
    cell: CellSchema.optional(),
    item: ItemIdSchema.optional(),
    plot: z.strictObject({ px: plotIndex, py: plotIndex, feature: PlotFeatureIdSchema }).optional(),
    project: ProjectIdSchema.optional(),
    rotation: z.number().int().min(0).max(3).optional(),
    /** A research entry, for Quill's hint (v0.7, 5.1). */
    entry: ResearchIdSchema.optional(),
    /** Two aspects, for Quill's trade of points (v0.7, 5.1). */
    trade: z.strictObject({ from: AspectIdSchema, to: AspectIdSchema }).optional(),
    /** An enchant of the piece brought, for Wick to lift onto a page (v0.7, 5.1). */
    enchant: EnchantIdSchema.optional(),
    /** A workshop line, for Brie's set a ledger (v0.8, 5.7). */
    line: z.string().max(64).optional(),
    /** A second bag slot: where Sable moves a spell to (v0.9, 5.7). */
    to: slot.optional(),
  }),
  /** Gives a villager a job with its site and chest, or takes it away with `kind` null (6.7). */
  jobAssign: z.strictObject({
    seq,
    villager: VillagerIdSchema,
    kind: JobKindSchema.nullable(),
    site: CellSchema.optional(),
    chest: CellSchema.optional(),
    /** A cafe job's role (v0.8, call 38). */
    role: z.enum(["server", "cook"]).optional(),
  }),
  /** Writes a sign in reach, two short lines (v0.4, call 26). The host cleans and filters them. */
  signWrite: z.strictObject({
    seq,
    ...cell,
    lines: z.array(z.string().max(balance.home.signChars * 2)).max(balance.home.signLines),
  }),
  /** The world's owner blanks a sign, from anywhere (call 26). */
  signClear: z.strictObject({ seq, ...cell }),
  /** The world's owner turns the profanity filter on or off (call 26). */
  setFilter: z.strictObject({ seq, on: z.boolean() }),
  /** A new look, at a mirror in reach (call 27). */
  /** Sits at a game table, plays a move (the cells a piece passes, from where it starts) or gets up (6.13). */
  draughts: z.strictObject({
    seq,
    ...cell,
    op: z.enum(["sit", "move", "leave"]),
    path: z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(balance.draughts.size * balance.draughts.size - 1),
      )
      .min(2)
      .max(balance.draughts.size * balance.draughts.size)
      .optional(),
    villager: VillagerIdSchema.optional(),
  }),
  wardrobe: z.strictObject({
    seq,
    ...cell,
    skin: wardrobeIndex(balance.wardrobe.skins),
    eyes: wardrobeIndex(balance.wardrobe.eyes),
    hair: wardrobeIndex(balance.wardrobe.hairs),
    outfit: wardrobeIndex(balance.wardrobe.outfits),
    dye: dyeLook.optional(),
  }),
  /** What a player does with a cart (v0.5, 5.4, D-160): board, leave, couple, uncouple, drive or push. */
  cart: z.discriminatedUnion("op", [
    z.strictObject({ seq, op: z.literal("board"), cart: cartId }),
    z.strictObject({ seq, op: z.literal("leave") }),
    z.strictObject({ seq, op: z.literal("couple"), cart: cartId, other: cartId }),
    z.strictObject({ seq, op: z.literal("uncouple"), cart: cartId }),
    z.strictObject({ seq, op: z.literal("drive"), throttle: z.number().int().min(-1).max(1) }),
    z.strictObject({ seq, op: z.literal("push"), cart: cartId }),
  ]),
  /**
   * A sky-boat (v0.5, 5.5): sit in the one at a dock, get out, or, as its
   * helmsman (the first aboard), set off for somewhere.
   */
  boat: z.discriminatedUnion("op", [
    z.strictObject({ seq, op: z.literal("board"), ...cell }),
    z.strictObject({ seq, op: z.literal("leave") }),
    z.strictObject({ seq, op: z.literal("set"), to: DestinationSchema }),
  ]),
  /** A Spark engine's schedule (v0.6, 5.7): up to 8 stops, each at a station. */
  schedule: z.strictObject({
    seq,
    cart: cartId,
    stops: z
      .array(
        z.strictObject({
          ...cell,
          wait: z.enum(WAITS),
          n: z.number().int().min(0).max(balance.rails.waitMost).optional(),
        }),
      )
      .max(balance.rails.stops),
  }),
  /**
   * Saves the box between two corners, `height` layers up from the first, as a
   * blueprint (v0.6, 6.7). The corners are cells, so a turned view turns them.
   */
  blueprintSave: z.strictObject({
    seq,
    from: z.strictObject(cell),
    to: z.strictObject(cell),
    height: z.number().int().min(1).max(balance.blueprints.size[2]),
    name: z.string().min(1).max(64),
  }),
  /**
   * Places a blueprint by its code as a ghost on home, its bottom's middle at
   * the cell and turned clockwise by quarters (`rotation`, as a structure's).
   */
  blueprintPlace: z.strictObject({
    seq,
    ...cell,
    code: z.string().min(1).max(16),
    rotation: z.number().int().min(0).max(3),
  }),
  /** Takes a ghost away. */
  blueprintRemove: z.strictObject({ seq, id: z.number().int().min(1) }),
  /** Takes a blueprint off the character's own list. */
  blueprintForget: z.strictObject({ seq, code: BlueprintCodeSchema }),
  /** Names a station (5.7). */
  stationName: z.strictObject({ seq, ...cell, name: z.string().max(64) }),
  /** The Helm (v0.5, 6.6): sail the home island to a neighboring region. */
  setHeading: z.strictObject({ seq, ...cell, region: SkyRegionIdSchema }),
  /** Look at the Helm (D-192): the host answers with home's sail area. */
  helm: z.strictObject({ seq, ...cell }),
  /**
   * The Eddy (v0.5, 5.10): start a run at a depth, standing in the whirl
   * stone's circle (or join one gathering), or pick an offered boon.
   */
  eddy: z.discriminatedUnion("op", [
    z.strictObject({ seq, op: z.literal("start"), depth: z.number().int().min(1).max(5) }),
    z.strictObject({ seq, op: z.literal("boon"), boon: boonId }),
  ]),
  /** Takes the pet chosen from the pet basket in `slot`, once (v0.4, call 24). */
  petAdopt: z.strictObject({ seq, slot, pet: PetIdSchema }),
  /** Gives a villager the tool their job's level 4 asks for (v0.8, call 35). */
  jobGive: z.strictObject({ seq, villager: VillagerIdSchema, slot }),
  /** Sets the kind a district banner plants, or none (v0.8, 5.8). */
  banner: z.strictObject({ seq, ...CellSchema.shape, kind: z.enum(DISTRICT_KINDS).nullable() }),
  /** Names the kind of workshop a sign stands for, or none (v0.8, 5.7). */
  workshopSign: z.strictObject({
    seq,
    ...CellSchema.shape,
    kind: z.enum(WORKSHOP_KINDS).nullable(),
  }),
  /** Gives a heart at the Font in this cell, with the Thorn Charm in hand (v0.9, 5.2). */
  thorn: z.strictObject({ seq, ...CellSchema.shape }),
  /** A Master Stone begins its rite, or ends it (v0.9, 5.2). */
  rite: z.strictObject({ seq, ...CellSchema.shape, start: z.boolean() }),
  /** A body and a core from the bag set on a golem bench in reach (v0.9, 5.5). */
  golemBuild: z.strictObject({
    seq,
    ...CellSchema.shape,
    body: z.number().int().min(0).max(63),
    core: z.number().int().min(0).max(63),
  }),
  /** A golem's field flags and the chests it takes from and puts into (5.5). */
  golemSet: z.strictObject({
    seq,
    golem: id,
    flags: z.array(CellSchema).max(8),
    take: z.array(CellSchema).max(8),
    put: z.array(CellSchema).max(8),
    /** A craft golem's recipe; null takes it away (D-363). */
    recipe: id.nullable().optional(),
    /** A program card from this bag slot; null gives its card back. */
    card: z.number().int().min(0).max(63).nullable().optional(),
  }),
  /** Writes a program card in the bag at a Scribe's Table in reach (call 37, D-363). */
  programWrite: z.strictObject({
    seq,
    ...CellSchema.shape,
    slot: z.number().int().min(0).max(63),
    steps: z.array(ProgramStepSchema).min(1).max(6),
  }),
  /** A golem's body, core and load back into the bag, from beside its bench (5.5). */
  golemRecall: z.strictObject({ seq, golem: id }),
  /**
   * A familiar set beside us (or put away with null) at a Calling Stone at the
   * cell, or its trick, at the cell aimed at (v0.9, 5.5, D-364).
   */
  familiar: z.strictObject({
    seq,
    ...CellSchema.shape,
    op: z.enum(["set", "trick"]),
    familiar: z.string().startsWith("familiar.").max(64).nullable().optional(),
  }),
  /**
   * A constellation traced, as the pairs of its stars joined: with the Looking
   * Glass carried, or at an observatory's telescope at the cell (v0.9, 5.3).
   */
  trace: z.strictObject({
    seq,
    constellation: ConstellationIdSchema,
    pairs: z
      .array(z.tuple([z.number().int().min(0).max(63), z.number().int().min(0).max(63)]))
      .max(32),
    x: CellSchema.shape.x.optional(),
    y: CellSchema.shape.y.optional(),
    z: CellSchema.shape.z.optional(),
    /** A boss traced against: the constellation it opened (the Fallen Star, v0.9, 5.8). */
    creature: z.number().int().min(0).optional(),
  }),
  /** Attuned at an attunement altar to a bright constellation traced (v0.9, 5.3). */
  attune: z.strictObject({ seq, ...CellSchema.shape, constellation: ConstellationIdSchema }),
  /** Sets a spell turret's timer in seconds, 0 for its signal alone (v0.9, 5.4). */
  turretSet: z.strictObject({ seq, ...CellSchema.shape, every: z.number().int().min(0).max(60) }),
  /** At a Scribe's Table: keep a spell, forget one, or inscribe one on a holder in the bag (v0.9, 5.4). */
  spell: z.discriminatedUnion("op", [
    z.strictObject({
      seq,
      ...CellSchema.shape,
      op: z.literal("keep"),
      index: z.number().int().min(0).max(15),
      spell: SpellSchema,
    }),
    z.strictObject({
      seq,
      ...CellSchema.shape,
      op: z.literal("forget"),
      index: z.number().int().min(0).max(15),
    }),
    z.strictObject({
      seq,
      ...CellSchema.shape,
      op: z.literal("inscribe"),
      index: z.number().int().min(0).max(15),
      slot: z.number().int().min(0).max(63),
    }),
  ]),
  /** A perk of the web taken (v0.9, 5.3). */
  perk: z.strictObject({ seq, perk: z.string().min(1).max(64) }),
  /** A crystal from the bag cut at a grindstone, or merged with another at the starlight altar (v0.9, 5.3). */
  crystal: z.strictObject({
    seq,
    ...CellSchema.shape,
    op: z.enum(["cut", "merge", "attune"]),
    slot: z.number().int().min(0).max(63),
    other: z.number().int().min(0).max(63).optional(),
    constellation: z.string().startsWith("constellation.").max(48).optional(),
  }),
  /** A charm into the pouch or out, on or off, or used at a cell (v0.9, 5.2). */
  charm: z.strictObject({
    seq,
    op: z.enum(["put", "take", "on", "off", "use"]),
    slot: z.number().int().min(0).max(7),
    from: z.number().int().min(0).max(63).optional(),
    x: CellSchema.shape.x.optional(),
    y: CellSchema.shape.y.optional(),
    z: CellSchema.shape.z.optional(),
  }),
  /** Names a recipe mastered at three stars; an empty name clears it (v0.8, 5.6). */
  signature: z.strictObject({
    seq,
    recipe: CookRecipeIdSchema,
    name: z.string().max(balance.cooking.signatureChars * 2),
  }),
  /**
   * At a Research Desk (v0.7, 6.5): an entry's puzzle asked for, solved with
   * placements, or copied into a Shared Note with `note`.
   */
  research: z.strictObject({
    seq,
    ...cell,
    entry: ResearchIdSchema,
    placements: z.array(HexPlacementSchema).max(37).optional(),
    note: z.literal(true).optional(),
  }),
  /** Takes up a calling at the Calling Stone in a cell (v0.7, 6.1). */
  calling: z.strictObject({ seq, ...cell, calling: CallingIdSchema }),
  /**
   * At an Enchanting Lectern (v0.7, 6.7): with no offer, asks for its
   * `lectern` offers; with one, takes that offer for the item resting on it.
   */
  enchant: z.strictObject({
    seq,
    ...cell,
    offer: z.number().int().min(0).max(7).optional(),
    /** A bag slot holding an enchanted page, put on the item resting there (D-267). */
    page: slot.optional(),
  }),
  /** Sets a gem from the bag (`slot`) into a free socket of gear worn or carried (v0.7, 6.7). */
  socket: z.strictObject({ seq, slot, at: EquipSlotSchema }),
  /** Uses the active calling's capstone, at a cell for overdrive and raise (v0.7, 6.1). */
  capstone: z.strictObject({ seq, at: CellSchema.optional() }),
  /** A name for the pet. The host cleans, cuts and filters it. */
  petName: z.strictObject({ seq, name: z.string().max(64) }),
  /** Opens the pup's bag like a chest (5.9). */
  petOpen: z.strictObject({ seq }),
  /** Places a community project's site with its origin on the ground cell aimed at (5.6). */
  projectPlace: z.strictObject({
    seq,
    project: ProjectIdSchema,
    ...cell,
    rotation: z.number().int().min(0).max(3),
  }),
  /**
   * Dev tools (D-086), honored only on a world whose server allows them:
   * a stage preset, things for the bag, the hour, the weather, Pels.
   */
  dev: z.discriminatedUnion("do", [
    z.strictObject({ seq, do: z.literal("kit"), kit: z.string().min(1).max(32) }),
    z.strictObject({
      seq,
      do: z.literal("give"),
      item: ItemIdSchema,
      count: z.number().int().min(1).max(999),
    }),
    z.strictObject({ seq, do: z.literal("hour"), hour: z.number().int().min(6).max(25) }),
    z.strictObject({ seq, do: z.literal("weather"), weather: WeatherIdSchema }),
    z.strictObject({ seq, do: z.literal("pels"), pels: z.number().int().min(1).max(100_000) }),
    /** A creature where the player stands, a step ahead, or at a spot (v0.4, for trying combat). */
    z.strictObject({
      seq,
      do: z.literal("creature"),
      creature: CreatureIdSchema,
      x: coord.optional(),
      y: coord.optional(),
    }),
  ]),
} as const;

export type ClientMessageType = keyof typeof clientMessages;

/** Token buckets a player's messages are counted against (7.1). */
export type RateClass = "move" | "action" | "chunks" | "chat" | "minigame" | "build";

export const RATE_CLASS: Record<ClientMessageType, RateClass> = {
  ping: "action",
  input: "move",
  requestChunks: "chunks",
  selectSlot: "action",
  breakStart: "action",
  breakCancel: "action",
  place: "action",
  swap: "action",
  buildLine: "build",
  undoPlace: "action",
  interact: "action",
  containerClose: "action",
  stash: "action",
  craft: "action",
  repair: "action",
  toolBuild: "action",
  toolModify: "action",
  moveItem: "action",
  machineMove: "action",
  dropItem: "action",
  setAppearance: "action",
  chat: "chat",
  claimQuest: "action",
  pinQuest: "action",
  wire: "action",
  bind: "action",
  sides: "action",
  ductPriority: "action",
  crafterSet: "action",
  signalSet: "action",
  probe: "action",
  card: "action",
  filter: "action",
  claimAll: "action",
  pinQuests: "action",
  pin: "action",
  plotLook: "action",
  plotRaise: "action",
  sleepVote: "action",
  cook: "action",
  kitchenCook: "action",
  cast: "action",
  fishInput: "minigame",
  reelCancel: "action",
  minigameInput: "minigame",
  minigameSkip: "action",
  sellTo: "action",
  claimChain: "action",
  playScene: "action",
  setEasy: "action",
  setBindings: "action",
  setCombatMode: "action",
  draw: "action",
  equip: "action",
  companionInvite: "action",
  setAssist: "action",
  licenseBuy: "action",
  kitPlace: "action",
  projectPlace: "action",
  service: "action",
  ritual: "action",
  jobAssign: "action",
  signWrite: "action",
  signClear: "action",
  setFilter: "action",
  draughts: "action",
  wardrobe: "action",
  cart: "action",
  schedule: "action",
  blueprintSave: "action",
  blueprintPlace: "action",
  blueprintRemove: "action",
  blueprintForget: "action",
  stationName: "action",
  boat: "action",
  setHeading: "action",
  helm: "action",
  eddy: "action",
  petAdopt: "action",
  signature: "action",
  thorn: "action",
  charm: "action",
  rite: "action",
  golemBuild: "action",
  golemSet: "action",
  programWrite: "action",
  golemRecall: "action",
  familiar: "action",
  trace: "action",
  attune: "action",
  spell: "action",
  turretSet: "action",
  perk: "action",
  crystal: "action",
  jobGive: "action",
  banner: "action",
  workshopSign: "action",
  calling: "action",
  enchant: "action",
  socket: "action",
  research: "action",
  capstone: "action",
  petName: "action",
  petOpen: "action",
  dev: "action",
};

// Server to client (7.2)

const tileEntityChange = z.union([
  PublicTileEntitySchema,
  z.strictObject({ ...cell, removed: z.literal(true) }),
]);

/** Small things the client shows or reacts to, that are not world state. */
export const GameEventSchema = z.discriminatedUnion("kind", [
  /** A line to show briefly. `text` is a key in the strings table. */
  z.strictObject({ kind: z.literal("toast"), data: z.strictObject({ text: z.string().min(1) }) }),
  z.strictObject({
    kind: z.literal("petFound"),
    data: z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) }),
  }),
  z.strictObject({
    kind: z.literal("pickup"),
    data: z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) }),
  }),
  /** The player's own activity began, or ended (null). */
  z.strictObject({
    kind: z.literal("activity"),
    data: z.strictObject({ activity: ActivitySchema.nullable() }),
  }),
  z.strictObject({ kind: z.literal("respawn"), data: z.strictObject({}) }),
  /** Saving has been failing for a while (`ok: false`), or works again (`ok: true`). */
  z.strictObject({
    kind: z.literal("saveTrouble"),
    data: z.strictObject({ ok: z.boolean() }),
  }),
  /** The Azalea bud left a gift (D-045). The cell is the bud's, for the sparkle. */
  z.strictObject({
    kind: z.literal("gift"),
    data: z.strictObject({ item: ItemIdSchema, ...cell }),
  }),
  /** One of the player's own skills reached a new level. */
  z.strictObject({
    kind: z.literal("levelUp"),
    data: z.strictObject({ skill: SkillIdSchema, level: SkillStateSchema.shape.level }),
  }),
  /** The world completed a quest. */
  z.strictObject({
    kind: z.literal("questDone"),
    data: z.strictObject({ questId: QuestIdSchema }),
  }),
  /** What the island did while it was empty, to whoever comes back first. */
  z.strictObject({ kind: z.literal("away"), data: z.strictObject({ summary: AwaySummarySchema }) }),
  /** A new day began. */
  z.strictObject({
    kind: z.literal("morning"),
    data: z.strictObject({
      day: ClockSchema.shape.day,
      season: SeasonIdSchema,
      weather: WeatherIdSchema,
    }),
  }),
  /** The vote on sleeping through the night: open with seconds left, or over at 0. */
  z.strictObject({
    kind: z.literal("sleepVote"),
    data: z.strictObject({
      secondsLeft: z.number().int().min(0),
      /** Profile ids of whoever is in bed. */
      sleepers: z.array(id),
    }),
  }),
  z.strictObject({ kind: z.literal("nightSkipped"), data: z.strictObject({}) }),
  /** A mystery pod opened here: what it did, for the show. */
  z.strictObject({
    kind: z.literal("pod"),
    data: z.strictObject({ outcome: PodOutcomeIdSchema, x: z.number(), y: z.number() }),
  }),
  /** A drop nobody took went into the lost and found basket (D-058). */
  z.strictObject({
    kind: z.literal("lostAndFound"),
    data: z.strictObject({ item: ItemIdSchema, count: z.number().int().min(1) }),
  }),
  /** A villager moved in. */
  z.strictObject({
    kind: z.literal("arrived"),
    data: z.strictObject({ villager: VillagerIdSchema }),
  }),
  /** A villager took a shortcut: a small puff where they appear. */
  z.strictObject({
    kind: z.literal("puff"),
    data: z.strictObject({ villager: VillagerIdSchema, x: z.number(), y: z.number() }),
  }),
  /** The Blooming ritual began at the Azalea, and ends with `bloom` after `seconds`. */
  z.strictObject({
    kind: z.literal("ritual"),
    data: z.strictObject({ ...cell, seconds: z.number().positive() }),
  }),
  /**
   * An infusion wobbled (v0.7, 5.6, D-256), to the altar's zone: harmless
   * sparks, two pedestals swapped, a hat lifted, a daisy or a little longer.
   */
  z.strictObject({
    kind: z.literal("wobble"),
    data: z.strictObject({
      ...cell,
      kind: z.enum(["sparks", "swap", "hat", "flower", "longer"]),
    }),
  }),
  /** Crop sticks sprouted a child, crossed into a new species or not (v0.8, 6.1). */
  z.strictObject({
    kind: z.literal("bred"),
    data: z.strictObject({ ...cell, species: z.string().min(1), crossed: z.boolean() }),
  }),
  /** A queen's life ended in an apiary and left her offspring (v0.8, 6.2). */
  z.strictObject({
    kind: z.literal("hive"),
    data: z.strictObject({ ...cell, done: z.boolean() }),
  }),
  /** The Blooming: the Azalea opened a petal. */
  z.strictObject({
    kind: z.literal("bloom"),
    data: z.strictObject({ index: z.number().int().min(1).max(5) }),
  }),
  /** A Canopy bud opened at the Azalea (v0.7, 6.10): how many buds it has now. */
  z.strictObject({
    kind: z.literal("bud"),
    data: z.strictObject({ count: z.number().int().min(1).max(12) }),
  }),
  /** A claim of every reward took `quests`; `waiting` did not fit in the bag (issue 174). */
  z.strictObject({
    kind: z.literal("claimed"),
    data: z.strictObject({
      quests: z.number().int().min(1),
      waiting: z.number().int().min(0),
    }),
  }),
  /** The food journal gave the player more hearts (v0.3, 6.1). */
  z.strictObject({
    kind: z.literal("varietyHeart"),
    data: z.strictObject({ hearts: z.number().int().min(1) }),
  }),
  /** A Foundry stood whole, or came apart (6.2). */
  z.strictObject({
    kind: z.literal("formed"),
    data: z.strictObject({ ...cell, formed: z.boolean() }),
  }),
  /** A tool in the player's bag reached a new level (6.3). */
  z.strictObject({
    kind: z.literal("toolLevel"),
    data: z.strictObject({ slot, level: z.number().int().min(2) }),
  }),
  /** A harvest came with a mutation (v0.3, 6.5). */
  z.strictObject({
    kind: z.literal("mutation"),
    data: z.strictObject({ item: ItemIdSchema, mutation: MutationIdSchema }),
  }),
  /** A dish went into the player's food journal for the first time (6.1). */
  z.strictObject({ kind: z.literal("journal"), data: z.strictObject({ dish: ItemIdSchema }) }),
  /** The player rang a cafe's bell: its rating and menu (v0.4, 5.7). */
  z.strictObject({
    kind: z.literal("cafeOpened"),
    data: z.strictObject({
      rating: z.number().int().min(1).max(5),
      menu: z.array(ItemIdSchema).max(balance.cafe.menuMax),
    }),
  }),
  /** The player served a guest at the cafe: what it paid, and the tip. */
  z.strictObject({
    kind: z.literal("served"),
    data: z.strictObject({
      villager: VillagerIdSchema,
      pels: z.number().int().min(0),
      tip: z.number().int().min(0),
    }),
  }),
  /** The player sat down at a feast and took its buff (v0.4, 5.7). */
  z.strictObject({
    kind: z.literal("feast"),
    data: z.strictObject({ dishes: z.array(ItemIdSchema).max(8) }),
  }),
  /** The player cooked a dish, and whether it was new to their cookbook (6.7). */
  z.strictObject({
    kind: z.literal("dish"),
    data: z.strictObject({ dish: ItemIdSchema, discovered: z.boolean() }),
  }),
  /** What the crates paid this character at 6:00, or while they were away (6.9). */
  z.strictObject({
    kind: z.literal("payout"),
    data: z.strictObject({
      pels: z.number().int().min(0),
      lines: z.array(
        z.strictObject({
          item: ItemIdSchema,
          count: z.number().int().min(1),
          pels: z.number().int().min(0),
        }),
      ),
      away: z.boolean(),
    }),
  }),
  /** A build mode stroke was placed: how many, and the cells skipped with why (6.12). */
  z.strictObject({
    kind: z.literal("built"),
    data: z.strictObject({
      placed: z.number().int().min(1),
      skipped: z.array(z.strictObject({ ...cell, reason: RejectReasonSchema })),
    }),
  }),
]);

/** What a home lacks, as a villager says it (6.11). */
export const RoomProblemSchema = z.enum([
  "open",
  "too_small",
  "no_door",
  "no_roof",
  "no_light",
  "no_comfort",
]);
export type RoomProblem = z.infer<typeof RoomProblemSchema>;
export type GameEventMessage = z.infer<typeof GameEventSchema>;

/** A machine as the players who have it open see it. */
export const MachineViewSchema = z.strictObject({
  ...cell,
  in: slots,
  out: slots,
  tank: tankState.optional(),
  /** What it is making, and the tick that is done. Left out while it rests. */
  recipe: RecipeIdSchema.optional(),
  doneAtTick: tick.optional(),
  /** A Foundry: its metals oldest first, its magma and what melts now (6.2). */
  foundry: z
    .strictObject({
      formed: z.boolean(),
      tank: z.array(z.strictObject({ fluid: FluidIdSchema, mb })),
      capacityMb: mb,
      magmaMb: mb,
      magmaCapacityMb: mb,
      melting: z.array(ItemStackSchema),
    })
    .optional(),
});
export type MachineView = z.infer<typeof MachineViewSchema>;

/** Hearts as a character sees them (D-087). */
export const VitalsSchema = z.strictObject({
  /** Health points, `balance.character.hpPerHeart` a heart. */
  health: z.number().int().min(0),
  maxHearts: z.number().int().min(1),
});
export type Vitals = z.infer<typeof VitalsSchema>;

/** One character's friendship with a villager (v0.4, 5.2). */
const FriendshipSchema = z.strictObject({
  points: z.number().int().min(0),
  talkedDay: z.number().int().min(0),
  giftWeek: z.number().int().min(-1),
  gifts: z.number().int().min(0),
  scenes: z.array(SceneIdSchema),
});

/** One of the day's favors (5.4). */
export const DailyRequestSchema = z.strictObject({
  villager: VillagerIdSchema,
  kind: z.enum(REQUEST_KINDS),
  ref: ItemRefSchema,
  count: z.number().int().min(1),
  /** Who handed it over, or null while it is open. */
  doneBy: id.nullable(),
});
export type DailyRequest = z.infer<typeof DailyRequestSchema>;

/** A dungeon's progress as its players see it (6.9). */
export const DungeonViewSchema = z.strictObject({
  zoneId: id,
  dungeon: DungeonIdSchema,
  /** Small keys held, by floor id. */
  keys: z.record(z.string().min(1).max(32), z.number().int().min(0)),
  keeperKey: z.boolean(),
  /** Rooms cleared of creatures, for the map. */
  cleared: z.array(RoomIdSchema),
  /** Rooms whose puzzle is solved. */
  solved: z.array(RoomIdSchema),
  /** Mural fragments found, 1 to 5. */
  murals: z.array(z.number().int().min(1).max(5)),
  /** Bosses soothed: a Keeper among them stays calm in her room, to be visited (row 7c). */
  soothed: z.array(CreatureIdSchema),
  /** Rooms anyone has walked into: explored on the map (issue #180). */
  visited: z.array(RoomIdSchema),
  /** The dungeon's map was found, by anyone: the whole layout shows for the group (issue #180). */
  mapFound: z.boolean(),
});
export type DungeonView = z.infer<typeof DungeonViewSchema>;

export const serverMessages = {
  welcome: z.strictObject({
    protocolVersion: z.number().int().min(1),
    sessionId: id,
    profileId: id,
    worldId: id,
    zoneId: id,
    bounds: ZoneBoundsSchema,
    tick,
    /** The dev presets, when this world's server allows dev tools (D-086). */
    devTools: z
      .strictObject({
        kits: z
          .array(z.strictObject({ id: z.string().min(1).max(32), label: z.string().max(64) }))
          .max(64),
      })
      .nullable(),
    character: z.strictObject({
      inventory: slots.min(INVENTORY_SLOTS).max(MAX_INVENTORY_SLOTS),
      /** Weapon slots, three of them, open or not (D-071). */
      weapons: slots.length(3),
      accessories: slots.max(4),
      /** Armor worn: hat, top and boots (v0.7, 5.8). */
      armor: slots.length(balance.armor.slots),
      selected: hotbarSlot,
      appearance: AppearanceSchema,
      activity: ActivitySchema.nullable(),
      ...VitalsSchema.shape,
      /** The wallet (D-080). */
      pels: z.number().int().min(0),
      /** Every distinct dish eaten, in order. */
      journal: z.array(ItemIdSchema),
      /** Dishes cooked so far, named and plain, in the order they were found (6.7). */
      cookbook: z.array(ItemIdSchema),
      backpack: z.boolean(),
      /** The worn backpack's upgrade cards (v0.6, call 45). */
      backpackCards: slots.max(4),
      /** The biggest of each fish caught, in centimeters (6.8). */
      catches: z.record(FishIdSchema, z.number().int().min(0)),
      /** Remapped keys and buttons (12). Empty when nothing is remapped. */
      bindings: InputBindingsSchema,
      /** Auto-attack or aim by hand (v0.5, D-151). */
      combatMode: z.enum(["auto", "manual"]),
      /** Friendship with each villager met (v0.4, 5.2). */
      friendship: z.record(VillagerIdSchema, FriendshipSchema),
      /** Steps of each villager's story claimed (5.3). */
      chains: z.record(VillagerIdSchema, z.number().int().min(0)),
    }),
    /** Today's requests (5.4). */
    requests: z.array(DailyRequestSchema).max(8),
    /** The character's Merit, milestones and licenses (v0.4, 5.5). */
    merit: MeritSchema,
    /** The character's own locker (3.1). */
    locker: slots.max(balance.home.lockerSlots),
    /** The character's pet and the pup's bag (v0.4, call 24), or null. */
    pet: PetSchema.nullable(),
    /** The character's callings (v0.7, 5.1). */
    callings: CallingsSchema,
    /** The character's research (v0.7, 5.6). */
    research: ResearchSchema,
    /** The character's cooking mastery (v0.8, 5.6). */
    mastery: MasterySchema,
    /** Home's districts (v0.8, 5.8). */
    districts: z.array(DistrictSchema).max(64),
    /** The community projects placed so far (5.6). */
    projects: ProjectsSchema,
    /** The villagers' jobs (6.7). */
    jobs: z.array(VillagerJobSchema).max(32),
    /** The orders on the notice board (5.4). */
    orders: z.array(OrderSchema).max(balance.orders.max),
    /** The world's pins and this character's own (v0.6, call 44). */
    pins: PinsSchema,
    /** Today's festival, the island rating and the caravan docked (5.4, 5.14, 6.14). */
    festival: FestivalViewSchema.nullable(),
    rating: IslandRatingSchema,
    caravan: CaravanViewSchema.nullable(),
    /** The sky: home's region, islands found, drifting islands (v0.5, 7.3). */
    sky: SkyViewSchema,
    /** The voyage this character is on, if they joined in the sky. */
    voyage: VoyageViewSchema.nullable(),
    /** The Eddy run this character is in, if they joined in one (5.10). */
    eddy: EddyViewSchema.nullable(),
    /** The most recent lines, oldest first. */
    chat: z.array(ChatLineSchema).max(balance.chat.historyOnJoin),
    /** Unlock flags the world has set. */
    flags: z.array(z.string().min(1)),
    /** The Almanac: what the world has done, and what this character has claimed and pinned. */
    quests: z.strictObject({
      done: questIds,
      claimed: questIds,
      pins,
      progress: questProgress,
    }),
    /** This character's skills. One that is missing is at level 1. */
    skills: z.record(SkillIdSchema, SkillStateSchema),
    modifiers: z.array(HeldModifierSchema),
    clock: ClockSchema,
    weather: WeatherSchema,
    /** Petals the Azalea has opened. The plot cap follows it. */
    blooms: z.number().int().min(0).max(5),
    /** Canopy buds opened (v0.7, 6.10). The plot cap and the Azalea's look follow it too. */
    buds: z.number().int().min(0).max(12),
    /** Assist mode, a world setting (6.8). */
    assist: z.boolean(),
    /** The profanity filter (v0.4, call 26), and whether this player may turn it. */
    filter: z.boolean(),
    owner: z.boolean(),
    /** The plots the players have raised, and what each came with. The starter island is not one. */
    plots: z.array(
      z.strictObject({ px: plotIndex, py: plotIndex, feature: PlotFeatureIdSchema.optional() }),
    ),
    /** Set when the island was left alone for a while before this join. */
    away: AwaySummarySchema.optional(),
  }),
  /**
   * The player went through a gangplank or another link into another zone
   * (v0.4, 3.2): the chunks of the old one are dropped, and the client asks
   * for the new one's as it did after the welcome.
   */
  zone: z.strictObject({ zoneId: id, bounds: ZoneBoundsSchema }),
  /**
   * A zone grew (the second Blooming makes home 72 by 72, call 35), to
   * everyone. Plots keep their ground and move in the grid by `shift`.
   */
  zoneGrew: z.strictObject({
    zoneId: id,
    bounds: ZoneBoundsSchema,
    shift: z.tuple([z.number().int(), z.number().int()]),
  }),
  // Combat (v0.4, 7.2), to everyone in the zone where it happens.
  /** A player's weapon (or their companion's) fired from where it stands toward a spot, for its look. */
  fired: z.strictObject({
    profileId: id,
    /** The companion who fired, or null for the player. */
    villager: VillagerIdSchema.nullable(),
    weapon: WeaponIdSchema,
    attack: z.number().int().min(0).max(7),
    x: coord,
    y: coord,
    tx: coord,
    ty: coord,
  }),
  /** Health lost (or healed) by a creature or a player. A shield's block is 0. */
  hit: z.strictObject({
    target: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("creature"), id: creatureKey }),
      z.strictObject({ kind: z.literal("player"), profileId: id }),
      z.strictObject({ kind: z.literal("companion"), villager: VillagerIdSchema }),
    ]),
    amount: z.number().int().min(0),
    crit: z.boolean(),
    heal: z.boolean(),
    x: coord,
    y: coord,
    /** Where what hit stands, for a summon that shoots (issue #242). */
    from: z.strictObject({ x: coord, y: coord }).optional(),
    /** The weapon and attack that landed it, for its look (D-337). */
    weapon: WeaponIdSchema.optional(),
    attack: z.number().int().min(0).max(7).optional(),
  }),
  /** A creature winds up: where it will land, how wide, and the tick it lands on. */
  telegraph: z.strictObject({
    creature: creatureKey,
    attack: z.string().min(1).max(16),
    x: coord,
    y: coord,
    radius: z.number().min(0).max(16),
    landsAtTick: tick,
  }),
  /** A creature at 0 health calms and goes (D-107). */
  soothed: z.strictObject({ creature: creatureKey, def: CreatureIdSchema, x: coord, y: coord }),
  /** Gone down, waking in `seconds` unless a friend comes (#184). */
  down: z.strictObject({ profileId: id, seconds: z.number().int().min(1).max(600) }),
  /** Back up: by a friend, or `by` null when they woke at the entrance. */
  revived: z.strictObject({ profileId: id, by: id.nullable() }),
  /** A creature sits dizzy until a tick (a yawn met, the end of a roll). */
  dizzy: z.strictObject({ creature: creatureKey, untilTick: tick }),
  /**
   * Told to its player: a companion came along, or went home (`villager`
   * null), worn out when `worn` (call 40). Everyone sees them as a villager.
   */
  companion: z.strictObject({
    villager: VillagerIdSchema.nullable(),
    worn: z.boolean(),
  }),
  /** Assist mode was turned on or off, to everyone (6.8). */
  assist: z.strictObject({ on: z.boolean() }),
  /** The profanity filter was turned on or off (call 26). */
  filter: z.strictObject({ on: z.boolean() }),
  /** A player's look changed at a mirror (call 27). */
  appearance: z.strictObject({ profileId: id, appearance: AppearanceSchema }),
  /**
   * What the group has done in the dungeon a player is in (6.9): sent when
   * they come into it and to everyone there when it changes. Keys are the
   * group's, per floor.
   */
  dungeon: DungeonViewSchema,
  /** Something done in a dungeon, to everyone in it, for its sound and its note (6.9). */
  dungeonEvent: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("roomCleared"), room: RoomIdSchema }),
    z.strictObject({ kind: z.literal("unlocked"), ...cell, by: id }),
    z.strictObject({
      kind: z.literal("chestOpened"),
      ...cell,
      by: id,
      items: z.array(ItemStackSchema).max(16),
      key: z.enum(["small", "keeper"]).nullable(),
    }),
    z.strictObject({ kind: z.literal("rested"), ...cell, profileId: id }),
    z.strictObject({ kind: z.literal("mural"), fragment: z.number().int().min(1).max(5) }),
    z.strictObject({ kind: z.literal("shortcutOpened"), pair: z.string().min(1).max(32) }),
    z.strictObject({ kind: z.literal("puzzleSolved"), room: RoomIdSchema }),
    /** A wind vent blew a player over a gap, to here. */
    z.strictObject({ kind: z.literal("carried"), profileId: id, x: coord, y: coord }),
    /** A soothed boss gave a player what it held (the dungeon item, the Keystone Seed). */
    z.strictObject({
      kind: z.literal("gave"),
      profileId: id,
      creature: CreatureIdSchema,
      items: z.array(ItemStackSchema).max(16),
    }),
    /** A trial totem brought out a wave, from 0. */
    z.strictObject({
      kind: z.literal("trialWave"),
      room: RoomIdSchema,
      wave: z.number().int().min(0).max(16),
    }),
    /** A champion gave a player its rare drop, the first time they soothed it (v0.5, 5.6). */
    z.strictObject({ kind: z.literal("champion"), profileId: id, creature: CreatureIdSchema }),
    /** A trapped villager was freed (D-152); they come home at the next 6:00. */
    z.strictObject({ kind: z.literal("freed"), villager: VillagerIdSchema }),
    /** A treasure map marked its island's chest, or a buried chest was dug up (D-186). */
    z.strictObject({
      kind: z.literal("treasure"),
      profileId: id,
      what: z.enum(["marked", "dug"]),
    }),
  ]),
  /** A dungeon island drifted in and docked at the home island's edge, to everyone (6.9). */
  docked: z.strictObject({ dungeon: DungeonIdSchema, zoneId: id }),
  /**
   * A seed from a sling flew from a player to where it stopped, and what it
   * did there (5.12), to everyone in the zone.
   */
  slung: z.strictObject({
    profileId: id,
    /** A seed from the sling, the Ember Lantern's flame (D-142), a phial of an aspect (v0.7, 5.10), or a puff of the Bellows (v0.8, 5.15). */
    tool: z.enum(["sling", "lantern", "phial", "bellows", "lens"]),
    aspect: AspectIdSchema.optional(),
    /** What a puff of the Bellows carried: a species' pollen, or smoke. */
    load: z.union([SpeciesIdSchema, z.literal("smoke")]).optional(),
    x: coord,
    y: coord,
    tx: coord,
    ty: coord,
    hit: z
      .enum([
        "bell",
        "socket",
        "pod",
        "vent",
        "unplug",
        "gate",
        "creature",
        "planted",
        "fruit",
        "brazier",
        "moss",
        "bramble",
        "cap",
        "pillar",
        "powered",
        "pylon",
        "stunned",
        "machine",
        "lock",
        "strand",
        "cracked",
        "grew",
        "watered",
        "lamp",
        "pollen",
        "smoke",
        "star",
        "mirror",
        "lightwell",
      ])
      .nullable(),
  }),
  chunk: z.strictObject({
    zoneId: id,
    cx: chunkX,
    cy: chunkY,
    /** The chunk in the sim's chunk format. Zero bytes for a chunk with nothing in it. */
    bytes: z.instanceof(Uint8Array),
    tileEntities: z.array(PublicTileEntitySchema),
  }),
  /** Every block that changed in one tick. */
  blockDelta: z.strictObject({
    zoneId: id,
    changes: z.array(z.strictObject({ ...cell, block: BlockRefSchema.nullable() })).min(1),
  }),
  /** Every tile entity that changed in one tick. */
  tileEntityDelta: z.strictObject({ zoneId: id, changes: z.array(tileEntityChange).min(1) }),
  inventoryDelta: z.strictObject({
    container: z.union([
      z.literal("inv"),
      z.literal("weapon"),
      z.literal("accessory"),
      // Armor worn (v0.7, 5.8).
      z.literal("armor"),
      // The worn backpack's cards (v0.6, call 45).
      z.literal("card"),
      CellSchema,
    ]),
    slots: z
      .array(
        z.strictObject({
          slot: z.number().int().min(0),
          stack: ItemStackSchema.nullable(),
        }),
      )
      .min(1),
  }),
  containerOpen: z.strictObject({ ...cell, slots }),
  containerClosed: CellSchema,
  /** Everything about a machine, to whoever has it open: when they open it, and when it changes. */
  machineOpen: MachineViewSchema,
  machineState: MachineViewSchema,
  machineClosed: CellSchema,
  /**
   * Quests the world just completed and open quests whose progress changed,
   * to everyone. `claimed` and `pins` are the whole lists, sent only to the
   * character they belong to when one of them changed.
   */
  questDelta: z.strictObject({
    done: questIds,
    progress: questProgress,
    claimed: questIds.optional(),
    pins: pins.optional(),
  }),
  flagDelta: z.strictObject({ set: z.array(z.string().min(1)).min(1) }),
  /** A villager's answer, to whoever talked: a line, their trades and what is left today, what their home lacks. */
  talk: z.strictObject({
    villager: VillagerIdSchema,
    /** A key in the strings table. */
    line: z.string().min(1),
    /** Each trade with what is left today, its price for this character and the hearts it needs (6.4a). */
    trades: z.array(
      z.strictObject({
        recipeId: RecipeIdSchema,
        left: z.number().int().min(0),
        pels: z.number().int().min(0),
        hearts: z.number().int().min(0).max(10),
      }),
    ),
    missing: z.array(RoomProblemSchema),
    /** How many more things they buy from the world today (5.10). What they buy is in content. */
    buysLeft: z.number().int().min(0),
    /** This character's friendship points with them after the talk (v0.4, 5.2). */
    points: z.number().int().min(0),
    /** How a gift was taken, or a request handed over. */
    gave: z.enum(["loved", "liked", "neutral", "disliked", "request"]).nullable(),
    /** Pels a request paid. */
    paid: z.number().int().min(0),
    /** Their story's open step for this character, how far along, and whether it can be claimed. */
    chain: z
      .strictObject({
        step: ChainStepIdSchema,
        progress: z.array(z.number().min(0)),
        ready: z.boolean(),
      })
      .nullable(),
    /** A heart scene that began with this talk. */
    scene: SceneIdSchema.nullable(),
  }),
  /** This character's friendship with a villager changed (v0.4, 5.2). Private. */
  friendship: z.strictObject({
    villager: VillagerIdSchema,
    points: z.number().int().min(0),
    /** A new heart was reached. */
    heartUp: z.boolean(),
  }),
  /** This character claimed a step of a villager's story. Private. */
  chain: z.strictObject({ villager: VillagerIdSchema, step: z.number().int().min(1) }),
  /** A heart scene began, was seen to its end, or was left. To its one player. */
  scene: z.strictObject({
    villager: VillagerIdSchema,
    scene: SceneIdSchema,
    state: z.enum(["play", "done", "left"]),
  }),
  /** Today's requests, to everyone: drawn at 6:00, or one was done. */
  requests: z.strictObject({ list: z.array(DailyRequestSchema).max(8) }),
  /**
   * A character's Merit, milestones and licenses, to them alone (5.5), with
   * the milestones just reached and the Merit each gave.
   */
  merit: MeritSchema.extend({
    reached: z
      .array(z.strictObject({ milestone: MilestoneIdSchema, merit: z.number().int().min(0) }))
      .max(64),
  }),
  /** The character's own locker, to them alone, when it changes or they open one (3.1). */
  locker: z.strictObject({ slots: slots.max(balance.home.lockerSlots) }),
  /** Our callings, to us alone, when one is chosen or earns, with a rank just reached (v0.7, 6.1). */
  callings: CallingsSchema.extend({
    rankUp: z.strictObject({ calling: CallingIdSchema, rank: z.number().int().min(1) }).nullable(),
  }),
  /** Our research, to us alone, when it changes (v0.7, 5.6). */
  research: ResearchSchema,
  /** Our cooking mastery, to us alone, when a star comes or a name changes (v0.8, 5.6). */
  mastery: MasterySchema,
  /** Our Vitality, to us alone, when it changes (v0.9, 5.2). */
  vitality: VitalitySchema,
  charms: CharmsSchema,
  rites: RitesSchema,
  golems: GolemsSchema,
  /** Our stargazing, to us alone, when it changes (v0.9, 5.3). */
  stars: StarsSchema,
  spells: SpellsSchema,
  /** Home's districts, to everyone, when one forms, levels or goes (v0.8, 5.8). */
  districts: z.strictObject({ list: z.array(DistrictSchema).max(64) }),
  /** An entry's puzzle, made on the host from its seed, with Quill's hint (v0.7, 6.5). */
  researchPuzzle: z.strictObject({
    entry: ResearchIdSchema,
    radius: z.number().int().min(1).max(6),
    ends: z.array(HexPlacementSchema).max(3),
    blocked: z.array(HexSchema).max(37),
    hint: HexPlacementSchema.nullable(),
  }),
  /** Our pet as it now is, to us alone: adopted, named, its bag changed (call 24). */
  pet: z.strictObject({ pet: PetSchema.nullable(), open: z.boolean() }),
  /** The community projects, to everyone, when one is placed, given to or opened (5.6). */
  projects: z.strictObject({ projects: ProjectsSchema, opened: ProjectIdSchema.nullable() }),
  /** The villagers' jobs, to everyone, when one is given, taken away or waits (6.7). */
  jobs: z.strictObject({ list: z.array(VillagerJobSchema).max(32) }),
  /**
   * A service done, to its character, with what it names: seeds, a dish or a
   * fish (5.17), or what is in the chest Pip looked into (D-126).
   */
  service: z.strictObject({
    service: ServiceIdSchema,
    items: z.array(ItemIdSchema).max(32),
  }),
  /** Pins changed (call 44): the world's to everyone, a character's own to them alone. */
  pins: PinsSchema,
  /** A blueprint saved, to whoever saved it, with its code (v0.6, 6.7). */
  blueprint: z.strictObject({ code: BlueprintCodeSchema, name: z.string().min(1).max(64) }),
  /** A character's own blueprints, to them, on joining and when the list changes. */
  blueprints: z.strictObject({
    list: z.array(OwnBlueprintSchema).max(balance.blueprints.perCharacter),
  }),
  /** The world's brew book, to everyone, on joining and when it changes (v0.7, 6.4). */
  brewBook: BrewBookSchema,
  /**
   * Our codex, to us alone, on joining and when an entry opens (v0.8, 5.10):
   * every entry found, the sets this change made whole and the Pels they paid.
   */
  codex: z.strictObject({
    entries: z.array(z.string().max(64)).max(2000),
    sets: z.array(z.string().max(64)).max(200),
    pels: z.number().int().min(0),
  }),
  /** A swing of our bug net, to us alone (v0.8, 5.11): caught, or the bug hopped away. */
  bug: z.strictObject({ bug: z.string().max(64), caught: z.boolean() }),
  /** Everything the museum shows, to everyone, on joining and when it changes (5.10). */
  museum: z.strictObject({
    items: z.array(ItemIdSchema).max(2000),
    /** Museum sets this change made whole. */
    sets: z.array(z.string().max(64)).max(100),
  }),
  /** The world's ghosts, to everyone, on joining and when one or what it needs changes. */
  ghosts: z.strictObject({ list: z.array(GhostViewSchema).max(balance.blueprints.ghosts) }),
  /** The orders on the notice board, to everyone, when one is posted, filled or closed (5.4). */
  orders: z.strictObject({ list: z.array(OrderSchema).max(balance.orders.max) }),
  /** Today's festival, to everyone, when it begins, moves on or ends (6.12). */
  festival: z.strictObject({ festival: FestivalViewSchema.nullable() }),
  /** A festival game judged (5.14): the places, best first. */
  festivalResult: z.strictObject({
    festival: FestivalIdSchema,
    game: z.number().int().min(0),
    places: z.array(FestivalPlaceSchema).max(16),
  }),
  /** The island rating, to everyone, each morning (6.14). */
  rating: IslandRatingSchema,
  /** The caravan docked or left, to everyone (5.4). */
  caravan: z.strictObject({ caravan: CaravanViewSchema.nullable() }),
  /** The sky changed: an island found, a waystone woken, a drift come or gone (v0.5, 7.2). */
  sky: SkyViewSchema,
  /**
   * Whether we sit in a sky-boat at a dock, to us (5.5): where, and whether at
   * its helm, choosing where it goes. Null once we get out or it sets off.
   */
  aboard: z.strictObject({
    at: z.strictObject({ ...cell, helm: z.boolean() }).nullable(),
  }),
  /**
   * Where the compass we carry points (D-247), to us: the middle of the
   * nearest thing on this island we have not found, or null for nothing.
   */
  compass: z.strictObject({
    target: z.strictObject({ x: z.number(), y: z.number() }).nullable(),
  }),
  /**
   * Our familiars (v0.9, 5.5): those bound, the one beside us, whether its
   * trick is ready today, and what a trick just found.
   */
  familiars: z.strictObject({
    bound: z.array(z.string().max(64)).max(32),
    active: z.string().max(64).nullable(),
    trickReady: z.boolean(),
    found: z
      .strictObject({
        trick: z.string().max(32),
        at: z.strictObject({ x: z.number(), y: z.number() }).optional(),
        aspect: z.string().max(64).optional(),
        item: z.string().max(64).optional(),
      })
      .optional(),
  }),
  /** The Helm looked at (D-192): every sail joined to a mast on home, to whoever looked. */
  helm: z.strictObject({ ...cell, sails: z.number().int().nonnegative() }),
  /** What the probe read, to whoever used it (v0.6, 5.5). */
  probed: z.strictObject({
    pieces: z
      .array(
        z.strictObject({
          ...cell,
          def: TileEntityIdSchema,
          value: z.number().int().min(0).max(balance.signals.max),
          inputs: z.array(z.number().int().min(0).max(balance.signals.max).nullable()).max(3),
        }),
      )
      .max(64),
  }),
  /** A voyage set off, to those aboard (6.5). */
  voyage: VoyageViewSchema,
  /**
   * An Eddy run changed, to each player in it (5.10): a wave began or ended,
   * a boon was offered or picked. `run` is null once it is over for us, with
   * the wave it reached and whether all ten were won.
   */
  eddy: z.strictObject({
    run: EddyViewSchema.nullable(),
    ended: z.strictObject({ wave: z.number().int().min(0), cleared: z.boolean() }).optional(),
  }),
  /** The boat sailed through a drift pocket, to those aboard. */
  pocket: z.strictObject({ zoneId: z.string().min(1).max(64), index: z.number().int().min(0) }),
  /** A voyage landed, to those who were aboard: an island found for the first time when `found`. */
  landed: z.strictObject({ to: DestinationSchema, found: z.boolean() }),
  /** A waystone woke or a landmark was first reached, to everyone on the island (5.6). */
  islandNews: z.strictObject({
    kind: z.enum(["waystone", "landmark"]),
    island: IslandIdSchema.nullable(),
    landmark: z.string().min(1).max(64).optional(),
  }),
  /**
   * A shipping crate, to whoever has it open: which slots are theirs, and the
   * stacks of each item the crates sold this morning, for the day's dip (6.9).
   */
  crate: z.strictObject({
    ...cell,
    mine: z.array(z.boolean()),
    sold: z.record(ItemIdSchema, z.number().int().min(1)),
  }),
  /** The features a plot can rise with, to whoever looked. They stay the same until it rises. */
  plotOffer: z.strictObject({
    px: plotIndex,
    py: plotIndex,
    features: z.array(PlotFeatureIdSchema).min(1),
  }),
  /** A plot rose, to everyone. Its blocks follow as normal deltas. */
  plotRaised: z.strictObject({ px: plotIndex, py: plotIndex, feature: PlotFeatureIdSchema }),
  /** One of the player's own skills gained XP. */
  skillDelta: z.strictObject({
    skill: SkillIdSchema,
    ...SkillStateSchema.shape,
    gained: z.number().positive(),
  }),
  /** The player's own hearts, whenever what they show changes. */
  vitalsDelta: VitalsSchema.partial(),
  modifierDelta: z.strictObject({
    added: z.array(HeldModifierSchema),
    removed: z.array(ModifierIdSchema),
  }),
  /**
   * An altar's rituals, to whoever opened it (v0.7, 6.6): each and what it
   * lacks (an item id, `tag:<tag>`, `nectar`, `livingstone`, `living_pool`,
   * `once_a_day` or `too_late`).
   */
  rituals: z.strictObject({
    ...cell,
    list: z
      .array(
        z.strictObject({
          ritual: RecipeIdSchema,
          lacks: z.array(z.string().min(1).max(64)).max(16),
          /** An infusion's instability as it would begin, with the scrying lens (D-258). */
          instability: z.number().min(0).max(10).optional(),
        }),
      )
      .max(64),
  }),
  /**
   * A lectern's offers, to whoever opened or asked it (v0.7, 5.7): the
   * shelves' power, the level they allow and each enchant offered with its
   * level and what it costs.
   */
  lectern: z.strictObject({
    ...cell,
    power: z.number().int().min(0).max(64),
    cap: z.number().int().min(1).max(3),
    offers: z
      .array(
        z.strictObject({
          enchant: EnchantIdSchema,
          level: z.number().int().min(1).max(3),
          essence: ItemIdSchema,
          essences: z.number().int().min(0).max(999),
          nectar: z.number().min(0),
          rune: ItemIdSchema.optional(),
        }),
      )
      .max(8),
  }),
  /** An enchant taken at a lectern (v0.7, 5.7), to whoever took it. */
  enchanted: z.strictObject({
    item: ItemIdSchema,
    enchant: EnchantIdSchema,
    level: z.number().int().min(1).max(3),
  }),
  /** A gem set into a socket (v0.7, 5.11), to whoever set it. */
  socketed: z.strictObject({ item: ItemIdSchema, gem: ItemIdSchema }),
  /** What a kitchen can make at a station, to whoever opened it: each known recipe and what it lacks. */
  kitchen: z.strictObject({
    ...cell,
    can: z.array(
      z.strictObject({ recipeId: CookRecipeIdSchema, missing: z.array(CookNeedSchema) }),
    ),
  }),
  /** The player's own wallet, whenever it changes (D-080). `gained` is negative for a purchase. */
  walletDelta: z.strictObject({
    pels: z.number().int().min(0),
    gained: z.number().int(),
    reason: z.enum([
      "crate",
      "trade",
      "sale",
      "dev",
      "down",
      "order",
      "service",
      "thanks",
      "cafe",
      "festival",
      "creature",
    ]),
  }),
  /**
   * The player's own line (6.8): a cast waiting at a cell, a bite to hook,
   * the reel with its marker and zone from `startTick`, or the end.
   */
  fishing: z.strictObject({
    state: z.enum(["waiting", "bite", "reeling", "caught", "lost"]),
    at: CellSchema.optional(),
    startTick: tick.optional(),
    pattern: z
      .strictObject({
        periodTicks: z.number().int().min(1),
        zoneFrom: z.number().min(0).max(1),
        zoneTo: z.number().min(0).max(1),
        hits: z.number().int().min(0),
        misses: z.number().int().min(0),
      })
      .optional(),
    item: ItemIdSchema.optional(),
    fish: FishIdSchema.optional(),
    size: z.number().int().min(0).optional(),
  }),
  /**
   * The player's own craft minigame (6.10): the session under way, with its
   * pattern from `startTick`, or its end with the quality it gave.
   */
  minigame: z.discriminatedUnion("state", [
    z.strictObject({
      state: z.literal("play"),
      session: tick,
      kind: z.enum(["hammer", "wheel", "loom"]),
      startTick: tick,
      pattern: z.strictObject({
        periodTicks: z.number().int().min(1),
        zoneFrom: z.number().min(0).max(1),
        zoneTo: z.number().min(0).max(1),
        rounds: z.number().int().min(1),
      }),
      done: z.number().int().min(0),
      good: z.number().int().min(0),
      pressTick: tick.nullable(),
    }),
    z.strictObject({
      state: z.literal("done"),
      session: tick,
      good: z.number().int().min(0),
      quality: z.number().int().min(1).max(3),
    }),
  ]),
  event: GameEventSchema,
  chat: ChatLineSchema,
  pong: z.strictObject({ seq }),
  reject: z.strictObject({
    seq: seq.optional(),
    reason: RejectReasonSchema,
    /** With `missing`: what the kitchen lacks (6.7). */
    missing: z.array(CookNeedSchema).optional(),
  }),
} as const;

export type ServerMessageType = keyof typeof serverMessages;

export type ClientMessage = {
  [K in ClientMessageType]: { type: K; payload: z.infer<(typeof clientMessages)[K]> };
}[ClientMessageType];
export type ServerMessage = {
  [K in ServerMessageType]: { type: K; payload: z.infer<(typeof serverMessages)[K]> };
}[ServerMessageType];

export type ParseResult<T> = { ok: true; message: T } | { ok: false; error: string };

function parseWith<T>(
  registry: Record<string, z.ZodType>,
  type: unknown,
  payload: unknown,
): ParseResult<T> {
  if (typeof type !== "string" || !Object.hasOwn(registry, type)) {
    return { ok: false, error: "unknown message type" };
  }
  const result = registry[type]?.safeParse(payload);
  if (!result?.success) {
    const first = result?.error.issues[0];
    return { ok: false, error: first ? `${first.path.join(".")}: ${first.message}` : "invalid" };
  }
  return { ok: true, message: { type, payload: result.data } as T };
}

/** Validates an incoming client message. Never trust the type or the payload. */
export function parseClientMessage(type: unknown, payload: unknown): ParseResult<ClientMessage> {
  return parseWith<ClientMessage>(clientMessages, type, payload);
}

/** Validates an incoming server message on the client. */
export function parseServerMessage(type: unknown, payload: unknown): ParseResult<ServerMessage> {
  return parseWith<ServerMessage>(serverMessages, type, payload);
}

/** One stop of a Spark engine's schedule (v0.6, 5.7). */
export interface SyncedStop {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly wait: "full" | "empty" | "time" | "signal" | "seconds";
  readonly n?: number;
}

/** Packs a schedule into the synced `schedule` field: `x,y,z,wait,n` joined by semicolons. */
export function packSchedule(stops: readonly SyncedStop[]): string {
  return stops.map((s) => `${s.x},${s.y},${s.z},${s.wait},${s.n ?? ""}`).join(";");
}

/** Reads the synced `schedule` field back, skipping what does not read. */
export function unpackSchedule(packed: string): SyncedStop[] {
  if (!packed) return [];
  const stops: SyncedStop[] = [];
  for (const part of packed.split(";")) {
    const [x, y, z, wait, n] = part.split(",");
    const kind = WAITS.find((one) => one === wait);
    if (!kind || x === undefined || y === undefined || z === undefined) continue;
    stops.push({
      x: Number(x),
      y: Number(y),
      z: Number(z),
      wait: kind,
      ...(n ? { n: Number(n) } : {}),
    });
  }
  return stops;
}

/** A status on a player or a creature, as the synced `statuses` field carries it (issue #182). */
export interface SyncedStatus {
  readonly id: string;
  /** The tick it wears off at. */
  readonly untilTick: number;
}

/** Packs statuses into the synced `statuses` field: `id@untilTick`, joined by commas. */
export function packStatuses(statuses: readonly SyncedStatus[]): string {
  return statuses.map((one) => `${one.id}@${one.untilTick}`).join(",");
}

/** Reads the synced `statuses` field back. An id with no tick (an older host) ends at 0. */
export function unpackStatuses(packed: string): SyncedStatus[] {
  if (!packed) return [];
  return packed.split(",").map((part) => {
    const at = part.lastIndexOf("@");
    if (at < 0) return { id: part, untilTick: 0 };
    return { id: part.slice(0, at), untilTick: Number(part.slice(at + 1)) || 0 };
  });
}
