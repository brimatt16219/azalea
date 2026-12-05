# 03. Data Model

## Id conventions

- Content ids are lowercase dotted strings: `block.grass`, `item.wood_axe`, `recipe.planks_from_log`, `station.sieve`, `crop.turnip`, `quest.wood.first_log`, `aspect.growth`.
- Ids are permanent once shipped. Renames need a save migration.
- `packages/content` generates string literal union types (`BlockId`, `ItemId`, ...) from the definitions.

## Content definitions

All definitions are created with `defineX({...})` helpers and validated by Zod. Shapes below are the starting point. Extend generically.

```ts
type Tag = string;                       // "wood", "ore", "flower.blaze", "fuel"
type ItemRef = { item: ItemId } | { tag: Tag };

interface BlockDef {
  id: BlockId; name: StringKey;
  hardness: number;                      // seconds with tool power 1
  tool: "axe" | "pickaxe" | "shovel" | "hoe" | "any";
  minTier: number;                       // 0 hand, 1 wood, 2 stone, 3 copper, ...
  solid: boolean; walkableTop: boolean;
  shape: "cube" | "slab" | "stairs" | "ladder" | "fence" | "liquid";
  drops: LootTable;
  sprite: SpriteRef; tags: Tag[];
  light?: number; supportsCrop?: boolean; replaceable?: boolean;
}

interface ItemDef {
  id: ItemId; name: StringKey; description: StringKey;
  maxStack: number; sprite: SpriteRef; tags: Tag[];
  places?: BlockId | TileEntityId;
  tool?: { kind: ToolKind; tier: number; power: number; durability: number };
  food?: { energy: number; buffs: ModifierRef[]; durationSec: number };     // prepared dishes
  ingredient?: { group: FoodGroup; flavors: Partial<Record<Flavor, number>> }; // freeform cooking
  aspects?: Partial<Record<AspectId, number>>;   // Aspectry
  worth?: number;                                // transmutation
  hasQuality?: boolean;                          // 0..3 stars stored on the stack
  instanceSchema?: "tool" | "genome" | "spell" | "echo" | "none";
}

interface RecipeDef {
  id: RecipeId;
  station: StationId | "hand";
  inputs: { ref: ItemRef; count: number; consumed?: boolean }[];
  fluidInputs?: { fluid: FluidId; mb: number }[];
  outputs: { item: ItemId; count: number; chance?: number }[];
  timeSec: number;
  energy?: { kind: "torque" | "spark" | "nectar" | "vitality" | "starlight" | "heat"; amount: number };
  requires?: Condition;                  // unlock flag, skill level, research
  xp?: { skill: SkillId; amount: number };
}

interface TileEntityDef {
  id: TileEntityId; name: StringKey; footprint: [w: number, h: number];
  components: ComponentDef[];            // see below
  sprite: SpriteRef; tags: Tag[];
}

type ComponentDef =
  | { kind: "container"; slots: number; filter?: Tag[] }
  | { kind: "processor"; station: StationId; parallel?: number }
  | { kind: "networkNode"; network: NetworkKind; role: "producer" | "consumer" | "storage" | "conduit"; rate?: number; capacity?: number }
  | { kind: "growable"; species: SpeciesId }
  | { kind: "bed" | "light" | "door" | "seat" | "comfort"; value?: number }
  | { kind: "multiblockController"; pattern: PatternId }
  | { kind: "portal"; target: ZoneTemplateId };

type LootTable = { rolls: { item: ItemId; min: number; max: number; chance: number; requires?: Condition }[] };

type Condition =
  | { all: Condition[] } | { any: Condition[] } | { not: Condition }
  | { flag: FlagId } | { skill: SkillId; level: number }
  | { hasItem: ItemRef; count: number } | { crafted: ItemId; count: number }
  | { placed: BlockId | TileEntityId; count: number }
  | { season: Season } | { weather: WeatherId } | { time: "day" | "night" }
  | { villager: VillagerId; hearts: number } | { islandRating: number }
  | { codex: CodexSetId; percent: number } | { defeated: CreatureId; count: number };

interface QuestDef {
  id: QuestId; chapter: ChapterId; name: StringKey; text: StringKey;
  position: [x: number, y: number];      // layout in the Almanac graph
  requires: QuestId[];
  objectives: Condition[];               // "submit" objectives consume items
  rewards: Reward[];                     // items, pels, xp, flags, recipes
  scope: "world";                        // Almanac quests are shared
}
```

Other definition families follow the same pattern and are specified in their chapters: `SpeciesDef` (crops, trees, animals, bees), `CreatureDef`, `VillagerDef`, `SkillDef`, `PerkDef`, `ModifierDef`, `AspectDef`, `GlyphDef`, `RitualDef`, `PatternDef` (multiblocks), `ZoneTemplateDef`, `WeatherDef`, `FestivalDef`, `FurnitureSetDef`, `AchievementDef`.

