import { BUGS } from "./defs/bugs";
import { GOLEM_WEAPON } from "./defs/golems";
import {
  BLOCK_AMBIENTS,
  BLOCK_FAMILIES,
  EFFECT_HOOKS,
  EFFECT_KINDS,
  GROUND_FAMILIES,
  type EffectDef,
} from "./defs/effects";
import { CODEX_SECTIONS, MUSEUM_WINGS } from "./collections";
import type { z } from "zod";
import { balance } from "./balance";
import { cellKind, layoutOf, teAt, walkDungeon } from "./dungeonMap";
import { checkReachability } from "./reachability";
import { deriveAspects, type AspectTable } from "./aspects";
import { makePuzzle, solvePuzzle } from "./research";
import {
  AspectDefSchema,
  ResearchDefSchema,
  type AspectDef,
  type ResearchDef,
  mutationLook,
  blockSprites,
  BlockDefSchema,
  BloomDefSchema,
  ChainStepDefSchema,
  CookRecipeDefSchema,
  FISH_PLACES,
  FishDefSchema,
  FluidDefSchema,
  ItemDefSchema,
  MaterialDefSchema,
  ModifierDefSchema,
  MutationDefSchema,
  PatternDefSchema,
  PlotFeatureDefSchema,
  PodOutcomeDefSchema,
  QuestDefSchema,
  RecipeDefSchema,
  SeasonDefSchema,
  SkillDefSchema,
  SpeciesDefSchema,
  StructureDefSchema,
  TileEntityDefSchema,
  ToolModifierDefSchema,
  VillagerDefSchema,
  WeaponDefSchema,
  StatusDefSchema,
  CreatureDefSchema,
  DungeonDefSchema,
  MuralDefSchema,
  RoomDefSchema,
  MilestoneDefSchema,
  LicenseDefSchema,
  ProjectDefSchema,
  ServiceDefSchema,
  type MilestoneDef,
  type LicenseDef,
  type ProjectDef,
  type ServiceDef,
  type AnimalDef,
  type PetDef,
  type FestivalDef,
  type CaravanDef,
  type SkyRegionDef,
  type DriftKindDef,
  type IslandDef,
  SkyRegionDefSchema,
  EddyDefSchema,
  type EddyDef,
  CallingDefSchema,
  type CallingDef,
  EnchantDefSchema,
  type EnchantDef,
  QuirkDefSchema,
  type QuirkDef,
  DriftKindDefSchema,
  IslandDefSchema,
  AnimalDefSchema,
  PetDefSchema,
  FestivalDefSchema,
  CaravanDefSchema,
  AREA_PATTERNS,
  COUNTED_PATTERNS,
  LASTING_PATTERNS,
  WeatherDefSchema,
  ZONE_LAYERS,
  ZoneTemplateDefSchema,
  type BlockDef,
  type BloomDef,
  type CookRecipeDef,
  type FishDef,
  type Condition,
  type FluidDef,
  type ItemDef,
  type ItemRef,
  type LootTable,
  type MaterialDef,
  type ModifierDef,
  type MutationDef,
  type PatternDef,
  type Objective,
  type PlotFeatureDef,
  type PodOutcomeDef,
  type QuestDef,
  type RecipeDef,
  type SeasonDef,
  type SkillDef,
  type SpeciesDef,
  type StructureDef,
  type TileEntityDef,
  type ToolModifierDef,
  type VillagerDef,
  type ChainStepDef,
  type StatusDef,
  type CreatureDef,
  type DungeonDef,
  type MuralDef,
  type RoomDef,
  type WeaponDef,
  type WeatherDef,
  type ZoneTemplateDef,
  ATTACK_PATTERNS,
  CREATURE_ATTACKS,
  WEAPON_CLASSES,
} from "./schema";

export type ContentIssueCode =
  | "schema"
  | "duplicate_id"
  | "dangling_ref"
  | "missing_string"
  | "missing_sprite"
  | "unreachable"
  | "unsolvable"
  | "cycle";

export interface ContentIssue {
  code: ContentIssueCode;
  /** Where the problem is, for example "recipes[recipe.planks].inputs[0]". */
  path: string;
  message: string;
}

/** Unvalidated definitions, as authored. */
export interface RawContent {
  blocks: readonly unknown[];
  items: readonly unknown[];
  recipes: readonly unknown[];
  tileEntities: readonly unknown[];
  species?: readonly unknown[];
  structures?: readonly unknown[];
  zoneTemplates?: readonly unknown[];
  skills?: readonly unknown[];
  modifiers?: readonly unknown[];
  quests?: readonly unknown[];
  fluids?: readonly unknown[];
  weathers?: readonly unknown[];
  seasons?: readonly unknown[];
  plotFeatures?: readonly unknown[];
  podOutcomes?: readonly unknown[];
  villagers?: readonly unknown[];
  blooms?: readonly unknown[];
  materials?: readonly unknown[];
  patterns?: readonly unknown[];
  toolModifiers?: readonly unknown[];
  mutations?: readonly unknown[];
  cookRecipes?: readonly unknown[];
  fish?: readonly unknown[];
  chainSteps?: readonly unknown[];
  weapons?: readonly unknown[];
  statuses?: readonly unknown[];
  /** Effects (D-317). Drawing only, so a content set may leave them out. */
  effects?: readonly EffectDef[];
  creatures?: readonly unknown[];
  rooms?: readonly unknown[];
  dungeons?: readonly unknown[];
  murals?: readonly unknown[];
  milestones?: readonly unknown[];
  licenses?: readonly unknown[];
  projects?: readonly unknown[];
  services?: readonly unknown[];
  animals?: readonly unknown[];
  pets?: readonly unknown[];
  festivals?: readonly unknown[];
  caravans?: readonly unknown[];
  regions?: readonly unknown[];
  driftKinds?: readonly unknown[];
  islands?: readonly unknown[];
  eddies?: readonly unknown[];
  callings?: readonly unknown[];
  /** Enchants (v0.7, 5.7). */
  enchants?: readonly unknown[];
  quirks?: readonly unknown[];
  /** Aspects, the Field Journal and where aspects come from (v0.7, 5.6). */
  aspects?: readonly unknown[];
  research?: readonly unknown[];
  aspectsByTag?: AspectTable;
  aspectsById?: AspectTable;
  strings: Readonly<Record<string, string>>;
  starter?: {
    blocks: readonly string[];
    tileEntities: readonly string[];
    items: readonly string[];
  };
}

export interface ValidateOptions {
  /** Sprite ids produced by the art pipeline. Sprite references are not checked when absent. */
  spriteIds?: ReadonlySet<string>;
}

export interface ValidationResult {
  ok: boolean;
  issues: ContentIssue[];
  counts: {
    blocks: number;
    items: number;
    recipes: number;
    tileEntities: number;
    species: number;
    structures: number;
    zoneTemplates: number;
    skills: number;
    modifiers: number;
    quests: number;
    fluids: number;
    weathers: number;
    seasons: number;
    plotFeatures: number;
    podOutcomes: number;
    villagers: number;
    blooms: number;
    materials: number;
    patterns: number;
    toolModifiers: number;
    mutations: number;
    cookRecipes: number;
    fish: number;
    chainSteps: number;
    weapons: number;
    statuses: number;
    creatures: number;
    rooms: number;
    dungeons: number;
    murals: number;
    milestones: number;
    licenses: number;
    projects: number;
    services: number;
    animals: number;
    pets: number;
    festivals: number;
    caravans: number;
    regions: number;
    driftKinds: number;
    islands: number;
    eddies: number;
    callings: number;
    enchants: number;
    quirks: number;
    aspects: number;
    research: number;
    strings: number;
  };
}

/**
 * Validates a whole content set: shape of every definition, unique ids,
 * every referenced id, string key and sprite exists, zone templates fit
 * inside their own limits, the Almanac has no loops, every machine can run
 * the recipes of its station, and every item, recipe and quest is reachable
 * from the starter island.
 */