## Item stacks

```ts
interface ItemStack {
  item: ItemId; count: number;
  quality?: 0 | 1 | 2 | 3;
  inst?: ToolInstance | Genome | SpellInstance | EchoInstance; // unstackable when present
}
```

Stacks merge only when `item`, `quality` and absence of `inst` match.

## Modifiers (engine 8)

```ts
interface ModifierDef {
  id: ModifierId; stat: StatId;          // "moveSpeed", "mineSpeed", "cropYield", "luck", "maxHealth", ...
  op: "add" | "mul"; value: number;
  stacking: "unique" | "stack" | "refresh";
}
interface AppliedModifier { def: ModifierId; source: string; expiresAt?: WorldTime }
```

Final stat = `(base + sum(add)) * product(mul)`, clamped per stat. Every buff, perk, gear trait, weather effect and attunement is a modifier.

## World runtime state

```ts
interface WorldState {
  saveVersion: number; seed: number;
  time: { tick: number; day: number; season: Season; year: number };
  weather: { today: WeatherId; forecast: WeatherId[] };
  flags: Set<FlagId>;                    // age unlocks, features, research
  quests: Record<QuestId, { state: "locked" | "open" | "done"; progress: number[] }>;
  islandRating: number;
  villagers: Record<VillagerId, VillagerState>;
  zones: Record<ZoneId, ZoneMeta>;
  // networks are not persisted: rebuilt from tile entities on load
}

interface CharacterState {
  profileId: string; worldId: string; name: string; appearance: Appearance;
  zoneId: ZoneId; pos: { x: number; y: number; z: number };
  health: number; energy: number;
  inventory: ItemStack[]; hotbar: number; equipment: Record<EquipSlot, ItemStack | null>;
  pels: number;
  skills: Record<SkillId, { xp: number; level: number; perks: PerkId[] }>;
  friendship: Record<VillagerId, number>;
  codex: Set<string>; achievements: Set<AchievementId>;
  knownRecipes: Set<RecipeId>; research: Record<string, number>;
  modifiers: AppliedModifier[];
  bedPos?: { zoneId: ZoneId; x: number; y: number; z: number };
}
```

## Chunk format

- Chunk = 16 x 16 columns x 16 height layers = 4,096 cells.
- Each cell stores a block id index into a per-chunk palette (Uint16). Encoded as palette table plus run-length encoded indices in z-major order.
- Tile entities are stored separately, keyed by anchor cell, as JSON.
- A chunk that is entirely void is not stored.

## Database schema (Postgres)

```sql
profiles        (id uuid pk references auth.users, display_name text, created_at timestamptz)
worlds          (id uuid pk, owner uuid, name text, seed bigint, settings jsonb,
                 state jsonb, save_version int, last_active_at timestamptz, created_at timestamptz,
                 blooms smallint, day int)   -- copies of the state's petals and day, for the world list (v0.2)
world_members   (world_id uuid, profile_id uuid, role text, joined_at timestamptz, pk(world_id, profile_id))
world_invites   (code text pk, world_id uuid, created_by uuid, expires_at timestamptz, uses_left int)
zones           (world_id uuid, zone_id text, template text, meta jsonb, pk(world_id, zone_id))
chunks          (world_id uuid, zone_id text, cx int, cy int, data bytea, updated_at timestamptz,
                 pk(world_id, zone_id, cx, cy))
tile_entities   (world_id uuid, zone_id text, cx int, cy int, data jsonb, pk(world_id, zone_id, cx, cy))
characters      (world_id uuid, profile_id uuid, data jsonb, updated_at timestamptz, pk(world_id, profile_id))
chat_log        (world_id uuid, ts timestamptz, profile_id uuid, channel text, body text)
world_backups   (world_id uuid, taken_at timestamptz, storage_path text)
market_listings (id uuid pk, seller uuid, world_id uuid, stack jsonb, price int, status text, expires_at timestamptz)
mail            (id uuid pk, to_profile uuid, from_profile uuid, body text, attachments jsonb, claimed bool, sent_at timestamptz)
leaderboards    (board text, period text, profile_id uuid, world_id uuid, score bigint, pk(board, period, profile_id))
achievements    (profile_id uuid, achievement text, earned_at timestamptz, pk(profile_id, achievement))
blueprints      (id uuid pk, owner uuid, name text, data bytea, public bool)
```

Row Level Security: clients may select their own `profiles` row, worlds they are members of (metadata only), and public views over market, leaderboards and public blueprints. All writes go through the server.

## Settings

`worlds.settings` holds per-world options: assist mode for bosses, harsher death rules, raid frequency (off, low, normal), profanity filter, guest permissions, day length multiplier.