/** The jobs a golem counts its steps by (v0.9, 5.5). */
const GOLEM_JOBS_KEYS: readonly string[] = [
  "harvest",
  "plant",
  "water",
  "chop",
  "feed",
  "carry",
  "craft",
  "build",
  "guard",
];
export function validateContent(raw: RawContent, options: ValidateOptions = {}): ValidationResult {
  const issues: ContentIssue[] = [];
  const report = (code: ContentIssueCode, path: string, message: string) =>
    issues.push({ code, path, message });

  function parseFamily<T extends { id: string }>(
    family: string,
    schema: z.ZodType<T>,
    defs: readonly unknown[],
  ): T[] {
    const parsed: T[] = [];
    const seen = new Set<string>();
    defs.forEach((def, index) => {
      const result = schema.safeParse(def);
      if (!result.success) {
        const label = labelOf(def) ?? String(index);
        for (const issue of result.error.issues) {
          const field = issue.path.length > 0 ? `.${issue.path.join(".")}` : "";
          report("schema", `${family}[${label}]${field}`, issue.message);
        }
        return;
      }
      if (seen.has(result.data.id)) {
        report("duplicate_id", `${family}[${result.data.id}]`, "this id is defined more than once");
        return;
      }
      seen.add(result.data.id);
      parsed.push(result.data);
    });
    return parsed;
  }

  const blocks = parseFamily<BlockDef>("blocks", BlockDefSchema, raw.blocks);
  const items = parseFamily<ItemDef>("items", ItemDefSchema, raw.items);
  const recipes = parseFamily<RecipeDef>("recipes", RecipeDefSchema, raw.recipes);
  const tileEntities = parseFamily<TileEntityDef>(
    "tileEntities",
    TileEntityDefSchema,
    raw.tileEntities,
  );
  const species = parseFamily<SpeciesDef>("species", SpeciesDefSchema, raw.species ?? []);
  const structures = parseFamily<StructureDef>(
    "structures",
    StructureDefSchema,
    raw.structures ?? [],
  );
  const zoneTemplates = parseFamily<ZoneTemplateDef>(
    "zoneTemplates",
    ZoneTemplateDefSchema,
    raw.zoneTemplates ?? [],
  );

  const skills = parseFamily<SkillDef>("skills", SkillDefSchema, raw.skills ?? []);
  const modifiers = parseFamily<ModifierDef>("modifiers", ModifierDefSchema, raw.modifiers ?? []);
  const quests = parseFamily<QuestDef>("quests", QuestDefSchema, raw.quests ?? []);
  const fluids = parseFamily<FluidDef>("fluids", FluidDefSchema, raw.fluids ?? []);
  const weathers = parseFamily<WeatherDef>("weathers", WeatherDefSchema, raw.weathers ?? []);
  const seasons = parseFamily<SeasonDef>("seasons", SeasonDefSchema, raw.seasons ?? []);
  const plotFeatures = parseFamily<PlotFeatureDef>(
    "plotFeatures",
    PlotFeatureDefSchema,
    raw.plotFeatures ?? [],
  );
  const podOutcomes = parseFamily<PodOutcomeDef>(
    "podOutcomes",
    PodOutcomeDefSchema,
    raw.podOutcomes ?? [],
  );
  const villagers = parseFamily<VillagerDef>("villagers", VillagerDefSchema, raw.villagers ?? []);
  const blooms = parseFamily<BloomDef>("blooms", BloomDefSchema, raw.blooms ?? []);
  const materials = parseFamily<MaterialDef>("materials", MaterialDefSchema, raw.materials ?? []);
  const patterns = parseFamily<PatternDef>("patterns", PatternDefSchema, raw.patterns ?? []);
  const toolModifiers = parseFamily<ToolModifierDef>(
    "toolModifiers",
    ToolModifierDefSchema,
    raw.toolModifiers ?? [],
  );
  const mutations = parseFamily<MutationDef>("mutations", MutationDefSchema, raw.mutations ?? []);
  const cookRecipes = parseFamily<CookRecipeDef>(
    "cookRecipes",
    CookRecipeDefSchema,
    raw.cookRecipes ?? [],
  );
  const fish = parseFamily<FishDef>("fish", FishDefSchema, raw.fish ?? []);
  const chainSteps = parseFamily<ChainStepDef>(
    "chainSteps",
    ChainStepDefSchema,
    raw.chainSteps ?? [],
  );

  const weapons = parseFamily<WeaponDef>("weapons", WeaponDefSchema, raw.weapons ?? []);
  const statuses = parseFamily<StatusDef>("statuses", StatusDefSchema, raw.statuses ?? []);
  const creatures = parseFamily<CreatureDef>("creatures", CreatureDefSchema, raw.creatures ?? []);
  const rooms = parseFamily<RoomDef>("rooms", RoomDefSchema, raw.rooms ?? []);
  const dungeons = parseFamily<DungeonDef>("dungeons", DungeonDefSchema, raw.dungeons ?? []);
  const murals = parseFamily<MuralDef>("murals", MuralDefSchema, raw.murals ?? []);
  const milestones = parseFamily<MilestoneDef>(
    "milestones",
    MilestoneDefSchema,
    raw.milestones ?? [],
  );
  const licenses = parseFamily<LicenseDef>("licenses", LicenseDefSchema, raw.licenses ?? []);
  const projects = parseFamily<ProjectDef>("projects", ProjectDefSchema, raw.projects ?? []);
  const services = parseFamily<ServiceDef>("services", ServiceDefSchema, raw.services ?? []);
  const animals = parseFamily<AnimalDef>("animals", AnimalDefSchema, raw.animals ?? []);
  const pets = parseFamily<PetDef>("pets", PetDefSchema, raw.pets ?? []);
  const festivals = parseFamily<FestivalDef>("festivals", FestivalDefSchema, raw.festivals ?? []);
  const caravans = parseFamily<CaravanDef>("caravans", CaravanDefSchema, raw.caravans ?? []);
  const regions = parseFamily<SkyRegionDef>("regions", SkyRegionDefSchema, raw.regions ?? []);
  const islands = parseFamily<IslandDef>("islands", IslandDefSchema, raw.islands ?? []);
  const eddies = parseFamily<EddyDef>("eddies", EddyDefSchema, raw.eddies ?? []);
  const callings = parseFamily<CallingDef>("callings", CallingDefSchema, raw.callings ?? []);
  const enchants = parseFamily<EnchantDef>("enchants", EnchantDefSchema, raw.enchants ?? []);
  const quirks = parseFamily<QuirkDef>("quirks", QuirkDefSchema, raw.quirks ?? []);
  const aspects = parseFamily<AspectDef>("aspects", AspectDefSchema, raw.aspects ?? []);
  const research = parseFamily<ResearchDef>("research", ResearchDefSchema, raw.research ?? []);
  const driftKinds = parseFamily<DriftKindDef>(
    "driftKinds",
    DriftKindDefSchema,
    raw.driftKinds ?? [],
  );

  const blockIds = new Set(blocks.map((b) => b.id));
  const weatherIds = new Set(weathers.map((w) => w.id));
  const seasonIds = new Set(seasons.map((one) => one.id));
  const checkSeasons = (path: string, ids: readonly string[] | undefined) =>
    ids?.forEach((id, i) => {
      if (!seasonIds.has(id))
        report("dangling_ref", `${path}[${i}]`, `season "${id}" is not defined`);
    });
  const skillIds = new Set(skills.map((s) => s.id));
  const fluidIds = new Set(fluids.map((f) => f.id));
  const itemsById = new Map(items.map((i) => [i.id, i]));
  /** Every processor component, by station. */
  const processors = tileEntities.flatMap((te) =>
    te.components.flatMap((c) => (c.kind === "processor" ? [{ te, processor: c }] : [])),
  );
  const mostHeat = Math.max(
    0,
    ...tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "heat" ? [c.value] : [])),
    ),
  );
  const questIds = new Set(quests.map((q) => q.id));
  const recipeIds = new Set(recipes.map((r) => r.id));
  const tileEntityTags = new Set(tileEntities.flatMap((te) => te.tags));
  const itemIds = new Set(items.map((i) => i.id));
  const tileEntityIds = new Set(tileEntities.map((t) => t.id));
  const speciesIds = new Set(species.map((s) => s.id));
  const speciesTags = new Set(species.flatMap((s) => (s.kind === "tree" ? (s.tags ?? []) : [])));
  const structureIds = new Set(structures.map((s) => s.id));
  const itemTags = new Set(items.flatMap((i) => i.tags));
  const blockTags = new Set(blocks.flatMap((b) => b.tags));
  const machineStations = new Set(
    tileEntities.flatMap((te) =>
      te.components.flatMap((c) =>
        c.kind === "processor" || c.kind === "cauldron" || c.kind === "altar" ? [c.station] : [],
      ),
    ),
  );
  // Shops: a villager's station, or the caravan's (5.4). Trades with Pels live only there.
  const villagerStations = new Set([
    ...villagers.map((v) => v.station),
    ...caravans.map((one) => one.station),
  ]);
  const stations = new Set([...machineStations, ...villagerStations]);

  /** Every helper item some tile entity has a slot for. */
  const helperHomes = new Set(
    tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "helperSlot" ? c.accepts : [])),
    ),
  );
  const checkNear = (path: string, tag: string) => {
    if (!blockTags.has(tag) && !tileEntityTags.has(tag)) {
      report("dangling_ref", path, `nothing has the tag "${tag}"`);
    }
  };

  const checkItem = (path: string, id: string) => {
    if (!itemIds.has(id)) report("dangling_ref", path, `item "${id}" is not defined`);
  };
  const checkPlaceable = (path: string, id: string) => {
    const known = id.startsWith("block.") ? blockIds.has(id) : tileEntityIds.has(id);
    if (!known) report("dangling_ref", path, `"${id}" is not defined`);
  };
  const checkFluid = (path: string, id: string) => {
    if (!fluidIds.has(id)) report("dangling_ref", path, `fluid "${id}" is not defined`);
  };
  const checkBlock = (path: string, id: string) => {
    if (!blockIds.has(id)) report("dangling_ref", path, `block "${id}" is not defined`);
  };
  const checkTileEntity = (path: string, id: string) => {
    if (!tileEntityIds.has(id)) {
      report("dangling_ref", path, `tile entity "${id}" is not defined`);
    }
  };
  const checkBlockTag = (path: string, tag: string) => {
    if (!blockTags.has(tag)) report("dangling_ref", path, `no block has the tag "${tag}"`);
  };
  const checkLoot = (path: string, table: LootTable) => {
    table.rolls.forEach((roll, i) => {
      checkItem(`${path}.rolls[${i}].item`, roll.item);
      checkCondition(`${path}.rolls[${i}].requires`, roll.requires);
    });
  };
  const checkItemRef = (path: string, ref: ItemRef) => {
    if ("item" in ref) checkItem(path, ref.item);
    else if (!itemTags.has(ref.tag)) {
      report("dangling_ref", path, `no item has the tag "${ref.tag}"`);
    }
  };
  const checkCondition = (path: string, condition: Condition | undefined) => {
    if (condition === undefined) return;
    if ("all" in condition) condition.all.forEach((c, i) => checkCondition(`${path}.all[${i}]`, c));
    else if ("any" in condition) {
      condition.any.forEach((c, i) => checkCondition(`${path}.any[${i}]`, c));
    } else if ("not" in condition) checkCondition(`${path}.not`, condition.not);
    else if ("hasItem" in condition) checkItemRef(`${path}.hasItem`, condition.hasItem);
    else if ("crafted" in condition) checkItem(`${path}.crafted`, condition.crafted);
    else if ("placed" in condition) checkPlaceable(`${path}.placed`, condition.placed);
    else if ("skill" in condition) checkSkill(`${path}.skill`, condition.skill);
    else if ("calling" in condition && !callings.some((one) => one.id === condition.calling)) {
      report("dangling_ref", `${path}.calling`, `"${condition.calling}" is not a calling`);
    } else if ("research" in condition && !research.some((one) => one.id === condition.research)) {
      report("dangling_ref", `${path}.research`, `"${condition.research}" is not a research entry`);
    } else if ("festival" in condition && !festivals.some((one) => one.id === condition.festival)) {
      report("dangling_ref", `${path}.festival`, `"${condition.festival}" is not a festival`);
    }
    // Flags, seasons, weather, villagers, codex sets and creatures are
    // checked here once those definition families exist.
  };
  const checkSkill = (path: string, id: string) => {
    if (!skillIds.has(id)) report("dangling_ref", path, `skill "${id}" is not defined`);
  };
  const checkXp = (path: string, xp: { skill: string } | undefined) => {
    if (xp) checkSkill(`${path}.skill`, xp.skill);
  };
  const checkObjective = (path: string, objective: Objective) => {
    if ("any" in objective) {
      objective.any.forEach((o, i) => checkObjective(`${path}.any[${i}]`, o));
    } else if ("have" in objective) checkItemRef(`${path}.have`, objective.have);
    else if ("count" in objective) {
      const [kind, of] = objective.count.split(":");
      const known =
        of === undefined ||
        (kind === "stars" && ["1", "2", "3", "4"].includes(of)) ||
        (kind === "fished_at" && (FISH_PLACES as readonly string[]).includes(of)) ||
        seasonIds.has(of) ||
        mutations.some((mutation) => mutation.id === of) ||
        itemIds.has(of) ||
        speciesIds.has(of) ||
        speciesTags.has(of) ||
        blockIds.has(of) ||
        tileEntityIds.has(of) ||
        fluidIds.has(of) ||
        villagers.some((villager) => villager.id === of) ||
        patterns.some((pattern) => pattern.id === of) ||
        (kind === "soothed" && creatures.some((creature) => creature.id === of)) ||
        ((kind === "entered" || kind === "camp") && rooms.some((room) => room.id === of)) ||
        ((kind === "landmark" || kind === "relic") && islands.some((one) => one.id === of)) ||
        ((kind === "festival" || kind === "festival_won") &&
          festivals.some((one) => one.id === of)) ||
        (kind === "sailed" && regions.some((one) => one.id === of)) ||
        (kind === "mapFound" && dungeons.some((one) => one.id === of)) ||
        ((kind === "rituals" || kind === "brewed" || kind === "hint_brewed") &&
          recipeIds.has(of)) ||
        ((kind === "calling_rank" || kind === "callings_tried") && /^[1-9][0-9]?$/.test(of)) ||
        (kind === "codex25" && (CODEX_SECTIONS as readonly string[]).includes(of)) ||
        (kind === "bugs_caught" && BUGS.some((bug) => bug.id === of)) ||
        ((kind === "job_level" || kind === "mastery_stars" || kind === "bred_stat") &&
          /^[1-9]0?$/.test(of)) ||
        ((kind === "bees_bred" || kind === "queens") && /^bee\.[a-z_]+$/.test(of)) ||
        ((kind === "district" || kind === "banners" || kind === "ledgers") &&
          /^[a-z]+$/.test(of)) ||
        (kind === "exhibited" && (MUSEUM_WINGS as readonly string[]).includes(of)) ||
        ((kind === "callings_chosen" || kind === "capstones") &&
          callings.some((one) => one.id === of)) ||
        // v0.9's counters keyed by what did it (5.11).
        (kind === "spells_cast" && ["book", "focus", "turret"].includes(of)) ||
        (kind === "golem_jobs" && GOLEM_JOBS_KEYS.includes(of)) ||
        (kind === "crystal" && ["size", "cut", "merged", "celestial", "attuned"].includes(of)) ||
        (kind === "starmetal" && of === "ore") ||
        (kind === "vitality_given" && of === "heart") ||
        (kind === "programs" && of === "written");
      if (!known) report("dangling_ref", `${path}.count`, `"${of}" is not defined`);
    } else if ("distinct" in objective) {
      if (objective.tag !== undefined && !tileEntityTags.has(objective.tag)) {
        report("dangling_ref", `${path}.tag`, `no tile entity has the tag "${objective.tag}"`);
      }
    } else if ("standing" in objective) {
      const id = objective.standing;
      if (id.startsWith("block.") || id.startsWith("te.")) checkPlaceable(`${path}.standing`, id);
      else if (!blockTags.has(id) && !tileEntityTags.has(id)) {
        report("dangling_ref", `${path}.standing`, `nothing has the tag "${id}"`);
      }
    } else if ("friendship" in objective) {
      if (!villagers.some((villager) => villager.id === objective.friendship)) {
        report("dangling_ref", `${path}.friendship`, `"${objective.friendship}" is not a villager`);
      }
    } else if ("project" in objective) {
      if (!projects.some((one) => one.id === objective.project)) {
        report("dangling_ref", `${path}.project`, `"${objective.project}" is not a project`);
      }
    }
  };
  const checkString = (path: string, key: string) => {
    if (!(key in raw.strings)) {
      report("missing_string", path, `string "${key}" is not in the strings table`);
    }
  };
  const checkSprite = (path: string, sprite: string) => {
    if (options.spriteIds && !options.spriteIds.has(sprite)) {
      report("missing_sprite", path, `sprite "${sprite}" does not exist`);
    }
  };

  // What v0.4 adds to a villager (docs/25-milestone-v0.4-spec.md, 4): a real
  // birthday, likes that exist, dishes for favorites, friends who live here, a
  // day from 6:00 to 4:00 with no gaps, and every line they say.
  const checkVillagerLife = (path: string, villager: VillagerDef) => {
    const { season, day } = villager.birthday;
    if (!seasonIds.has(season)) {
      report("dangling_ref", `${path}.birthday.season`, `"${season}" is not defined`);
    }
    if (day > balance.time.daysPerSeason) {
      report("schema", `${path}.birthday.day`, `a season has ${balance.time.daysPerSeason} days`);
    }
    for (const how of ["loved", "liked", "disliked"] as const) {
      villager.likes[how].forEach((ref, i) => checkItemRef(`${path}.likes.${how}[${i}]`, ref));
    }
    villager.favoriteDishes.forEach((dish, i) => {
      if (!itemsById.get(dish)?.tags.includes("dish")) {
        report("dangling_ref", `${path}.favoriteDishes[${i}]`, `"${dish}" is not a dish`);
      }
    });
    villager.friends.forEach((friend, i) => {
      if (friend === villager.id || !villagers.some((other) => other.id === friend)) {
        report("dangling_ref", `${path}.friends[${i}]`, `"${friend}" is not another villager`);
      }
    });
    let hour = 6;
    villager.schedule.forEach((block, i) => {
      if (block.from !== hour || block.to <= block.from) {
        report("schema", `${path}.schedule[${i}]`, `must run on from ${hour} with no gap`);
      }
      hour = block.to;
    });
    if (hour !== 28) report("schema", `${path}.schedule`, "must end at 28 (4:00)");
    villager.requests.forEach((request, i) => {
      request.refs.forEach((ref, j) => checkItemRef(`${path}.requests[${i}].refs[${j}]`, ref));
      if (request.count[1] < request.count[0]) {
        report("schema", `${path}.requests[${i}].count`, "the most is less than the least");
      }
    });
    villager.scenes.forEach((scene, i) => {
      if (!scene.id.startsWith(`scene.${villager.id.slice("villager.".length)}.`)) {
        report("schema", `${path}.scenes[${i}].id`, "must be scene.<villager>.<name>");
      }
      scene.steps.forEach((step, j) => {
        if ("say" in step) checkString(`${path}.scenes[${i}].steps[${j}]`, step.say);
      });
    });
    const { talk } = villager;
    const said: [string, readonly string[]][] = [
      ...talk.hearts.map((keys, i): [string, readonly string[]] => [`hearts[${i}]`, keys]),
      ["birthday", talk.birthday],
      ...Object.entries(talk.gift).map(([how, keys]): [string, readonly string[]] => [
        `gift.${how}`,
        keys,
      ]),
      ...Object.entries(talk.react).map(([what, keys]): [string, readonly string[]] => [
        `react.${what}`,
        keys,
      ]),
    ];
    for (const [where, keys] of said) {
      keys.forEach((key, i) => checkString(`${path}.talk.${where}[${i}]`, key));
    }
  };

  for (const block of blocks) {
    const path = `blocks[${block.id}]`;
    checkString(`${path}.name`, block.name);
    for (const sprite of blockSprites(block)) {
      checkSprite(`${path}.${/\.top\.\d+(@|$)/.test(sprite) ? "topVariants" : "sprite"}`, sprite);
    }
    // Stairs are the exception: the client cuts their one front by facing (issue #244).
    if (block.rotates && block.faces?.front && block.shape !== "stairs") {
      report("schema", `${path}.faces.front`, "a block that rotates has a front for each facing");
    }
    if ((block.shape === "ladder" || block.shape === "fence") && block.solid && block.walkableTop) {
      report("schema", `${path}.walkableTop`, "nothing stands on a ladder or a fence");
    }
    checkLoot(`${path}.drops`, block.drops);
    for (const [kind, table] of Object.entries(block.dropsWith ?? {})) {
      checkLoot(`${path}.dropsWith.${kind}`, table);
      if (!items.some((item) => item.tool?.kind === kind)) {
        report("dangling_ref", `${path}.dropsWith.${kind}`, `no tool is of the kind "${kind}"`);
      }
    }
    checkXp(`${path}.xp`, block.xp);
    const becomes = block.becomes;
    if (becomes?.hoe) checkBlock(`${path}.becomes.hoe`, becomes.hoe);
    if (becomes?.water) checkBlock(`${path}.becomes.water`, becomes.water);
    if (becomes?.dry) checkBlock(`${path}.becomes.dry`, becomes.dry);
    if (becomes?.idle) checkBlock(`${path}.becomes.idle.block`, becomes.idle.block);
    if (becomes?.spread) checkBlock(`${path}.becomes.spread`, becomes.spread);
    if (becomes?.ripe) {
      checkBlock(`${path}.becomes.ripe.block`, becomes.ripe.block);
      checkSeasons(`${path}.becomes.ripe.seasons`, becomes.ripe.seasons);
      if (blocks.find((other) => other.id === becomes.ripe?.block)?.harvest === undefined) {
        report("schema", `${path}.becomes.ripe.block`, "what it ripens into cannot be picked");
      }
    }
    if (block.harvest) {
      checkLoot(`${path}.harvest.loot`, block.harvest.loot);
      checkBlock(`${path}.harvest.becomes`, block.harvest.becomes);
      checkXp(`${path}.harvest.xp`, block.harvest.xp);
    }
    if (block.sprouts) checkTileEntity(`${path}.sprouts`, block.sprouts);
    if (block.silken) checkItem(`${path}.silken`, block.silken);
  }

  for (const item of items) {
    const path = `items[${item.id}]`;
    checkString(`${path}.name`, item.name);
    checkString(`${path}.description`, item.description);
    checkSprite(`${path}.sprite`, item.sprite);
    if (item.places !== undefined) checkPlaceable(`${path}.places`, item.places);
    if (item.charges) checkItem(`${path}.charges.emptyItem`, item.charges.emptyItem);
    if (item.use?.kind === "fill") checkItem(`${path}.use.becomes`, item.use.becomes);
    if (item.use?.kind === "convert") {
      checkBlock(`${path}.use.block`, item.use.block);
      checkTileEntity(`${path}.use.into`, item.use.into);
    }
    if (item.use?.kind === "cart") {
      checkSprite(`${path}.use.sprites.ew`, item.use.sprites.ew);
      checkSprite(`${path}.use.sprites.ns`, item.use.sprites.ns);
    }
    if (item.use?.kind === "bridge") checkBlock(`${path}.use.block`, item.use.block);
    if (item.use?.kind === "chart") {
      const region = item.use.region;
      if (!regions.some((one) => one.id === region)) {
        report("dangling_ref", `${path}.use.region`, "is not a sky region");
      }
    }
    if (item.use?.kind === "animal") {
      const wanted = item.use.animal;
      if (!animals.some((one) => one.id === wanted)) {
        report("dangling_ref", `${path}.use.animal`, `"${wanted}" is not an animal`);
      }
    }
    if (item.use?.kind === "pet") {
      item.use.pets.forEach((id, i) => {
        if (!pets.some((one) => one.id === id)) {
          report("dangling_ref", `${path}.use.pets[${i}]`, `"${id}" is not a pet`);
        }
      });
    }
    if (item.use?.kind === "kit" && !structureIds.has(item.use.structure)) {
      report("dangling_ref", `${path}.use.structure`, `"${item.use.structure}" is not defined`);
    }
    if (item.use?.kind === "upgrade") {
      checkTileEntity(`${path}.use.from`, item.use.from);
      checkTileEntity(`${path}.use.into`, item.use.into);
      // Every stack keeps its slot (6.11), so the new one holds at least as many.
      const slotsOf = (id: string) =>
        tileEntities
          .find((def) => def.id === id)
          ?.components.find((component) => component.kind === "container")?.slots;
      const from = slotsOf(item.use.from);
      const into = slotsOf(item.use.into);
      if (from === undefined || into === undefined || into < from) {
        report(
          "schema",
          `${path}.use`,
          "an upgrade turns a container into one with at least as many slots",
        );
      }
    }
    if (item.helper && !helperHomes.has(item.id)) {
      report("schema", `${path}.helper`, "no tile entity has a slot for this helper");
    }
    if (item.use?.kind === "open") {
      item.use.table.entries.forEach((entry, i) =>
        checkItem(`${path}.use.table.entries[${i}].item`, entry.item),
      );
    }
    if (item.melts) {
      checkFluid(`${path}.melts.fluid`, item.melts.fluid);
      if (fluids.find((fluid) => fluid.id === item.melts?.fluid)?.molten !== true) {
        report("schema", `${path}.melts.fluid`, "a thing melts only into a molten metal");
      }
    }
    if (item.holds !== undefined) {
      checkFluid(`${path}.holds`, item.holds);
      if (!item.charges) {
        report("schema", `${path}.holds`, "an item that holds a fluid needs charges to pour");
      }
    } else if (item.use?.kind === "plot") {
      // The picker offers this many different features for a plot.
      const offered = plotFeatures.filter((feature) => feature.minBloom === 0).length;
      if (offered < balance.plots.offers) {
        report(
          "dangling_ref",
          `${path}.use`,
          `needs ${balance.plots.offers} plot features a new world can be offered, found ${offered}`,
        );
      }
    } else if (item.use?.kind === "pod") {
      if (!podOutcomes.some((outcome) => outcome.minBloom === 0)) {
        report("dangling_ref", `${path}.use`, "needs a pod outcome a new world can get");
      }
    } else if (item.use?.kind === "pour") {
      report("schema", `${path}.use`, "an item that pours must say what it holds");
    }
    for (const [fluid, filled] of Object.entries(item.fills ?? {})) {
      checkFluid(`${path}.fills`, fluid);
      checkItem(`${path}.fills[${fluid}]`, filled);
      const full = itemsById.get(filled);
      if (full && (full.holds !== fluid || full.charges?.emptyItem !== item.id)) {
        report(
          "schema",
          `${path}.fills[${fluid}]`,
          "the filled item must hold that fluid and run empty into this item",
        );
      }
    }
    if (item.maxStack > 1 && (item.tool || item.charges)) {
      report("schema", `${path}.maxStack`, "items with durability or charges cannot stack");
    }
  }

  for (const recipe of recipes) {
    const path = `recipes[${recipe.id}]`;
    if (recipe.station !== "hand" && !stations.has(recipe.station)) {
      report(
        "dangling_ref",
        `${path}.station`,
        `no tile entity provides the station "${recipe.station}"`,
      );
    }
    recipe.inputs.forEach((input, i) => {
      checkItemRef(`${path}.inputs[${i}]`, input.ref);
      // A recipe that takes any item of a kind has to be able to say which kind.
      if ("tag" in input.ref)
        checkString(`${path}.inputs[${i}].ref.tag`, `ui.tag.${input.ref.tag}`);
      if (!input.emptied) return;
      const ref = input.ref;
      const matching = items.filter((item) =>
        "item" in ref ? item.id === ref.item : item.tags.includes(ref.tag),
      );
      if (matching.some((item) => !item.charges)) {
        report(
          "schema",
          `${path}.inputs[${i}].emptied`,
          "everything that fits here must have an empty form to give back",
        );
      }
    });
    const at = processors.filter(({ processor }) => processor.station === recipe.station);
    for (const [field, amount] of [
      ["fluidIn", recipe.fluidIn],
      ["fluidOut", recipe.fluidOut],
    ] as const) {
      if (!amount) continue;
      checkFluid(`${path}.${field}.fluid`, amount.fluid);
      const fits = at.some(({ te }) =>
        te.components.some(
          (c) => c.kind === "tank" && c.accepts.includes(amount.fluid) && c.capacityMb >= amount.mb,
        ),
      );
      if (!fits && fluidIds.has(amount.fluid)) {
        report(
          "schema",
          `${path}.${field}`,
          "no tile entity with this station has a tank that takes this much of the fluid",
        );
      }
    }
    for (const { te, processor } of at) {
      if (!processor.auto) continue;
      // What stays (a cast) sits in an input slot as well.
      if (
        recipe.inputs.length > processor.auto.inSlots ||
        recipe.outputs.length > processor.auto.outSlots
      ) {
        report("schema", `${path}.station`, `does not fit the slots of "${te.id}"`);
      }
      if (recipe.inputs.length === 0 && !recipe.fluidIn && !recipe.distill) {
        report("schema", `${path}.inputs`, "a recipe with no inputs must take a fluid");
      }
      // A machine rolls a loot table into its output slots (v0.5, an auto-sieve), but
      // cannot hand back an emptied container.
      if (recipe.inputs.some((input) => input.emptied)) {
        report("schema", `${path}.station`, `"${te.id}" works by itself and cannot run this`);
      }
    }
    recipe.outputs.forEach((output, i) => checkItem(`${path}.outputs[${i}].item`, output.item));
    if (recipe.loot) checkLoot(`${path}.loot`, recipe.loot);
    checkCondition(`${path}.requires`, recipe.requires);
    checkXp(`${path}.xp`, recipe.xp);
  }

  for (const te of tileEntities) {
    const path = `tileEntities[${te.id}]`;
    checkString(`${path}.name`, te.name);
    checkSprite(`${path}.sprite`, te.sprite);
    for (const [look, sprite] of Object.entries(te.looks ?? {})) {
      checkSprite(`${path}.looks.${look}`, sprite);
    }
    te.placeOn?.forEach((tag, i) => checkBlockTag(`${path}.placeOn[${i}]`, tag));
    if (te.breakable) checkLoot(`${path}.breakable.drops`, te.breakable.drops);
    checkXp(`${path}.breakable.xp`, te.breakable?.xp);
    te.components.forEach((component, i) => {
      const at = `${path}.components[${i}]`;
      if (component.kind === "growable" && !speciesIds.has(component.species)) {
        report("dangling_ref", `${at}.species`, `species "${component.species}" is not defined`);
      }
      if (component.kind === "growable") {
        // A crop shows every stage: stage 1 is the sprite, the rest are looks.
        const grown = species.find((s) => s.id === component.species);
        for (let stage = 2; stage <= (grown?.kind === "crop" ? grown.stages : 1); stage++) {
          if (te.looks?.[`stage${stage}`] === undefined) {
            report("schema", `${path}.looks.stage${stage}`, "a crop needs a look for every stage");
          }
        }
        if (grown?.kind === "flower" && te.looks?.["bloom"] === undefined) {
          report("schema", `${path}.looks.bloom`, "a flower needs a look for its bloom");
        }
      }
      if (component.kind === "tank") {
        component.accepts.forEach((id, j) => checkFluid(`${at}.accepts[${j}]`, id));
        if (component.rain && !component.accepts.includes(component.rain.fluid)) {
          report("schema", `${at}.rain.fluid`, "the tank does not accept what the rain brings");
        }
      }
      if (component.kind === "generator") {
        if (component.loot) checkLoot(`${at}.loot`, component.loot);
        component.table?.entries.forEach((entry, j) =>
          checkItem(`${at}.table.entries[${j}].item`, entry.item),
        );
        component.boosts?.forEach((boost, j) => {
          if (boost.weather !== undefined && !weatherIds.has(boost.weather)) {
            report(
              "dangling_ref",
              `${at}.boosts[${j}].weather`,
              `weather "${boost.weather}" is not defined`,
            );
          }
          if (boost.near !== undefined) checkNear(`${at}.boosts[${j}].near`, boost.near);
        });
        checkXp(`${at}.xp`, component.xp);
        if (!te.components.some((c) => c.kind === "container")) {
          report("schema", at, "a generator needs a container to fill");
        }
      }
      if (component.kind === "helperSlot") {
        component.accepts.forEach((id, j) => {
          checkItem(`${at}.accepts[${j}]`, id);
          if (itemsById.get(id)?.helper === undefined && itemIds.has(id)) {
            report("schema", `${at}.accepts[${j}]`, `"${id}" is not a helper`);
          }
        });
      }
      if (component.kind === "upkeep" && !itemTags.has(component.food)) {
        report("dangling_ref", `${at}.food`, `no item has the tag "${component.food}"`);
      }
      if (component.kind === "cooking") {
        checkItem(`${at}.plain`, component.plain);
        if (itemIds.has(component.plain) && !itemsById.get(component.plain)?.dish) {
          report("schema", `${at}.plain`, `"${component.plain}" is not a dish`);
        }
        if (component.needsHeat && mostHeat === 0) {
          report("schema", `${at}.needsHeat`, "nothing gives heat");
        }
      }
      if (component.kind === "processor" && (component.needsHeat ?? 0) > mostHeat) {
        report("schema", `${at}.needsHeat`, "nothing gives this much heat");
      }
      if (
        component.kind === "light" &&
        component.when === "working" &&
        !te.components.some((c) => c.kind === "processor" || c.kind === "accumulator")
      ) {
        report("schema", `${at}.when`, "only something that works can be lit while working");
      }
      if (component.kind === "accumulator") {
        for (const id of Object.keys(component.values)) checkItem(`${at}.values[${id}]`, id);
        checkItem(`${at}.output.item`, component.output.item);
        const smallest = Math.min(...Object.values(component.values));
        if (smallest > component.threshold) {
          report("schema", `${at}.threshold`, "no accepted item fits under the threshold");
        }
      }
    });
  }

  for (const grown of species) {
    const path = `species[${grown.id}]`;
    checkXp(`${path}.xp`, grown.xp);
    if (grown.kind === "tree" || grown.kind === "crop")
      checkSeasons(`${path}.seasons`, grown.seasons);
    if (grown.kind === "tree") {
      if (grown.likes) checkNear(`${path}.likes.near`, grown.likes.near);
      if (!structureIds.has(grown.structure)) {
        report(
          "dangling_ref",
          `${path}.structure`,
          `structure "${grown.structure}" is not defined`,
        );
      }
    } else {
      checkLoot(`${path}.harvest`, grown.harvest);
      if (grown.kind === "crop") checkLoot(`${path}.unripeDrops`, grown.unripeDrops);
      // A cross is two grown species that are not the result (v0.8, 5.1).
      (grown.crosses ?? []).forEach((cross, i) => {
        for (const parent of [cross.a, cross.b]) {
          const of = species.find((s) => s.id === parent);
          if (!of) {
            report("dangling_ref", `${path}.crosses[${i}]`, `species "${parent}" is not defined`);
          } else if (of.kind === "tree" || parent === grown.id) {
            report("schema", `${path}.crosses[${i}]`, `"${parent}" cannot be a parent of it`);
          }
        }
        if (cross.a === cross.b) report("schema", `${path}.crosses[${i}]`, "needs two species");
        checkCondition(`${path}.crosses[${i}].condition`, cross.condition);
      });
    }
  }

  for (const structure of structures) {
    const path = `structures[${structure.id}]`;
    const seen = new Set<string>();
    structure.cells.forEach((cell, i) => {
      checkBlock(`${path}.cells[${i}].block`, cell.block);
      const key = `${cell.dx},${cell.dy},${cell.dz}`;
      if (seen.has(key)) report("schema", `${path}.cells[${i}]`, "two blocks in one cell");
      seen.add(key);
    });
  }

  for (const zone of zoneTemplates) {
    const path = `zoneTemplates[${zone.id}]`;
    const { bounds } = zone;
    const checkCell = (at: string, [x, y]: readonly [number, number, number]) => {
      if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) {
        report("schema", at, "is outside the zone bounds");
      }
    };
    zone.fills.forEach((fill, i) => {
      checkBlock(`${path}.fills[${i}].block`, fill.block);
      checkCell(`${path}.fills[${i}].from`, fill.from);
      checkCell(`${path}.fills[${i}].to`, fill.to);
      if (fill.from.some((value, axis) => value > (fill.to[axis] ?? value))) {
        report("schema", `${path}.fills[${i}]`, "from must not be past to on any axis");
      }
    });
    zone.structures.forEach((placed, i) => {
      const at = `${path}.structures[${i}]`;
      const structure = structures.find((s) => s.id === placed.structure);
      if (!structure) {
        report("dangling_ref", `${at}.structure`, `structure "${placed.structure}" is not defined`);
        return;
      }
      const [x, y, z] = placed.at;
      for (const cell of structure.cells) {
        checkCell(at, [x + cell.dx, y + cell.dy, z + cell.dz]);
        if (z + cell.dz >= ZONE_LAYERS) report("schema", at, "reaches above the top layer");
      }
    });
    zone.tileEntities.forEach((placed, i) => {
      checkTileEntity(`${path}.tileEntities[${i}].def`, placed.def);
      checkCell(`${path}.tileEntities[${i}].at`, placed.at);
    });
    if (zone.spawn.x < bounds.minX || zone.spawn.x > bounds.maxX + 1) {
      report("schema", `${path}.spawn`, "is outside the zone bounds");
    }
    if (zone.spawn.y < bounds.minY || zone.spawn.y > bounds.maxY + 1) {
      report("schema", `${path}.spawn`, "is outside the zone bounds");
    }
    if (zone.giftsBeside) {
      checkTileEntity(`${path}.giftsBeside`, zone.giftsBeside);
      if (!zone.tileEntities.some((te) => te.def === zone.giftsBeside)) {
        report("dangling_ref", `${path}.giftsBeside`, "the zone does not place this tile entity");
      }
    } else if (zone.gifts.length > 0) {
      report("schema", `${path}.giftsBeside`, "gifts need a tile entity to appear beside");
    }
    zone.gifts.forEach((gift, i) => {
      const at = `${path}.gifts[${i}]`;
      checkItem(`${at}.item`, gift.item);
      gift.whenNone.items.forEach((id, j) => checkItem(`${at}.whenNone.items[${j}]`, id));
      gift.whenNone.blocks?.forEach((id, j) => checkBlock(`${at}.whenNone.blocks[${j}]`, id));
      gift.whenNone.blockTags?.forEach((tag, j) =>
        checkBlockTag(`${at}.whenNone.blockTags[${j}]`, tag),
      );
      gift.whenNone.tileEntities?.forEach((id, j) =>
        checkTileEntity(`${at}.whenNone.tileEntities[${j}]`, id),
      );
    });
  }

  for (const skill of skills) {
    const path = `skills[${skill.id}]`;
    checkString(`${path}.name`, skill.name);
    checkString(`${path}.description`, skill.description);
    checkSprite(`${path}.icon`, skill.icon);
  }

  for (const fluid of fluids) {
    checkString(`fluids[${fluid.id}].name`, fluid.name);
    checkSprite(`fluids[${fluid.id}].sprite`, fluid.sprite);
    fluid.alloy?.forEach((part, i) => {
      checkFluid(`fluids[${fluid.id}].alloy[${i}].fluid`, part.fluid);
      if (part.fluid === fluid.id) {
        report("schema", `fluids[${fluid.id}].alloy[${i}]`, "an alloy cannot be made of itself");
      }
    });
  }

  for (const modifier of modifiers) {
    checkString(`modifiers[${modifier.id}].name`, modifier.name);
  }

  // The calendar: every weather a season can bring exists, and so does every modifier named.
  const modifierIds = new Set(modifiers.map((m) => m.id));
  const checkModifiers = (path: string, ids: readonly string[]) => {
    for (const id of ids) {
      if (!modifierIds.has(id)) report("dangling_ref", path, `modifier "${id}" does not exist`);
    }
  };
  for (const weather of weathers) {
    checkString(`weathers[${weather.id}].name`, weather.name);
    checkSprite(`weathers[${weather.id}].icon`, weather.icon);
    checkModifiers(`weathers[${weather.id}].modifiers`, weather.modifiers);
  }
  for (const season of seasons) {
    const path = `seasons[${season.id}]`;
    checkString(`${path}.name`, season.name);
    checkSprite(`${path}.icon`, season.icon);
    checkModifiers(`${path}.modifiers`, season.modifiers);
    for (const entry of season.weather) {
      if (!weatherIds.has(entry.id)) {
        report("dangling_ref", `${path}.weather`, `weather "${entry.id}" does not exist`);
      }
    }
  }
  // Brews (v0.7, 5.4, D-252): a brew's modifier exists, a cauldron's recipes are
  // brews of a base and 1 to 4 reagents, and no two brews ask for the same thing.
  for (const item of items) {
    if (item.use?.kind !== "brew") continue;
    const path = `items[${item.id}].use`;
    if (item.use.modifier) checkModifiers(`${path}.modifier`, [item.use.modifier]);
    const needs = item.use.brew === "potion" || item.use.brew === "elixir";
    if (needs !== (item.use.modifier !== undefined)) {
      report("schema", path, "a potion or an elixir holds a modifier, and nothing else does");
    }
  }
  const cauldronStations = new Set(
    tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "cauldron" ? [c.station] : [])),
    ),
  );
  const brewKeys = new Map<string, string>();
  for (const recipe of recipes) {
    const path = `recipes[${recipe.id}]`;
    const atCauldron = cauldronStations.has(recipe.station);
    if (atCauldron !== (recipe.brew !== undefined)) {
      report(
        "schema",
        `${path}.brew`,
        "a recipe at a cauldron is a brew, and a brew is at a cauldron",
      );
      continue;
    }
    if (!recipe.brew) continue;
    if (recipe.inputs.length < 2 || recipe.inputs.length > 5) {
      report("schema", `${path}.inputs`, "a brew is a base and 1 to 4 reagents");
    }
    const key = [
      recipe.station,
      ...recipe.inputs.map((one) => ("item" in one.ref ? one.ref.item : `#${one.ref.tag}`)),
      recipe.brew.stirs,
    ].join("|");
    const other = brewKeys.get(key);
    if (other) report("schema", `${path}.inputs`, `brews the same as ${other}`);
    brewKeys.set(key, recipe.id);
  }

  if (seasons.length > 0 && weathers.length === 0) {
    report("dangling_ref", "weathers", "a calendar with seasons needs at least one weather");
  }

  // Land plots: a feature names real things and stays inside its plot.
  const plotSize = balance.plots.size;
  for (const feature of plotFeatures) {
    const path = `plotFeatures[${feature.id}]`;
    checkString(`${path}.name`, feature.name);
    checkString(`${path}.text`, feature.text);
    checkSprite(`${path}.icon`, feature.icon);
    const ordered = (at: string, from: readonly number[], to: readonly number[]) => {
      if (from.some((value, axis) => value > (to[axis] ?? value))) {
        report("schema", at, "from must not be past to on any axis");
      }
    };
    feature.fills.forEach((fill, i) => {
      checkBlock(`${path}.fills[${i}].block`, fill.block);
      ordered(`${path}.fills[${i}]`, fill.from, fill.to);
    });
    feature.structures.forEach((placed, i) => {
      const at = `${path}.structures[${i}]`;
      const structure = structures.find((s) => s.id === placed.structure);
      if (!structure) {
        report("dangling_ref", `${at}.structure`, `structure "${placed.structure}" is not defined`);
        return;
      }
      const [x, y, z] = placed.at;
      for (const cell of structure.cells) {
        const cx = x + cell.dx;
        const cy = y + cell.dy;
        if (cx < 0 || cx >= plotSize || cy < 0 || cy >= plotSize) {
          report("schema", at, "reaches outside the plot");
        }
        if (z + cell.dz >= ZONE_LAYERS) report("schema", at, "reaches above the top layer");
      }
    });
    feature.tileEntities.forEach((placed, i) => {
      checkTileEntity(`${path}.tileEntities[${i}].def`, placed.def);
    });
    (feature.open ?? []).forEach((area, i) => ordered(`${path}.open[${i}]`, area.from, area.to));
  }
  for (const outcome of podOutcomes) {
    const path = `podOutcomes[${outcome.id}]`;
    checkString(`${path}.name`, outcome.name);
    const { effect } = outcome;
    if (effect.kind === "items") checkLoot(`${path}.effect.loot`, effect.loot);
    if (effect.kind === "show") checkSprite(`${path}.effect.fx`, effect.fx);
    if (effect.kind === "buff") checkModifiers(`${path}.effect.modifier`, [effect.modifier]);
  }

  // Villagers: everything they say exists, their trades are theirs alone, and
  // their look is drawn.
  const stationOwners = new Map<string, string>();
  for (const villager of villagers) {
    const path = `villagers[${villager.id}]`;
    checkString(`${path}.name`, villager.name);
    checkString(`${path}.role`, villager.role);
    for (const [mood, keys] of Object.entries(villager.lines)) {
      keys.forEach((key, i) => checkString(`${path}.lines.${mood}[${i}]`, key));
    }
    villager.arrival.forEach((o, i) => checkObjective(`${path}.arrival[${i}]`, o));
    checkVillagerLife(path, villager);
    checkSprite(`${path}.look.hair`, `char.hair.${villager.look.hair}.walk_down`);
    checkSprite(`${path}.look.outfit`, `char.outfit.walk_down@${villager.look.outfit}`);
    const other = stationOwners.get(villager.station);
    if (other !== undefined || machineStations.has(villager.station)) {
      report("schema", `${path}.station`, `the station is already ${other ?? "a machine's"}`);
    }
    stationOwners.set(villager.station, villager.id);
    if (!recipes.some((recipe) => recipe.station === villager.station)) {
      report("dangling_ref", `${path}.station`, "has no trades");
    }
    // What they buy must be something with a price (5.10).
    villager.buys?.refs.forEach((ref, i) => {
      checkItemRef(`${path}.buys.refs[${i}]`, ref);
      const priced = items.some(
        (item) =>
          item.sellPrice !== undefined &&
          ("item" in ref ? item.id === ref.item : item.tags.includes(ref.tag)),
      );
      if (!priced) report("schema", `${path}.buys.refs[${i}]`, "nothing it names has a price");
    });
  }
  // Chains: steps of a villager who exists, numbered from 1 with no gaps, the
  // first open at 0 hearts and never fewer hearts than the step before (5.3).
  const stepsOf = new Map<string, ChainStepDef[]>();
  for (const step of chainSteps) {
    const path = `chainSteps[${step.id}]`;
    if (!villagers.some((villager) => villager.id === step.villager)) {
      report("dangling_ref", `${path}.villager`, `"${step.villager}" is not a villager`);
    }
    if (step.id !== `chain.${step.villager.slice("villager.".length)}.${step.step}`) {
      report("schema", `${path}.id`, "must be chain.<villager>.<step>");
    }
    checkString(`${path}.name`, step.name);
    checkString(`${path}.text`, step.text);
    step.objectives.forEach((o, i) => checkObjective(`${path}.objectives[${i}]`, o));
    step.rewards.items?.forEach((reward, i) => {
      if (!itemIds.has(reward.item)) {
        report("dangling_ref", `${path}.rewards.items[${i}]`, `"${reward.item}" is not defined`);
      }
    });
    stepsOf.set(step.villager, [...(stepsOf.get(step.villager) ?? []), step]);
  }
  for (const [who, steps] of stepsOf) {
    steps.forEach((step, i) => {
      const path = `chainSteps[${step.id}]`;
      if (step.step !== i + 1) {
        report("schema", `${path}.step`, `${who}'s steps must run 1, 2, 3 in order`);
      }
      if (i === 0 && step.hearts !== 0)
        report("schema", `${path}.hearts`, "a first step opens at 0");
      const before = steps[i - 1];
      if (before && step.hearts < before.hearts) {
        report("schema", `${path}.hearts`, "needs fewer hearts than the step before");
      }
    });
  }

  // Weapons (5.11, D-098, acceptance test 204): a class, known patterns and
  // the numbers each pattern needs. A signature weapon belongs to the one
  // villager who names it; every other weapon is held as exactly one item.
  const statusIds = new Set(statuses.map((one) => one.id));
  for (const status of statuses) {
    const path = `statuses[${status.id}]`;
    checkString(`${path}.name`, status.name);
    checkSprite(`${path}.icon`, status.icon);
    if (status.effects.length === 0 && status.perSec === 0) {
      report("schema", path, "changes nothing: give it effects or a loss each second");
    }
  }
  for (const weapon of weapons) {
    const path = `weapons[${weapon.id}]`;
    checkString(`${path}.name`, weapon.name);
    checkString(`${path}.description`, weapon.description);
    if (!weapon.attacks.some((attack) => attack.every === undefined)) {
      report("schema", `${path}.attacks`, "needs an attack that comes every time");
    }
    weapon.attacks.forEach((attack, i) => {
      const at = `${path}.attacks[${i}]`;
      if (LASTING_PATTERNS.includes(attack.pattern) && attack.sec === undefined) {
        report("schema", `${at}.sec`, `a ${attack.pattern} says how long it lasts`);
      }
      if (COUNTED_PATTERNS.includes(attack.pattern) && (attack.count ?? 1) < 2) {
        report("schema", `${at}.count`, `a ${attack.pattern} is two things or more`);
      }
      if (AREA_PATTERNS.includes(attack.pattern) && attack.radius === undefined) {
        report("schema", `${at}.radius`, `a ${attack.pattern} says how far it reaches`);
      }
      const effect = attack.effect;
      if (effect?.startsWith("status.") && !statusIds.has(effect)) {
        report("dangling_ref", `${at}.effect`, `status "${effect}" is not defined`);
      }
    });
    if (weapon.villager !== undefined) {
      const owner = villagers.find((one) => one.id === weapon.villager);
      if (!owner) {
        report("dangling_ref", `${path}.villager`, `"${weapon.villager}" is not a villager`);
      } else if (owner.weapon !== weapon.id) {
        report("schema", `${path}.villager`, `${owner.id} names another weapon`);
      }
    }
    const held = items.filter((item) => item.weapon === weapon.id);
    // A guard golem's slam is fought with by guard golems alone, held by no one (D-363).
    if (weapon.villager === undefined && weapon.id !== GOLEM_WEAPON && held.length !== 1) {
      report("schema", path, `must be held as exactly one item, found ${held.length}`);
    }
    if (weapon.villager !== undefined && held.length > 0) {
      report("schema", path, "is a villager's own and no item may hold it");
    }
  }
  for (const villager of villagers) {
    if (!weapons.some((weapon) => weapon.id === villager.weapon)) {
      report(
        "dangling_ref",
        `villagers[${villager.id}].weapon`,
        `"${villager.weapon}" is not defined`,
      );
    }
  }
  for (const item of items) {
    if (item.weapon === undefined) continue;
    const path = `items[${item.id}]`;
    if (!weapons.some((weapon) => weapon.id === item.weapon)) {
      report("dangling_ref", `${path}.weapon`, `"${item.weapon}" is not defined`);
    }
    if (item.maxStack !== 1) report("schema", `${path}.maxStack`, "a weapon does not stack");
  }

  // Creatures (5.11): every attack is shown before it lands, what it names
  // exists, and a boss's phases go down from full health.
  const creatureIds = new Set(creatures.map((one) => one.id));
  for (const creature of creatures) {
    const path = `creatures[${creature.id}]`;
    checkString(`${path}.name`, creature.name);
    checkSprite(`${path}.sprite`, creature.sprite);
    checkLoot(`${path}.drops`, creature.drops);
    checkXp(`${path}.xp`, creature.xp);
    for (const ref of creature.calmedBy ?? []) checkItemRef(`${path}.calmedBy`, ref);
    for (const one of creature.soothed?.gives ?? []) checkItem(`${path}.soothed`, one.item);
    for (const one of creature.champion?.gives ?? []) checkItem(`${path}.champion`, one.item);
    const all = [creature.attacks, ...(creature.phases ?? []).map((p) => p.attacks)].flat();
    all.forEach((attack, i) => {
      const at = `${path}.attacks[${i}]`;
      if (attack.windupSec < balance.combat.telegraphMinSec) {
        report(
          "schema",
          `${at}.windupSec`,
          `is shown for at least ${balance.combat.telegraphMinSec} s`,
        );
      }
      const effect = attack.effect;
      if (effect?.startsWith("status.") && !statusIds.has(effect)) {
        report("dangling_ref", `${at}.effect`, `status "${effect}" is not defined`);
      }
      if (attack.kind === "summon" && attack.summons === undefined) {
        report("schema", `${at}.summons`, "a summon says what it calls");
      }
      if (attack.summons !== undefined && !creatureIds.has(attack.summons)) {
        report("dangling_ref", `${at}.summons`, `creature "${attack.summons}" is not defined`);
      }
      if (attack.weakTo !== undefined) {
        checkItem(`${at}.weakTo`, attack.weakTo);
        if (attack.dizzySec === undefined || attack.dizzyDamageMul === undefined) {
          report("schema", at, "an opening says how long and how much more it is hurt");
        }
      }
    });
    if (creature.behavior === "boss") {
      const phases = creature.phases ?? [];
      if (phases[0]?.below !== 1)
        report("schema", `${path}.phases`, "the first phase starts at full health (1)");
      if (phases.some((phase, i) => i > 0 && phase.below >= (phases[i - 1]?.below ?? 1))) {
        report("schema", `${path}.phases`, "each phase starts lower than the one before");
      }
      if (!creature.soothed) report("schema", path, "a boss gives something when soothed (D-107)");
    } else if (creature.phases !== undefined) {
      report("schema", `${path}.phases`, "only a boss has phases");
    }
    if (
      creature.behavior !== "boss" &&
      all.length === 0 &&
      creature.behavior !== "drifter" &&
      !creature.brittle
    ) {
      report("schema", `${path}.attacks`, "a creature that fights has an attack");
    }
  }

  // Murals, rooms and dungeons (D-106, 5.12).
  for (const mural of murals) {
    const path = `murals[${mural.id}]`;
    checkString(`${path}.name`, mural.name);
    mural.lines.forEach((line, i) => checkString(`${path}.lines[${i}]`, line));
    checkSprite(`${path}.sprite`, mural.sprite);
  }
  const fixturesById = new Map(tileEntities.map((te) => [te.id, te]));
  const roleOf = (te: string) =>
    fixturesById.get(te)?.components.find((c) => c.kind === "fixture")?.role;
  for (const room of rooms) {
    const path = `rooms[${room.id}]`;
    checkString(`${path}.name`, room.name);
    for (const [char, column] of Object.entries(room.legend)) {
      for (const block of column.blocks ?? []) checkBlock(`${path}.legend[${char}]`, block);
      if (column.te !== undefined) checkTileEntity(`${path}.legend[${char}]`, column.te);
      // An aspect lock or well names its aspect, a reagent shelf what it gives (5.10).
      const role = column.te === undefined ? undefined : roleOf(column.te);
      const named = role === "aspect_lock" || role === "jar_source";
      if (named !== (column.aspect !== undefined)) {
        report(
          "schema",
          `${path}.legend[${char}]`,
          "an aspect lock or well, and only one, names an aspect",
        );
      }
      if (column.aspect !== undefined && !aspects.some((one) => one.id === column.aspect)) {
        report(
          "dangling_ref",
          `${path}.legend[${char}]`,
          `aspect "${column.aspect}" is not defined`,
        );
      }
      // A cross lock or a pollen bloom names its species (v0.8, 5.15).
      const crossing = role === "cross_lock" || role === "pollen_source";
      if (crossing !== (column.species !== undefined)) {
        report(
          "schema",
          `${path}.legend[${char}]`,
          "a cross lock or pollen bloom, and only one, names a species",
        );
      }
      if (column.species !== undefined && !speciesIds.has(column.species)) {
        report(
          "dangling_ref",
          `${path}.legend[${char}]`,
          `species "${column.species}" is not defined`,
        );
      }
      if ((role === "reagent") !== (column.gives !== undefined)) {
        report("schema", `${path}.legend[${char}]`, "a reagent shelf, and only one, gives an item");
      }
      if (column.gives !== undefined) checkItem(`${path}.legend[${char}]`, column.gives);
    }
    // A cross room names the species it grows, and only a cross room does (v0.8, 5.15).
    if ((room.puzzle?.kind === "cross") !== (room.puzzle?.species !== undefined)) {
      report(
        "schema",
        `${path}.puzzle`,
        "a cross puzzle names its species, and only a cross puzzle",
      );
    }
    if (room.puzzle?.species !== undefined && !speciesIds.has(room.puzzle.species)) {
      report("dangling_ref", `${path}.puzzle.species`, `"${room.puzzle.species}" is not defined`);
    }
    // A brew room's recipe is a brew of its cauldron, and its shelves hold all it takes (5.10).
    if ((room.puzzle?.kind === "brew") !== (room.puzzle?.recipe !== undefined)) {
      report("schema", `${path}.puzzle`, "a brew puzzle names its recipe, and only a brew puzzle");
    }
    if (room.puzzle?.kind === "brew" && room.puzzle.recipe !== undefined) {
      const recipe = recipes.find((one) => one.id === room.puzzle?.recipe);
      const cells = room.rows.flatMap((row) => [...row]).map((char) => room.legend[char]);
      const cauldron = cells
        .map((column) => (column?.te === undefined ? undefined : fixturesById.get(column.te)))
        .find((te) => te?.components.some((c) => c.kind === "fixture" && c.role === "brew"));
      const station = cauldron?.components.find((c) => c.kind === "cauldron");
      if (!recipe || !recipe.brew) {
        report("dangling_ref", `${path}.puzzle.recipe`, "is not a brew");
      } else if (station?.kind !== "cauldron" || station.station !== recipe.station) {
        report("schema", `${path}.puzzle.recipe`, "is not brewed in the room's cauldron");
      } else {
        const shelves = cells.flatMap((column) => (column?.gives ? [column.gives] : []));
        const has = (ref: (typeof recipe.inputs)[number]["ref"]) =>
          shelves.some((id) =>
            "item" in ref
              ? ref.item === id
              : (items.find((one) => one.id === id)?.tags ?? []).includes(ref.tag),
          );
        for (const input of recipe.inputs) {
          if (!has(input.ref)) {
            report("unsolvable", `${path}.puzzle.recipe`, "a reagent it takes is on no shelf");
          }
        }
        if (recipe.brew.bottled !== false && !has({ tag: "bottle" })) {
          report("unsolvable", `${path}.puzzle.recipe`, "it fills bottles and no shelf has them");
        }
      }
    }
    for (const spawn of [...(room.spawns ?? []), ...(room.waves ?? []).flat()]) {
      if (!creatureIds.has(spawn.creature)) {
        report("dangling_ref", `${path}.spawns`, `creature "${spawn.creature}" is not defined`);
      }
    }
    // A trial is its waves, called by a totem (D-115).
    if ((room.puzzle?.kind === "trial") !== (room.waves !== undefined)) {
      report("schema", `${path}.waves`, "a trial puzzle has waves, and only a trial does");
    }
    for (const chest of room.chests ?? []) {
      for (const one of chest.items ?? []) checkItem(`${path}.chests`, one.item);
      if (chest.loot) checkLoot(`${path}.chests`, chest.loot);
    }
    for (const one of room.puzzle?.gives ?? []) checkItem(`${path}.puzzle.gives`, one.item);
    // Its own ground and its look (D-269).
    if (room.ground !== undefined) checkBlock(`${path}.ground`, room.ground);
    room.look?.decor?.sprites.forEach((sprite, i) =>
      checkSprite(`${path}.look.decor.sprites[${i}]`, sprite),
    );
    // A trapped villager is freed by the room's puzzle and comes on its flag (D-152).
    if (room.captive) {
      const who = villagers.find((one) => one.id === room.captive?.villager);
      const flag = `freed.${room.captive.villager}`;
      if (!who) {
        report(
          "dangling_ref",
          `${path}.captive`,
          `villager "${room.captive.villager}" is not defined`,
        );
      } else if (!who.arrival.some((one) => "flag" in one && one.flag === flag)) {
        report("schema", `${path}.captive`, `${who.id} arrives on the flag "${flag}"`);
      }
      if (!room.puzzle)
        report("schema", `${path}.captive`, "a trapped villager waits for a puzzle");
    }
  }
  const placedRooms = new Set<string>();
  for (const dungeon of dungeons) {
    const path = `dungeons[${dungeon.id}]`;
    checkString(`${path}.name`, dungeon.name);
    checkString(`${path}.theme`, dungeon.theme);
    const template = zoneTemplates.find((one) => one.id === dungeon.template);
    if (!template)
      report("dangling_ref", `${path}.template`, `"${dungeon.template}" is not defined`);
    else if (template.kind !== "dungeon" && template.kind !== "island")
      report("schema", `${path}.template`, "is not a dungeon or island zone");
    for (const quest of dungeon.docksAfter) {
      if (!questIds.has(quest))
        report("dangling_ref", `${path}.docksAfter`, `quest "${quest}" is not defined`);
    }
    // A biome island's map is reached by sky-boat; every other dungeon docks (v0.5, 5.6).
    const ofIsland = islands.some((one) => one.dungeon === dungeon.id);
    if (ofIsland && dungeon.dock) report("schema", `${path}.dock`, "an island's map never docks");
    if (!ofIsland && !dungeon.dock) report("schema", `${path}.dock`, "is needed to dock");
    if (dungeon.dock && !blockIds.has(dungeon.dock.pier)) {
      report("dangling_ref", `${path}.dock.pier`, `block "${dungeon.dock.pier}" is not defined`);
    }
    const home = zoneTemplates.find((one) => one.kind === undefined || one.kind === "home");
    if (dungeon.dock && home) {
      const [dx, dy] = dungeon.dock.at;
      if (dx > home.bounds.maxX || dy > home.bounds.maxY) {
        report("schema", `${path}.dock.at`, "is outside the home zone");
      }
    }
    for (const floor of dungeon.floors) {
      checkString(`${path}.floors[${floor.id}].name`, floor.name);
      checkBlock(`${path}.floors[${floor.id}].ground`, floor.ground);
      checkBlock(`${path}.floors[${floor.id}].wall`, floor.wall);
      for (const one of floor.rooms) {
        if (placedRooms.has(one.room))
          report("schema", path, `room "${one.room}" is in two dungeons`);
        placedRooms.add(one.room);
      }
    }
    checkItem(`${path}.item`, dungeon.item);
    checkItem(`${path}.keystone`, dungeon.keystone);
    if (!murals.some((one) => one.id === dungeon.mural)) {
      report("dangling_ref", `${path}.mural`, `mural "${dungeon.mural}" is not defined`);
    }
    const keeper = creatures.find((one) => one.id === dungeon.keeper);
    const mini = creatures.find((one) => one.id === dungeon.miniBoss);
    if (!keeper || keeper.behavior !== "boss" || keeper.soothed?.stays !== true) {
      report("schema", `${path}.keeper`, "is a boss that stays when soothed (D-107)");
    } else if (!keeper.soothed.gives.some((one) => one.item === dungeon.keystone)) {
      report("schema", `${path}.keeper`, "gives the Keystone Seed when soothed");
    }
    // A boss that hides needs places to hide (D-182), one that dives a mound
    // to bump into (D-183) and one that charges a pillar to run into (D-187),
    // in every room it is put.
    for (const one of dungeon.floors.flatMap((floor) => floor.rooms)) {
      const room = rooms.find((r) => r.id === one.room);
      for (const spawn of room?.spawns ?? []) {
        const def = creatures.find((c) => c.id === spawn.creature);
        const charge = [...(def?.attacks ?? []), ...(def?.phases ?? []).flatMap((p) => p.attacks)]
          .map((attack) => attack.stuckOn)
          .find((one) => one !== undefined);
        // Strands that leave a boss dizzy are drawn from its room's wells (5.10).
        if (room && def?.strands && def.strands.soothes !== true) {
          const wells = room.rows
            .flatMap((row) => [...row])
            .filter((char) => {
              const te = room.legend[char];
              return te?.te !== undefined && roleOf(te.te) === "jar_source";
            }).length;
          if (wells === 0) {
            report(
              "schema",
              `rooms[${room.id}]`,
              `${spawn.creature} needs aspect wells in its room`,
            );
          }
        }
        const role = def?.hides?.in ?? def?.dives?.under ?? charge;
        if (!role || !room) continue;
        const pieces = room.rows
          .flatMap((row) => [...row])
          .filter((char) => {
            const te = room.legend[char];
            return te !== undefined && "te" in te && te.te !== undefined && roleOf(te.te) === role;
          }).length;
        if (pieces < 2) {
          report(
            "schema",
            `rooms[${room.id}]`,
            `${spawn.creature} needs two or more pieces of role ${role}`,
          );
        }
      }
    }
    if (!mini || mini.behavior !== "boss") {
      report("schema", `${path}.miniBoss`, "is a boss");
    } else if (!mini.soothed?.gives.some((one) => one.item === dungeon.item)) {
      report("schema", `${path}.miniBoss`, "gives the dungeon item when soothed");
    }
    const walk = walkDungeon(dungeon, {
      room: (id) => rooms.find((one) => one.id === id),
      role: roleOf,
      blocksMovement: (te) => fixturesById.get(te)?.blocksMovement === true,
      slippery: (block) => blocks.some((one) => one.id === block && one.slippery === true),
      glide: glideOf(items.find((one) => one.id === dungeon.item)),
      parents: (aspect) => {
        const parents = aspects.find((one) => one.id === aspect)?.parents;
        return parents?.length === 2 ? parents : undefined;
      },
      crosses: (id) => {
        const grown = species.find((one) => one.id === id);
        const crosses = grown && grown.kind !== "tree" ? (grown.crosses ?? []) : [];
        return crosses.map((one) => [one.a, one.b] as const);
      },
      seedOf: (id) =>
        items.find((item) => {
          const te = item.places ? fixturesById.get(item.places) : undefined;
          return te?.components.some((c) => c.kind === "growable" && c.species === id) === true;
        })?.id,
      ...(ofIsland
        ? {
            isDock: (te: string) =>
              tileEntities.some(
                (one) => one.id === te && one.components.some((c) => c.kind === "dock"),
              ),
          }
        : {}),
    });
    for (const problem of walk.problems) report("unsolvable", problem.path, problem.message);
  }

  // The Town (docs/25-milestone-v0.4-spec.md, 5.5, 5.6 and 5.17).
  for (const structure of structures) {
    (structure.pieces ?? []).forEach((piece, i) =>
      checkTileEntity(`structures[${structure.id}].pieces[${i}]`, piece.te),
    );
  }
  for (const milestone of milestones) {
    const path = `milestones[${milestone.id}]`;
    checkString(`${path}.name`, milestone.name);
    checkObjective(`${path}.objective`, milestone.objective);
    // A day's milestone counts what a character did that day, so it is a count.
    if (milestone.kind === "daily" && !("count" in milestone.objective)) {
      report("schema", `${path}.objective`, "a daily milestone is a count of what was done");
    }
  }
  const { merit: meritRules, requests: requestRules } = balance;
  /** The most Merit a test week gives (5.15): every daily milestone and request, no lifetime ones. */
  const weekOfMerit =
    7 *
    (meritRules.dailyCount * meritRules.daily +
      meritRules.allThree +
      requestRules.max * requestRules.merit);
  for (const one of licenses) {
    const path = `licenses[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    checkSprite(`${path}.icon`, one.icon);
    one.requires.forEach((o, i) => checkObjective(`${path}.requires[${i}]`, o));
    if (one.merit > weekOfMerit) {
      report("schema", `${path}.merit`, `is more than a week of Merit (${weekOfMerit})`);
    }
  }
  for (const one of projects) {
    const path = `projects[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    checkSprite(`${path}.icon`, one.icon);
    one.needs.forEach((need, i) => checkItem(`${path}.needs[${i}]`, need.item));
    (one.fluids ?? []).forEach((need, i) => {
      if (!fluidIds.has(need.fluid)) {
        report("dangling_ref", `${path}.fluids[${i}]`, `fluid "${need.fluid}" is not defined`);
      }
    });
    one.requires.forEach((o, i) => checkObjective(`${path}.requires[${i}]`, o));
    const built = structures.find((s) => s.id === one.structure);
    if (!built) report("dangling_ref", `${path}.structure`, `"${one.structure}" is not defined`);
    else if (!(built.pieces ?? []).some((piece) => piece.te === one.piece)) {
      report("schema", `${path}.piece`, "is not one of its structure's pieces");
    }
  }
  const serviceKeys = new Set<string>();
  for (const one of services) {
    const path = `services[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    if (!villagers.some((villager) => villager.id === one.villager)) {
      report("dangling_ref", `${path}.villager`, `"${one.villager}" is not a villager`);
    }
    const key = `${one.villager}/${one.kind}`;
    if (serviceKeys.has(key)) report("schema", path, "a villager offers each service once");
    serviceKeys.add(key);
  }
  for (const one of animals) {
    const path = `animals[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkSprite(`${path}.sprite`, one.sprite);
    checkSprite(`${path}.sleep`, one.sleep);
    checkItem(`${path}.product`, one.product);
    one.feed.forEach((ref, i) => checkItemRef(`${path}.feed[${i}]`, ref));
  }
  for (const one of pets) {
    const path = `pets[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.description`, one.description);
    checkSprite(`${path}.sprite`, one.sprite);
    checkSprite(`${path}.sleep`, one.sleep);
    one.finds?.entries.forEach((entry, i) => checkItem(`${path}.finds[${i}]`, entry.item));
  }
  for (const one of festivals) {
    const path = `festivals[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    if (!seasonIds.has(one.season)) report("dangling_ref", `${path}.season`, "is not a season");
    if (one.from >= one.to) report("schema", `${path}.to`, "must be after from");
    if (one.day > balance.time.daysPerSeason) {
      report("schema", `${path}.day`, `a season has ${balance.time.daysPerSeason} days`);
    }
    one.stalls.forEach((id, i) => {
      const at = villagers.find((v) => v.id === id);
      if (!at) report("dangling_ref", `${path}.stalls[${i}]`, `"${id}" is not a villager`);
      else if (
        !recipes.some(
          (r) =>
            r.station === at.station &&
            r.requires !== undefined &&
            "festival" in r.requires &&
            r.requires.festival === one.id,
        )
      ) {
        report("dangling_ref", `${path}.stalls[${i}]`, "has no stall trades for this festival");
      }
    });
    one.games.forEach((game, i) => {
      const at = `${path}.games[${i}]`;
      if (game.at < one.from || game.at >= one.to) {
        report("schema", `${at}.at`, "must be inside the festival's hours");
      }
      if ((game.kind === "seed_hunt") !== (game.judge === undefined)) {
        report("schema", `${at}.judge`, "a judged game needs a judge, the seed hunt has none");
      }
      const hides = game.kind === "seed_hunt" || game.kind === "kite";
      if (hides !== (game.pod !== undefined)) {
        report(
          "schema",
          `${at}.pod`,
          "the seed hunt and the kite course hide a pod, and only they",
        );
      }
      if (game.pod) checkItem(`${at}.pod`, game.pod);
      if (game.judge && !villagers.some((v) => v.id === game.judge)) {
        report("dangling_ref", `${at}.judge`, `"${game.judge}" is not a villager`);
      }
      game.prizes.forEach((prize, p) =>
        prize.items.forEach((one, k) => checkItem(`${at}.prizes[${p}].items[${k}]`, one.item)),
      );
    });
  }
  for (const one of caravans) {
    const path = `caravans[${one.id}]`;
    checkString(`${path}.name`, one.name);
    if (!tileEntities.some((te) => te.id === one.dock)) {
      report("dangling_ref", `${path}.dock`, `"${one.dock}" is not a tile entity`);
    }
    if (one.weather && !weatherIds.has(one.weather)) {
      report("dangling_ref", `${path}.weather`, "is not a weather");
    }
    one.days.forEach((day, i) => {
      if (day > balance.time.daysPerSeason) {
        report("schema", `${path}.days[${i}]`, `a season has ${balance.time.daysPerSeason} days`);
      }
    });
    const stock = recipes.filter((r) => r.station === one.station).length;
    if (stock < one.stock) report("schema", `${path}.stock`, `has only ${stock} trades`);
  }
  // The sky chart (v0.5, 5.5 and 5.7): neighbors go both ways, and the boat has somewhere to go.
  const driftIds = new Set(driftKinds.map((one) => one.id));
  for (const one of regions) {
    const path = `regions[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    one.neighbors.forEach((next, i) => {
      const other = regions.find((r) => r.id === next);
      if (!other) report("dangling_ref", `${path}.neighbors[${i}]`, `"${next}" is not a region`);
      else if (next === one.id) report("schema", `${path}.neighbors[${i}]`, "is the region itself");
      else if (!other.neighbors.includes(one.id)) {
        report("schema", `${path}.neighbors[${i}]`, `"${next}" does not name it back`);
      }
    });
    for (const weather of Object.keys(one.weather ?? {})) {
      if (!weatherIds.has(weather)) report("dangling_ref", `${path}.weather`, `"${weather}"`);
    }
    one.drift.forEach((pick, i) => {
      if (!driftIds.has(pick.of)) {
        report("dangling_ref", `${path}.drift[${i}]`, `"${pick.of}" is not a drift kind`);
      }
    });
    checkLoot(`${path}.catch`, one.catch);
  }
  if (regions.length > 0 && !regions.some((one) => !one.storms)) {
    report("schema", "regions", "a sky-boat must be able to go somewhere");
  }
  for (const one of driftKinds) {
    const path = `driftKinds[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    checkBlock(`${path}.ground`, one.ground);
    checkBlock(`${path}.under`, one.under);
    one.spot.forEach((pick, i) => checkBlock(`${path}.spot[${i}]`, pick.of));
    checkLoot(`${path}.finds`, one.finds);
    for (const key of ["radius", "spots", "chests"] as const) {
      if (one[key][0] > one[key][1]) report("schema", `${path}.${key}`, "runs backwards");
    }
  }
  for (const room of rooms) {
    if (!placedRooms.has(room.id)) report("schema", `rooms[${room.id}]`, "is in no dungeon");
  }
  // Biome islands (5.6, D-149).
  for (const one of islands) {
    const path = `islands[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    const region = regions.find((r) => r.id === one.region);
    if (!region) report("dangling_ref", `${path}.region`, `"${one.region}" is not a region`);
    const dungeon = dungeons.find((d) => d.id === one.dungeon);
    if (!dungeon) report("dangling_ref", `${path}.dungeon`, `"${one.dungeon}" is not defined`);
    const template = dungeon && zoneTemplates.find((z) => z.id === dungeon.template);
    if (template && template.kind !== "island") {
      report("schema", `${path}.dungeon`, "its zone is not an island zone");
    }
    if (one.outpost.from[0] > one.outpost.to[0] || one.outpost.from[1] > one.outpost.to[1]) {
      report("schema", `${path}.outpost`, "is inside out");
    }
    for (const group of one.seeded) {
      group.set.forEach((pick, i) => checkBlock(`${path}.seeded[${group.id}].set[${i}]`, pick.of));
      if (group.count > group.cells.length) {
        report("schema", `${path}.seeded[${group.id}].count`, "is more than its cells");
      }
    }
    for (const mark of one.landmarks) checkString(`${path}.landmarks[${mark.id}].name`, mark.name);
    for (const relic of one.relics) checkItem(`${path}.relics`, relic);
    if (!dungeon) continue;
    // What every island has (acceptance 243).
    const laid = layoutOf(dungeon, (id) => rooms.find((r) => r.id === id));
    const surface = laid.filter((r) => r.floorIndex === 0);
    const champions = new Set(creatures.filter((c) => c.champion).map((c) => c.id));
    const camps = laid.filter(
      (r) => r.def.camp && (r.def.spawns ?? []).some((s) => champions.has(s.creature)),
    );
    const enough: [string, number, number][] = [
      ["surface areas", surface.length, 20],
      ["landmarks", one.landmarks.length, 3],
      ["camps led by a champion", camps.length, 2],
      ["puzzles", laid.filter((r) => r.def.puzzle).length, 4],
      ["chests", laid.reduce((n, r) => n + (r.def.chests?.length ?? 0), 0), 3],
      ["relics", one.relics.length, 4],
      ["floors under the surface", dungeon.floors.length - 1, 2],
    ];
    for (const [what, has, needs] of enough) {
      if (has < needs) report("schema", path, `has ${has} ${what}, needs ${needs}`);
    }
    // Seeded spots stand on open ground of the surface (acceptance 242).
    for (const group of one.seeded) {
      const open = group.cells.filter(([x, y]) => {
        const room = surface.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
        if (!room) return false;
        const [lx, ly] = [x - room.x, y - room.y];
        return cellKind(room.def, lx, ly) === "ground" && teAt(room.def, lx, ly) === undefined;
      });
      if (open.length < group.count) {
        report(
          "schema",
          `${path}.seeded[${group.id}]`,
          `has ${open.length} cells on open ground, needs ${group.count}`,
        );
      }
    }
    // A buried chest lies under open ground, away from every seeded spot (D-186).
    const seededCells = new Set(one.seeded.flatMap((g) => g.cells.map(([x, y]) => `${x},${y}`)));
    for (const [x, y] of one.treasure?.cells ?? []) {
      const room = surface.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      const [lx, ly] = room ? [x - room.x, y - room.y] : [0, 0];
      const open =
        room && cellKind(room.def, lx, ly) === "ground" && teAt(room.def, lx, ly) === undefined;
      if (!open || seededCells.has(`${x},${y}`)) {
        report("schema", `${path}.treasure`, `[${x}, ${y}] is not open ground of the surface`);
      }
    }
    if (one.treasure) checkLoot(`${path}.treasure.loot`, one.treasure.loot);
  }

  // The Eddy (5.10): its zones are of their kinds, every id it names exists.
  for (const one of eddies) {
    const path = `eddies[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.text`, one.text);
    one.docksAfter.forEach((quest, i) => {
      if (!questIds.has(quest))
        report("dangling_ref", `${path}.docksAfter[${i}]`, `"${quest}" is not a quest`);
    });
    checkBlock(`${path}.dock.pier`, one.dock.pier);
    for (const [key, kind] of [
      ["islet", "islet"],
      ["arena", "eddy"],
    ] as const) {
      const template = zoneTemplates.find((z) => z.id === one[key]);
      if (!template)
        report("dangling_ref", `${path}.${key}`, `"${one[key]}" is not a zone template`);
      else if (template.kind !== kind)
        report("schema", `${path}.${key}`, `its zone is not of kind ${kind}`);
    }
    const islet = zoneTemplates.find((z) => z.id === one.islet);
    if (islet && !islet.tileEntities.some((te) => te.def === one.stone)) {
      report("schema", `${path}.stone`, "is not on its islet");
    }
    if (!tileEntityIds.has(one.stone))
      report("dangling_ref", `${path}.stone`, `"${one.stone}" is not defined`);
    checkItem(`${path}.token`, one.token);
    const known = new Set(creatures.map((c) => c.id));
    if (!one.waves.some((wave) => wave.depth === 1))
      report("schema", `${path}.waves`, "needs depth 1");
    one.waves.forEach((wave, i) =>
      wave.creatures.forEach((id, j) => {
        if (!known.has(id))
          report(
            "dangling_ref",
            `${path}.waves[${i}].creatures[${j}]`,
            `"${id}" is not a creature`,
          );
      }),
    );
    if (!known.has(one.boss))
      report("dangling_ref", `${path}.boss`, `"${one.boss}" is not a creature`);
    const ids = new Set<string>();
    for (const boon of one.boons) {
      const at = `${path}.boons[${boon.id}]`;
      if (ids.has(boon.id)) report("schema", at, "is there twice");
      ids.add(boon.id);
      checkString(`${at}.name`, boon.name);
      checkString(`${at}.text`, boon.text);
      checkSprite(`${at}.icon`, boon.icon);
      const does = [boon.modifier, boon.heal, boon.weapon].filter((x) => x !== undefined).length;
      if (does !== 1)
        report("schema", at, "does exactly one thing: a modifier, a heal or a weapon");
      if (boon.modifier) checkModifiers(`${at}.modifier`, [boon.modifier]);
      if (boon.weapon) {
        checkItem(`${at}.weapon`, boon.weapon);
        if (!itemsById.get(boon.weapon)?.weapon)
          report("schema", `${at}.weapon`, "is not a weapon");
      }
    }
    if (one.boons.length < Math.max(...balance.eddy.offer)) {
      report("schema", `${path}.boons`, "fewer than the largest offer");
    }
    checkLoot(`${path}.chest`, one.chest);
  }

  // Callings (v0.7, 5.1): every name, sprite, skill, tool and weapon exists,
  // perks come at distinct ranks in order, and a weapon is a weapon.
  for (const one of callings) {
    const path = `callings[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.description`, one.description);
    checkString(`${path}.title`, one.title);
    checkSprite(`${path}.icon`, one.icon);
    one.xp.forEach((xp, i) => {
      if (!skillIds.has(xp.skill))
        report("dangling_ref", `${path}.xp[${i}]`, `"${xp.skill}" is not a skill`);
    });
    checkItem(`${path}.tool`, one.tool);
    one.perks.forEach((perk, i) => {
      checkString(`${path}.perks[${i}].name`, perk.name);
      if (i > 0 && perk.rank <= (one.perks[i - 1]?.rank ?? 0))
        report("schema", `${path}.perks[${i}]`, "comes at a rank after the perk before it");
    });
    checkString(`${path}.capstone.name`, one.capstone.name);
    checkString(`${path}.capstone.text`, one.capstone.text);
    one.weapons.forEach((weapon, i) => {
      checkItem(`${path}.weapons[${i}]`, weapon.item);
      if (itemsById.get(weapon.item) && !itemsById.get(weapon.item)?.weapon)
        report("schema", `${path}.weapons[${i}]`, "is not a weapon");
    });
  }

  // Enchants (v0.7, 5.7): every name and rune exists.
  for (const one of enchants) {
    const path = `enchants[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.description`, one.description);
    checkItem(`${path}.rune`, one.rune);
  }

  // Quirks (v0.7, 5.11, D-239): flavor, never power, so no attack, cooldown,
  // crit or defense, and something to do.
  const POWER = ["attackPower", "attackCooldown", "critChance", "defense"];
  for (const one of quirks) {
    const path = `quirks[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.description`, one.description);
    for (const effect of one.effects ?? []) {
      if (POWER.some((stat) => effect.stat === stat || effect.stat.startsWith(`${stat}.`))) {
        report("schema", `${path}.effects`, `a quirk never changes ${effect.stat} (D-239)`);
      }
    }
    if (!one.effects?.length && one.magnet === undefined && one.look === undefined) {
      report("schema", path, "a quirk needs effects, a magnet or a look");
    }
  }

  // Aspectry (v0.7, 5.6, test 315): every compound's parents exist, every
  // entry's ends and costs name aspects and its needs entries, with no loop,
  // its puzzle can be solved for any character, and every thing a scan, the
  // Alembic or an infusion reads carries aspects.
  const aspectById = new Map(aspects.map((one) => [one.id, one] as const));
  for (const one of aspects) {
    const path = `aspects[${one.id}]`;
    checkString(`${path}.name`, one.name);
    one.parents.forEach((parent, i) => {
      if (!aspectById.has(parent) || parent === one.id)
        report("dangling_ref", `${path}.parents[${i}]`, `"${parent}" is not another aspect`);
    });
  }
  const checkAspect = (path: string, id: string) => {
    if (!aspectById.has(id)) report("dangling_ref", path, `"${id}" is not an aspect`);
  };
  for (const [key, table] of [
    ["aspectsByTag", raw.aspectsByTag ?? {}],
    ["aspectsById", raw.aspectsById ?? {}],
  ] as const) {
    for (const [of, parts] of Object.entries(table)) {
      parts.forEach(([id], i) => checkAspect(`${key}[${of}][${i}]`, id));
    }
  }
  const researchIds = new Set(research.map((one) => one.id));
  for (const one of research) {
    const path = `research[${one.id}]`;
    checkString(`${path}.name`, one.name);
    checkString(`${path}.description`, one.description);
    one.ends.forEach((id, i) => checkAspect(`${path}.ends[${i}]`, id));
    one.cost.forEach((part, i) => checkAspect(`${path}.cost[${i}]`, part.aspect));
    one.needs.forEach((id, i) => {
      if (!researchIds.has(id))
        report("dangling_ref", `${path}.needs[${i}]`, `"${id}" is not an entry`);
    });
    checkCondition(`${path}.requires`, one.requires);
    if (one.ends.every((id) => aspectById.has(id))) {
      for (const character of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
        const puzzle = makePuzzle(one, character, aspectById, balance.research);
        if (!solvePuzzle(puzzle, aspectById)) {
          report("unsolvable", `${path}.ends`, `the puzzle for "${character}" cannot be solved`);
          break;
        }
      }
    }
  }
  {
    const byResearch = new Map(research.map((one) => [one.id, one]));
    const state = new Map<string, "open" | "done">();
    const visit = (id: string): boolean => {
      if (state.get(id) === "done") return false;
      if (state.get(id) === "open") return true;
      state.set(id, "open");
      const looped = (byResearch.get(id)?.needs ?? []).some(visit);
      state.set(id, "done");
      return looped;
    };
    for (const one of research) {
      if (visit(one.id)) {
        report("cycle", `research[${one.id}].needs`, "an entry needs itself");
        break;
      }
    }
  }
  if (aspects.length > 0) {
    const carried = deriveAspects({
      items,
      recipes,
      blocks,
      tileEntities,
      creatures,
      byTag: raw.aspectsByTag ?? {},
      byId: raw.aspectsById ?? {},
    });
    const without = (family: string, list: readonly { id: string }[]) => {
      for (const one of list) {
        if (!carried.has(one.id))
          report("schema", `${family}[${one.id}]`, "carries no aspects, so a scan cannot read it");
      }
    };
    without("items", items);
    without(
      "blocks",
      blocks.filter((one) => !one.unbreakable),
    );
    without("tileEntities", tileEntities);
    without("creatures", creatures);
  }

  for (const recipe of recipes) {
    if (recipe.quality) {
      // The stars land on the outputs, so each must be able to carry them.
      recipe.outputs.forEach((output, i) => {
        const made = itemsById.get(output.item);
        if (made && !made.hasQuality) {
          report(
            "schema",
            `recipes[${recipe.id}].outputs[${i}]`,
            "a quality recipe makes things with stars",
          );
        }
      });
    }
    if (recipe.dailyLimit !== undefined && !villagerStations.has(recipe.station)) {
      report("schema", `recipes[${recipe.id}].dailyLimit`, "only a villager's trade has one");
    }
    if (recipe.pels !== undefined && !villagerStations.has(recipe.station)) {
      report("schema", `recipes[${recipe.id}].pels`, "only a villager's trade takes Pels");
    }
    if (recipe.hearts !== undefined && !villagerStations.has(recipe.station)) {
      report("schema", `recipes[${recipe.id}].hearts`, "only a villager's trade needs hearts");
    }
  }

  // Blooms: one per petal, each opened by a quest that exists.
  const petals = new Set<number>();
  for (const bloom of blooms) {
    const path = `blooms[${bloom.id}]`;
    checkString(`${path}.name`, bloom.name);
    if (!questIds.has(bloom.capstone)) {
      report("dangling_ref", `${path}.capstone`, `quest "${bloom.capstone}" is not defined`);
    }
    if (petals.has(bloom.index)) report("schema", `${path}.index`, "another Bloom has this petal");
    petals.add(bloom.index);
    if (!tileEntities.some((te) => te.looks?.[`petal${bloom.index}`] !== undefined)) {
      report("dangling_ref", `${path}.index`, `nothing has the look "petal${bloom.index}"`);
    }
    // A home that grows grows by whole plots, the same on every side (call 35).
    const start = zoneTemplates.find(
      (one) => one.kind === undefined || one.kind === "home",
    )?.bounds;
    if (bloom.home && start) {
      const sides = [
        start.minX - bloom.home.minX,
        bloom.home.maxX - start.maxX,
        start.minY - bloom.home.minY,
        bloom.home.maxY - start.maxY,
      ];
      if (sides.some((side) => side !== sides[0] || side < 0 || side % balance.plots.size !== 0)) {
        report("schema", `${path}.home`, "grows by whole plots, the same on every side");
      }
    }
  }

  // Materials and tool parts (D-076): every part is of a known material, and
  // every material can be mended.
  const materialIds = new Set(materials.map((m) => m.id));
  const variants = new Set<string>();
  for (const material of materials) {
    const path = `materials[${material.id}]`;
    checkString(`${path}.name`, material.name);
    checkString(`${path}.trait.name`, material.trait.name);
    checkItem(`${path}.repair`, material.repair);
    const variant = material.variant ?? "";
    if (variants.has(variant)) {
      report("schema", `${path}.variant`, "another material is drawn with this variant");
    }
    variants.add(variant);
  }
  for (const item of items) {
    if (!item.part) continue;
    const path = `items[${item.id}].part`;
    const material = materials.find((m) => m.id === item.part?.material);
    if (!materialIds.has(item.part.material)) {
      report("dangling_ref", `${path}.material`, `material "${item.part.material}" is not defined`);
    } else if (material?.variant !== undefined && !item.sprite.endsWith(`@${material.variant}`)) {
      report(
        "schema",
        `items[${item.id}].sprite`,
        `a part of ${material.id} is drawn @${material.variant}`,
      );
    }
  }

  // Whole tools (D-076): parts of known materials, and one item for each kind
  // and head material, which is how a tool built at the Tool Bench is named.
  const toolItems = new Set<string>();
  for (const item of items) {
    if (!item.tool) continue;
    const path = `items[${item.id}].tool.parts`;
    for (const [slot, material] of Object.entries(item.tool.parts)) {
      if (!materialIds.has(material)) {
        report("dangling_ref", `${path}.${slot}`, `material "${material}" is not defined`);
      }
    }
    const key = `${item.tool.kind} ${item.tool.parts.head}`;
    if (toolItems.has(key)) {
      report("schema", path, `another tool is a ${item.tool.kind} with this head`);
    }
    toolItems.add(key);
  }
  for (const item of items) {
    const part = item.part;
    if (part?.slot !== "head" || !part.kind) continue;
    if (!toolItems.has(`${part.kind} ${part.material}`)) {
      report("dangling_ref", `items[${item.id}].part`, "no tool is built from this head");
    }
  }

  // Tool modifiers (6.3): each is added with an item that exists.
  const modifierItems = new Set<string>();
  for (const modifier of toolModifiers) {
    const path = `toolModifiers[${modifier.id}]`;
    checkString(`${path}.name`, modifier.name);
    checkItem(`${path}.item`, modifier.item);
    if (modifierItems.has(modifier.item)) {
      report("schema", `${path}.item`, "another modifier is added with this item");
    }
    modifierItems.add(modifier.item);
  }

  // Mutations (5.4): each names a weather and seasons that exist.
  for (const mutation of mutations) {
    const path = `mutations[${mutation.id}]`;
    checkString(`${path}.name`, mutation.name);
    if (mutation.weather !== undefined && !weatherIds.has(mutation.weather)) {
      report("dangling_ref", `${path}.weather`, `weather "${mutation.weather}" is not defined`);
    }
    checkSeasons(`${path}.seasons`, mutation.seasons);
    // Everything grown or caught that carries quality (all of it food) is
    // drawn in every mutation's look. Crafts and what animals give carry
    // stars but never mutate, nor do artisan goods (v0.8, 5.5).
    for (const item of items) {
      const never = item.tags.includes("ranch") || item.tags.includes("artisan");
      if (item.hasQuality && item.food && !never)
        checkSprite(`${path}.variant`, mutationLook(item.sprite, mutation.variant));
    }
  }

  // Dyes (5.10, acceptance 185): every dye-able piece is drawn in every dye's look.
  for (const te of tileEntities) {
    const furniture = te.components.find((one) => one.kind === "furniture");
    if (!furniture || furniture.kind !== "furniture" || !furniture.dye) continue;
    for (const item of items) {
      if (item.dye) checkSprite(`tileEntities[${te.id}].dye`, mutationLook(te.sprite, item.dye));
    }
  }

  // Named recipes (5.6): a cooking station makes them, each need names food
  // that exists, the dish is a dish and every buff is a modifier.
  const cookingStations = new Set(
    tileEntities.flatMap((te) =>
      te.components.flatMap((c) => (c.kind === "cooking" ? [c.station] : [])),
    ),
  );
  const foods = items.filter((item) => item.food !== undefined);
  for (const recipe of cookRecipes) {
    const path = `cookRecipes[${recipe.id}]`;
    if (!cookingStations.has(recipe.station)) {
      report("dangling_ref", `${path}.station`, `no cooking station is "${recipe.station}"`);
    }
    recipe.needs.forEach((need, i) => {
      const at = `${path}.needs[${i}]`;
      if ("item" in need) {
        checkItem(at, need.item);
        if (itemIds.has(need.item) && !itemsById.get(need.item)?.food) {
          report("schema", at, `"${need.item}" is not food`);
        }
      } else if ("group" in need) {
        if (!foods.some((food) => food.food?.group === need.group)) {
          report("dangling_ref", at, `no food is in the group "${need.group}"`);
        }
      } else if (!foods.some((food) => food.tags.includes(need.tag))) {
        report("dangling_ref", at, `no food has the tag "${need.tag}"`);
      }
    });
    checkItem(`${path}.dish`, recipe.dish);
    if (itemIds.has(recipe.dish) && !itemsById.get(recipe.dish)?.dish) {
      report("schema", `${path}.dish`, `"${recipe.dish}" is not a dish`);
    }
    if (cookRecipes.some((other) => other !== recipe && other.dish === recipe.dish)) {
      report("schema", `${path}.dish`, "another recipe makes this dish");
    }
    checkModifiers(
      `${path}.buffs`,
      recipe.buffs.map((buff) => buff.modifier),
    );
  }

  // Fish (5.7, acceptance test 131): each is a fish item, and can be caught
  // in some place, season and hour: its weather comes in one of its seasons,
  // and its hours meet the day a player sees (6:00 to 4:00).
  const fishItems = new Set<string>();
  for (const one of fish) {
    const path = `fish[${one.id}]`;
    checkItem(`${path}.item`, one.item);
    if (itemIds.has(one.item) && itemsById.get(one.item)?.food?.group !== "fish") {
      report("schema", `${path}.item`, `"${one.item}" is not food in the fish group`);
    }
    if (fishItems.has(one.item)) report("schema", `${path}.item`, "another fish is this item");
    fishItems.add(one.item);
    checkSeasons(`${path}.seasons`, one.seasons);
    if (one.weather !== undefined) {
      if (!weatherIds.has(one.weather)) {
        report("dangling_ref", `${path}.weather`, `weather "${one.weather}" is not defined`);
      } else if (
        !seasons.some(
          (season) =>
            one.seasons.includes(season.id) &&
            season.weather.some((w) => w.id === one.weather && w.weight > 0),
        )
      ) {
        report("unreachable", `${path}.weather`, "never comes in any of its seasons");
      }
    }
    if (one.hours !== undefined && !fishHours(one.hours).some(seenHour)) {
      report("unreachable", `${path}.hours`, "no hour of the day a player sees");
    }
  }
  // A line brings up junk only where there are fish to cast for.
  const junk: readonly string[] = fish.length ? balance.fishing.junk : [];
  junk.forEach((id, i) => {
    if (!itemIds.has(id))
      report("dangling_ref", `balance.fishing.junk[${i}]`, `"${id}" is not an item`);
  });
  for (const item of items) {
    if (item.food?.group === "fish" && !fishItems.has(item.id)) {
      report("unreachable", `items[${item.id}]`, "is a fish no fish definition catches");
    }
  }

  // Multiblocks (D-077): the controller stands at the origin, and every cell
  // asks for something that exists.
  for (const pattern of patterns) {
    const path = `patterns[${pattern.id}]`;
    checkTileEntity(`${path}.controller`, pattern.controller);
    const controller = tileEntities.find((te) => te.id === pattern.controller);
    const pointsBack = controller?.components.some(
      (c) => c.kind === "multiblockController" && c.pattern === pattern.id,
    );
    if (controller && !pointsBack) {
      report("schema", `${path}.controller`, "the controller has no multiblockController for it");
    }
    const spots = new Set<string>();
    pattern.cells.forEach((cell, i) => {
      const at = `${cell.dx},${cell.dy},${cell.dz}`;
      if (at === "0,0,0") report("schema", `${path}.cells[${i}]`, "the origin is the controller's");
      if (spots.has(at)) report("schema", `${path}.cells[${i}]`, "two cells at one spot");
      spots.add(at);
      if (cell.block) checkBlock(`${path}.cells[${i}].block`, cell.block);
      if (cell.tileEntity) checkTileEntity(`${path}.cells[${i}].tileEntity`, cell.tileEntity);
      if (
        cell.tag &&
        !blockTags.has(cell.tag) &&
        !tileEntities.some((te) => te.tags.includes(cell.tag ?? ""))
      ) {
        report("dangling_ref", `${path}.cells[${i}].tag`, `nothing has the tag "${cell.tag}"`);
      }
    });
    pattern.atLeast?.forEach((need, i) => {
      checkTileEntity(`${path}.atLeast[${i}].tileEntity`, need.tileEntity);
      const te = tileEntities.find((one) => one.id === need.tileEntity);
      const room = pattern.cells.filter(
        (cell) =>
          cell.tileEntity === need.tileEntity ||
          (cell.tag !== undefined && te?.tags.includes(cell.tag)),
      ).length;
      if (te && room < need.count) {
        report("schema", `${path}.atLeast[${i}]`, "the cells have no room for that many");
      }
    });
  }

  const questsById = new Map(quests.map((q) => [q.id, q]));
  // A tab is laid out by hand or by itself, never half and half (D-307).
  const takenSpots = new Set<string>();
  const handTabs = new Set(quests.filter((q) => q.pos).map((q) => q.tab));
  for (const quest of quests) {
    if (!handTabs.has(quest.tab)) continue;
    const path = `quests[${quest.id}].pos`;
    if (!quest.pos) {
      report(
        "schema",
        path,
        `the ${quest.tab} tab is laid out by hand, so every quest needs a pos`,
      );
      continue;
    }
    const spot = `${quest.tab}:${quest.pos.x},${quest.pos.y}`;
    if (takenSpots.has(spot)) report("schema", path, "another quest already sits here");
    takenSpots.add(spot);
  }
  // A chapter is closed by one capstone at most (v0.7, 6.10): the buds count them.
  const closed = new Set<string>();
  for (const quest of quests) {
    if (!quest.capstone) continue;
    const chapter = `${quest.tab}.${quest.chapter}`;
    if (closed.has(chapter)) {
      report("schema", `quests[${quest.id}].capstone`, `the ${chapter} chapter has a capstone`);
    }
    closed.add(chapter);
  }
  for (const quest of quests) {
    const path = `quests[${quest.id}]`;
    checkString(`${path}.name`, quest.name);
    checkString(`${path}.text`, quest.text);
    checkString(`${path}.tab`, `almanac.tab.${quest.tab}`);
    checkString(`${path}.chapter`, `almanac.chapter.${quest.tab}.${quest.chapter}`);
    checkSprite(`${path}.icon`, quest.icon);
    if (
      quest.opensWith !== undefined &&
      !blooms.some((bloom) => bloom.flags.includes(quest.opensWith ?? "")) &&
      !quests.some((other) => other.rewards.flags?.includes(quest.opensWith ?? ""))
    ) {
      report("dangling_ref", `${path}.opensWith`, `nothing sets the flag "${quest.opensWith}"`);
    }
    quest.needs.forEach((need, i) => {
      if (!questIds.has(need)) {
        report("dangling_ref", `${path}.needs[${i}]`, `quest "${need}" is not defined`);
      } else if (questsById.get(need)?.tab !== quest.tab) {
        report("schema", `${path}.needs[${i}]`, "a quest can only need quests of its own tab");
      }
    });
    quest.objectives.forEach((o, i) => checkObjective(`${path}.objectives[${i}]`, o));
    quest.rewards.items?.forEach((reward, i) =>
      checkItem(`${path}.rewards.items[${i}].item`, reward.item),
    );
    quest.guide?.forEach((id, i) => {
      const known = id.startsWith("recipe.") ? recipeIds.has(id) : itemIds.has(id);
      if (!known) report("dangling_ref", `${path}.guide[${i}]`, `"${id}" is not defined`);
    });
  }
  // A quest that needs itself, however far around, could never open.
  const settled = new Set<string>();
  const visit = (id: string, trail: readonly string[]): void => {
    if (settled.has(id)) return;
    if (trail.includes(id)) {
      report("cycle", `quests[${id}].needs`, `needs itself through ${trail.join(", ")}`);
      return;
    }
    for (const need of questsById.get(id)?.needs ?? []) visit(need, [...trail, id]);
    settled.add(id);
  };
  for (const quest of quests) visit(quest.id, []);

  // Effects (D-317): a baked sprite for each, a look for each element it
  // names, and hooks of a known kind naming something that exists.
  const effectIds = new Set<string>();
  const effectHooks = new Map<string, string>();
  for (const effect of raw.effects ?? []) {
    const path = `effects[${effect.id}]`;
    if (!/^effect\.[a-z0-9_]+$/.test(effect.id))
      report("schema", path, "an effect id is effect.<name>");
    if (effectIds.has(effect.id)) report("duplicate_id", path, "this id is defined more than once");
    effectIds.add(effect.id);
    if (!(EFFECT_KINDS as readonly string[]).includes(effect.kind)) {
      report("schema", `${path}.kind`, `"${effect.kind}" is not an effect kind`);
    }
    checkSprite(`${path}.sprite`, effect.sprite);
    for (const look of effect.looks ?? []) checkSprite(`${path}.looks`, `${effect.sprite}@${look}`);
    if (effect.on.length === 0)
      report("schema", `${path}.on`, "an effect plays on at least one hook");
    effect.on.forEach((hook, i) => {
      const at = `${path}.on[${i}]`;
      const [kind, what] = hook.split(":");
      if (!kind || !what || !(EFFECT_HOOKS as readonly string[]).includes(kind)) {
        report("schema", at, `"${hook}" is not a hook (kind:what)`);
        return;
      }
      const other = effectHooks.get(hook);
      if (other) report("duplicate_id", at, `"${hook}" is already ${other}'s`);
      effectHooks.set(hook, effect.id);
      if (what === "*") return;
      const known =
        kind === "status"
          ? statusIds.has(what)
          : kind === "pattern"
            ? (ATTACK_PATTERNS as readonly string[]).includes(what)
            : kind === "hit" || kind === "crit"
              ? (WEAPON_CLASSES as readonly string[]).includes(what) ||
                ["creature", "guard", "heal"].includes(what)
              : kind === "soothe" || kind === "spawn" || kind === "leave" || kind === "phase"
                ? creatureIds.has(what)
                : kind === "windup"
                  ? (CREATURE_ATTACKS as readonly string[]).includes(what)
                  : kind === "break"
                    ? (BLOCK_FAMILIES as readonly string[]).includes(what)
                    : kind === "step"
                      ? (GROUND_FAMILIES as readonly string[]).includes(what)
                      : kind === "ambient"
                        ? (BLOCK_AMBIENTS as readonly string[]).includes(what)
                        : true;
      if (!known) report("dangling_ref", at, `"${what}" is not a ${kind} an effect can show`);
    });
  }

  const starter = raw.starter ?? { blocks: [], tileEntities: [], items: [] };
  starter.blocks.forEach((id, i) => checkPlaceable(`starter.blocks[${i}]`, id));
  starter.tileEntities.forEach((id, i) => checkPlaceable(`starter.tileEntities[${i}]`, id));
  starter.items.forEach((id, i) => checkItem(`starter.items[${i}]`, id));

  // Reachability is only meaningful once references resolve.
  // Missing art does not change what can be reached, so it does not hide these.
  if (issues.every((issue) => issue.code === "missing_sprite")) {
    const reach = checkReachability({
      blocks,
      items,
      recipes,
      tileEntities,
      species,
      structures,
      quests,
      plotFeatures,
      podOutcomes,
      villagers,
      chainSteps,
      blooms,
      toolModifiers,
      fluids,
      patterns,
      cookRecipes,
      fish,
      dungeons,
      rooms,
      creatures,
      projects,
      licenses,
      animals,
      pets,
      festivals,
      eddies,
      islands,
      services,
      callings,
      zoneTemplates,
      caravans,
      starter,
      aspectsByTag: raw.aspectsByTag ?? {},
      ...(raw.aspectsById ? { aspectsById: raw.aspectsById } : {}),
    });
    for (const id of reach.unreachableItems) {
      report("unreachable", `items[${id}]`, "cannot be obtained from the starter island");
    }
    for (const id of reach.unreachableRecipes) {
      report("unreachable", `recipes[${id}]`, "can never be crafted from the starter island");
    }
    for (const id of reach.unreachableCookRecipes) {
      report(
        "unreachable",
        `cookRecipes[${id}]`,
        "can never be cooked from ingredients the island gives (acceptance test 123)",
      );
    }
    for (const id of reach.unreachableProjects) {
      report("unreachable", `projects[${id}]`, "can never be finished from the starter island");
    }
    for (const id of reach.unreachableQuests) {
      report(
        "unreachable",
        `quests[${id}]`,
        "can never be completed with what the island and the quests before it give",
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    counts: {
      blocks: blocks.length,
      items: items.length,
      recipes: recipes.length,
      tileEntities: tileEntities.length,
      species: species.length,
      structures: structures.length,
      zoneTemplates: zoneTemplates.length,
      skills: skills.length,
      modifiers: modifiers.length,
      quests: quests.length,
      fluids: fluids.length,
      weathers: weathers.length,
      seasons: seasons.length,
      plotFeatures: plotFeatures.length,
      podOutcomes: podOutcomes.length,
      villagers: villagers.length,
      blooms: blooms.length,
      materials: materials.length,
      patterns: patterns.length,
      toolModifiers: toolModifiers.length,
      mutations: mutations.length,
      cookRecipes: cookRecipes.length,
      fish: fish.length,
      chainSteps: chainSteps.length,
      weapons: weapons.length,
      statuses: statuses.length,
      creatures: creatures.length,
      rooms: rooms.length,
      dungeons: dungeons.length,
      murals: murals.length,
      milestones: milestones.length,
      licenses: licenses.length,
      projects: projects.length,
      services: services.length,
      animals: animals.length,
      pets: pets.length,
      festivals: festivals.length,
      caravans: caravans.length,
      regions: regions.length,
      driftKinds: driftKinds.length,
      islands: islands.length,
      eddies: eddies.length,
      callings: callings.length,
      enchants: enchants.length,
      quirks: quirks.length,
      aspects: aspects.length,
      research: research.length,
      strings: Object.keys(raw.strings).length,
    },
  };
}

/** The tiles an item worn glides over a gap (the Gust Cloak, D-195), 0 for none. */
function glideOf(item: ItemDef | undefined): number {
  let glide = 0;
  for (const effect of item?.accessory?.effects ?? []) {
    if (effect.stat === "glide" && effect.op === "add") glide += effect.value;
  }
  return glide;
}

function labelOf(def: unknown): string | undefined {
  if (typeof def === "object" && def !== null && "id" in def && typeof def.id === "string") {
    return def.id;
  }
  return undefined;
}

/** The hours from the first to the second, passing midnight if need be (20 to 2 is 20 to 1). */
export function fishHours([from, to]: readonly [number, number]): number[] {
  const hours: number[] = [];
  for (let hour = from; hour !== to % 24 && hours.length < 24; hour = (hour + 1) % 24) {
    hours.push(hour);
  }
  return hours;
}

/** A player sees 6:00 to 4:00. The small hours pass in a blink (D-053, v0.9 6.1). */
const seenHour = (hour: number): boolean => hour >= 6 || hour < 4;
